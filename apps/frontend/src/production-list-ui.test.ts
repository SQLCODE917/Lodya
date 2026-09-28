import { deriveProductionList, type MenuPosition, type Recipe } from "@lodya/core";
import { describe, expect, it } from "vitest";

import {
  INITIAL_PRODUCTION_LIST_STATE,
  reduceProductionList,
  renderProductionList,
} from "./production-list-ui.js";

const emptyAssignments = (): MenuPosition["assignments"] => ({
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  nextMonday: null,
});

async function snapshot() {
  const known: Recipe = {
    sourceKey: "zh:Known <Dish>",
    chineseName: "Known <Dish>",
    englishName: "Known & Good",
    firstSourceRow: 2,
    components: [],
  };
  const base = {
    customerId: "customer:2",
    customerDisplayName: "Customer",
    position: 1,
  };
  const positions: MenuPosition[] = [
    {
      ...base,
      menuPositionId: "menu-position:2",
      sourceRow: 2,
      displayGroup: 1,
      assignments: {
        ...emptyAssignments(),
        monday: {
          planningDay: "monday",
          dishName: "Known <Dish>",
          recipeSourceKey: "zh:Known <Dish>",
        },
      },
    },
    {
      ...base,
      menuPositionId: "menu-position:3",
      sourceRow: 3,
      displayGroup: 2,
      assignments: {
        ...emptyAssignments(),
        monday: { planningDay: "monday", dishName: "Missing", recipeSourceKey: null },
      },
    },
  ];
  return deriveProductionList(
    { list: () => positions, find: () => null, replace: () => undefined },
    { list: () => [known], find: () => null, replace: () => undefined },
  );
}

describe("Production List UI", () => {
  it("renders a native day selector and semantic grouped table with warnings", async () => {
    const state = reduceProductionList(INITIAL_PRODUCTION_LIST_STATE, {
      type: "loaded",
      snapshot: await snapshot(),
    }).state;
    const html = renderProductionList(state);
    expect(html).toContain('<select id="production-list-day"');
    expect(html).toContain("<caption>Monday Production List</caption>");
    expect(html).toContain("Known &lt;Dish&gt;");
    expect(html).toContain("Known &amp; Good");
    expect(html).toContain("The dish has no exact Recipe relationship.");
    expect(html).toContain('<th scope="row">Missing</th>');
  });

  it("selects an empty Planning Day without deriving data in the renderer", async () => {
    const loaded = reduceProductionList(INITIAL_PRODUCTION_LIST_STATE, {
      type: "loaded",
      snapshot: await snapshot(),
    }).state;
    const selected = reduceProductionList(loaded, { type: "daySelected", day: "sunday" }).state;
    const html = renderProductionList(selected);
    expect(html).toContain("<caption>Sunday Production List</caption>");
    expect(html).not.toContain("Known &lt;Dish&gt;");
  });

  it("renders loading and failure states", () => {
    expect(renderProductionList(INITIAL_PRODUCTION_LIST_STATE)).toContain("Loading");
    expect(
      renderProductionList(
        reduceProductionList(INITIAL_PRODUCTION_LIST_STATE, { type: "failed" }).state,
      ),
    ).toContain('role="alert"');
  });
});
