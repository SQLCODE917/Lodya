import type { CustomerDaysPort } from "./customer-days.js";
import { jsonExchange } from "./network-contract.js";
import type { RecipeCatalogPort } from "./recipe-catalog.js";
import { validServiceDate, type ScheduleReadPort } from "./service-scheduling.js";
import { isSoupMenuPairQuery } from "./soup-menu-contract.js";
import { previewSoupMenu, type SoupMenuPairQuery } from "./soup-menu-preview.js";

export type ApprovedSoupPlacement = Readonly<{
  date: string;
  customerId: string;
  recipient: string;
  slot: "Soup";
  recipeKey: string;
  recipeName: string;
  portions: number;
  unit: "portion";
  orderLineId: number;
  scheduleRevision: number;
  mealPlanDay: number;
  week: 1 | 2;
}>;

export type StoredSoupPlacement = ApprovedSoupPlacement & Readonly<{ reviewBasis: string }>;

export interface ApprovedSoupPort {
  list(date: string): readonly StoredSoupPlacement[];
  insert(pair: readonly [StoredSoupPlacement, StoredSoupPlacement]): void;
}

type SoupPrep = Pick<ApprovedSoupPlacement, "recipeKey" | "recipeName" | "portions" | "unit">;

export type ApprovedSoupSnapshot = Readonly<{
  placements: readonly ApprovedSoupPlacement[];
  prep: readonly SoupPrep[];
}>;

export type ApproveSoupQuery = Readonly<{ query: SoupMenuPairQuery; review: string }>;
export type ApproveSoupResult =
  | Readonly<{ outcome: "approved" | "unchanged" }>
  | Readonly<{ outcome: "rejected"; reason: string }>;

function soupPrep(placements: readonly ApprovedSoupPlacement[]): readonly SoupPrep[] | null {
  const byRecipe = new Map<string, SoupPrep>();
  for (const { recipeKey, recipeName, portions, unit } of placements) {
    const previous = byRecipe.get(recipeKey);
    const total = (previous?.portions ?? 0) + portions;
    if (!Number.isSafeInteger(total)) return null;
    byRecipe.set(recipeKey, {
      recipeKey,
      recipeName: previous?.recipeName ?? recipeName,
      portions: total,
      unit,
    });
  }
  return [...byRecipe.values()];
}

export function listApprovedSoup(
  date: string,
  store: Pick<ApprovedSoupPort, "list">,
): ApprovedSoupSnapshot {
  const placements = store.list(date).map(({ reviewBasis: _, ...placement }) => placement);
  const prep = soupPrep(placements);
  if (prep === null)
    throw new Error("Stored Soup portions exceed the supported whole number range.");
  return { placements, prep };
}

export async function approveSoupMenu(
  command: ApproveSoupQuery,
  approvalEnabled: boolean,
  customers: Pick<CustomerDaysPort, "list">,
  reads: Pick<ScheduleReadPort, "candidates" | "exact">,
  recipes: Pick<RecipeCatalogPort, "list">,
  store: ApprovedSoupPort,
  currentMonday?: string,
): Promise<ApproveSoupResult> {
  const reject = (reason: string): ApproveSoupResult => ({ outcome: "rejected", reason });
  if (!approvalEnabled)
    return reject("Soup approval needs a confirmed local mapping to prep portions.");
  const { query, review } = command;
  const current = await previewSoupMenu(
    query,
    customers,
    reads,
    recipes,
    approvalEnabled,
    currentMonday,
  );
  if (current.outcome === "rejected") return current;
  if (current.outcome !== "pair" || current.approval === undefined)
    return reject("Review a complete pair with one jointly eligible Soup and confirmed portions.");
  if (current.approval !== review)
    return reject("The reviewed Soup preview changed. Preview again.");

  const lineIds = [query.first.lineId, query.second.lineId];
  const exact = reads.exact(lineIds);
  const proposed = current.drafts.map((draft, index): StoredSoupPlacement | null => {
    const line = exact.find(({ lineId }) => lineId === lineIds[index]);
    const schedule = line?.schedule;
    if (
      !line ||
      !schedule ||
      schedule.customerId !== draft.customerId ||
      draft.portions === null ||
      draft.week === null ||
      draft.recipe === null
    )
      return null;
    return {
      date: draft.date,
      customerId: draft.customerId,
      recipient: draft.recipient,
      slot: "Soup",
      recipeKey: draft.recipe.key,
      recipeName: draft.recipe.name,
      portions: draft.portions,
      unit: "portion",
      orderLineId: line.lineId,
      scheduleRevision: schedule.revision,
      mealPlanDay: draft.mealPlanDay,
      week: draft.week,
      reviewBasis: review,
    };
  });
  const [first, second] = proposed;
  if (!first || !second || first.customerId === second.customerId)
    return reject("Choose two distinct dated Soup placements.");

  const existing = store.list(query.date);
  const occupied = existing.filter(
    ({ customerId }) => customerId === first.customerId || customerId === second.customerId,
  );
  if (occupied.length) {
    return occupied.length === 2 && occupied.every(({ reviewBasis }) => reviewBasis === review)
      ? { outcome: "unchanged" }
      : reject("An approved Soup placement already exists for this recipient and date.");
  }
  if (soupPrep([...existing, first, second]) === null)
    return reject("The approved Soup portions exceed the supported whole number range.");
  store.insert([first, second]);
  return { outcome: "approved" };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function date(value: unknown): value is string {
  return typeof value === "string" && validServiceDate(value);
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function positiveInteger(value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function prepFields(value: Record<string, unknown>): boolean {
  return (
    text(value.recipeKey) &&
    text(value.recipeName) &&
    positiveInteger(value.portions) &&
    value.unit === "portion"
  );
}

function placement(value: unknown): boolean {
  return (
    record(value) &&
    Object.keys(value).length === 12 &&
    prepFields(value) &&
    date(value.date) &&
    text(value.customerId) &&
    text(value.recipient) &&
    value.slot === "Soup" &&
    positiveInteger(value.orderLineId) &&
    positiveInteger(value.scheduleRevision) &&
    positiveInteger(value.mealPlanDay) &&
    (value.week === 1 || value.week === 2)
  );
}

function isSnapshot(value: unknown): value is ApprovedSoupSnapshot {
  return (
    record(value) &&
    Object.keys(value).length === 2 &&
    Array.isArray(value.placements) &&
    value.placements.every(placement) &&
    Array.isArray(value.prep) &&
    value.prep.every(
      (entry) => record(entry) && Object.keys(entry).length === 4 && prepFields(entry),
    )
  );
}

function isApproval(value: unknown): value is ApproveSoupQuery {
  return (
    record(value) &&
    Object.keys(value).length === 2 &&
    isSoupMenuPairQuery(value.query) &&
    text(value.review)
  );
}

function isResult(value: unknown): value is ApproveSoupResult {
  return (
    record(value) &&
    (value.outcome === "rejected"
      ? Object.keys(value).length === 2 && text(value.reason)
      : Object.keys(value).length === 1 &&
        (value.outcome === "approved" || value.outcome === "unchanged"))
  );
}

export const APPROVE_SOUP_CONTRACT = jsonExchange(
  "POST",
  "/api/approve-soup-menu",
  "Approve Soup placements",
  isApproval,
  isResult,
);

export const APPROVED_SOUP_CONTRACT = jsonExchange(
  "POST",
  "/api/approved-soup",
  "Approved dated Soup",
  date,
  isSnapshot,
);
