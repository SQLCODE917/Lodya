export const PLANNING_DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "nextMonday",
] as const;
export type PlanningDay = (typeof PLANNING_DAYS)[number];
export type CustomerDays = Readonly<Record<PlanningDay, number | null>>;
export type Customer = Readonly<{
  customerId: string;
  displayName: string;
  firstSourceRow: number;
  days: CustomerDays;
}>;
export type CustomerDaysSourceRow = Readonly<{
  sourceRow: number;
  displayName: string;
  days: CustomerDays;
}>;
export type CustomerDiagnostic = Readonly<{
  code: "CUSTOMER_INVALID";
  field: "displayName" | "firstSourceRow" | PlanningDay;
  message: string;
}>;

export class CustomerSeedValidationError extends Error {
  readonly code = "CUSTOMER_SEED_INVALID";
  constructor(readonly diagnostics: readonly CustomerDiagnostic[]) {
    super("The CustomerDays sheet contains invalid rows.");
    this.name = "CustomerSeedValidationError";
  }
}

export interface CustomerDaysPort {
  list(): Promise<readonly Customer[]> | readonly Customer[];
  find(customerId: string): Promise<Customer | null> | Customer | null;
}

export function validateCustomer(customer: Customer): readonly CustomerDiagnostic[] {
  const diagnostics: CustomerDiagnostic[] = [];
  if (!Number.isInteger(customer.firstSourceRow) || customer.firstSourceRow < 2)
    diagnostics.push({
      code: "CUSTOMER_INVALID",
      field: "firstSourceRow",
      message: "A Customer Source Row must be an integer at or after row 2.",
    });
  if (customer.displayName.trim().length === 0)
    diagnostics.push({
      code: "CUSTOMER_INVALID",
      field: "displayName",
      message: "A Customer display name must be nonempty.",
    });
  for (const day of PLANNING_DAYS) {
    const value = customer.days[day];
    if (value !== null && (!Number.isInteger(value) || value <= 0))
      diagnostics.push({
        code: "CUSTOMER_INVALID",
        field: day,
        message: `${day} must be a positive integer or empty.`,
      });
  }
  return diagnostics;
}

export function buildCustomerSeed(rows: readonly CustomerDaysSourceRow[]): readonly Customer[] {
  const customers = rows.map((row) => ({
    customerId: `customer:${row.sourceRow}`,
    displayName: row.displayName,
    firstSourceRow: row.sourceRow,
    days: row.days,
  }));
  const diagnostics = customers.flatMap(validateCustomer);
  if (new Set(rows.map(({ sourceRow }) => sourceRow)).size !== rows.length)
    diagnostics.push({
      code: "CUSTOMER_INVALID",
      field: "firstSourceRow",
      message: "Customer Source Rows must be unique.",
    });
  if (diagnostics.length > 0) throw new CustomerSeedValidationError(diagnostics);
  return customers.sort((a, b) => a.firstSourceRow - b.firstSourceRow);
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function exact(value: Record<string, unknown>, keys: readonly string[]) {
  const a = Object.keys(value).sort();
  const b = [...keys].sort();
  return a.length === b.length && a.every((key, index) => key === b[index]);
}
function isDays(value: unknown): value is CustomerDays {
  return (
    record(value) &&
    exact(value, PLANNING_DAYS) &&
    PLANNING_DAYS.every(
      (day) => value[day] === null || (Number.isInteger(value[day]) && Number(value[day]) > 0),
    )
  );
}
export function isCustomer(value: unknown): value is Customer {
  return (
    record(value) &&
    exact(value, ["customerId", "displayName", "firstSourceRow", "days"]) &&
    typeof value.customerId === "string" &&
    value.customerId.length > 0 &&
    typeof value.displayName === "string" &&
    value.displayName.trim().length > 0 &&
    Number.isInteger(value.firstSourceRow) &&
    Number(value.firstSourceRow) >= 2 &&
    isDays(value.days)
  );
}
