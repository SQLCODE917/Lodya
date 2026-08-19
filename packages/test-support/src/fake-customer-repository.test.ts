import { type Customer, validateCustomer } from "@lodya/domain";
import { describe, expect, it } from "vitest";

import { FakeCustomerRepository } from "./fake-customer-repository.js";

const CUSTOMER = customer();

describe("FakeCustomerRepository", () => {
  it("satisfies list, find, insert, conflict, replace, and not-found outcomes", async () => {
    const repository = new FakeCustomerRepository();
    expect(await repository.list()).toEqual([]);
    expect(await repository.find(CUSTOMER.id)).toBeNull();
    expect(await repository.insert(CUSTOMER)).toEqual({ kind: "inserted" });
    expect(await repository.insert(CUSTOMER)).toEqual({ kind: "conflict" });
    expect(await repository.find(CUSTOMER.id)).toBe(CUSTOMER);

    const updated = { ...CUSTOMER, displayName: "Ada Updated" };
    expect(await repository.replace(updated)).toEqual({ kind: "replaced" });
    expect(await repository.list()).toEqual([updated]);
    const missing = { ...CUSTOMER, id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" } as Customer;
    expect(await repository.replace(missing)).toEqual({ kind: "not_found" });
  });
});

function customer(): Customer {
  const result = validateCustomer({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    displayName: "Ada",
    constraints: [],
  });
  if (result.kind === "invalid") throw new Error("test Customer is invalid");
  return result.customer;
}
