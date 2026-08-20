import {
  EXACT_PLANNER_VERSION,
  type CustomerMenuCandidate,
  type KitchenDayPlan,
  type PlanningScope,
  type Recipe,
  type RecipeId,
  countDailyDishes,
  validateKitchenDayPlan,
} from "@lodya/domain";

import type { KitchenDayPlanner, KitchenDayPlanningResult } from "./kitchen-day-planner.js";

type MutableMenu = {
  meals: RecipeId[][];
  assignedRecipeIds: Set<RecipeId>;
  withinMealTags: Set<string>[];
};

type OptionalSlot = Readonly<{
  entryIndex: number;
  mealIndex: number;
  staticallyEligibleRecipes: readonly Recipe[];
}>;

export function createExactKitchenDayPlanner(): KitchenDayPlanner {
  return Object.freeze({
    plannerVersion: EXACT_PLANNER_VERSION,
    plan: planExactly,
  });
}

function planExactly(planningScope: PlanningScope): KitchenDayPlanningResult {
  const recipesById = new Map(planningScope.recipes.map((recipe) => [recipe.id, recipe]));
  const menus: MutableMenu[] = planningScope.entries.map((entry) => ({
    meals: entry.templateDay.mealRequirements.map(() => []),
    assignedRecipeIds: new Set(),
    withinMealTags: entry.templateDay.mealRequirements.map(() => new Set()),
  }));
  const recipeUsage = new Map<RecipeId, number>();

  if (!assignFixedRecipes(planningScope, menus, recipesById, recipeUsage)) {
    return failure("infeasible", 0);
  }
  const slots = createOptionalSlots(planningScope, menus);
  let exploredNodes = 0;
  let budgetExceeded = false;
  let bestPlan: KitchenDayPlan | null = null;
  let bestDishCount = Number.POSITIVE_INFINITY;
  let bestSequence: readonly string[] | null = null;

  function search(slotIndex: number): void {
    if (budgetExceeded) return;
    if (slotIndex === slots.length) {
      const validation = validateKitchenDayPlan(toCandidate(planningScope, menus), planningScope);
      if (validation.kind === "invalid") return;
      const dailyDishCount = countDailyDishes(validation.kitchenDayPlan);
      const sequence = flattenRecipeSequence(validation.kitchenDayPlan);
      if (
        dailyDishCount < bestDishCount ||
        (dailyDishCount === bestDishCount &&
          (bestSequence === null || compareSequences(sequence, bestSequence) < 0))
      ) {
        bestPlan = validation.kitchenDayPlan;
        bestDishCount = dailyDishCount;
        bestSequence = sequence;
      }
      return;
    }

    const slot = slots[slotIndex] as OptionalSlot;
    const orderedCandidates = [...slot.staticallyEligibleRecipes].sort((left, right) => {
      const leftSelected = recipeUsage.has(left.id);
      const rightSelected = recipeUsage.has(right.id);
      if (leftSelected !== rightSelected) return leftSelected ? -1 : 1;
      return compareText(left.id, right.id);
    });
    for (const recipe of orderedCandidates) {
      if (exploredNodes === planningScope.searchBudget.maximumExploredNodes) {
        budgetExceeded = true;
        return;
      }
      exploredNodes += 1;
      const menu = menus[slot.entryIndex] as MutableMenu;
      if (!canAssignOptional(menu, slot.mealIndex, recipe)) continue;
      assignRecipe(menu, slot.mealIndex, recipe, recipeUsage);
      if (recipeUsage.size <= bestDishCount) search(slotIndex + 1);
      unassignRecipe(menu, slot.mealIndex, recipe, recipeUsage);
      if (budgetExceeded) return;
    }
  }

  search(0);
  if (budgetExceeded) return failure("search_budget_exceeded", exploredNodes);
  if (bestPlan === null) return failure("infeasible", exploredNodes);
  return Object.freeze({
    kind: "success",
    kitchenDayPlan: bestPlan,
    dailyDishCount: bestDishCount,
    exploredNodes,
    plannerVersion: EXACT_PLANNER_VERSION,
  });
}

function assignFixedRecipes(
  planningScope: PlanningScope,
  menus: MutableMenu[],
  recipesById: ReadonlyMap<RecipeId, Recipe>,
  recipeUsage: Map<RecipeId, number>,
): boolean {
  for (const [entryIndex, entry] of planningScope.entries.entries()) {
    const menu = menus[entryIndex] as MutableMenu;
    for (const [mealIndex, requirement] of entry.templateDay.mealRequirements.entries()) {
      const fixedRecipes = requirement.fixedRecipeIds
        .map((recipeId) => recipesById.get(recipeId))
        .filter((recipe): recipe is Recipe => recipe !== undefined)
        .sort((left, right) => compareText(left.id, right.id));
      if (fixedRecipes.length !== requirement.fixedRecipeIds.length) return false;
      for (const recipe of fixedRecipes) {
        if (!isStaticallyEligible(planningScope, entryIndex, mealIndex, recipe)) return false;
        if (!canAssignOptional(menu, mealIndex, recipe)) return false;
        assignRecipe(menu, mealIndex, recipe, recipeUsage);
      }
    }
  }
  return true;
}

