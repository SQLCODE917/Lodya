import type { KitchenDayPlan, PlanningScope } from "@lodya/domain";

export type KitchenDayPlanningSuccess = Readonly<{
  kind: "success";
  kitchenDayPlan: KitchenDayPlan;
  dailyDishCount: number;
  exploredNodes: number;
  plannerVersion: string;
}>;

export type KitchenDayPlanningFailure = Readonly<{
  kind: "infeasible" | "search_budget_exceeded";
  exploredNodes: number;
  plannerVersion: string;
}>;

export type KitchenDayPlanningResult = KitchenDayPlanningSuccess | KitchenDayPlanningFailure;

export interface KitchenDayPlanner {
  readonly plannerVersion: string;
  plan(planningScope: PlanningScope): KitchenDayPlanningResult;
}
