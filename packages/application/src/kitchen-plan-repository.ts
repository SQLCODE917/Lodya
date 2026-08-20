import type {
  CustomerId,
  CustomerMenu,
  PlanRevision,
  PlanRevisionId,
  ServiceDate,
  StoredPlan,
} from "@lodya/domain";

export type KitchenPlanInsertResult =
  | Readonly<{ kind: "inserted" }>
  | Readonly<{ kind: "date_conflict" }>;

export type KitchenPlanReplaceResult =
  | Readonly<{ kind: "replaced" }>
  | Readonly<{ kind: "not_found" }>
  | Readonly<{ kind: "revision_conflict" }>;

export interface KitchenPlanRepository {
  findCurrent(serviceDate: ServiceDate): Promise<StoredPlan | null>;
  listRevisions(serviceDate: ServiceDate): Promise<readonly PlanRevision[]>;
  insertInitial(planRevision: PlanRevision): Promise<KitchenPlanInsertResult>;
  replaceCurrent(
    expectedRevisionId: PlanRevisionId,
    planRevision: PlanRevision,
  ): Promise<KitchenPlanReplaceResult>;
  findCustomerMenu(customerId: CustomerId, serviceDate: ServiceDate): Promise<CustomerMenu | null>;
}

export interface PlanRevisionIdFactory {
  createPlanRevisionId(): PlanRevisionId;
}
