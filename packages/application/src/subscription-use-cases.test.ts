import { describe, expect, it, vi } from "vitest";

import type { CustomerRepository } from "./customer-repository.js";
import type { PlanTemplateRepository } from "./plan-template-repository.js";
import {
  CUSTOMER_ID,
  TEMPLATE_ID,
  createValidPlanTemplate,
  createValidSubscription,
  validCustomer,
  validSubscriptionCandidate,
} from "./schedule-test-fixtures.js";
import type { SubscriptionRepository } from "./subscription-repository.js";
import { createSubscriptionUseCases } from "./subscription-use-cases.js";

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

describe("Subscription use cases", () => {
  it("sorts lists by identifier", async () => {
    const { subscriptions, customers, templates } = repositories();
    const later = createValidSubscription();
    const earlier = createValidSubscription({
      id: "55555555-5555-4555-8555-555555555555",
    });
    vi.mocked(subscriptions.list).mockResolvedValue([later, earlier]);
    const result = await createSubscriptionUseCases(
      subscriptions,
      customers,
      templates,
    ).listSubscriptions();
    expect(result.subscriptions.map(({ id }) => id)).toEqual([earlier.id, later.id]);
  });

  it("validates before reads", async () => {
    const { subscriptions, customers, templates } = repositories();
    const result = await createSubscriptionUseCases(
      subscriptions,
      customers,
      templates,
    ).createSubscription({ ...validSubscriptionCandidate, startDate: "invalid" });
    expect(result.kind).toBe("validation");
    expect(subscriptions.find).not.toHaveBeenCalled();
    expect(customers.find).not.toHaveBeenCalled();
  });

  it("checks create ID, Customer, then Plan Template in order", async () => {
    const { subscriptions, customers, templates } = repositories();
    const useCases = createSubscriptionUseCases(subscriptions, customers, templates);
    vi.mocked(subscriptions.find).mockResolvedValue(createValidSubscription());
    expect(await useCases.createSubscription(validSubscriptionCandidate)).toEqual({
      kind: "id_conflict",
      id: validSubscriptionCandidate.id,
    });
    expect(customers.find).not.toHaveBeenCalled();

    vi.mocked(subscriptions.find).mockResolvedValue(null);
    vi.mocked(customers.find).mockResolvedValue(null);
    expect(await useCases.createSubscription(validSubscriptionCandidate)).toEqual({
      kind: "customer_not_found",
      customerId: CUSTOMER_ID,
    });
    expect(templates.find).not.toHaveBeenCalled();

    vi.mocked(customers.find).mockResolvedValue(validCustomer);
    vi.mocked(templates.find).mockResolvedValue(null);
    expect(await useCases.createSubscription(validSubscriptionCandidate)).toEqual({
      kind: "plan_template_not_found",
      planTemplateId: TEMPLATE_ID,
    });
  });

  it("checks overlap before writing", async () => {
    const { subscriptions, customers, templates } = repositories();
    vi.mocked(subscriptions.findOverlapping).mockResolvedValue(createValidSubscription());
    const result = await createSubscriptionUseCases(
      subscriptions,
      customers,
      templates,
    ).createSubscription(validSubscriptionCandidate);
    expect(result).toEqual({ kind: "overlap", customerId: CUSTOMER_ID });
    expect(subscriptions.insert).not.toHaveBeenCalled();
  });

  it.each([
    ["id_conflict", { kind: "id_conflict", id: validSubscriptionCandidate.id }],
    ["overlap", { kind: "overlap", customerId: CUSTOMER_ID }],
    ["inserted", { kind: "success", subscription: createValidSubscription() }],
  ] as const)("maps insert result %s", async (kind, expected) => {
    const { subscriptions, customers, templates } = repositories();
    vi.mocked(subscriptions.insert).mockResolvedValue({ kind });
    expect(
      await createSubscriptionUseCases(subscriptions, customers, templates).createSubscription(
        validSubscriptionCandidate,
      ),
    ).toEqual(expected);
  });

  it("checks update existence and maps replace races", async () => {
    const { subscriptions, customers, templates } = repositories();
    const useCases = createSubscriptionUseCases(subscriptions, customers, templates);
    expect(
      await useCases.updateSubscription(
        validSubscriptionCandidate.id,
        mutable(validSubscriptionCandidate),
      ),
    ).toEqual({
      kind: "not_found",
      id: validSubscriptionCandidate.id,
    });
    vi.mocked(subscriptions.find).mockResolvedValue(createValidSubscription());
    vi.mocked(subscriptions.replace).mockResolvedValue({ kind: "overlap" });
    expect(
      await useCases.updateSubscription(
        validSubscriptionCandidate.id,
        mutable(validSubscriptionCandidate),
      ),
    ).toEqual({
      kind: "overlap",
      customerId: CUSTOMER_ID,
    });
    vi.mocked(subscriptions.replace).mockResolvedValue({ kind: "replaced" });
    expect(
      await useCases.updateSubscription(
        validSubscriptionCandidate.id,
        mutable(validSubscriptionCandidate),
      ),
    ).toEqual({
      kind: "success",
      subscription: createValidSubscription(),
    });
  });

  it("keeps infrastructure failures exceptional", async () => {
    const { subscriptions, customers, templates } = repositories();
    vi.mocked(subscriptions.list).mockRejectedValue(new Error("offline"));
    await expect(
      createSubscriptionUseCases(subscriptions, customers, templates).listSubscriptions(),
    ).rejects.toThrow("offline");
  });
});

function mutable<T extends { id: string }>(value: T): Omit<T, "id"> {
  const { id: _id, ...candidate } = value;
  return candidate;
}
