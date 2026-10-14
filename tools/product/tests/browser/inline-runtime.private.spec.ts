import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { fork } from "node:child_process";
import { exchange } from "../smoke/contract-http.mjs";
import {
  LIST_RECIPES_CONTRACT,
  LIST_CUSTOMERS_CONTRACT,
  LIST_MENU_POSITIONS_CONTRACT,
  LOAD_SETTINGS_CONTRACT,
} from "../../../../packages/core/dist/index.js";

test("persists native cell edits through production HTTP, refreshes reports, and survives restart", async ({
  page,
}) => {
  const server = fork(resolve("tools/product/tests/smoke/inline-runtime-server.mjs"), {
    execArgv: [],
    stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
  const nextOrigin = () =>
    new Promise<string>((resolveOrigin, reject) => {
      server.once("message", (value: unknown) => {
        if (
          typeof value === "object" &&
          value !== null &&
          "origin" in value &&
          typeof value.origin === "string"
        )
          resolveOrigin(value.origin);
        else reject(new Error("Expected a temporary runtime origin."));
      });
      server.once("error", reject);
    });
  let origin = await nextOrigin();
  const runtime = {
    get origin() {
      return origin;
    },
    async restart() {
      const ready = nextOrigin();
      server.send("restart");
      origin = await ready;
    },
    async close() {
      const exited = new Promise<void>((resolveExit) => server.once("exit", () => resolveExit()));
      server.send("close");
      await exited;
    },
  };
  try {
    const catalog = await exchange(runtime.origin, LIST_RECIPES_CONTRACT);
    const menu = await exchange(runtime.origin, LIST_MENU_POSITIONS_CONTRACT);
    const customers = await exchange(runtime.origin, LIST_CUSTOMERS_CONTRACT);
    const recipe = catalog.recipes[0];
    const position = menu.menuPositions[0];
    const customer = customers.find(
      (value: { customerId: string }) => value.customerId === position?.customerId,
    );
    if (recipe === undefined || position === undefined || customer === undefined)
      throw new Error("Expected Workbook records for the production edit flow.");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(String(response.status()));
    });
    const navigation = page.getByRole("navigation", { name: "Workbook sections" });
    async function edit(region: string, key: string, field: string, value: string) {
      const cell = page.locator(
        `${region} [data-record-key=${JSON.stringify(key)}][data-field-key=${JSON.stringify(field)}]`,
      );
      await cell.click();
      const input = cell.locator("input, textarea");
      await input.fill(value);
      await input.press("Enter");
      await expect(page.locator(`${region} [data-edit-message]`)).toHaveText("All changes saved.");
    }
    await page.goto(`${runtime.origin}/#recipes`);
    const component = recipe.components[0];
    if (component === undefined) throw new Error("Expected a Recipe ingredient.");
    await edit(
      "#recipe-catalog-view",
      recipe.sourceKey,
      `${component.sourceRow}:englishNote`,
      "Inline persistence verified",
    );
    await navigation.getByRole("link", { name: "Customer Days", exact: true }).click();
    await edit("#customer-days-view", customer.customerId, "displayName", "Inline test customer");
    await edit("#customer-days-view", customer.customerId, "monday", "14");
    await navigation.getByRole("link", { name: "Menu Assignments", exact: true }).click();
    const row = page.locator(
      `#menu-assignments-view [data-record-row=${JSON.stringify(position.menuPositionId)}]`,
    );
    await expect(row.locator("[data-customer-label]")).toHaveText("Inline test customer");
    await edit("#menu-assignments-view", position.menuPositionId, "monday", "Inline test dish");
    await edit("#menu-assignments-view", position.menuPositionId, "displayGroup", "4");
    await navigation.getByRole("link", { name: "Customer Menus", exact: true }).click();
    await expect(page.locator("#customer-menus-view")).toContainText("Inline test customer");
    await expect(page.locator("#customer-menus-view")).toContainText("Inline test dish");
    await navigation.getByRole("link", { name: "Production List", exact: true }).click();
    await expect(page.locator("#production-list-view")).toContainText("Inline test dish");
    await navigation.getByRole("link", { name: "Settings", exact: true }).click();
    await edit("#editable-settings-view", "settings", "healthyMealSkus", "INLINE-TEST-SKU");
    await navigation.getByRole("link", { name: "Healthy Meals", exact: true }).click();
    await expect(page.locator("#healthy-meals-view [data-empty-state]")).toBeVisible();
    await runtime.restart();
    const persistedRecipe = (await exchange(runtime.origin, LIST_RECIPES_CONTRACT)).recipes.find(
      (value: { sourceKey: string }) => value.sourceKey === recipe.sourceKey,
    );
    expect(persistedRecipe?.components[0]?.englishNote).toBe("Inline persistence verified");
    const persistedCustomer = (await exchange(runtime.origin, LIST_CUSTOMERS_CONTRACT)).find(
      (value: { customerId: string }) => value.customerId === customer.customerId,
    );
    expect(persistedCustomer).toMatchObject({
      displayName: "Inline test customer",
      days: { monday: 14 },
    });
    const persistedPosition = (
      await exchange(runtime.origin, LIST_MENU_POSITIONS_CONTRACT)
    ).menuPositions.find(
      (value: { menuPositionId: string }) => value.menuPositionId === position.menuPositionId,
    );
    expect(persistedPosition).toMatchObject({
      displayGroup: 4,
      assignments: { monday: { dishName: "Inline test dish" } },
    });
    const persistedSettings = await exchange(runtime.origin, LOAD_SETTINGS_CONTRACT);
    expect(persistedSettings.settings.healthyMealSkus).toEqual(["INLINE-TEST-SKU"]);
    await page.goto(`${runtime.origin}/#customer-days`);
    await expect(page.locator("#customer-days-view")).toContainText("Inline test customer");
    expect(errors).toEqual([]);
  } finally {
    await runtime.close();
  }
});
