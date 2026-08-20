import type {
  KitchenDayPlanner,
  KitchenDayPlanningResult,
  PriorCustomerMenuReader,
} from "@lodya/application";
import type { CustomerId, CustomerMenu, PlanningScope, ServiceDate } from "@lodya/domain";

export class FakeKitchenDayPlanner implements KitchenDayPlanner {
  readonly planningScopes: PlanningScope[] = [];

  constructor(
    readonly plannerVersion: string,
    private readonly result: KitchenDayPlanningResult,
  ) {}

  plan(planningScope: PlanningScope): KitchenDayPlanningResult {
    this.planningScopes.push(planningScope);
    return this.result;
  }
}

export class FakePriorCustomerMenuReader implements PriorCustomerMenuReader {
  readonly calls: Readonly<{ customerId: CustomerId; serviceDate: ServiceDate }>[] = [];
  readonly records = new Map<string, CustomerMenu>();

  constructor(customerMenus: readonly CustomerMenu[] = []) {
    for (const customerMenu of customerMenus) this.set(customerMenu);
  }

  async findCustomerMenu(
    customerId: CustomerId,
    serviceDate: ServiceDate,
  ): Promise<CustomerMenu | null> {
    this.calls.push(Object.freeze({ customerId, serviceDate }));
    return this.records.get(key(customerId, serviceDate)) ?? null;
  }

  set(customerMenu: CustomerMenu): void {
    this.records.set(key(customerMenu.customerId, customerMenu.serviceDate), customerMenu);
  }
}

function key(customerId: CustomerId, serviceDate: ServiceDate): string {
  return `${customerId}:${serviceDate}`;
}
