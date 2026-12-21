import type { CustomerDaysPort } from "./customer-days.js";
import type { RecipeCatalogPort } from "./recipe-catalog.js";
import {
  PAST_WEEK,
  previewServiceDemand,
  type ScheduleReadPort,
  type ServicePreview,
  validServiceDate,
} from "./service-scheduling.js";

type SoupDatePolicy = Readonly<{
  date: string;
  weekOneRecipeKeys: readonly string[];
  weekTwoRecipeKeys: readonly string[];
}>;

export type SoupRecipientInput = Readonly<{
  lineId: number;
  weekTwoStart: string | null;
  weekOneConfirmed: boolean;
  portions: number | null;
}>;

export type SoupMenuQuery = SoupDatePolicy & SoupRecipientInput;

export type SoupMenuPairQuery = SoupDatePolicy &
  Readonly<{
    first: SoupRecipientInput;
    second: SoupRecipientInput;
  }>;

type SoupRecipe = Readonly<{ key: string; name: string }>;

export type SoupMenuDraft = Readonly<{
  date: string;
  customerId: string;
  recipient: string;
  mealPlanDay: number;
  week: 1 | 2 | null;
  portions: number | null;
  recipe: SoupRecipe | null;
  issue: string | null;
}>;

export type SoupMenuResult =
  | Readonly<{ outcome: "ready"; draft: SoupMenuDraft }>
  | Readonly<{ outcome: "rejected"; reason: string }>;

export type SoupMenuPair = Readonly<{
  outcome: "pair";
  drafts: readonly [SoupMenuDraft, SoupMenuDraft];
  totals: readonly Readonly<{ recipe: SoupRecipe; portions: number }>[];
  approval?: string;
}>;

export type SoupMenuResponse = SoupMenuResult | SoupMenuPair;

function reject(reason: string): Extract<SoupMenuResult, { outcome: "rejected" }> {
  return { outcome: "rejected", reason };
}

function prepareSoupDraft(
  date: string,
  query: SoupRecipientInput,
  preview: ServicePreview,
): SoupMenuResult {
  const { demand, lines, customers: recipients } = preview;
  const line = lines.find((line) => line.lineId === query.lineId);
  if (line === undefined) return reject("Choose an existing Order Line.");
  if (line.entitlement.status !== "confirmed") return reject(line.entitlement.reason);
  const delivery = demand.find((row) => row.lineIds.includes(query.lineId));
  if (delivery?.status === "overlap")
    return reject("Overlapping schedules require review for this Service Date.");
  if (delivery?.status === "skipped")
    return reject("The selected delivery is skipped on this Service Date.");
  if (
    delivery?.status !== "delivery" ||
    delivery.customerId === null ||
    delivery.mealPlanDay === null
  )
    return reject("No confirmed delivery for this Order Line on this Service Date.");

  const recipient = recipients.find((customer) => customer.customerId === delivery.customerId);
  if (recipient === undefined) return reject("The scheduled recipient could not be resolved.");
  const draft: SoupMenuDraft = {
    date: delivery.date,
    customerId: delivery.customerId,
    recipient: recipient.displayName,
    mealPlanDay: delivery.mealPlanDay,
    week: null,
    portions: null,
    recipe: null,
    issue: null,
  };
  const ready = (
    values: Partial<Pick<SoupMenuDraft, "week" | "portions" | "recipe" | "issue">>,
  ): SoupMenuResult => ({ outcome: "ready", draft: { ...draft, ...values } });

  if (query.weekOneConfirmed && query.weekTwoStart !== null && date >= query.weekTwoStart)
    return ready({ issue: "Week 1 confirmation conflicts with the Week 2 start." });

  const week = query.weekTwoStart === date ? 2 : query.weekOneConfirmed ? 1 : null;
  if (week === null) return ready({ issue: "Menu week is unclassified for this date." });
  const portions = query.portions;
  if (portions === null || !Number.isSafeInteger(portions) || portions <= 0)
    return ready({ week, issue: "Soup portions are unconfirmed. Enter a positive whole number." });

  return ready({ week, portions });
}

function finishSoupDraft(
  draft: SoupMenuDraft,
  approvals: Readonly<Record<1 | 2, ReadonlySet<string>>>,
  recipes: readonly SoupRecipe[],
  shared?: SoupRecipe,
): SoupMenuDraft {
  if (draft.issue !== null || draft.week === null) return draft;
  const approved = approvals[draft.week];
  const recipe = shared ?? recipes.find((recipe) => approved.has(recipe.key));
  return recipe === undefined
    ? { ...draft, issue: `No approved soup Recipe for Week ${draft.week}.` }
    : { ...draft, recipe };
}

