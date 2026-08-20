import type { SearchBudget } from "@lodya/domain";

import type { KitchenDayPlanner, KitchenDayPlanningResult } from "./kitchen-day-planner.js";
import type { PlanningScopeBuildResult, PlanningScopeBuilder } from "./planning-scope-builder.js";

export type GenerateKitchenDayPlanInput = Readonly<{
  serviceDate: string;
  searchBudget: SearchBudget;
}>;

export type GenerateKitchenDayPlanResult =
  | KitchenDayPlanningResult
  | Exclude<PlanningScopeBuildResult, Readonly<{ kind: "success" }>>;

export type GenerateKitchenDayPlanUseCase = Readonly<{
  generateKitchenDayPlan(input: GenerateKitchenDayPlanInput): Promise<GenerateKitchenDayPlanResult>;
}>;

export function createGenerateKitchenDayPlanUseCase(
  scopeBuilder: PlanningScopeBuilder,
  planner: KitchenDayPlanner,
): GenerateKitchenDayPlanUseCase {
  return {
    async generateKitchenDayPlan(input) {
      const scope = await scopeBuilder.buildPlanningScope({
        ...input,
        plannerVersion: planner.plannerVersion,
      });
      if (scope.kind !== "success") return scope;
      return planner.plan(scope.planningScope);
    },
  };
}
