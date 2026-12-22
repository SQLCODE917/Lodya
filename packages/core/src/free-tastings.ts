import {
  reportLine,
  type ReportLine,
  validReportLine,
  reportFields,
  record,
  exact,
  optionalText,
} from "./order-review.js";
import {
  settingsForWeek,
  ConfigurationRequiredError,
  type PlanningFiltersPort,
} from "./editable-settings.js";
import { planningReport } from "./planning-report.js";
import type { OrderReportPort } from "./order-ledger.js";

export type FreeTastingRow = ReportLine &
  Readonly<{
    recurringDeliveryAddress: string | null;
    freeTastingDeliveryDate: string;
    freeTastingDueDate: string | null;
  }>;

export async function deriveFreeTastings(
  orderLedger: OrderReportPort,
  filters: PlanningFiltersPort,
  monday?: string,
): Promise<readonly FreeTastingRow[]> {
  if (!orderLedger.hasOrders()) return [];
  const stored = await filters.load("free-tastings");
  if (stored === null) throw new ConfigurationRequiredError();
  const settings = settingsForWeek(stored, monday);
  const activeSku = settings.freeTastingSkus[0];
  if (activeSku === undefined) return [];
  return orderLedger
    .candidates({
      date: "tasting",
      skus: [activeSku],
      from: settings.planningDateFrom,
      through: settings.planningDateTo,
    })
    .flatMap((order) =>
      order.lines.flatMap((line) => {
        const deliveryDate = line.freeTastingDeliveryDate;
        if (
          line.sku !== activeSku ||
          deliveryDate === null ||
          deliveryDate < settings.planningDateFrom ||
          deliveryDate > settings.planningDateTo
        ) {
          return [];
        }
        return [
          {
            ...reportLine(order, line),
            recurringDeliveryAddress: line.recurringDeliveryAddress,

            freeTastingDeliveryDate: deliveryDate,
            freeTastingDueDate: line.freeTastingDueDate,
          } satisfies FreeTastingRow,
        ];
      }),
    )
    .sort(
      (left, right) =>
        left.freeTastingDeliveryDate.localeCompare(right.freeTastingDeliveryDate) ||
        left.sourceRow - right.sourceRow,
    );
}

export function isFreeTastingRow(value: unknown): value is FreeTastingRow {
  return (
    record(value) &&
    validReportLine(value) &&
    exact(value, [
      ...reportFields,
      "recurringDeliveryAddress",
      "freeTastingDeliveryDate",
      "freeTastingDueDate",
    ]) &&
    optionalText(value.recurringDeliveryAddress) &&
    typeof value.freeTastingDeliveryDate === "string" &&
    optionalText(value.freeTastingDueDate)
  );
}

export const FREE_TASTINGS_CONTRACT = planningReport(
  "/api/free-tastings",
  "Free Tastings",
  (value): value is readonly FreeTastingRow[] =>
    Array.isArray(value) && value.every(isFreeTastingRow),
);
