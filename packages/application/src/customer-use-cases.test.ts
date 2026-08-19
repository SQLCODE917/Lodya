import {
  type Customer,
  type CustomerCandidate,
  type CustomerId,
  validateCustomer,
} from "@lodya/domain";
import { describe, expect, it, vi } from "vitest";

import type {
  CustomerInsertResult,
  CustomerReplaceResult,
  CustomerRepository,
} from "./customer-repository.js";
import { createCustomerUseCases } from "./customer-use-cases.js";

const FIRST = customer("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "Same Name");
const SECOND = customer("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "Same Name", ["NO_PORK"]);
const LAST = customer("cccccccc-cccc-4ccc-8ccc-cccccccccccc", "Zulu");

describe("Customer use cases", () => {
  it("sorts by UTF-16 display name and then identifier", async () => {
    const useCases = createCustomerUseCases(new FakeCustomerRepository([LAST, SECOND, FIRST]));
    const result = await useCases.listCustomers();
    expect(result).toEqual({ kind: "success", customers: [FIRST, SECOND, LAST] });
    expect(Object.isFrozen(result.customers)).toBe(true);
  });

  it("returns create success and conflict", async () => {
    const useCases = createCustomerUseCases(new FakeCustomerRepository());
    expect(await useCases.createCustomer(candidate(FIRST))).toEqual({
      kind: "success",
      customer: FIRST,
    });
    expect(await useCases.createCustomer(candidate(FIRST))).toEqual({
      kind: "conflict",
      id: FIRST.id,
    });
  });

  it("returns update success and not-found", async () => {
    const repository = new FakeCustomerRepository([FIRST]);
    const useCases = createCustomerUseCases(repository);
    const mutable = { displayName: "Updated", constraints: [{ constraintTag: "NO_PORK" }] };
    expect(await useCases.updateCustomer(FIRST.id, mutable)).toEqual({
      kind: "success",
      customer: { id: FIRST.id, ...mutable },
    });
    expect(await useCases.updateCustomer(SECOND.id, mutable)).toEqual({
      kind: "not_found",
      id: SECOND.id,
    });
  });

  it("validates before insert or replace", async () => {
    const repository: CustomerRepository = {
      list: vi.fn(async () => []),
      find: vi.fn(async () => null),
      insert: vi.fn(async (): Promise<CustomerInsertResult> => ({ kind: "inserted" })),
      replace: vi.fn(async (): Promise<CustomerReplaceResult> => ({ kind: "replaced" })),
    };
    const useCases = createCustomerUseCases(repository);
    const invalid = { id: "", displayName: "", constraints: [] };
    expect(await useCases.createCustomer(invalid)).toMatchObject({ kind: "validation" });
    expect(await useCases.updateCustomer("", { displayName: "", constraints: [] })).toMatchObject({
      kind: "validation",
    });
    expect(repository.insert).not.toHaveBeenCalled();
    expect(repository.replace).not.toHaveBeenCalled();
  });

  it("keeps infrastructure failures exceptional", async () => {
    const failure = new Error("store unavailable");
    const repository = new FakeCustomerRepository();
    repository.list = vi.fn().mockRejectedValue(failure);
    await expect(createCustomerUseCases(repository).listCustomers()).rejects.toBe(failure);
  });
});

function candidate(customer: Customer): CustomerCandidate {
  return {
    id: customer.id,
    displayName: customer.displayName,
    constraints: customer.constraints,
  };
}

function customer(id: string, displayName: string, tags: readonly string[] = []): Customer {
  const result = validateCustomer({
    id,
    displayName,
    constraints: tags.map((constraintTag) => ({ constraintTag })),
  });
  if (result.kind === "invalid") throw new Error("test Customer is invalid");
  return result.customer;
}

class FakeCustomerRepository implements CustomerRepository {
  readonly records = new Map<CustomerId, Customer>();

  constructor(customers: readonly Customer[] = []) {
    for (const item of customers) this.records.set(item.id, item);
  }

  async list(): Promise<readonly Customer[]> {
    return [...this.records.values()];
  }

  async find(id: CustomerId): Promise<Customer | null> {
    return this.records.get(id) ?? null;
  }

  async insert(value: Customer): Promise<CustomerInsertResult> {
    if (this.records.has(value.id)) return { kind: "conflict" };
    this.records.set(value.id, value);
    return { kind: "inserted" };
  }

  async replace(value: Customer): Promise<CustomerReplaceResult> {
    if (!this.records.has(value.id)) return { kind: "not_found" };
    this.records.set(value.id, value);
    return { kind: "replaced" };
  }
}
