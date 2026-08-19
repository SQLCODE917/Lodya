import type { Customer, CustomerId } from "@lodya/domain";

export type CustomerInsertResult = Readonly<{ kind: "inserted" }> | Readonly<{ kind: "conflict" }>;

export type CustomerReplaceResult =
  | Readonly<{ kind: "replaced" }>
  | Readonly<{ kind: "not_found" }>;

export interface CustomerRepository {
  list(): Promise<readonly Customer[]>;
  find(id: CustomerId): Promise<Customer | null>;
  insert(customer: Customer): Promise<CustomerInsertResult>;
  replace(customer: Customer): Promise<CustomerReplaceResult>;
}
