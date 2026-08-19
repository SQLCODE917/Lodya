import { describe, expect, it } from "vitest";

import { isCustomerId, validateCustomer } from "./customer.js";

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("Customer", () => {
  it("accepts immutable Customers with zero or ordered Constraints", () => {
    const empty = validateCustomer({ id: ID, displayName: "Ada", constraints: [] });
    expect(empty).toMatchObject({ kind: "valid", customer: { constraints: [] } });

    const result = validateCustomer({
      id: ID,
      displayName: "Ada",
      constraints: [{ constraintTag: "NO_PORK" }, { constraintTag: "NO_LACTOSE" }],
    });
    expect(result).toEqual({
      kind: "valid",
      customer: {
        id: ID,
        displayName: "Ada",
        constraints: [{ constraintTag: "NO_PORK" }, { constraintTag: "NO_LACTOSE" }],
      },
    });
    if (result.kind === "valid") {
      expect(Object.isFrozen(result.customer)).toBe(true);
      expect(Object.isFrozen(result.customer.constraints)).toBe(true);
      expect(Object.isFrozen(result.customer.constraints[0])).toBe(true);
    }
  });

  it("recognizes only canonical lowercase UUID v4 identifiers", () => {
    expect(isCustomerId(ID)).toBe(true);
    expect(isCustomerId(ID.toUpperCase())).toBe(false);
    expect(isCustomerId("aaaaaaaa-aaaa-3aaa-8aaa-aaaaaaaaaaaa")).toBe(false);
    expect(isCustomerId("aaaaaaaa-aaaa-4aaa-7aaa-aaaaaaaaaaaa")).toBe(false);
  });

  it("returns identifier and display-name issues in field order", () => {
    expect(validateCustomer({ id: "", displayName: "", constraints: [] })).toEqual({
      kind: "invalid",
      issues: [
        { path: "/id", code: "required", message: "Enter a Customer identifier." },
        {
          path: "/display_name",
          code: "required",
          message: "Enter a Customer display name.",
        },
      ],
    });
    expect(validateCustomer({ id: "customer", displayName: " Ada ", constraints: [] })).toEqual({
      kind: "invalid",
      issues: [
        {
          path: "/id",
          code: "invalid_customer_id",
          message: "Customer identifiers must be canonical lowercase UUID v4 values.",
        },
        {
          path: "/display_name",
          code: "invalid_display_name",
          message: "Customer display names cannot start or end with whitespace.",
        },
      ],
    });
  });

  it("rejects empty, malformed, and duplicate Constraint Tags in order", () => {
    expect(
      validateCustomer({
        id: ID,
        displayName: "Ada",
        constraints: [
          { constraintTag: "NO_PORK" },
          { constraintTag: "NO_PORK" },
          { constraintTag: "" },
          { constraintTag: "lowercase" },
        ],
      }),
    ).toEqual({
      kind: "invalid",
      issues: [
        {
          path: "/constraints/1/constraint_tag",
          code: "duplicate",
          message: "Customer Constraint Tags must be unique.",
        },
        {
          path: "/constraints/2/constraint_tag",
          code: "required",
          message: "Enter a Customer Constraint Tag.",
        },
        {
          path: "/constraints/3/constraint_tag",
          code: "invalid_constraint_tag",
          message: "Constraint Tags must use uppercase letters, numbers, and underscores.",
        },
      ],
    });
  });
});
