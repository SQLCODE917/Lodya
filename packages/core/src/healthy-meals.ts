import {
  reportLine,
  type ReportLine,
  validReportLine,
  reportFields,
  record,
  exact,
  optionalText,
} from "./order-review.js";
import { settingsForWeek, type PlanningFiltersPort } from "./editable-settings.js";
import { planningReport } from "./planning-report.js";
import type { OrderReportPort } from "./order-ledger.js";

export type HealthyMealRow = ReportLine &
  Readonly<{
    shippingAddress: string | null;
    healthyMealsDeliveryDate: string | null;
    healthyMealsNote: string | null;
  }>;

type HealthyMealsResult = readonly HealthyMealRow[] | Readonly<{ state: "catalog-required" }>;
export async function deriveHealthyMeals(
  orderLedger: OrderReportPort,
  filters: PlanningFiltersPort,
  monday?: string,
): Promise<HealthyMealsResult> {
  if (!orderLedger.hasOrders()) return [];
  const stored = await filters.load("healthy-meals");
  if (stored === null) return { state: "catalog-required" };
  const settings = settingsForWeek(stored, monday);
  const skus = new Set(settings.healthyMealSkus);
  return orderLedger
    .candidates({
      date: "purchase",
      skus: settings.healthyMealSkus,
      from: settings.planningDateFrom,
      through: settings.planningDateTo,
    })
    .flatMap((order) => {
      if (order.createdOn === null) return [];
      const createdDate = order.createdOn.slice(0, 10);
      if (createdDate < settings.planningDateFrom || createdDate > settings.planningDateTo) {
        return [];
      }
      return order.lines.flatMap((line) =>
        line.sku !== null && skus.has(line.sku)
          ? [
              {
                ...reportLine(order, line),
                shippingAddress: order.shippingAddress,

                healthyMealsDeliveryDate: line.healthyMealsDeliveryDate,
                healthyMealsNote: line.healthyMealsNote,
              } satisfies HealthyMealRow,
            ]
          : [],
      );
    })
    .sort((left, right) => {
      const leftDate = left.healthyMealsDeliveryDate;
      const rightDate = right.healthyMealsDeliveryDate;
      if (leftDate === null && rightDate !== null) return -1;
      if (leftDate !== null && rightDate === null) return 1;
      if (leftDate !== null && rightDate !== null && leftDate !== rightDate) {
        return leftDate < rightDate ? -1 : 1;
      }
      return left.sourceRow - right.sourceRow;
    });
}

export function isHealthyMealRow(value: unknown): value is HealthyMealRow {
  return (
    record(value) &&
    validReportLine(value) &&
    exact(value, [
      ...reportFields,
      "shippingAddress",
      "healthyMealsDeliveryDate",
      "healthyMealsNote",
    ]) &&
    optionalText(value.shippingAddress) &&
    optionalText(value.healthyMealsDeliveryDate) &&
    optionalText(value.healthyMealsNote)
  );
}

export const HEALTHY_MEALS_CONTRACT = planningReport(
  "/api/healthy-meals",
  "Healthy Meals",
  (value): value is HealthyMealsResult =>
    (record(value) && exact(value, ["state"]) && value.state === "catalog-required") ||
    (Array.isArray(value) && value.every(isHealthyMealRow)),
);