function createOptionalSlots(
  planningScope: PlanningScope,
  menus: readonly MutableMenu[],
): OptionalSlot[] {
  const slots: OptionalSlot[] = [];
  for (const [entryIndex, entry] of planningScope.entries.entries()) {
    const menu = menus[entryIndex] as MutableMenu;
    for (const [mealIndex, requirement] of entry.templateDay.mealRequirements.entries()) {
      const optionalCount =
        requirement.requiredRecipeCount - (menu.meals[mealIndex] as RecipeId[]).length;
      const staticallyEligibleRecipes = planningScope.recipes.filter(
        (recipe) =>
          !menu.assignedRecipeIds.has(recipe.id) &&
          isStaticallyEligible(planningScope, entryIndex, mealIndex, recipe) &&
          !hasTagConflict(menu.withinMealTags[mealIndex] as Set<string>, recipe.withinMealTags),
      );
      for (let position = 0; position < optionalCount; position += 1) {
        slots.push(
          Object.freeze({
            entryIndex,
            mealIndex,
            staticallyEligibleRecipes: Object.freeze(staticallyEligibleRecipes),
          }),
        );
      }
    }
  }
  return slots;
}

function isStaticallyEligible(
  planningScope: PlanningScope,
  entryIndex: number,
  mealIndex: number,
  recipe: Recipe,
): boolean {
  const entry = planningScope.entries[entryIndex];
  const requirement = entry?.templateDay.mealRequirements[mealIndex];
  if (entry === undefined || requirement === undefined) return false;
  if (!recipe.mealTypes.includes(requirement.mealType)) return false;
  const customerConstraints = new Set(
    entry.customer.constraints.map(({ constraintTag }) => constraintTag),
  );
  if (recipe.customerConstraintTags.some((tag) => customerConstraints.has(tag))) return false;
  const priorMeal = entry.priorCustomerMenu?.plannedMeals.find(
    ({ mealType }) => mealType === requirement.mealType,
  );
  const priorBetweenDayTags = new Set<string>();
  for (const priorRecipeId of priorMeal?.recipeIds ?? []) {
    const priorRecipe = planningScope.recipes.find(({ id }) => id === priorRecipeId);
    for (const tag of priorRecipe?.betweenDayTags ?? []) priorBetweenDayTags.add(tag);
  }
  return !recipe.betweenDayTags.some((tag) => priorBetweenDayTags.has(tag));
}

function canAssignOptional(menu: MutableMenu, mealIndex: number, recipe: Recipe): boolean {
  return (
    !menu.assignedRecipeIds.has(recipe.id) &&
    !hasTagConflict(menu.withinMealTags[mealIndex] as Set<string>, recipe.withinMealTags)
  );
}

function hasTagConflict(existing: ReadonlySet<string>, candidate: readonly string[]): boolean {
  return candidate.some((tag) => existing.has(tag));
}

function assignRecipe(
  menu: MutableMenu,
  mealIndex: number,
  recipe: Recipe,
  recipeUsage: Map<RecipeId, number>,
): void {
  (menu.meals[mealIndex] as RecipeId[]).push(recipe.id);
  menu.assignedRecipeIds.add(recipe.id);
  for (const tag of recipe.withinMealTags) {
    (menu.withinMealTags[mealIndex] as Set<string>).add(tag);
  }
  recipeUsage.set(recipe.id, (recipeUsage.get(recipe.id) ?? 0) + 1);
}

function unassignRecipe(
  menu: MutableMenu,
  mealIndex: number,
  recipe: Recipe,
  recipeUsage: Map<RecipeId, number>,
): void {
  (menu.meals[mealIndex] as RecipeId[]).pop();
  menu.assignedRecipeIds.delete(recipe.id);
  const tags = menu.withinMealTags[mealIndex] as Set<string>;
  for (const tag of recipe.withinMealTags) tags.delete(tag);
  const usage = recipeUsage.get(recipe.id) as number;
  if (usage === 1) recipeUsage.delete(recipe.id);
  else recipeUsage.set(recipe.id, usage - 1);
}

function toCandidate(
  planningScope: PlanningScope,
  menus: readonly MutableMenu[],
): Readonly<{ serviceDate: string; customerMenus: readonly CustomerMenuCandidate[] }> {
  return {
    serviceDate: planningScope.serviceDate,
    customerMenus: planningScope.entries.map((entry, entryIndex) => ({
      serviceDate: planningScope.serviceDate,
      subscriptionId: entry.subscription.id,
      customerId: entry.customer.id,
      plannedMeals: entry.templateDay.mealRequirements.map((requirement, mealIndex) => ({
        mealType: requirement.mealType,
        recipeIds: [...(menus[entryIndex]?.meals[mealIndex] ?? [])].sort(compareText),
      })),
    })),
  };
}

function flattenRecipeSequence(kitchenDayPlan: KitchenDayPlan): readonly string[] {
  return kitchenDayPlan.customerMenus.flatMap((customerMenu) =>
    customerMenu.plannedMeals.flatMap(({ recipeIds }) => recipeIds),
  );
}

function compareSequences(left: readonly string[], right: readonly string[]): number {
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const comparison = compareText(left[index] as string, right[index] as string);
    if (comparison !== 0) return comparison;
  }
  return left.length - right.length;
}

function failure(
  kind: "infeasible" | "search_budget_exceeded",
  exploredNodes: number,
): KitchenDayPlanningResult {
  return Object.freeze({ kind, exploredNodes, plannerVersion: EXACT_PLANNER_VERSION });
}

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
