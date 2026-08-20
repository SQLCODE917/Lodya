import { describe, expect, it, vi } from "vitest";

import { createActiveSubscriptionQuery } from "./active-subscriptions.js";
import type { CustomerRepository } from "./customer-repository.js";
import type { PlanTemplateRepository } from "./plan-template-repository.js";
import {
  TEMPLATE_ID,
  createValidPlanTemplate,
  createValidSubscription,
  validCustomer,
} from "./schedule-test-fixtures.js";
import type { SubscriptionRepository } from "./subscription-repository.js";

function repositories() {
  const subscriptions: SubscriptionRepository = {
    list: vi.fn(async () => []),
    find: vi.fn(async () => null),
    findActive: vi.fn(async () => []),
    findOverlapping: vi.fn(async () => null),
    insert: vi.fn(async () => ({ kind: "inserted" }) as const),
    replace: vi.fn(async () => ({ kind: "replaced" }) as const),
  };
  const customers: CustomerRepository = {
    list: vi.fn(async () => []),
    find: vi.fn(async () => validCustomer),
    insert: vi.fn(async () => ({ kind: "inserted" }) as const),
    replace: vi.fn(async () => ({ kind: "replaced" }) as const),
  };
  const templates: PlanTemplateRepository = {
    list: vi.fn(async () => []),
    find: vi.fn(async () => createValidPlanTemplate()),
    insert: vi.fn(async () => ({ kind: "inserted" }) as const),
    replace: vi.fn(async () => ({ kind: "replaced" }) as const),
  };
  return { subscriptions, customers, templates };
}

describe("Active Subscription query", () => {
  it("validates before reads and returns empty success", async () => {
    const { subscriptions, customers, templates } = repositories();
    const query = createActiveSubscriptionQuery(subscriptions, customers, templates);
    expect(await query.loadActiveSubscriptions({ serviceDate: "bad" })).toMatchObject({
      kind: "validation",
    });
    expect(subscriptions.findActive).not.toHaveBeenCalled();
    expect(await query.loadActiveSubscriptions({ serviceDate: "2026-03-02" })).toEqual({
      kind: "success",
      entries: [],
    });
  });

  it("sorts, resolves references, and selects each repeating day", async () => {
    const { subscriptions, customers, templates } = repositories();
    const later = createValidSubscription();
    const earlier = {
      ...later,
      id: "55555555-5555-4555-8555-555555555555" as typeof later.id,
    };
    vi.mocked(subscriptions.findActive).mockResolvedValue([later, earlier]);
    const result = await createActiveSubscriptionQuery(
      subscriptions,
      customers,
      templates,
    ).loadActiveSubscriptions({ serviceDate: "2026-03-02" });
    expect(result.kind).toBe("success");
    if (result.kind === "success") {
      expect(result.entries.map(({ subscription }) => subscription.id)).toEqual([
        earlier.id,
        later.id,
      ]);
      expect(result.entries[0]).toMatchObject({
        customer: validCustomer,
        templateDayPosition: 0,
      });
      expect(Object.isFrozen(result.entries)).toBe(true);
    }
  });

  it("returns the first missing Customer or Plan Template", async () => {
    const { subscriptions, customers, templates } = repositories();
    vi.mocked(subscriptions.findActive).mockResolvedValue([createValidSubscription()]);
    vi.mocked(customers.find).mockResolvedValue(null);
    expect(
      await createActiveSubscriptionQuery(
        subscriptions,
        customers,
        templates,
      ).loadActiveSubscriptions({ serviceDate: "2026-03-02" }),
    ).toEqual({
      kind: "customer_not_found",
      customerId: createValidSubscription().customerId,
    });
    vi.mocked(customers.find).mockResolvedValue(validCustomer);
    vi.mocked(templates.find).mockResolvedValue(null);
    expect(
      await createActiveSubscriptionQuery(
        subscriptions,
        customers,
        templates,
      ).loadActiveSubscriptions({ serviceDate: "2026-03-02" }),
    ).toEqual({ kind: "plan_template_not_found", planTemplateId: TEMPLATE_ID });
  });

  it("keeps infrastructure failures exceptional", async () => {
    const { subscriptions, customers, templates } = repositories();
    vi.mocked(subscriptions.findActive).mockRejectedValue(new Error("offline"));
    await expect(
      createActiveSubscriptionQuery(subscriptions, customers, templates).loadActiveSubscriptions({
        serviceDate: "2026-03-02",
      }),
    ).rejects.toThrow("offline");
  });
});
