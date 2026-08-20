import type { PlanTemplate, PlanTemplateId } from "@lodya/domain";

export type PlanTemplateInsertResult =
  | Readonly<{ kind: "inserted" }>
  | Readonly<{ kind: "conflict" }>;

export type PlanTemplateReplaceResult =
  | Readonly<{ kind: "replaced" }>
  | Readonly<{ kind: "not_found" }>;

export interface PlanTemplateRepository {
  list(): Promise<readonly PlanTemplate[]>;
  find(id: PlanTemplateId): Promise<PlanTemplate | null>;
  insert(planTemplate: PlanTemplate): Promise<PlanTemplateInsertResult>;
  replace(planTemplate: PlanTemplate): Promise<PlanTemplateReplaceResult>;
}
