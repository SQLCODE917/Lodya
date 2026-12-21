import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { fork } from "node:child_process";
import { exchange } from "../smoke/contract-http.mjs";
import { LIST_RECIPES_CONTRACT } from "../../../../packages/core/dist/index.js";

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
    const recipe = catalog.recipes[0];
    if (recipe === undefined)
      throw new Error("Expected Workbook records for the production edit flow.");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(String(response.status()));
    });
    const navigation = page.getByRole("navigation", { name: "Kitchen navigation" });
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
    await navigation.getByRole("link", { name: "Healthy Meals", exact: true }).click();
    await expect(page.locator("#healthy-meals-view [data-empty-state]")).toContainText(
      "needs a saved Squarespace catalog",
    );
    await runtime.restart();
    const persistedRecipe = (await exchange(runtime.origin, LIST_RECIPES_CONTRACT)).recipes.find(
      (value: { sourceKey: string }) => value.sourceKey === recipe.sourceKey,
    );
    expect(persistedRecipe?.components[0]?.englishNote).toBe("Inline persistence verified");
    expect(errors).toEqual([]);
  } finally {
    await runtime.close();
  }
});
