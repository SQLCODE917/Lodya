import type { CustomerDaysPort } from "./customer-days.js";
import type { OrderLedgerPort } from "./order-ledger.js";
import type { RecipeCatalogPort } from "./recipe-catalog.js";
import {
  previewServiceDemand,
  type ServiceSchedulePort,
  validServiceDate,
} from "./service-scheduling.js";

export type SoupMenuQuery = Readonly<{
  lineId: number;
  date: string;
  weekTwoStart: string | null;
  weekOneConfirmed: boolean;
  portions: number | null;
  weekOneRecipeKeys: readonly string[];
  weekTwoRecipeKeys: readonly string[];
}>;

export type SoupMenuDraft = Readonly<{
  date: string;
  customerId: string;
  recipient: string;
  mealPlanDay: number;
  week: 1 | 2 | null;
  portions: number | null;
  recipe: Readonly<{ key: string; name: string }> | null;
  issue: string | null;
}>;

export type SoupMenuResult =
  | Readonly<{ outcome: "ready"; draft: SoupMenuDraft }>
  | Readonly<{ outcome: "rejected"; reason: string }>;

export async function previewSoupMenu(
  query: SoupMenuQuery,
  orders: OrderLedgerPort,
  customers: Pick<CustomerDaysPort, "list">,
  schedules: ServiceSchedulePort,
  catalog: Pick<RecipeCatalogPort, "list">,
): Promise<SoupMenuResult> {
  const reject = (reason: string): SoupMenuResult => ({ outcome: "rejected", reason });
  if (query.weekTwoStart !== null && !validServiceDate(query.weekTwoStart))
    return reject("Enter a valid Week 2 start date.");
  const resolved = await previewServiceDemand(
    { from: query.date, through: query.date },
    orders,
    customers,
    schedules,
  );
  if (resolved.outcome === "rejected") return reject(resolved.reason);
  const { demand, lines, customers: recipients } = resolved.preview;
  const line = lines.find((line) => line.lineId === query.lineId);
  if (line === undefined) return reject("Choose an existing Order Line.");
  if (line.unresolved !== null) return reject(line.unresolved);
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
  if (query.weekOneConfirmed && query.weekTwoStart !== null && query.date >= query.weekTwoStart) {
    return {
      outcome: "ready",
      draft: { ...draft, issue: "Week 1 confirmation conflicts with the Week 2 start." },
    };
  }
  const week = query.weekTwoStart === query.date ? 2 : query.weekOneConfirmed ? 1 : null;
  if (week === null)
    return {
      outcome: "ready",
      draft: { ...draft, issue: "Menu week is unclassified for this date." },
    };
  if (query.portions === null || !Number.isSafeInteger(query.portions) || query.portions <= 0) {
    return {
      outcome: "ready",
      draft: {
        ...draft,
        week,
        issue: "Soup portions are unconfirmed. Enter a positive whole number.",
      },
    };
  }
  const approvedKeys = new Set(week === 1 ? query.weekOneRecipeKeys : query.weekTwoRecipeKeys);
  const recipe = [...(await catalog.list())]
    .sort((a, b) => a.firstSourceRow - b.firstSourceRow)
    .find((recipe) => approvedKeys.has(recipe.sourceKey));
  if (recipe === undefined) {
    return {
      outcome: "ready",
      draft: {
        ...draft,
        week,
        portions: query.portions,
        issue: `No approved soup Recipe for Week ${week}.`,
      },
    };
  }
  return {
    outcome: "ready",
    draft: {
      ...draft,
      week,
      portions: query.portions,
      recipe: {
        key: recipe.sourceKey,
        name: recipe.englishName ?? recipe.chineseName ?? recipe.sourceKey,
      },
    },
  };
}
