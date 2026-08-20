import type {
  KitchenPlanInsertResult,
  KitchenPlanReplaceResult,
  KitchenPlanRepository,
  PlanRevisionIdFactory,
} from "@lodya/application";
import type {
  CustomerId,
  CustomerMenu,
  PlanRevision,
  PlanRevisionId,
  ServiceDate,
  StoredPlan,
} from "@lodya/domain";

export class FakeKitchenPlanRepository implements KitchenPlanRepository {
  readonly current = new Map<ServiceDate, StoredPlan>();
  readonly revisions = new Map<ServiceDate, PlanRevision[]>();
  readonly calls: string[] = [];
  nextInsertResult: KitchenPlanInsertResult | null = null;
  nextReplaceResult: KitchenPlanReplaceResult | null = null;

  constructor(storedPlans: readonly StoredPlan[] = []) {
    for (const storedPlan of storedPlans) {
      this.current.set(storedPlan.serviceDate, storedPlan);
      this.revisions.set(storedPlan.serviceDate, [storedPlan.currentRevision]);
    }
  }

  async findCurrent(serviceDate: ServiceDate): Promise<StoredPlan | null> {
    this.calls.push(`findCurrent:${serviceDate}`);
    return this.current.get(serviceDate) ?? null;
  }

  async listRevisions(serviceDate: ServiceDate): Promise<readonly PlanRevision[]> {
    this.calls.push(`listRevisions:${serviceDate}`);
    return this.revisions.get(serviceDate) ?? [];
  }

  async insertInitial(planRevision: PlanRevision): Promise<KitchenPlanInsertResult> {
    this.calls.push(`insertInitial:${planRevision.id}`);
    if (this.nextInsertResult !== null) return this.nextInsertResult;
    if (this.current.has(planRevision.serviceDate)) return { kind: "date_conflict" };
    this.store(planRevision);
    return { kind: "inserted" };
  }

  async replaceCurrent(
    expectedRevisionId: PlanRevisionId,
    planRevision: PlanRevision,
  ): Promise<KitchenPlanReplaceResult> {
    this.calls.push(`replaceCurrent:${expectedRevisionId}:${planRevision.id}`);
    if (this.nextReplaceResult !== null) return this.nextReplaceResult;
    const existing = this.current.get(planRevision.serviceDate);
    if (existing === undefined) return { kind: "not_found" };
    if (existing.currentRevisionId !== expectedRevisionId) return { kind: "revision_conflict" };
    this.store(planRevision);
    return { kind: "replaced" };
  }

  async findCustomerMenu(
    customerId: CustomerId,
    serviceDate: ServiceDate,
  ): Promise<CustomerMenu | null> {
    this.calls.push(`findCustomerMenu:${customerId}:${serviceDate}`);
    return (
      this.current
        .get(serviceDate)
        ?.currentRevision.kitchenDayPlan.customerMenus.find(
          (menu) => menu.customerId === customerId,
        ) ?? null
    );
  }

  private store(planRevision: PlanRevision): void {
    const storedPlan = Object.freeze({
      serviceDate: planRevision.serviceDate,
      currentRevisionId: planRevision.id,
      currentRevision: planRevision,
    });
    this.current.set(planRevision.serviceDate, storedPlan);
    const revisions = this.revisions.get(planRevision.serviceDate) ?? [];
    this.revisions.set(planRevision.serviceDate, [...revisions, planRevision]);
  }
}

export class FakePlanRevisionIdFactory implements PlanRevisionIdFactory {
  readonly calls: number[] = [];

  constructor(private readonly identifiers: readonly PlanRevisionId[]) {}

  createPlanRevisionId(): PlanRevisionId {
    const index = this.calls.length;
    this.calls.push(index);
    const identifier = this.identifiers[index];
    if (identifier === undefined) throw new Error("No fake Plan Revision identifier remains.");
    return identifier;
  }
}
