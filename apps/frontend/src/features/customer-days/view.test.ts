import { describe, expect, it } from "vitest";
import { renderCustomerDays } from "./view.js";
import type { CustomerDaysViewModel } from "./view-model.js";
const vm: CustomerDaysViewModel = {
  phase: "ready",
  headings: ["Customer", "Monday"],
  rows: [
    {
      recordKey: "customer",
      cells: [
        {
          recordKey: "customer",
          key: "displayName",
          label: "Customer name",
          value: "<Name>",
          required: true,
        },
      ],
    },
  ],
};
describe("Customer Days Renderer", () => {
  it("renders a semantic editable table without Save actions", () => {
    const html = renderCustomerDays(vm);
    expect(html).toContain("<caption>Customer Meal Plan Days</caption>");
    expect(html).toContain("&lt;Name&gt;");
    expect(html).toContain("data-edit-cell");
    expect(html).not.toContain('type="submit"');
    expect(html).not.toContain("Action");
  });
  it("renders all page states", () => {
    expect(renderCustomerDays({ ...vm, phase: "loading" })).toContain("Loading");
    expect(renderCustomerDays({ ...vm, phase: "failed" })).toContain('role="alert"');
    expect(renderCustomerDays({ ...vm, rows: [] })).toContain("data-empty-state");
  });
});
