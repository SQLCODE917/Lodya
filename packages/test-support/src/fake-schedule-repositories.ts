import type {
  PlanTemplateInsertResult,
  PlanTemplateReplaceResult,
  PlanTemplateRepository,
  SubscriptionInsertResult,
  SubscriptionReplaceResult,
  SubscriptionRepository,
} from "@lodya/application";
import {
  type PlanTemplate,
  type PlanTemplateId,
  type ServiceDate,
  type Subscription,
  type SubscriptionId,
  isSubscriptionActive,
  subscriptionRangesOverlap,
} from "@lodya/domain";

export class FakePlanTemplateRepository implements PlanTemplateRepository {
  readonly records = new Map<PlanTemplateId, PlanTemplate>();

  constructor(planTemplates: readonly PlanTemplate[] = []) {
    for (const planTemplate of planTemplates) this.records.set(planTemplate.id, planTemplate);
  }

  async list(): Promise<readonly PlanTemplate[]> {
    return [...this.records.values()];
  }

  async find(id: PlanTemplateId): Promise<PlanTemplate | null> {
    return this.records.get(id) ?? null;
  }

  async insert(planTemplate: PlanTemplate): Promise<PlanTemplateInsertResult> {
    if (this.records.has(planTemplate.id)) return { kind: "conflict" };
    this.records.set(planTemplate.id, planTemplate);
    return { kind: "inserted" };
  }

  async replace(planTemplate: PlanTemplate): Promise<PlanTemplateReplaceResult> {
    if (!this.records.has(planTemplate.id)) return { kind: "not_found" };
    this.records.set(planTemplate.id, planTemplate);
    return { kind: "replaced" };
  }
}

export class FakeSubscriptionRepository implements SubscriptionRepository {
  readonly records = new Map<SubscriptionId, Subscription>();

  constructor(subscriptions: readonly Subscription[] = []) {
    for (const subscription of subscriptions) this.records.set(subscription.id, subscription);
  }

  async list(): Promise<readonly Subscription[]> {
    return [...this.records.values()];
  }

  async find(id: SubscriptionId): Promise<Subscription | null> {
    return this.records.get(id) ?? null;
  }

  async findActive(serviceDate: ServiceDate): Promise<readonly Subscription[]> {
    return [...this.records.values()].filter((subscription) =>
      isSubscriptionActive(subscription, serviceDate),
    );
  }

  async findOverlapping(candidate: Subscription): Promise<Subscription | null> {
    return (
      [...this.records.values()].find(
        (subscription) =>
          subscription.id !== candidate.id &&
          subscription.customerId === candidate.customerId &&
          subscriptionRangesOverlap(subscription, candidate),
      ) ?? null
    );
  }

  async insert(subscription: Subscription): Promise<SubscriptionInsertResult> {
    if (this.records.has(subscription.id)) return { kind: "id_conflict" };
    if ((await this.findOverlapping(subscription)) !== null) return { kind: "overlap" };
    this.records.set(subscription.id, subscription);
    return { kind: "inserted" };
  }

  async replace(subscription: Subscription): Promise<SubscriptionReplaceResult> {
    if (!this.records.has(subscription.id)) return { kind: "not_found" };
    if ((await this.findOverlapping(subscription)) !== null) return { kind: "overlap" };
    this.records.set(subscription.id, subscription);
    return { kind: "replaced" };
  }
}
