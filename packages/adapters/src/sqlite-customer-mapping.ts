import { type Customer, type CustomerValidationIssue, validateCustomer } from "@lodya/domain";

export type SqliteCustomerRow = Readonly<{ id: unknown; displayName: unknown }>;
export type SqliteCustomerConstraintRow = Readonly<{
  customerId: unknown;
  position: unknown;
  constraintTag: unknown;
}>;

export type CustomerRows = Readonly<{
  customer: Readonly<{ id: string; displayName: string }>;
  constraints: readonly Readonly<{
    customerId: string;
    position: number;
    constraintTag: string;
  }>[];
}>;

type StoredCustomerIssue = Readonly<{ path: string; code: string; message: string }>;

export class CustomerMappingError extends Error {
  readonly code = "CUSTOMER_ROW_INVALID";

  constructor(
    readonly customerId: string,
    readonly issues: readonly StoredCustomerIssue[],
  ) {
    const first = issues[0];
    super(
      first === undefined
        ? `Stored Customer "${customerId}" is invalid.`
        : `Stored Customer "${customerId}" is invalid: ${first.code} at ${first.path}.`,
    );
    this.name = "CustomerMappingError";
  }
}

export function mapCustomerToRows(customer: Customer): CustomerRows {
  const validation = validateCustomer({
    id: customer.id,
    displayName: customer.displayName,
    constraints: customer.constraints,
  });
  if (validation.kind === "invalid") throw mappingError(customer.id, validation.issues);

  return {
    customer: { id: customer.id, displayName: customer.displayName },
    constraints: customer.constraints.map(({ constraintTag }, position) => ({
      customerId: customer.id,
      position,
      constraintTag,
    })),
  };
}

export function mapRowsToCustomer(
  customerRow: SqliteCustomerRow,
  constraintRows: readonly SqliteCustomerConstraintRow[],
): Customer {
  const customerId = typeof customerRow.id === "string" ? customerRow.id : "<unknown>";
  const issues: StoredCustomerIssue[] = [];
  if (typeof customerRow.id !== "string") issues.push(storedTypeIssue("/id", "text"));
  if (typeof customerRow.displayName !== "string") {
    issues.push(storedTypeIssue("/display_name", "text"));
  }

  const constraints = [...constraintRows]
    .sort((left, right) => (Number(left.position) < Number(right.position) ? -1 : 1))
    .flatMap((row, index) => {
      const path = `/constraints/${index}`;
      if (row.customerId !== customerId) {
        issues.push({
          path: `${path}/customer_id`,
          code: "invalid_stored_reference",
          message: "Stored Customer Constraint must reference its Customer.",
        });
      }
      if (row.position !== index) {
        issues.push({
          path: `${path}/position`,
          code: "invalid_stored_position",
          message: "Stored collection positions must be contiguous from zero.",
        });
      }
      if (typeof row.constraintTag !== "string") {
        issues.push(storedTypeIssue(`${path}/constraint_tag`, "text"));
        return [];
      }
      return [{ constraintTag: row.constraintTag }];
    });

  if (issues.length > 0) throw new CustomerMappingError(customerId, issues);
  const validation = validateCustomer({
    id: customerId,
    displayName: customerRow.displayName as string,
    constraints,
  });
  if (validation.kind === "invalid") throw mappingError(customerId, validation.issues);
  return validation.customer;
}

function storedTypeIssue(path: string, type: string): StoredCustomerIssue {
  return { path, code: "invalid_stored_type", message: `Stored value must be ${type}.` };
}

function mappingError(customerId: string, issues: readonly CustomerValidationIssue[]) {
  return new CustomerMappingError(customerId, issues);
}
