import { describe, expect, it } from "vitest";

import { projectApplicationNavigation } from "./view-model.js";

describe("Application Navigation View Model", () => {
  it("projects every link and marks only the selected section as current", () => {
    const viewModel = projectApplicationNavigation({ selected: "menu-assignments" });

    expect(viewModel.links).toHaveLength(10);
    expect(viewModel.links[1]).toEqual({ label: "Status", href: "#status", current: false });
    expect(viewModel.links[3]).toEqual({
      label: "Orders",
      href: "#orders",
      current: false,
    });
    expect(viewModel.links[4]).toEqual({
      label: "Service Scheduling",
      href: "#service-scheduling",
      current: false,
    });
    expect(viewModel.links[5]).toEqual({
      label: "Menu Assignments",
      href: "#menu-assignments",
      current: true,
    });
    expect(viewModel.links[9]).toEqual({
      label: "Free Tastings",
      href: "#free-tastings",
      current: false,
    });
    expect(viewModel.links.filter(({ current }) => current)).toHaveLength(1);
  });
});
