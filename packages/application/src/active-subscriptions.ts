import {
  type Customer,
  type CustomerId,
  type PlanTemplate,
  type PlanTemplateId,
  selectTemplateDay,
  type ServiceDateValidationResult,
  type Subscription,
  type SubscriptionValidationIssue,
  validateServiceDate,
} from "@lodya/domain";

import type { CustomerRepository } from "./customer-repository.js";
import type { PlanTemplateRepository } from "./plan-template-repository.js";
import type { SubscriptionRepository } from "./subscription-repository.js";

export type ActiveSubscriptionEntry = Readonly<{
  subscription: Subscription;
  customer: Customer;
  templateDayPosition: number;
  templateDay: PlanTemplate["templateDays"][number];
}>;

export type ActiveSubscriptionQueryResult =
  | Readonly<{ kind: "success"; entries: readonly ActiveSubscriptionEntry[] }>
  | Readonly<{ kind: "validation"; issues: readonly SubscriptionValidationIssue[] }>
  | Readonly<{ kind: "customer_not_found"; customerId: CustomerId }>
  | Readonly<{ kind: "plan_template_not_found"; planTemplateId: PlanTemplateId }>;

export type ActiveSubscriptionQuery = Readonly<{
  loadActiveSubscriptions(input: { serviceDate: string }): Promise<ActiveSubscriptionQueryResult>;
}>;

export function createActiveSubscriptionQuery(
  subscriptionRepository: SubscriptionRepository,
  customerRepository: CustomerRepository,
  planTemplateRepository: PlanTemplateRepository,
): ActiveSubscriptionQuery {
  return {
    async loadActiveSubscriptions({ serviceDate }) {
      const validation: ServiceDateValidationResult = validateServiceDate(serviceDate);
      if (validation.kind === "invalid") {
        return { kind: "validation", issues: validation.issues };
      }
      const subscriptions = [
        ...(await subscriptionRepository.findActive(validation.serviceDate)),
      ].sort((left, right) => compareText(left.id, right.id));
      const entries: ActiveSubscriptionEntry[] = [];
      for (const subscription of subscriptions) {
        const customer = await customerRepository.find(subscription.customerId);
        if (customer === null) {
          return { kind: "customer_not_found", customerId: subscription.customerId };
        }
        const planTemplate = await planTemplateRepository.find(subscription.planTemplateId);
        if (planTemplate === null) {
          return {
            kind: "plan_template_not_found",
            planTemplateId: subscription.planTemplateId,
          };
        }
        const selected = selectTemplateDay(
          planTemplate,
          subscription.startDate,
          validation.serviceDate,
        );
        entries.push(
          Object.freeze({
            subscription,
            customer,
            templateDayPosition: selected.position,
            templateDay: selected.templateDay,
          }),
        );
      }
      return Object.freeze({ kind: "success", entries: Object.freeze(entries) });
    },
  };
}

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
