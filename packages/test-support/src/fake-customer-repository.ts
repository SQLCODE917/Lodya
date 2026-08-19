import type {
  CustomerInsertResult,
  CustomerReplaceResult,
  CustomerRepository,
} from "@lodya/application";
import type { Customer, CustomerId } from "@lodya/domain";

export class FakeCustomerRepository implements CustomerRepository {
  readonly records = new Map<CustomerId, Customer>();

  constructor(customers: readonly Customer[] = []) {
    for (const customer of customers) this.records.set(customer.id, customer);
  }

  async list(): Promise<readonly Customer[]> {
    return [...this.records.values()];
  }

  async find(id: CustomerId): Promise<Customer | null> {
    return this.records.get(id) ?? null;
  }

  async insert(customer: Customer): Promise<CustomerInsertResult> {
    if (this.records.has(customer.id)) return { kind: "conflict" };
    this.records.set(customer.id, customer);
    return { kind: "inserted" };
  }

  async replace(customer: Customer): Promise<CustomerReplaceResult> {
    if (!this.records.has(customer.id)) return { kind: "not_found" };
    this.records.set(customer.id, customer);
    return { kind: "replaced" };
  }
}
