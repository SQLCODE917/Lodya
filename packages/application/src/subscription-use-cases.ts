import {
  type CustomerId,
  type PlanTemplateId,
  type Subscription,
  type SubscriptionCandidate,
  type SubscriptionId,
  type SubscriptionValidationIssue,
  validateSubscription,
} from "@lodya/domain";

import type { CustomerRepository } from "./customer-repository.js";
import type { PlanTemplateRepository } from "./plan-template-repository.js";
import type { SubscriptionRepository } from "./subscription-repository.js";

export type SubscriptionMutableCandidate = Omit<SubscriptionCandidate, "id">;

export type ListSubscriptionsResult = Readonly<{
  kind: "success";
  subscriptions: readonly Subscription[];
}>;

export type CreateSubscriptionResult =
  | Readonly<{ kind: "success"; subscription: Subscription }>
  | Readonly<{ kind: "validation"; issues: readonly SubscriptionValidationIssue[] }>
  | Readonly<{ kind: "id_conflict"; id: SubscriptionId }>
  | Readonly<{ kind: "overlap"; customerId: CustomerId }>
  | Readonly<{ kind: "customer_not_found"; customerId: CustomerId }>
  | Readonly<{ kind: "plan_template_not_found"; planTemplateId: PlanTemplateId }>;

export type UpdateSubscriptionResult =
  | Readonly<{ kind: "success"; subscription: Subscription }>
  | Readonly<{ kind: "validation"; issues: readonly SubscriptionValidationIssue[] }>
  | Readonly<{ kind: "not_found"; id: SubscriptionId }>
  | Readonly<{ kind: "overlap"; customerId: CustomerId }>
  | Readonly<{ kind: "customer_not_found"; customerId: CustomerId }>
  | Readonly<{ kind: "plan_template_not_found"; planTemplateId: PlanTemplateId }>;

export type SubscriptionUseCases = Readonly<{
  listSubscriptions(): Promise<ListSubscriptionsResult>;
  createSubscription(candidate: SubscriptionCandidate): Promise<CreateSubscriptionResult>;
  updateSubscription(
    id: string,
    candidate: SubscriptionMutableCandidate,
  ): Promise<UpdateSubscriptionResult>;
}>;

export function createSubscriptionUseCases(
  repository: SubscriptionRepository,
  customerRepository: CustomerRepository,
  planTemplateRepository: PlanTemplateRepository,
): SubscriptionUseCases {
  async function resolveReferences(
    subscription: Subscription,
  ): Promise<
    | Readonly<{ kind: "success" }>
    | Readonly<{ kind: "customer_not_found"; customerId: CustomerId }>
    | Readonly<{ kind: "plan_template_not_found"; planTemplateId: PlanTemplateId }>
  > {
    if ((await customerRepository.find(subscription.customerId)) === null) {
      return { kind: "customer_not_found", customerId: subscription.customerId };
    }
    if ((await planTemplateRepository.find(subscription.planTemplateId)) === null) {
      return {
        kind: "plan_template_not_found",
        planTemplateId: subscription.planTemplateId,
      };
    }
    return { kind: "success" };
  }

  async function checkOverlap(
    subscription: Subscription,
  ): Promise<
    Readonly<{ kind: "success" }> | Readonly<{ kind: "overlap"; customerId: CustomerId }>
  > {
    return (await repository.findOverlapping(subscription)) === null
      ? { kind: "success" }
      : { kind: "overlap", customerId: subscription.customerId };
  }

  return {
    async listSubscriptions() {
      const subscriptions = [...(await repository.list())].sort((left, right) =>
        compareText(left.id, right.id),
      );
      return Object.freeze({ kind: "success", subscriptions: Object.freeze(subscriptions) });
    },

    async createSubscription(candidate) {
      const validation = validateSubscription(candidate);
      if (validation.kind === "invalid") {
        return { kind: "validation", issues: validation.issues };
      }
      const subscription = validation.subscription;
      if ((await repository.find(subscription.id)) !== null) {
        return { kind: "id_conflict", id: subscription.id };
      }
      const references = await resolveReferences(subscription);
      if (references.kind !== "success") return references;
      const overlap = await checkOverlap(subscription);
      if (overlap.kind === "overlap") return overlap;
      const result = await repository.insert(subscription);
      if (result.kind === "id_conflict") return { kind: "id_conflict", id: subscription.id };
      if (result.kind === "overlap")
        return { kind: "overlap", customerId: subscription.customerId };
      return { kind: "success", subscription };
    },

    async updateSubscription(id, candidate) {
      const validation = validateSubscription({ id, ...candidate });
      if (validation.kind === "invalid") {
        return { kind: "validation", issues: validation.issues };
      }
      const subscription = validation.subscription;
      if ((await repository.find(subscription.id)) === null) {
        return { kind: "not_found", id: subscription.id };
      }
      const references = await resolveReferences(subscription);
      if (references.kind !== "success") return references;
      const overlap = await checkOverlap(subscription);
      if (overlap.kind === "overlap") return overlap;
      const result = await repository.replace(subscription);
      if (result.kind === "not_found") return { kind: "not_found", id: subscription.id };
      if (result.kind === "overlap")
        return { kind: "overlap", customerId: subscription.customerId };
      return { kind: "success", subscription };
    },
  };
}

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