function pairedSoupDraft(
  first: SoupMenuDraft,
  second: SoupMenuDraft,
  approvals: Readonly<Record<1 | 2, ReadonlySet<string>>>,
  recipes: readonly SoupRecipe[],
): SoupMenuResponse {
  if (first.week !== null && first.week === second.week)
    return reject("Confirm different Menu Weeks for the two recipients.");

  const shared =
    first.issue === null && second.issue === null
      ? recipes.find(({ key }) => approvals[1].has(key) && approvals[2].has(key))
      : undefined;
  const firstPlacement = finishSoupDraft(first, approvals, recipes, shared);
  const secondPlacement = finishSoupDraft(second, approvals, recipes, shared);
  const drafts = [firstPlacement, secondPlacement] as const;
  if (
    firstPlacement.recipe === null ||
    secondPlacement.recipe === null ||
    firstPlacement.portions === null ||
    secondPlacement.portions === null
  )
    return { outcome: "pair", drafts, totals: [] };
  if (shared === undefined) {
    return {
      outcome: "pair",
      drafts,
      totals: [
        { recipe: firstPlacement.recipe, portions: firstPlacement.portions },
        { recipe: secondPlacement.recipe, portions: secondPlacement.portions },
      ],
    };
  }
  const portions = firstPlacement.portions + secondPlacement.portions;
  if (!Number.isSafeInteger(portions))
    return reject("The shared soup portion total exceeds the supported whole number range.");
  return { outcome: "pair", drafts, totals: [{ recipe: shared, portions }] };
}

function withApprovalEvidence(
  query: SoupMenuPairQuery,
  pair: SoupMenuPair,
  preview: ServicePreview,
): SoupMenuPair {
  const recipients = [query.first, query.second].map((input, index) => {
    const draft = pair.drafts[index];
    const revision = preview.lines.find(({ lineId }) => lineId === input.lineId)?.schedule
      ?.revision;
    if (!draft || revision === undefined) return null;
    return {
      orderLineId: input.lineId,
      scheduleRevision: revision,
      customerId: draft.customerId,
      mealPlanDay: draft.mealPlanDay,
      menuWeek: draft.week,
      weekOneConfirmed: input.weekOneConfirmed,
      weekTwoStart: input.weekTwoStart,
      recipe: draft.recipe,
      portions: draft.portions,
    };
  });
  const [first, second] = recipients;
  if (!first || !second) return pair;
  const approval = JSON.stringify({
    date: query.date,
    slot: "Soup",
    unit: "portion",
    recipients: [first, second].sort((a, b) => a.orderLineId - b.orderLineId),
    weekOneRecipeKeys: [...new Set(query.weekOneRecipeKeys)].sort(),
    weekTwoRecipeKeys: [...new Set(query.weekTwoRecipeKeys)].sort(),
  });
  return { ...pair, approval };
}

export async function previewSoupMenu(
  query: SoupMenuQuery | SoupMenuPairQuery,
  customers: Pick<CustomerDaysPort, "list">,
  reads: Pick<ScheduleReadPort, "candidates" | "exact">,
  catalog: Pick<RecipeCatalogPort, "list">,
  approvalEnabled = false,
  currentMonday?: string,
): Promise<SoupMenuResponse> {
  if (currentMonday && validServiceDate(query.date) && query.date < currentMonday)
    return reject(PAST_WEEK);
  const { first: firstInput, second: secondInput } =
    "first" in query ? query : { first: query, second: null };
  if (firstInput.lineId === secondInput?.lineId) return reject("Choose two different Order Lines.");
  if (
    [firstInput, secondInput].some(
      (input) =>
        input !== null && input.weekTwoStart !== null && !validServiceDate(input.weekTwoStart),
    )
  )
    return reject("Enter a valid Week 2 start date.");

  const resolved = await previewServiceDemand(
    { from: query.date, through: query.date },
    customers,
    reads,
  );
  if (resolved.outcome === "rejected") return reject(resolved.reason);
  const select =
    secondInput === null ? [firstInput.lineId] : [firstInput.lineId, secondInput.lineId];
  const missing = select.filter((id) => !resolved.preview.lines.some((line) => line.lineId === id));
  const preview = {
    ...resolved.preview,
    lines: [...resolved.preview.lines, ...reads.exact(missing)],
  };
  const first = prepareSoupDraft(query.date, firstInput, preview);
  if (first.outcome === "rejected")
    return secondInput === null ? first : reject(`First recipient. ${first.reason}`);
  const second = secondInput === null ? null : prepareSoupDraft(query.date, secondInput, preview);
  if (second?.outcome === "rejected") return reject(`Second recipient. ${second.reason}`);

  const approvals = { 1: new Set(query.weekOneRecipeKeys), 2: new Set(query.weekTwoRecipeKeys) };
  const needsRecipe =
    first.draft.issue === null || (second !== null && second.draft.issue === null);
  const recipes = needsRecipe
    ? [...(await catalog.list())]
        .sort((a, b) => a.firstSourceRow - b.firstSourceRow)
        .map((recipe) => ({
          key: recipe.sourceKey,
          name: recipe.englishName ?? recipe.chineseName ?? recipe.sourceKey,
        }))
    : [];
  if (second !== null) {
    const pair = pairedSoupDraft(first.draft, second.draft, approvals, recipes);
    return approvalEnabled &&
      pair.outcome === "pair" &&
      pair.totals.length === 1 &&
      "first" in query
      ? withApprovalEvidence(query, pair, preview)
      : pair;
  }
  return { outcome: "ready", draft: finishSoupDraft(first.draft, approvals, recipes) };
}
