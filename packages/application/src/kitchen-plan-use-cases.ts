import {
  countDailyDishes,
  deriveDishRequirements,
  EXACT_PLANNER_VERSION,
  isPlanRevisionId,
  type KitchenDayPlanCandidate,
  type KitchenPlanValidationIssue,
  type PlanningValidationIssue,
  type PlanRevision,
  type PlanRevisionId,
  type SearchBudget,
  type ServiceDate,
  type StoredPlan,
  validateKitchenDayPlan,
  validateKitchenDayPlanStructure,
  validatePlanRevision,
  validateSearchBudget,
  validateServiceDate,
} from "@lodya/domain";

import type {
  GenerateKitchenDayPlanResult,
  GenerateKitchenDayPlanUseCase,
} from "./generate-kitchen-day-plan.js";
import type { KitchenPlanRepository, PlanRevisionIdFactory } from "./kitchen-plan-repository.js";
import type { PlanningScopeBuilder, PlanningScopeBuildResult } from "./planning-scope-builder.js";

export type GenerateAndStoreKitchenPlanInput = Readonly<{
  serviceDate: string;
  searchBudget: Readonly<{ maximumExploredNodes: number }>;
}>;
export type GetKitchenPlanInput = Readonly<{ serviceDate: string }>;
export type ReplaceKitchenPlanInput = Readonly<{
  serviceDate: string;
  currentRevisionId: string;
  reason: string;
  kitchenDayPlan: KitchenDayPlanCandidate;
}>;

type ScopeFailure = Exclude<PlanningScopeBuildResult, Readonly<{ kind: "success" }>>;
type GenerationFailure = Exclude<GenerateKitchenDayPlanResult, Readonly<{ kind: "success" }>>;

export type GenerateAndStoreKitchenPlanResult =
  | Readonly<{ kind: "success"; storedPlan: StoredPlan }>
  | Readonly<{ kind: "date_conflict"; serviceDate: ServiceDate }>
  | ScopeFailure
  | GenerationFailure;

export type GetKitchenPlanResult =
  | Readonly<{ kind: "success"; storedPlan: StoredPlan }>
  | Readonly<{ kind: "validation"; issues: readonly PlanningValidationIssue[] }>
  | Readonly<{ kind: "not_found"; serviceDate: ServiceDate }>;

export type GetKitchenPlanHistoryResult =
  | Readonly<{ kind: "success"; revisions: readonly PlanRevision[] }>
  | Readonly<{ kind: "validation"; issues: readonly PlanningValidationIssue[] }>
  | Readonly<{ kind: "not_found"; serviceDate: ServiceDate }>;

export type ReplaceKitchenPlanResult =
  | Readonly<{ kind: "success"; storedPlan: StoredPlan }>
  | Readonly<{ kind: "revision_validation"; issues: readonly KitchenPlanValidationIssue[] }>
  | Readonly<{ kind: "plan_validation"; issues: readonly PlanningValidationIssue[] }>
  | Readonly<{ kind: "not_found"; serviceDate: ServiceDate }>
  | Readonly<{
      kind: "revision_conflict";
      serviceDate: ServiceDate;
      expectedRevisionId: PlanRevisionId;
    }>
  | ScopeFailure;

export type KitchenPlanUseCases = Readonly<{
  generateAndStoreKitchenPlan(
    input: GenerateAndStoreKitchenPlanInput,
  ): Promise<GenerateAndStoreKitchenPlanResult>;
  getKitchenPlan(input: GetKitchenPlanInput): Promise<GetKitchenPlanResult>;
  getKitchenPlanHistory(input: GetKitchenPlanInput): Promise<GetKitchenPlanHistoryResult>;
  replaceKitchenPlan(input: ReplaceKitchenPlanInput): Promise<ReplaceKitchenPlanResult>;
}>;

export class KitchenDayPlannerContractError extends Error {
  readonly code = "KITCHEN_DAY_PLANNER_CONTRACT_INVALID";

  constructor(message: string) {
    super(message);
    this.name = "KitchenDayPlannerContractError";
  }
}

