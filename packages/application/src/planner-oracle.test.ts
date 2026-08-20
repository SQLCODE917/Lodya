import { describe, expect, it } from "vitest";

import type { Customer, Recipe } from "@lodya/domain";

import { createExactKitchenDayPlanner } from "./exact-kitchen-day-planner.js";
import {
  createPlanningCustomer,
  createPlanningEntry,
  createPlanningRecipe,
  createPlanningScope,
} from "./planning-test-fixtures.js";

type OracleCandidate = Readonly<{
  assignment: readonly string[];
  dailyDishCount: number;
}>;

function bruteForce(customers: readonly Customer[], recipes: readonly Recipe[]): OracleCandidate {
  const candidates: OracleCandidate[] = [];
  function visit(index: number, assignment: string[]): void {
    if (index === customers.length) {
      candidates.push({ assignment: [...assignment], dailyDishCount: new Set(assignment).size });
      return;
    }
    const customerTags = new Set(
      customers[index]?.constraints.map(({ constraintTag }) => constraintTag),
    );
    for (const recipe of recipes) {
      if (recipe.customerConstraintTags.some((tag) => customerTags.has(tag))) continue;
      assignment.push(recipe.id);
      visit(index + 1, assignment);
      assignment.pop();
    }
  }
  visit(0, []);
  candidates.sort((left, right) => {
    if (left.dailyDishCount !== right.dailyDishCount) {
      return left.dailyDishCount - right.dailyDishCount;
    }
    return compareSequences(left.assignment, right.assignment);
  });
  const result = candidates[0];
  if (result === undefined) throw new Error("oracle fixture is infeasible");
  return result;
}

function compareSequences(left: readonly string[], right: readonly string[]): number {
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    if ((left[index] as string) < (right[index] as string)) return -1;
    if ((left[index] as string) > (right[index] as string)) return 1;
  }
  return left.length - right.length;
}

describe("independent bounded planning oracle", () => {
  it.each([
    [[], [], []],
    [[], ["A"], ["A"]],
    [["A"], [], ["A"]],
    [["A"], ["B"], []],
  ] as const)(
    "proves minimum and canonical output for constraints %j / %j",
    (firstConstraints, secondConstraints, thirdConstraints) => {
      const recipes = [
        createPlanningRecipe(1, ["BREAKFAST"], { customerConstraintTags: ["A"] }),
        createPlanningRecipe(2, ["BREAKFAST"], { customerConstraintTags: ["B"] }),
        createPlanningRecipe(3),
      ];
      const customers = [
        createPlanningCustomer(1, firstConstraints),
        createPlanningCustomer(2, secondConstraints),
        createPlanningCustomer(3, thirdConstraints),
      ];
      const entries = customers.map((customer, index) =>
        createPlanningEntry(index + 1, undefined, { customer }),
      );
      const expected = bruteForce(customers, recipes);
      const result = createExactKitchenDayPlanner().plan(
        createPlanningScope(entries, [...recipes].reverse(), 10_000),
      );
      expect(result.kind).toBe("success");
      if (result.kind !== "success") return;
      expect(result.dailyDishCount).toBe(expected.dailyDishCount);
      expect(
        result.kitchenDayPlan.customerMenus.map((menu) => menu.plannedMeals[0]?.recipeIds[0]),
      ).toEqual(expected.assignment);
    },
  );
});
