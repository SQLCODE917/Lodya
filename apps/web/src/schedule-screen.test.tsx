// @vitest-environment jsdom

import type {
  CustomerJson,
  PlanTemplateJson,
  RecipeJson,
  SubscriptionJson,
} from "@lodya/api-contracts";
import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  PlanTemplateWriteResult,
  ScheduleApiClient,
  SubscriptionWriteResult,
} from "./schedule-api-client.js";
import { ScheduleScreen } from "./schedule-screen.js";

const TEMPLATE_ID = "44444444-4444-4444-8444-444444444444";
const NEW_TEMPLATE_ID = "55555555-5555-4555-8555-555555555555";
const SUBSCRIPTION_ID = "66666666-6666-4666-8666-666666666666";
const NEW_SUBSCRIPTION_ID = "77777777-7777-4777-8777-777777777777";
const CUSTOMER: CustomerJson = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  display_name: "Ada Customer",
  constraints: [],
};
const BREAKFAST: RecipeJson = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Breakfast Eggs",
  meal_types: ["BREAKFAST"],
  customer_constraint_tags: [],
  within_meal_tags: [],
  between_day_tags: [],
};
const LUNCH: RecipeJson = {
  ...BREAKFAST,
  id: "22222222-2222-4222-8222-222222222222",
  name: "Lunch Bowl",
  meal_types: ["LUNCH"],
};
const TEMPLATE: PlanTemplateJson = {
  id: TEMPLATE_ID,
  name: "Standard Template",
  template_days: [
    {
      meal_requirements: ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"].map((meal_type) => ({
        meal_type,
        required_recipe_count: 0,
        fixed_recipe_ids: [],
      })) as PlanTemplateJson["template_days"][number]["meal_requirements"],
    },
  ],
};
const SUBSCRIPTION: SubscriptionJson = {
  id: SUBSCRIPTION_ID,
  customer_id: CUSTOMER.id,
  plan_template_id: TEMPLATE.id,
  start_date: "2026-03-01",
  end_date: "2026-03-03",
};

afterEach(cleanup);

