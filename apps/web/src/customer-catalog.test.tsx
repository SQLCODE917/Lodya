// @vitest-environment jsdom

import type { CustomerJson } from "@lodya/api-contracts";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CustomerApiClient, CustomerWriteResult } from "./customer-api-client.js";
import { CustomerCatalog } from "./customer-catalog.js";

const CUSTOMER: CustomerJson = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  display_name: "Ada Customer",
  constraints: [{ constraint_tag: "NO_PORK" }],
};
const NEW_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

afterEach(cleanup);

describe("Customer Catalog", () => {
  it("shows loading, empty, and load-error states", async () => {
    const first = deferred<readonly CustomerJson[]>();
    const { rerender } = render(
      <CustomerCatalog client={makeClient({ listCustomers: vi.fn(() => first.promise) })} />,
    );
    expect(screen.getByRole("status").textContent).toContain("Loading Customers");
    first.resolve([]);
    expect(await screen.findByText("No Customers have been added.")).toBeTruthy();

    rerender(
      <CustomerCatalog
        client={makeClient({ listCustomers: vi.fn().mockRejectedValue(new Error("offline")) })}
      />,
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Customers could not be loaded from the local API.",
    );
  });

  it("generates an ID, prevents duplicate submission, and refreshes after create", async () => {
    const created = { ...CUSTOMER, id: NEW_ID };
    const createResult = deferred<CustomerWriteResult>();
    const listCustomers = vi.fn<CustomerApiClient["listCustomers"]>();
    listCustomers.mockResolvedValueOnce([]).mockResolvedValueOnce([created]);
    const createCustomer = vi.fn<CustomerApiClient["createCustomer"]>(() => createResult.promise);
    const user = userEvent.setup();
    render(
      <CustomerCatalog
        client={makeClient({ listCustomers, createCustomer })}
        createCustomerId={() => NEW_ID}
      />,
    );
    await screen.findByText("No Customers have been added.");

    expect((screen.getByLabelText("Customer identifier") as HTMLInputElement).value).toBe(NEW_ID);
    await user.type(screen.getByLabelText("Customer display name"), CUSTOMER.display_name);
    screen.getByRole("button", { name: "Add Customer Constraint" }).focus();
    await user.keyboard("[Enter]");
    await user.type(screen.getByLabelText("Customer Constraint 1"), "NO_PORK");
    screen.getByRole("button", { name: "Create Customer" }).focus();
    await user.keyboard("[Enter]");
    const saving = screen.getByRole("button", { name: "Saving…" }) as HTMLButtonElement;
    expect(saving.disabled).toBe(true);
    await user.click(saving);
    expect(createCustomer).toHaveBeenCalledTimes(1);

    createResult.resolve({ kind: "success", customer: created });
    expect(await screen.findByText(CUSTOMER.display_name)).toBeTruthy();
    expect(listCustomers).toHaveBeenCalledTimes(2);
    expect(createCustomer).toHaveBeenCalledWith(created);
  });

  it("associates API issues with fields and preserves submitted values", async () => {
    const createCustomer = vi.fn<CustomerApiClient["createCustomer"]>().mockResolvedValue({
      kind: "error",
      error: {
        code: "INVALID_CUSTOMER",
        message: "Customer is invalid.",
        issues: [
          { path: "/display_name", code: "invalid", message: "Remove outer spaces." },
          {
            path: "/constraints/0/constraint_tag",
            code: "invalid",
            message: "Use uppercase tags.",
          },
        ],
      },
    });
    const user = userEvent.setup();
    render(
      <CustomerCatalog client={makeClient({ createCustomer })} createCustomerId={() => NEW_ID} />,
    );
    await screen.findByText("No Customers have been added.");
    await user.type(screen.getByLabelText("Customer display name"), " Ada ");
    await user.click(screen.getByRole("button", { name: "Add Customer Constraint" }));
    await user.type(screen.getByLabelText("Customer Constraint 1"), "lowercase");
    await user.click(screen.getByRole("button", { name: "Create Customer" }));

    expect(await screen.findByText("Remove outer spaces.")).toBeTruthy();
    expect(screen.getByText("Use uppercase tags.")).toBeTruthy();
    expect((screen.getByLabelText("Customer display name") as HTMLInputElement).value).toBe(
      " Ada ",
    );
    expect((screen.getByLabelText("Customer Constraint 1") as HTMLInputElement).value).toBe(
      "lowercase",
    );
    expect(screen.getByLabelText("Customer display name").getAttribute("aria-describedby")).toBe(
      "customer-error--display_name",
    );
  });

  it("loads an existing Customer, updates mutable fields, and refreshes", async () => {
    const updated = { ...CUSTOMER, display_name: "Ada Updated", constraints: [] };
    const listCustomers = vi.fn<CustomerApiClient["listCustomers"]>();
    listCustomers.mockResolvedValueOnce([CUSTOMER]).mockResolvedValueOnce([updated]);
    const updateCustomer = vi.fn<CustomerApiClient["updateCustomer"]>().mockResolvedValue({
      kind: "success",
      customer: updated,
    });
    const user = userEvent.setup();
    render(<CustomerCatalog client={makeClient({ listCustomers, updateCustomer })} />);
    await screen.findByText(CUSTOMER.display_name);
    await user.click(screen.getByRole("button", { name: `Edit ${CUSTOMER.display_name}` }));
    const name = screen.getByLabelText("Customer display name");
    await user.clear(name);
    await user.type(name, updated.display_name);
    await user.click(screen.getByRole("button", { name: "Remove Customer Constraint 1" }));
    expect((screen.getByLabelText("Customer identifier") as HTMLInputElement).readOnly).toBe(true);
    await user.click(screen.getByRole("button", { name: "Update Customer" }));

    expect(await screen.findByText(updated.display_name)).toBeTruthy();
    expect(updateCustomer).toHaveBeenCalledWith(CUSTOMER.id, {
      display_name: updated.display_name,
      constraints: [],
    });
  });

  it("supports labelled removal, keyboard focus, and retained form on request failure", async () => {
    const user = userEvent.setup();
    render(
      <CustomerCatalog
        client={makeClient({ createCustomer: vi.fn().mockRejectedValue(new Error("offline")) })}
        createCustomerId={() => NEW_ID}
      />,
    );
    await screen.findByText("No Customers have been added.");
    await user.click(screen.getByRole("button", { name: "Add Customer Constraint" }));
    await user.type(screen.getByLabelText("Customer Constraint 1"), "NO_PORK");
    await user.click(screen.getByRole("button", { name: "Remove Customer Constraint 1" }));
    expect(screen.queryByLabelText("Customer Constraint 1")).toBeNull();
    await user.type(screen.getByLabelText("Customer display name"), "Ada");
    await user.click(screen.getByRole("button", { name: "Create Customer" }));
    expect(
      await screen.findByText("The Customer request could not reach the local API."),
    ).toBeTruthy();
    expect((screen.getByLabelText("Customer display name") as HTMLInputElement).value).toBe("Ada");
    screen.getByRole("button", { name: "New Customer" }).focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText("Customer identifier"));
  });
});

function makeClient(overrides: Partial<CustomerApiClient> = {}): CustomerApiClient {
  return {
    listCustomers: async () => [],
    createCustomer: async (customer) => ({ kind: "success", customer }),
    updateCustomer: async (id, customer) => ({ kind: "success", customer: { id, ...customer } }),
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
