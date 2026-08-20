import { describe, expect, it } from "vitest";

import { FakePlanTemplateRepository, FakeSubscriptionRepository } from "./index.js";
import { validatePlanTemplate, validateSubscription } from "@lodya/domain";

const TEMPLATE_ID = "44444444-4444-4444-8444-444444444444";

function template() {
  const result = validatePlanTemplate({
    id: TEMPLATE_ID,
    name: "Standard",
    templateDays: [
      {
        mealRequirements: ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"].map((mealType) => ({
          mealType,
          requiredRecipeCount: 0,
          fixedRecipeIds: [],
        })),
      },
    ],
  });
  if (result.kind !== "valid") throw new Error("invalid fixture");
  return result.planTemplate;
}

function subscription(
  id = "66666666-6666-4666-8666-666666666666",
  startDate = "2026-03-01",
  endDate = "2026-03-03",
) {
  const result = validateSubscription({
    id,
    customerId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    planTemplateId: TEMPLATE_ID,
    startDate,
    endDate,
  });
  if (result.kind !== "valid") throw new Error("invalid fixture");
  return result.subscription;
}

describe("fake schedule repositories", () => {
  it("conforms for Plan Template writes", async () => {
    const repository = new FakePlanTemplateRepository();
    expect(await repository.insert(template())).toEqual({ kind: "inserted" });
    expect(await repository.insert(template())).toEqual({ kind: "conflict" });
    expect(await repository.find(template().id)).toEqual(template());
    expect(await repository.list()).toEqual([template()]);
    expect(await repository.replace({ ...template(), name: "Changed" })).toEqual({
      kind: "replaced",
    });
    const missing = {
      ...template(),
      id: "55555555-5555-4555-8555-555555555555" as never,
    };
    expect(await repository.replace(missing)).toEqual({ kind: "not_found" });
  });

  it("conforms for active, overlap, and write outcomes", async () => {
    const first = subscription();
    const repository = new FakeSubscriptionRepository([first]);
    expect(await repository.find(first.id)).toEqual(first);
    expect(await repository.list()).toEqual([first]);
    expect(await repository.findActive("2026-03-03" as never)).toEqual([first]);
    expect(await repository.findActive("2026-03-04" as never)).toEqual([]);
    const overlapping = subscription(
      "77777777-7777-4777-8777-777777777777",
      "2026-03-03",
      "2026-03-05",
    );
    expect(await repository.findOverlapping(overlapping)).toEqual(first);
    expect(await repository.insert(overlapping)).toEqual({ kind: "overlap" });
    expect(await repository.insert(first)).toEqual({ kind: "id_conflict" });
    const adjacent = subscription(
      "88888888-8888-4888-8888-888888888888",
      "2026-03-04",
      "2026-03-05",
    );
    expect(await repository.insert(adjacent)).toEqual({ kind: "inserted" });
    expect(await repository.replace({ ...adjacent, startDate: "2026-03-02" as never })).toEqual({
      kind: "overlap",
    });
    expect(await repository.replace({ ...adjacent, endDate: "2026-03-06" as never })).toEqual({
      kind: "replaced",
    });
    expect(await repository.replace(subscription("99999999-9999-4999-8999-999999999999"))).toEqual({
      kind: "not_found",
    });
  });
});
