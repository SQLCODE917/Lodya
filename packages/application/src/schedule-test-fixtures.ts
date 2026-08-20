import {
  type Customer,
  type PlanTemplate,
  type PlanTemplateCandidate,
  type Recipe,
  type Subscription,
  type SubscriptionCandidate,
  validateCustomer,
  validatePlanTemplate,
  validateRecipe,
  validateSubscription,
} from "@lodya/domain";

export const RECIPE_ID = "11111111-1111-4111-8111-111111111111";
export const CUSTOMER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const TEMPLATE_ID = "44444444-4444-4444-8444-444444444444";
export const SUBSCRIPTION_ID = "66666666-6666-4666-8666-666666666666";

export const validRecipe = required(
  validateRecipe({
    id: RECIPE_ID,
    name: "Eggs",
    mealTypes: ["BREAKFAST"],
    customerConstraintTags: [],
    withinMealTags: [],
    betweenDayTags: [],
  }),
  "recipe",
) as Recipe;

export const validCustomer = required(
  validateCustomer({ id: CUSTOMER_ID, displayName: "Ada", constraints: [] }),
  "customer",
) as Customer;

export const validPlanTemplateCandidate: PlanTemplateCandidate = {
  id: TEMPLATE_ID,
  name: "Standard",
  templateDays: [
    {
      mealRequirements: [
        { mealType: "BREAKFAST", requiredRecipeCount: 1, fixedRecipeIds: [RECIPE_ID] },
        { mealType: "LUNCH", requiredRecipeCount: 0, fixedRecipeIds: [] },
        { mealType: "DINNER", requiredRecipeCount: 0, fixedRecipeIds: [] },
        { mealType: "SNACK", requiredRecipeCount: 0, fixedRecipeIds: [] },
        { mealType: "DRINK", requiredRecipeCount: 0, fixedRecipeIds: [] },
      ],
    },
  ],
};

export function createValidPlanTemplate(
  overrides: Partial<PlanTemplateCandidate> = {},
): PlanTemplate {
  return required(
    validatePlanTemplate({ ...validPlanTemplateCandidate, ...overrides }),
    "planTemplate",
  ) as PlanTemplate;
}

export const validSubscriptionCandidate: SubscriptionCandidate = {
  id: SUBSCRIPTION_ID,
  customerId: CUSTOMER_ID,
  planTemplateId: TEMPLATE_ID,
  startDate: "2026-03-01",
  endDate: "2026-03-03",
};

export function createValidSubscription(
  overrides: Partial<SubscriptionCandidate> = {},
): Subscription {
  return required(
    validateSubscription({ ...validSubscriptionCandidate, ...overrides }),
    "subscription",
  ) as Subscription;
}

function required(result: object, property: string): unknown {
  if (!("kind" in result) || result.kind !== "valid" || !(property in result)) {
    throw new Error(`invalid test fixture ${property}`);
  }
  return result[property as keyof typeof result];
}
