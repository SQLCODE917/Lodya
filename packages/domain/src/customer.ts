import { isConstraintTag } from "./constraint-tag.js";

declare const customerIdBrand: unique symbol;

export type CustomerId = string & { readonly [customerIdBrand]: "CustomerId" };

export type CustomerConstraint = Readonly<{
  constraintTag: string;
}>;

export type Customer = Readonly<{
  id: CustomerId;
  displayName: string;
  constraints: readonly CustomerConstraint[];
}>;

export type CustomerCandidate = Readonly<{
  id: string;
  displayName: string;
  constraints: readonly Readonly<{ constraintTag: string }>[];
}>;

export type CustomerValidationIssue = Readonly<{
  path: string;
  code:
    | "required"
    | "invalid_customer_id"
    | "invalid_display_name"
    | "invalid_constraint_tag"
    | "duplicate";
  message: string;
}>;

export type CustomerValidationResult =
  | Readonly<{ kind: "valid"; customer: Customer }>
  | Readonly<{ kind: "invalid"; issues: readonly CustomerValidationIssue[] }>;

const CUSTOMER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isCustomerId(value: string): value is CustomerId {
  return CUSTOMER_ID.test(value);
}

export function validateCustomer(candidate: CustomerCandidate): CustomerValidationResult {
  const issues: CustomerValidationIssue[] = [];
  validateIdentifier(candidate.id, issues);
  validateDisplayName(candidate.displayName, issues);
  validateConstraints(candidate.constraints, issues);

  if (issues.length > 0) return { kind: "invalid", issues: Object.freeze(issues) };

  return {
    kind: "valid",
    customer: Object.freeze({
      id: candidate.id as CustomerId,
      displayName: candidate.displayName,
      constraints: Object.freeze(
        candidate.constraints.map(({ constraintTag }) => Object.freeze({ constraintTag })),
      ),
    }),
  };
}

function validateIdentifier(id: string, issues: CustomerValidationIssue[]): void {
  if (id === "") {
    issues.push({ path: "/id", code: "required", message: "Enter a Customer identifier." });
  } else if (!isCustomerId(id)) {
    issues.push({
      path: "/id",
      code: "invalid_customer_id",
      message: "Customer identifiers must be canonical lowercase UUID v4 values.",
    });
  }
}

function validateDisplayName(displayName: string, issues: CustomerValidationIssue[]): void {
  if (displayName.trim() === "") {
    issues.push({
      path: "/display_name",
      code: "required",
      message: "Enter a Customer display name.",
    });
  } else if (displayName !== displayName.trim()) {
    issues.push({
      path: "/display_name",
      code: "invalid_display_name",
      message: "Customer display names cannot start or end with whitespace.",
    });
  }
}

function validateConstraints(
  constraints: CustomerCandidate["constraints"],
  issues: CustomerValidationIssue[],
): void {
  const seen = new Set<string>();
  for (const [index, { constraintTag }] of constraints.entries()) {
    const path = `/constraints/${index}/constraint_tag`;
    if (constraintTag === "") {
      issues.push({ path, code: "required", message: "Enter a Customer Constraint Tag." });
    } else if (!isConstraintTag(constraintTag)) {
      issues.push({
        path,
        code: "invalid_constraint_tag",
        message: "Constraint Tags must use uppercase letters, numbers, and underscores.",
      });
    } else if (seen.has(constraintTag)) {
      issues.push({
        path,
        code: "duplicate",
        message: "Customer Constraint Tags must be unique.",
      });
    }
    seen.add(constraintTag);
  }
}
