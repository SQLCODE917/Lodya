import type { CustomerJson, CustomerUpdateJson } from "@lodya/api-contracts";
import type { Customer, CustomerCandidate } from "@lodya/domain";

export function customerJsonToCandidate(customer: CustomerJson): CustomerCandidate {
  return {
    id: customer.id,
    displayName: customer.display_name,
    constraints: customer.constraints.map(({ constraint_tag }) => ({
      constraintTag: constraint_tag,
    })),
  };
}

export function customerUpdateJsonToCandidate(
  customer: CustomerUpdateJson,
): Omit<CustomerCandidate, "id"> {
  return {
    displayName: customer.display_name,
    constraints: customer.constraints.map(({ constraint_tag }) => ({
      constraintTag: constraint_tag,
    })),
  };
}

export function customerToJson(customer: Customer): CustomerJson {
  return {
    id: customer.id,
    display_name: customer.displayName,
    constraints: customer.constraints.map(({ constraintTag }) => ({
      constraint_tag: constraintTag,
    })),
  };
}
