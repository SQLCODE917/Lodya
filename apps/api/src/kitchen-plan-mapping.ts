import type {
  KitchenDayPlanJson,
  PlanRevisionJson,
  ReplaceKitchenPlanRequestJson,
  StoredPlanJson,
} from "@lodya/api-contracts";
import type {
  KitchenDayPlan,
  KitchenDayPlanCandidate,
  PlanRevision,
  StoredPlan,
} from "@lodya/domain";

export function kitchenDayPlanJsonToCandidate(value: KitchenDayPlanJson): KitchenDayPlanCandidate {
  return {
    serviceDate: value.service_date,
    customerMenus: value.customer_menus.map((menu) => ({
      serviceDate: menu.service_date,
      subscriptionId: menu.subscription_id,
      customerId: menu.customer_id,
      plannedMeals: menu.planned_meals.map((meal) => ({
        mealType: meal.meal_type,
        recipeIds: meal.recipe_ids,
      })),
    })),
  };
}

export function replacementJsonToCandidate(value: ReplaceKitchenPlanRequestJson): Readonly<{
  currentRevisionId: string;
  reason: string;
  kitchenDayPlan: KitchenDayPlanCandidate;
}> {
  return {
    currentRevisionId: value.current_revision_id,
    reason: value.reason,
    kitchenDayPlan: kitchenDayPlanJsonToCandidate(value.kitchen_day_plan),
  };
}

export function kitchenDayPlanToJson(value: KitchenDayPlan): KitchenDayPlanJson {
  return {
    service_date: value.serviceDate,
    customer_menus: value.customerMenus.map((menu) => ({
      service_date: menu.serviceDate,
      subscription_id: menu.subscriptionId,
      customer_id: menu.customerId,
      planned_meals: menu.plannedMeals.map((meal) => ({
        meal_type: meal.mealType,
        recipe_ids: meal.recipeIds,
      })),
    })),
  };
}

export function planRevisionToJson(value: PlanRevision): PlanRevisionJson {
  return {
    id: value.id,
    service_date: value.serviceDate,
    revision_number: value.revisionNumber,
    reason: value.reason,
    source: value.source,
    planner_version: value.plannerVersion,
    daily_dish_count: value.dailyDishCount,
    optimal_daily_dish_count: value.optimalDailyDishCount,
    kitchen_day_plan: kitchenDayPlanToJson(value.kitchenDayPlan),
    dish_requirements: value.dishRequirements.map((requirement) => ({
      recipe_id: requirement.recipeId,
      quantity: requirement.quantity,
    })),
  };
}

export function storedPlanToJson(value: StoredPlan): StoredPlanJson {
  return {
    service_date: value.serviceDate,
    current_revision_id: value.currentRevisionId,
    current_revision: planRevisionToJson(value.currentRevision),
  };
}
