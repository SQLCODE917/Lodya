import type { CustomerId, CustomerMenu, ServiceDate } from "@lodya/domain";

export interface PriorCustomerMenuReader {
  findCustomerMenu(customerId: CustomerId, serviceDate: ServiceDate): Promise<CustomerMenu | null>;
}
