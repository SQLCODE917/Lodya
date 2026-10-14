import { describe, expect, it } from "vitest";
import {
  acknowledgeRefresh,
  createRefreshState,
  invalidateViews,
  viewIsStale,
  viewVersion,
} from "./refresh-state.js";
describe("View invalidation", () => {
  it("marks only named dependencies stale and preserves writes accepted during a refresh", () => {
    const initial = createRefreshState();
    expect(viewIsStale(initial, "report")).toBe(false);
    const once = invalidateViews(initial, ["report", "menu"]);
    expect(viewIsStale(once, "report")).toBe(true);
    expect(viewIsStale(once, "orders")).toBe(false);
    const version = viewVersion(once, "report");
    const twice = invalidateViews(once, ["report"]);
    const completed = acknowledgeRefresh(twice, "report", version);
    expect(viewIsStale(completed, "report")).toBe(true);
    const latest = acknowledgeRefresh(completed, "report", 2);
    expect(viewIsStale(latest, "report")).toBe(false);
    expect(viewIsStale(acknowledgeRefresh(latest, "report", 1), "report")).toBe(false);
  });
});
