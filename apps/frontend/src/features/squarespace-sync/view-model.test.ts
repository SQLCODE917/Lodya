import { it, expect } from "vitest";
import { projectSync } from "./view-model.js";
import { renderFetchDetails } from "./view.js";

it("distinguishes pending, missing credentials, no changes and interrupted imports", () => {
  const state = { ledgerFailed: false } as const;
  const report = {
    changed: false,
    added: 0,
    existing: 3,
    pages: 1,
    testOrders: 1,
    errors: [],
    warnings: [],
  };
  expect(projectSync({ ...state, intake: "pending" })).toMatchObject({
    retry: false,
    pending: true,
  });
  const project = (result: (typeof report & { failure?: string }) | null) =>
    projectSync({
      ...state,
      ledgerFailed: result === null,
      intake: {
        report: result,
        catalog: { status: "updated", mealSkusChanged: true, products: 4, inventory: 12 },
      },
    });
  expect(project(report).message).toBe(
    "Squarespace · No new orders · 3 already saved · 1 test order skipped · 4 products · 12 inventory records",
  );
  expect(project({ ...report, failure: "SQUARESPACE_API_KEY required" }).message).toContain(
    "restart Lodya",
  );
  expect(project({ ...report, added: 2, failure: "page 2" }).message).toContain("2 orders added");
  expect(project(null).message).toContain("Could not refresh");
  for (const result of [report, { ...report, failure: "page 2" }, null]) {
    expect(project(result)).toMatchObject({ retry: result !== report, pending: false });
  }
});

it("distinguishes cached products, absent data, missing keys and a lost response", () => {
  const report = {
    changed: false,
    added: 0,
    existing: 0,
    pages: 1,
    testOrders: 0,
    errors: [],
    warnings: [],
  };
  for (const [catalog, message] of [
    [{ status: "cached", failure: "offline" }, "Using saved products and inventory"],
    [{ status: "unavailable", failure: "offline" }, "No saved catalog"],
    [null, "Could not confirm the catalog"],
  ] as const) {
    const view = projectSync({ intake: { report, catalog }, ledgerFailed: false });
    expect(view.message).toContain(message);
    expect(view.retry).toBe(true);
  }
  const failure = "SQUARESPACE_API_KEY required";
  expect(
    projectSync({
      intake: { report: { ...report, failure }, catalog: { status: "cached", failure } },
      ledgerFailed: false,
    }),
  ).toMatchObject({ attention: true, retry: false });
});
it("groups escaped diagnostics in expandable lists", () => {
  expect(renderFetchDetails([], [])).toBe("");
  const details = renderFetchDetails(["<untrusted>"], ["first", "second"]);
  expect(details).toContain("<summary>1 error</summary>");
  expect(details).toContain("&lt;untrusted&gt;");
  expect(details).toContain("<summary>2 warnings</summary>");
});
