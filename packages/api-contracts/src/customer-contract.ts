import type { ApiIssueJson, ContractParseResult } from "./recipe-contract.js";

export type CustomerConstraintJson = Readonly<{ constraint_tag: string }>;

export type CustomerJson = Readonly<{
  id: string;
  display_name: string;
  constraints: readonly CustomerConstraintJson[];
}>;

export type CustomerUpdateJson = Omit<CustomerJson, "id">;
export type CustomerListResponseJson = Readonly<{ customers: readonly CustomerJson[] }>;
export type CustomerMutationResponseJson = Readonly<{ customer: CustomerJson }>;

const CUSTOMER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CUSTOMER_FIELDS = ["id", "display_name", "constraints"] as const;
const UPDATE_FIELDS = ["display_name", "constraints"] as const;

export function parseCreateCustomerRequest(value: unknown): ContractParseResult<CustomerJson> {
  const parsed = parseCustomer(value, true);
  return parsed.kind === "invalid" ? parsed : valid(parsed.value as CustomerJson);
}

export function parseUpdateCustomerRequest(
  value: unknown,
): ContractParseResult<CustomerUpdateJson> {
  const parsed = parseCustomer(value, false);
  return parsed.kind === "invalid" ? parsed : valid(parsed.value as CustomerUpdateJson);
}

export function parseCustomerListResponse(
  value: unknown,
): ContractParseResult<CustomerListResponseJson> {
  const outer = parseRecord(value, ["customers"]);
  if (outer.kind === "invalid") return outer;
  if (!Array.isArray(outer.value.customers)) {
    return invalid([typeIssue("/customers", "an array")]);
  }
  const customers: CustomerJson[] = [];
  const issues: ApiIssueJson[] = [];
  for (const [index, item] of outer.value.customers.entries()) {
    const parsed = parseCustomer(item, true);
    if (parsed.kind === "valid") customers.push(parsed.value as CustomerJson);
    else issues.push(...prefixIssues(`/customers/${index}`, parsed.issues));
  }
  return issues.length > 0 ? invalid(issues) : valid({ customers });
}

export function parseCustomerMutationResponse(
  value: unknown,
): ContractParseResult<CustomerMutationResponseJson> {
  const outer = parseRecord(value, ["customer"]);
  if (outer.kind === "invalid") return outer;
  const customer = parseCustomer(outer.value.customer, true);
  return customer.kind === "invalid"
    ? invalid(prefixIssues("/customer", customer.issues))
    : valid({ customer: customer.value as CustomerJson });
}

function parseCustomer(
  value: unknown,
  withIdentifier: boolean,
): ContractParseResult<CustomerJson | CustomerUpdateJson> {
  const record = parseRecord(value, withIdentifier ? CUSTOMER_FIELDS : UPDATE_FIELDS);
  if (record.kind === "invalid") return record;

  const issues: ApiIssueJson[] = [];
  if (withIdentifier) {
    if (typeof record.value.id !== "string") issues.push(typeIssue("/id", "a string"));
    else if (!CUSTOMER_ID.test(record.value.id)) {
      issues.push({
        path: "/id",
        code: "invalid_format",
        message: "Customer identifiers must be canonical lowercase UUID v4 values.",
      });
    }
  }
  if (typeof record.value.display_name !== "string") {
    issues.push(typeIssue("/display_name", "a string"));
  }
  const constraints = parseConstraints(record.value.constraints);
  if (constraints.kind === "invalid") issues.push(...constraints.issues);

  return issues.length > 0 ? invalid(issues) : valid(value as CustomerJson | CustomerUpdateJson);
}

function parseConstraints(value: unknown): ContractParseResult<readonly CustomerConstraintJson[]> {
  if (!Array.isArray(value)) return invalid([typeIssue("/constraints", "an array")]);
  const constraints: CustomerConstraintJson[] = [];
  const issues: ApiIssueJson[] = [];
  for (const [index, item] of value.entries()) {
    const path = `/constraints/${index}`;
    const parsed = parseRecord(item, ["constraint_tag"], path);
    if (parsed.kind === "invalid") {
      issues.push(...parsed.issues);
    } else if (typeof parsed.value.constraint_tag !== "string") {
      issues.push(typeIssue(`${path}/constraint_tag`, "a string"));
    } else {
      constraints.push({ constraint_tag: parsed.value.constraint_tag });
    }
  }
  return issues.length > 0 ? invalid(issues) : valid(constraints);
}

function parseRecord<const K extends string>(
  value: unknown,
  fields: readonly K[],
  path = "",
): ContractParseResult<Record<K, unknown>> {
  if (!isRecord(value)) return invalid([typeIssue(path, "an object")]);
  const issues: ApiIssueJson[] = [];
  const fieldSet: ReadonlySet<string> = new Set(fields);
  for (const field of fields) {
    if (!Object.hasOwn(value, field)) {
      issues.push({
        path: `${path}/${field}`,
        code: "missing_field",
        message: `Field "${field}" is required.`,
      });
    }
  }
  for (const field of Object.keys(value).sort()) {
    if (!fieldSet.has(field)) {
      issues.push({
        path: `${path}/${field}`,
        code: "unknown_field",
        message: `Field "${field}" is not allowed.`,
      });
    }
  }
  return issues.length > 0 ? invalid(issues) : valid(value as Record<K, unknown>);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function typeIssue(path: string, expected: string): ApiIssueJson {
  return { path, code: "invalid_type", message: `Value must be ${expected}.` };
}

function prefixIssues(prefix: string, issues: readonly ApiIssueJson[]): ApiIssueJson[] {
  return issues.map((issue) => ({ ...issue, path: `${prefix}${issue.path}` }));
}

function valid<T>(value: T): ContractParseResult<T> {
  return { kind: "valid", value };
}

function invalid<T = never>(issues: readonly ApiIssueJson[]): ContractParseResult<T> {
  return { kind: "invalid", issues };
}
