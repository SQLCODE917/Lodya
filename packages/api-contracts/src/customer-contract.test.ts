import { describe, expect, it } from "vitest";

import {
  parseCreateCustomerRequest,
  parseCustomerListResponse,
  parseCustomerMutationResponse,
  parseUpdateCustomerRequest,
  type CustomerJson,
} from "./customer-contract.js";

const CUSTOMER: CustomerJson = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  display_name: "Ada",
  constraints: [{ constraint_tag: "NO_PORK" }],
};

describe("Customer API contracts", () => {
  it("parses complete create and update values", () => {
    expect(parseCreateCustomerRequest(CUSTOMER)).toEqual({ kind: "valid", value: CUSTOMER });
    const { id: _id, ...update } = CUSTOMER;
    expect(parseUpdateCustomerRequest(update)).toEqual({ kind: "valid", value: update });
  });

  it("rejects missing and alphabetically ordered extra fields", () => {
    expect(parseCreateCustomerRequest({ constraints: [], password: "x", account: true })).toEqual({
      kind: "invalid",
      issues: [
        { path: "/id", code: "missing_field", message: 'Field "id" is required.' },
        {
          path: "/display_name",
          code: "missing_field",
          message: 'Field "display_name" is required.',
        },
        { path: "/account", code: "unknown_field", message: 'Field "account" is not allowed.' },
        {
          path: "/password",
          code: "unknown_field",
          message: 'Field "password" is not allowed.',
        },
      ],
    });
  });

  it("rejects invalid UUID and top-level field types", () => {
    expect(parseCreateCustomerRequest({ id: "bad", display_name: 1, constraints: {} })).toEqual({
      kind: "invalid",
      issues: [
        {
          path: "/id",
          code: "invalid_format",
          message: "Customer identifiers must be canonical lowercase UUID v4 values.",
        },
        {
          path: "/display_name",
          code: "invalid_type",
          message: "Value must be a string.",
        },
        {
          path: "/constraints",
          code: "invalid_type",
          message: "Value must be an array.",
        },
      ],
    });
  });

  it("rejects malformed and extra nested Constraint fields", () => {
    expect(
      parseCreateCustomerRequest({
        ...CUSTOMER,
        constraints: [null, {}, { constraint_tag: 1 }, { constraint_tag: "NO_PORK", note: "x" }],
      }),
    ).toEqual({
      kind: "invalid",
      issues: [
        {
          path: "/constraints/0",
          code: "invalid_type",
          message: "Value must be an object.",
        },
        {
          path: "/constraints/1/constraint_tag",
          code: "missing_field",
          message: 'Field "constraint_tag" is required.',
        },
        {
          path: "/constraints/2/constraint_tag",
          code: "invalid_type",
          message: "Value must be a string.",
        },
        {
          path: "/constraints/3/note",
          code: "unknown_field",
          message: 'Field "note" is not allowed.',
        },
      ],
    });
  });

  it("parses list and mutation responses and prefixes response issues", () => {
    expect(parseCustomerListResponse({ customers: [CUSTOMER] })).toEqual({
      kind: "valid",
      value: { customers: [CUSTOMER] },
    });
    expect(parseCustomerMutationResponse({ customer: CUSTOMER })).toEqual({
      kind: "valid",
      value: { customer: CUSTOMER },
    });
    expect(parseCustomerListResponse({ customers: [{ ...CUSTOMER, id: "bad" }] })).toEqual({
      kind: "invalid",
      issues: [
        {
          path: "/customers/0/id",
          code: "invalid_format",
          message: "Customer identifiers must be canonical lowercase UUID v4 values.",
        },
      ],
    });
    expect(parseCustomerMutationResponse({ customer: [] })).toMatchObject({ kind: "invalid" });
  });
});
