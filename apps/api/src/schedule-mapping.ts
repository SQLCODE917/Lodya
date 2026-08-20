import type {
  PlanTemplateJson,
  PlanTemplateUpdateJson,
  SubscriptionJson,
  SubscriptionUpdateJson,
} from "@lodya/api-contracts";
import type {
  PlanTemplate,
  PlanTemplateCandidate,
  Subscription,
  SubscriptionCandidate,
} from "@lodya/domain";

export function planTemplateJsonToCandidate(planTemplate: PlanTemplateJson): PlanTemplateCandidate {
  return {
    id: planTemplate.id,
    name: planTemplate.name,
    templateDays: planTemplate.template_days.map((day) => ({
      mealRequirements: day.meal_requirements.map((requirement) => ({
        mealType: requirement.meal_type,
        requiredRecipeCount: requirement.required_recipe_count,
        fixedRecipeIds: requirement.fixed_recipe_ids,
      })),
    })),
  };
}

export function planTemplateUpdateJsonToCandidate(
  planTemplate: PlanTemplateUpdateJson,
): Omit<PlanTemplateCandidate, "id"> {
  return {
    name: planTemplate.name,
    templateDays: planTemplate.template_days.map((day) => ({
      mealRequirements: day.meal_requirements.map((requirement) => ({
        mealType: requirement.meal_type,
        requiredRecipeCount: requirement.required_recipe_count,
        fixedRecipeIds: requirement.fixed_recipe_ids,
      })),
    })),
  };
}

export function planTemplateToJson(planTemplate: PlanTemplate): PlanTemplateJson {
  return {
    id: planTemplate.id,
    name: planTemplate.name,
    template_days: planTemplate.templateDays.map((day) => ({
      meal_requirements: day.mealRequirements.map((requirement) => ({
        meal_type: requirement.mealType,
        required_recipe_count: requirement.requiredRecipeCount,
        fixed_recipe_ids: requirement.fixedRecipeIds,
      })),
    })),
  };
}

export function subscriptionJsonToCandidate(subscription: SubscriptionJson): SubscriptionCandidate {
  return {
    id: subscription.id,
    customerId: subscription.customer_id,
    planTemplateId: subscription.plan_template_id,
    startDate: subscription.start_date,
    endDate: subscription.end_date,
  };
}

export function subscriptionUpdateJsonToCandidate(
  subscription: SubscriptionUpdateJson,
): Omit<SubscriptionCandidate, "id"> {
  return {
    customerId: subscription.customer_id,
    planTemplateId: subscription.plan_template_id,
    startDate: subscription.start_date,
    endDate: subscription.end_date,
  };
}

export function subscriptionToJson(subscription: Subscription): SubscriptionJson {
  return {
    id: subscription.id,
    customer_id: subscription.customerId,
    plan_template_id: subscription.planTemplateId,
    start_date: subscription.startDate,
    end_date: subscription.endDate,
  };
}