describe("Schedule screen", () => {
  it("shows loading, both empty states, and load failure", async () => {
    const templates = deferred<readonly PlanTemplateJson[]>();
    const { rerender } = render(
      <ScheduleScreen client={makeClient({ listPlanTemplates: () => templates.promise })} />,
    );
    expect(screen.getByRole("status").textContent).toContain("Loading Schedule");
    templates.resolve([]);
    expect(await screen.findByText("No Plan Templates have been added.")).toBeTruthy();
    expect(screen.getByText("No Subscriptions have been added.")).toBeTruthy();

    rerender(
      <ScheduleScreen
        client={makeClient({ listSubscriptions: vi.fn().mockRejectedValue(new Error("offline")) })}
      />,
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "The Schedule could not be loaded from the local API.",
    );
  });

  it("renders five labelled rows and filters capped repeatable Recipe selectors", async () => {
    const user = userEvent.setup();
    render(<ScheduleScreen client={makeClient()} />);
    expect(await screen.findAllByText(TEMPLATE.name)).not.toHaveLength(0);
    for (const label of ["Breakfast", "Lunch", "Dinner", "Snack", "Drink"]) {
      expect(screen.getByLabelText(`${label} required Recipe count, day 1`)).toBeTruthy();
    }
    const count = screen.getByLabelText("Breakfast required Recipe count, day 1");
    await user.clear(count);
    await user.type(count, "1");
    await user.click(screen.getByRole("button", { name: "Add Breakfast Fixed Recipe, day 1" }));
    const selector = screen.getByLabelText("Breakfast Fixed Recipe 1, day 1");
    expect(within(selector).getByRole("option", { name: BREAKFAST.name })).toBeTruthy();
    expect(within(selector).queryByRole("option", { name: LUNCH.name })).toBeNull();
    expect(
      (
        screen.getByRole("button", {
          name: "Add Breakfast Fixed Recipe, day 1",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await user.click(
      screen.getByRole("button", { name: "Remove Breakfast Fixed Recipe 1, day 1" }),
    );
    expect(screen.queryByLabelText("Breakfast Fixed Recipe 1, day 1")).toBeNull();
  });

  it("generates IDs, reorders days, prevents duplicate submission, and refreshes after create", async () => {
    const created = { ...TEMPLATE, id: NEW_TEMPLATE_ID, name: "New Template" };
    const write = deferred<PlanTemplateWriteResult>();
    const listPlanTemplates = vi.fn<ScheduleApiClient["listPlanTemplates"]>();
    listPlanTemplates.mockResolvedValueOnce([]).mockResolvedValueOnce([created]);
    const createPlanTemplate = vi.fn<ScheduleApiClient["createPlanTemplate"]>(() => write.promise);
    const user = userEvent.setup();
    render(
      <ScheduleScreen
        client={makeClient({ listPlanTemplates, createPlanTemplate })}
        createPlanTemplateId={() => NEW_TEMPLATE_ID}
      />,
    );
    await screen.findByText("No Plan Templates have been added.");
    expect((screen.getByLabelText("Plan Template identifier") as HTMLInputElement).value).toBe(
      NEW_TEMPLATE_ID,
    );
    await user.type(screen.getByLabelText("Plan Template name"), created.name);
    await user.click(screen.getByRole("button", { name: "Add Template Day" }));
    expect(screen.getByLabelText("Breakfast required Recipe count, day 2")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Move Template Day 2 up" }));
    await user.click(screen.getByRole("button", { name: "Remove Template Day 2" }));
    screen.getByRole("button", { name: "Create Plan Template" }).focus();
    await user.keyboard("[Enter]");
    const saving = screen.getByRole("button", {
      name: "Saving Plan Template…",
    }) as HTMLButtonElement;
    expect(saving.disabled).toBe(true);
    await user.click(saving);
    expect(createPlanTemplate).toHaveBeenCalledTimes(1);
    write.resolve({ kind: "success", planTemplate: created });
    expect(await screen.findAllByText(created.name)).not.toHaveLength(0);
    expect(createPlanTemplate).toHaveBeenCalledWith(created);
    expect(listPlanTemplates).toHaveBeenCalledTimes(2);
  });

  it("associates nested issues and retains Plan Template values after failure", async () => {
    const createPlanTemplate = vi.fn<ScheduleApiClient["createPlanTemplate"]>().mockResolvedValue({
      kind: "error",
      error: {
        code: "INVALID_PLAN_TEMPLATE",
        message: "Plan Template is invalid.",
        issues: [
          { path: "/name", code: "invalid", message: "Remove outer spaces." },
          {
            path: "/template_days/0/meal_requirements/0/fixed_recipe_ids/0",
            code: "invalid",
            message: "Select a compatible Recipe.",
          },
        ],
      },
    });
    const user = userEvent.setup();
    render(
      <ScheduleScreen
        client={makeClient({ createPlanTemplate, listPlanTemplates: async () => [] })}
      />,
    );
    await screen.findByText("No Plan Templates have been added.");
    await user.type(screen.getByLabelText("Plan Template name"), " Standard ");
    const count = screen.getByLabelText("Breakfast required Recipe count, day 1");
    await user.clear(count);
    await user.type(count, "1");
    await user.click(screen.getByRole("button", { name: "Add Breakfast Fixed Recipe, day 1" }));
    await user.click(screen.getByRole("button", { name: "Create Plan Template" }));
    expect(await screen.findByText("Remove outer spaces.")).toBeTruthy();
    expect(screen.getByText("Select a compatible Recipe.")).toBeTruthy();
    expect((screen.getByLabelText("Plan Template name") as HTMLInputElement).value).toBe(
      " Standard ",
    );
    expect(
      screen.getByLabelText("Breakfast Fixed Recipe 1, day 1").getAttribute("aria-describedby"),
    ).toContain("template-error");
  });

  it("edits mutable Plan Template fields with a read-only ID and supports cancellation", async () => {
    const updated = { ...TEMPLATE, name: "Updated Template" };
    const updatePlanTemplate = vi.fn<ScheduleApiClient["updatePlanTemplate"]>().mockResolvedValue({
      kind: "success",
      planTemplate: updated,
    });
    const user = userEvent.setup();
    render(<ScheduleScreen client={makeClient({ updatePlanTemplate })} />);
    await screen.findByRole("button", { name: `Edit ${TEMPLATE.name}` });
    await user.click(screen.getByRole("button", { name: `Edit ${TEMPLATE.name}` }));
    expect((screen.getByLabelText("Plan Template identifier") as HTMLInputElement).readOnly).toBe(
      true,
    );
    const name = screen.getByLabelText("Plan Template name");
    await user.clear(name);
    await user.type(name, updated.name);
    await user.click(screen.getByRole("button", { name: "Update Plan Template" }));
    expect(updatePlanTemplate).toHaveBeenCalledWith(TEMPLATE.id, {
      name: updated.name,
      template_days: TEMPLATE.template_days,
    });
    expect(await screen.findByText("Plan Template updated.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: `Edit ${TEMPLATE.name}` }));
    await user.click(screen.getByRole("button", { name: "Cancel Plan Template edit" }));
    expect(screen.getByRole("heading", { name: "Create Plan Template" })).toBeTruthy();
  });

  it("retains Plan Template input when the local API cannot be reached", async () => {
    const user = userEvent.setup();
    render(
      <ScheduleScreen
        client={makeClient({
          listPlanTemplates: async () => [],
          createPlanTemplate: vi.fn().mockRejectedValue(new Error("offline")),
        })}
      />,
    );
    await screen.findByText("No Plan Templates have been added.");
    await user.type(screen.getByLabelText("Plan Template name"), "Retained Template");
    await user.click(screen.getByRole("button", { name: "Create Plan Template" }));
    expect(
      await screen.findByText("The Plan Template request could not reach the local API."),
    ).toBeTruthy();
    expect((screen.getByLabelText("Plan Template name") as HTMLInputElement).value).toBe(
      "Retained Template",
    );
  });

  it("creates and edits Subscriptions with selectors, dates, pending state, and refresh", async () => {
    const created = { ...SUBSCRIPTION, id: NEW_SUBSCRIPTION_ID };
    const createResult = deferred<SubscriptionWriteResult>();
    const listSubscriptions = vi.fn<ScheduleApiClient["listSubscriptions"]>();
    listSubscriptions.mockResolvedValueOnce([]).mockResolvedValue([created]);
    const createSubscription = vi.fn<ScheduleApiClient["createSubscription"]>(
      () => createResult.promise,
    );
    const updateSubscription = vi.fn<ScheduleApiClient["updateSubscription"]>().mockResolvedValue({
      kind: "success",
      subscription: { ...created, end_date: "2026-03-04" },
    });
    const user = userEvent.setup();
    render(
      <ScheduleScreen
        client={makeClient({ listSubscriptions, createSubscription, updateSubscription })}
        createSubscriptionId={() => NEW_SUBSCRIPTION_ID}
      />,
    );
    await screen.findByText("No Subscriptions have been added.");
    expect((screen.getByLabelText("Subscription identifier") as HTMLInputElement).readOnly).toBe(
      true,
    );
    await user.selectOptions(screen.getByLabelText("Customer"), CUSTOMER.id);
    await user.selectOptions(screen.getByLabelText("Plan Template"), TEMPLATE.id);
    await user.type(screen.getByLabelText("Start date"), "2026-03-01");
    await user.type(screen.getByLabelText("End date"), "2026-03-03");
    screen.getByRole("button", { name: "Create Subscription" }).focus();
    await user.keyboard("[Enter]");
    expect(
      (screen.getByRole("button", { name: "Saving Subscription…" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    createResult.resolve({ kind: "success", subscription: created });
    expect(await screen.findByText(CUSTOMER.display_name)).toBeTruthy();
    expect(createSubscription).toHaveBeenCalledWith(created);

    await user.click(screen.getByRole("button", { name: `Edit Subscription ${created.id}` }));
    const endDate = screen.getByLabelText("End date");
    await user.clear(endDate);
    await user.type(endDate, "2026-03-04");
    screen.getByRole("button", { name: "Update Subscription" }).focus();
    await user.keyboard("[Enter]");
    expect(updateSubscription).toHaveBeenCalledWith(created.id, {
      customer_id: created.customer_id,
      plan_template_id: created.plan_template_id,
      start_date: created.start_date,
      end_date: "2026-03-04",
    });
  });

  it("retains Subscription values and supports keyboard focus after API failures", async () => {
    const createSubscription = vi.fn<ScheduleApiClient["createSubscription"]>().mockResolvedValue({
      kind: "error",
      error: {
        code: "INVALID_SUBSCRIPTION",
        message: "Subscription is invalid.",
        issues: [{ path: "/end_date", code: "invalid", message: "End date is invalid." }],
      },
    });
    const user = userEvent.setup();
    render(<ScheduleScreen client={makeClient({ createSubscription })} />);
    await screen.findByText("No Subscriptions have been added.");
    await user.selectOptions(screen.getByLabelText("Customer"), CUSTOMER.id);
    await user.selectOptions(screen.getByLabelText("Plan Template"), TEMPLATE.id);
    await user.type(screen.getByLabelText("Start date"), "2026-03-03");
    await user.type(screen.getByLabelText("End date"), "2026-03-01");
    await user.click(screen.getByRole("button", { name: "Create Subscription" }));
    expect(await screen.findByText("End date is invalid.")).toBeTruthy();
    expect((screen.getByLabelText("End date") as HTMLInputElement).value).toBe("2026-03-01");
    screen.getByRole("button", { name: "New Plan Template" }).focus();
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: `Edit ${TEMPLATE.name}` }),
    );
  });
});

function makeClient(overrides: Partial<ScheduleApiClient> = {}): ScheduleApiClient {
  return {
    listPlanTemplates: async () => [TEMPLATE],
    createPlanTemplate: async (planTemplate) => ({ kind: "success", planTemplate }),
    updatePlanTemplate: async (id, planTemplate) => ({
      kind: "success",
      planTemplate: { id, ...planTemplate },
    }),
    listSubscriptions: async () => [],
    createSubscription: async (subscription) => ({ kind: "success", subscription }),
    updateSubscription: async (id, subscription) => ({
      kind: "success",
      subscription: { id, ...subscription },
    }),
    listRecipes: async () => [BREAKFAST, LUNCH],
    listCustomers: async () => [CUSTOMER],
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
