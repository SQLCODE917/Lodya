import { describe, expect, it } from "vitest";

import { projectApplicationNavigation } from "./view-model.js";

describe("Application Navigation View Model", () => {
  it("projects every link and marks only the selected section as current", () => {
    const viewModel = projectApplicationNavigation({ selected: "customer-menus" });

    expect(viewModel.links).toHaveLength(7);
    expect(viewModel.links[0]).toEqual({ label: "Weekly schedule", href: "#week", current: false });
    expect(viewModel.links[3]).toEqual({
      label: "Orders",
      href: "#orders",
      current: false,
    });
    expect(viewModel.links[2]).toEqual({
      label: "Production List",
      href: "#production-list",
      current: false,
    });
    expect(viewModel.links[1]).toEqual({
      label: "Customer Menus",
      href: "#customer-menus",
      current: true,
    });
    expect(viewModel.links[6]).toEqual({
      label: "Free Tastings",
      href: "#free-tastings",
      current: false,
    });
    expect(viewModel.links.filter(({ current }) => current)).toHaveLength(1);
  });
});
