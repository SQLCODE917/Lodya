import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";

test("schedules an order by alternate name, edits one shared Monday and preserves the purchased count", async ({
  page,
}) => {
  const dir = await mkdtemp(join(tmpdir(), "lodya-week-"));
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import {startLodyaRuntime} from "./apps/backend/dist/local-runtime.js";
  const runtime=await startLodyaRuntime({
    databasePath:process.argv[1],port:0,today:()=>"2026-12-16",
    packageRules:new Map([["PLAN",{kind:"fixed",days:8}]]),
    squarespace:{apiKey:"simulated",request:async(input)=>{
      const key=String(input).split("/").at(-1);
      if(key!=="orders"){
       const data=key==="store_pages"?{storePages:[{id:"p",urlSlug:"meal-order",isEnabled:true}]}:key==="products"?{products:[{id:"a",name:"Meal",isVisible:false,storePageId:"p",variants:[{id:"v",sku:"SQ6072850"}]}]}:{inventory:[{variantId:"v",sku:"SQ6072850",quantity:0,isUnlimited:false}]};
       return Response.json({...data,pagination:{hasNextPage:false}});
      }
      return Response.json({
      result:[{id:"sample",orderNumber:"1001",createdOn:"2026-12-14T12:00:00Z",
        billingAddress:{firstName:"Jamie",lastName:"Buyer"},shippingAddress:{firstName:"Sky",lastName:"Reed"},
        lineItems:[{sku:"PLAN",quantity:1,productName:"Meal plan",customizations:[{label:"姓名 Name",value:"Max Helper"}]}]},
      ...["2026-12-18","2026-12-24"].map((date,index)=>({id:"tasting-"+index,orderNumber:"90"+index,createdOn:date+"T12:00:00Z",billingAddress:{firstName:"Guest"+index,lastName:"Test"},lineItems:[{sku:"SQ6072850",quantity:1,productName:"Tasting",customizations:[{label:"送餐日期 Meal Delivery Date",value:date}]}]}))],
      pagination:{hasNextPage:false}})}}
  });

    console.log(runtime.origin);
    process.on("SIGTERM",async()=>{await runtime.close();process.exit(0);});
  `,
      join(dir, "week.sqlite"),
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  try {
    await page.clock.setFixedTime(new Date("2026-12-16T12:00:00Z"));
    await page.goto(String((await once(child.stdout, "data"))[0]).trim());
    const week = page.locator("#week");
    await expect(week.locator("[data-week-range]")).toHaveText("December 14 – December 21, 2026");
    await expect(page.locator("#order-fetch-progress")).toBeHidden();
    await expect(page.locator("#order-fetch-status")).toContainText("1 product");
    await week.getByRole("searchbox").fill("jamie");
    await week.getByRole("button", { name: /Sky Reed/ }).click();
    await week.getByLabel("Customer name").selectOption({ label: "Sky Reed" });
    await expect(week.getByText("8 deliveries")).toBeVisible();
    const plan = week.locator("[data-plan]");
    await expect(plan).toBeDisabled();
    let release = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/service-schedules", async (route) => {
      await hold;
      await route.continue();
    });
    await week.getByRole("button", { name: "Add to schedule" }).click();
    await expect(week.locator("[data-week-message]")).toHaveText("Saving schedule…");
    await expect(plan).toBeDisabled();
    release();
    const row = week.getByRole("row", { name: /Sky Reed/ });
    const cell = (date: string) => row.locator(`[data-field-key="${date}"]`);
    const value = (date: string) => cell(date).locator("[data-cell-value]");
    const edit = async (date: string, day: string) => {
      await cell(date).click();
      await cell(date).getByRole("textbox").fill(day);
      await cell(date).getByRole("textbox").press("Enter");
    };
    await expect(row.locator("td")).toHaveCount(8);
    await expect(plan).toBeEnabled();
    await expect(row.getByLabel("No Sunday service")).toBeEmpty();
    await expect(value("2026-12-21")).toHaveText("7");
    await cell("2026-12-15").click();
    await page.keyboard.press("Delete");
    await expect(plan).toBeDisabled();
    await page.keyboard.press("Tab");
    await expect(cell("2026-12-16").getByRole("textbox")).toHaveValue("2");
    await page.keyboard.press("ArrowRight");
    await expect(cell("2026-12-17").getByRole("textbox")).toBeFocused();
    await page.keyboard.press("Delete");
    await page.keyboard.press("Escape");
    await expect(cell("2026-12-17").getByRole("textbox")).toHaveValue("3");
    await expect(value("2026-12-21")).toHaveText("6");
    await edit("2026-12-21", "");
    await expect(value("2026-12-21")).toBeEmpty();
    await week.getByRole("button", { name: "Next week" }).click();
    await expect(value("2026-12-21")).toBeEmpty();
    await expect(value("2026-12-22")).toHaveText("6");
    await expect(value("2026-12-24")).toHaveText("8");
    await expect(value("2026-12-25")).toBeEmpty();
    await edit("2026-12-21", "6");
    await expect(value("2026-12-22")).toHaveText("7");
    await edit("2026-12-21", "9");
    await expect(week.getByText("Enter a meal day from 1 to 8.")).toBeVisible();
    await week.getByRole("button", { name: "Previous week" }).click();
    await expect(value("2026-12-21")).toHaveText("6");
    await page.reload();
    await expect(value("2026-12-15")).toBeEmpty();
    await expect(value("2026-12-21")).toHaveText("6");
    await edit("2026-12-14", "");
    await expect(value("2026-12-16")).toHaveText("1");
    await edit("2026-12-16", "3");
    await expect(value("2026-12-17")).toHaveText("4");
    await week.getByRole("button", { name: "Next week" }).dblclick();
    await expect(week.locator("[data-week-range]")).toHaveText(
      "December 28, 2026 – January 4, 2027",
    );
    await week.getByRole("button", { name: "Today" }).click();
    await expect(value("2026-12-16")).toHaveText("3");
    const second = await page.context().newPage();
    await second.clock.setFixedTime(new Date("2026-12-16T12:00:00Z"));
    await second.goto(page.url());
    const other = second.locator('#week [data-field-key="2026-12-17"] [data-cell-value]');
    await expect(other).toHaveText("4");
    await edit("2026-12-16", "");
    await expect(other).toHaveText("3");
    await second.close();

    const open = async (name: string) =>
      page.getByRole("navigation").getByRole("link", { name, exact: true }).click();
    await week.getByRole("button", { name: "Previous week" }).click();
    await expect(week.locator("[data-week-history]")).toBeVisible();
    await expect(week.locator("[data-plan]")).toBeHidden();
    await expect(row.locator("td").last()).toHaveText("1");
    await expect(week.locator("[data-edit-cell]")).toHaveCount(0);
    await expect(week.locator('input[type="search"]')).toBeHidden();
    await open("Healthy Meals");
    const planning = page.locator("#healthy-meals [data-planning-week]");
    await expect(planning).toHaveText("December 14 – December 21, 2026");
    for (const name of ["Free Tastings", "Healthy Meals"]) {
      await open(name);
      await expect(page.getByRole("row", { name: /Guest0/ })).toBeVisible();
      await expect(page.getByRole("row", { name: /Guest1/ })).toHaveCount(0);
    }
    await open("Weekly schedule");
    await week.getByRole("button", { name: "Today" }).click();
    await week.getByRole("button", { name: "Next week" }).click();
    await open("Healthy Meals");
    await expect(planning).toHaveText("December 21 – December 28, 2026");
    for (const name of ["Free Tastings", "Healthy Meals"]) {
      await open(name);
      await expect(page.getByRole("row", { name: /Guest1/ })).toBeVisible();
      await expect(page.getByRole("row", { name: /Guest0/ })).toHaveCount(0);
    }
    await open("Weekly schedule");
    await week.getByRole("button", { name: "Plan", exact: true }).click();
    await expect(page).toHaveURL(/#customer-menus$/);
    await expect(page.locator("#customer-menus [data-planning-week]")).toHaveText(
      "December 21 – December 28, 2026",
    );
    await expect(page.locator("[data-plan-result]")).toContainText("not implemented");
    await open("Production List");
    await expect(page.locator("#production-list [data-planning-week]")).toHaveText(
      "December 21 – December 28, 2026",
    );
    await expect(page.getByRole("heading", { name: "No approved menu" })).toBeVisible();
    await open("Weekly schedule");
    await week.getByRole("button", { name: "Today" }).click();
    await open("Customer Menus");
    await expect(page.locator("[data-plan-result]")).toContainText("No draft for this week");
    await open("Healthy Meals");
    await page.reload();
    await expect(planning).toHaveText("December 14 – December 21, 2026");
  } finally {
    if (child.exitCode === null) {
      const closed = once(child, "exit");
      child.kill();
      await closed;
    }
    await rm(dir, { recursive: true, force: true });
  }
});