export function createKitchenPlanUseCases(
  options: Readonly<{
    repository: KitchenPlanRepository;
    generation: GenerateKitchenDayPlanUseCase;
    scopeBuilder: PlanningScopeBuilder;
    revisionIdFactory: PlanRevisionIdFactory;
  }>,
): KitchenPlanUseCases {
  const { repository, generation, scopeBuilder, revisionIdFactory } = options;

  return {
    async generateAndStoreKitchenPlan(input) {
      const validated = validateGenerationInput(input);
      if (validated.kind === "validation") return validated;
      if ((await repository.findCurrent(validated.serviceDate)) !== null) {
        return Object.freeze({ kind: "date_conflict", serviceDate: validated.serviceDate });
      }
      const generated = await generation.generateKitchenDayPlan({
        serviceDate: validated.serviceDate,
        searchBudget: validated.searchBudget,
      });
      if (generated.kind !== "success") return generated;
      if (generated.plannerVersion !== EXACT_PLANNER_VERSION) {
        throw new KitchenDayPlannerContractError("The Planner returned an unsupported version.");
      }
      if (countDailyDishes(generated.kitchenDayPlan) !== generated.dailyDishCount) {
        throw new KitchenDayPlannerContractError(
          "The Planner returned an incorrect Daily Dish Count.",
        );
      }
      const revision = plannerRevision(
        revisionIdFactory.createPlanRevisionId(),
        generated.kitchenDayPlan,
        generated.dailyDishCount,
      );
      const inserted = await repository.insertInitial(revision);
      if (inserted.kind === "date_conflict") {
        return Object.freeze({ kind: "date_conflict", serviceDate: validated.serviceDate });
      }
      return Object.freeze({ kind: "success", storedPlan: storedPlan(revision) });
    },

    async getKitchenPlan(input) {
      const date = validatedDate(input.serviceDate);
      if (date.kind === "validation") return date;
      const current = await repository.findCurrent(date.serviceDate);
      return current === null
        ? Object.freeze({ kind: "not_found", serviceDate: date.serviceDate })
        : Object.freeze({ kind: "success", storedPlan: current });
    },

    async getKitchenPlanHistory(input) {
      const date = validatedDate(input.serviceDate);
      if (date.kind === "validation") return date;
      if ((await repository.findCurrent(date.serviceDate)) === null) {
        return Object.freeze({ kind: "not_found", serviceDate: date.serviceDate });
      }
      const revisions = [...(await repository.listRevisions(date.serviceDate))].sort(
        (left, right) => left.revisionNumber - right.revisionNumber,
      );
      return Object.freeze({ kind: "success", revisions: Object.freeze(revisions) });
    },

    async replaceKitchenPlan(input) {
      const inputValidation = validateReplacementInput(input);
      if (inputValidation.kind !== "success") return inputValidation;
      const current = await repository.findCurrent(inputValidation.serviceDate);
      if (current === null) {
        return Object.freeze({ kind: "not_found", serviceDate: inputValidation.serviceDate });
      }
      if (current.currentRevisionId !== inputValidation.currentRevisionId) {
        return Object.freeze({
          kind: "revision_conflict",
          serviceDate: inputValidation.serviceDate,
          expectedRevisionId: inputValidation.currentRevisionId,
        });
      }
      const scope = await scopeBuilder.buildPlanningScope({
        serviceDate: inputValidation.serviceDate,
        plannerVersion: EXACT_PLANNER_VERSION,
        searchBudget: { maximumExploredNodes: 0 },
      });
      if (scope.kind !== "success") return scope;
      const planValidation = validateKitchenDayPlan(
        inputValidation.kitchenDayPlan,
        scope.planningScope,
      );
      if (planValidation.kind === "invalid") {
        return Object.freeze({ kind: "plan_validation", issues: planValidation.issues });
      }
      const revision = manualRevision(
        revisionIdFactory.createPlanRevisionId(),
        current.currentRevision.revisionNumber + 1,
        inputValidation.reason,
        planValidation.kitchenDayPlan,
      );
      const replaced = await repository.replaceCurrent(current.currentRevisionId, revision);
      if (replaced.kind === "not_found") {
        return Object.freeze({ kind: "not_found", serviceDate: inputValidation.serviceDate });
      }
      if (replaced.kind === "revision_conflict") {
        return Object.freeze({
          kind: "revision_conflict",
          serviceDate: inputValidation.serviceDate,
          expectedRevisionId: inputValidation.currentRevisionId,
        });
      }
      return Object.freeze({ kind: "success", storedPlan: storedPlan(revision) });
    },
  };
}

function validateGenerationInput(
  input: GenerateAndStoreKitchenPlanInput,
):
  | Readonly<{ kind: "success"; serviceDate: ServiceDate; searchBudget: SearchBudget }>
  | Readonly<{ kind: "validation"; issues: readonly PlanningValidationIssue[] }> {
  const date = validatedDate(input.serviceDate);
  if (date.kind === "validation") return date;
  const budget = validateSearchBudget(input.searchBudget);
  if (budget.kind === "invalid")
    return Object.freeze({ kind: "validation", issues: budget.issues });
  return Object.freeze({
    kind: "success",
    serviceDate: date.serviceDate,
    searchBudget: budget.searchBudget,
  });
}

