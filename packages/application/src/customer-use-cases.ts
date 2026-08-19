import {
  type Customer,
  type CustomerCandidate,
  type CustomerId,
  type CustomerValidationIssue,
  validateCustomer,
} from "@lodya/domain";

import type { CustomerRepository } from "./customer-repository.js";

export type CustomerMutableCandidate = Omit<CustomerCandidate, "id">;

export type ListCustomersResult = Readonly<{
  kind: "success";
  customers: readonly Customer[];
}>;

export type CreateCustomerResult =
  | Readonly<{ kind: "success"; customer: Customer }>
  | Readonly<{ kind: "validation"; issues: readonly CustomerValidationIssue[] }>
  | Readonly<{ kind: "conflict"; id: CustomerId }>;

export type UpdateCustomerResult =
  | Readonly<{ kind: "success"; customer: Customer }>
  | Readonly<{ kind: "validation"; issues: readonly CustomerValidationIssue[] }>
  | Readonly<{ kind: "not_found"; id: CustomerId }>;

export type CustomerUseCases = Readonly<{
  listCustomers(): Promise<ListCustomersResult>;
  createCustomer(candidate: CustomerCandidate): Promise<CreateCustomerResult>;
  updateCustomer(id: string, candidate: CustomerMutableCandidate): Promise<UpdateCustomerResult>;
}>;

export function createCustomerUseCases(repository: CustomerRepository): CustomerUseCases {
  return {
    async listCustomers() {
      const customers = [...(await repository.list())].sort(compareCustomers);
      return { kind: "success", customers: Object.freeze(customers) };
    },

    async createCustomer(candidate) {
      const validation = validateCustomer(candidate);
      if (validation.kind === "invalid") {
        return { kind: "validation", issues: validation.issues };
      }
      const result = await repository.insert(validation.customer);
      return result.kind === "conflict"
        ? { kind: "conflict", id: validation.customer.id }
        : { kind: "success", customer: validation.customer };
    },

    async updateCustomer(id, candidate) {
      const validation = validateCustomer({ id, ...candidate });
      if (validation.kind === "invalid") {
        return { kind: "validation", issues: validation.issues };
      }
      const result = await repository.replace(validation.customer);
      return result.kind === "not_found"
        ? { kind: "not_found", id: validation.customer.id }
        : { kind: "success", customer: validation.customer };
    },
  };
}

function compareCustomers(left: Customer, right: Customer): number {
  const byName = compareText(left.displayName, right.displayName);
  return byName === 0 ? compareText(left.id, right.id) : byName;
}

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