function validateReplacementInput(input: ReplaceKitchenPlanInput):
  | Readonly<{
      kind: "success";
      serviceDate: ServiceDate;
      currentRevisionId: PlanRevisionId;
      reason: string;
      kitchenDayPlan: KitchenDayPlanCandidate;
    }>
  | Readonly<{ kind: "revision_validation"; issues: readonly KitchenPlanValidationIssue[] }> {
  const issues: KitchenPlanValidationIssue[] = [];
  const date = validateServiceDate(input.serviceDate);
  if (date.kind === "invalid") {
    issues.push({
      path: "/service_date",
      code: "invalid_service_date",
      message: "Service Dates must be real calendar dates in YYYY-MM-DD format.",
    });
  }
  if (!isPlanRevisionId(input.currentRevisionId)) {
    issues.push({
      path: "/current_revision_id",
      code: "invalid_plan_revision_id",
      message: "Plan Revision identifiers must be canonical lowercase UUID v4 values.",
    });
  }
  if (
    typeof input.reason !== "string" ||
    input.reason.trim().length === 0 ||
    input.reason !== input.reason.trim()
  ) {
    issues.push({
      path: "/reason",
      code: "required",
      message: "Plan Revision reasons must be non-empty and contain no surrounding whitespace.",
    });
  }
  const plan = validateKitchenDayPlanStructure(input.kitchenDayPlan);
  if (plan.kind === "invalid") {
    issues.push(
      ...plan.issues.map((value) => ({ ...value, path: `/kitchen_day_plan${value.path}` })),
    );
  } else if (date.kind === "valid" && plan.kitchenDayPlan.serviceDate !== date.serviceDate) {
    issues.push({
      path: "/kitchen_day_plan/service_date",
      code: "reference_mismatch",
      message: "The Kitchen Day Plan Service Date must match the requested Service Date.",
    });
  }
  if (issues.length > 0 || date.kind === "invalid" || !isPlanRevisionId(input.currentRevisionId)) {
    return Object.freeze({ kind: "revision_validation", issues: Object.freeze(issues) });
  }
  return Object.freeze({
    kind: "success",
    serviceDate: date.serviceDate,
    currentRevisionId: input.currentRevisionId,
    reason: input.reason,
    kitchenDayPlan: input.kitchenDayPlan,
  });
}

function validatedDate(
  serviceDate: string,
):
  | Readonly<{ kind: "success"; serviceDate: ServiceDate }>
  | Readonly<{ kind: "validation"; issues: readonly PlanningValidationIssue[] }> {
  const validation = validateServiceDate(serviceDate);
  if (validation.kind === "valid") {
    return Object.freeze({ kind: "success", serviceDate: validation.serviceDate });
  }
  return Object.freeze({
    kind: "validation",
    issues: Object.freeze(
      validation.issues.map(({ path, message }) =>
        Object.freeze({ path, code: "invalid_service_date" as const, message }),
      ),
    ),
  });
}

function plannerRevision(
  id: PlanRevisionId,
  kitchenDayPlan: PlanRevision["kitchenDayPlan"],
  dailyDishCount: number,
): PlanRevision {
  return acceptedRevision({
    id,
    serviceDate: kitchenDayPlan.serviceDate,
    revisionNumber: 1,
    reason: `Generated by ${EXACT_PLANNER_VERSION}.`,
    source: "planner",
    plannerVersion: EXACT_PLANNER_VERSION,
    dailyDishCount,
    optimalDailyDishCount: dailyDishCount,
    kitchenDayPlan,
    dishRequirements: deriveDishRequirements(kitchenDayPlan),
  });
}

function manualRevision(
  id: PlanRevisionId,
  revisionNumber: number,
  reason: string,
  kitchenDayPlan: PlanRevision["kitchenDayPlan"],
): PlanRevision {
  const dishRequirements = deriveDishRequirements(kitchenDayPlan);
  return acceptedRevision({
    id,
    serviceDate: kitchenDayPlan.serviceDate,
    revisionNumber,
    reason,
    source: "manual",
    plannerVersion: null,
    dailyDishCount: dishRequirements.length,
    optimalDailyDishCount: null,
    kitchenDayPlan,
    dishRequirements,
  });
}

function acceptedRevision(candidate: Parameters<typeof validatePlanRevision>[0]): PlanRevision {
  const result = validatePlanRevision(candidate);
  if (result.kind === "invalid") {
    throw new KitchenDayPlannerContractError("The generated Plan Revision is invalid.");
  }
  return result.planRevision;
}

function storedPlan(revision: PlanRevision): StoredPlan {
  return Object.freeze({
    serviceDate: revision.serviceDate,
    currentRevisionId: revision.id,
    currentRevision: revision,
  });
}
