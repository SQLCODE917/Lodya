import assert from "node:assert/strict";
import { test } from "node:test";
import rules from "../../fixtures/package-rules.json" with { type: "json" };
import { loadContract } from "../../fixtures/squarespace/contract.mjs";
import { pageFiles, readPage } from "../../fixtures/squarespace/pages.mjs";
import { checkCollection } from "../../fixtures/squarespace/order-links.mjs";
import { checkScenario } from "./check-orders.mjs";
import { scenarios } from "./order-scenarios.mjs";

const validate = loadContract();
function orders(file) {
  const page = readPage("getOrders", file);
  assert.equal(validate("getOrders", page), null);
  return page;
}

for (const scenario of scenarios) {
  test(`Orders preserve ${scenario.name}`, () => {
    const page = orders(scenario.file);
    assert.equal(checkScenario(scenario, page, rules), null);
  });
}

test("all Order pages are independent, terminal and consistent across purchases", () => {
  const pages = pageFiles("getOrders").map((file) => {
    const first = orders(file);
    const original = JSON.stringify(first);
    assert.equal(first.pagination.hasNextPage, false);
    assert.ok(first.result.length);
    first.result[0].lineItems[0].id = "changed";
    const second = orders(file);
    assert.ok(JSON.stringify(second) === original, "page changed across reads");
    return second;
  });
  assert.equal(checkCollection(pages), null);
  const expectedRules = scenarios
    .flatMap((scenario) => scenario.orders.flatMap((order) => order.lineItems ?? []))
    .filter((line) => line.rule);
  assert.ok(
    Array.isArray(rules) && rules.length === expectedRules.length,
    "unexpected package rule count",
  );
});

const weekdays = scenarios.find((s) => s.name === "independent weekdays");

test("each weekday follows its line ID when the two lines change position", () => {
  const page = orders(weekdays.file);
  page.result[0].lineItems.reverse();
  assert.equal(checkScenario(weekdays, page, rules), null);
});

function reject(scenario, mutate, code, pointer) {
  const page = orders(scenario.file);
  assert.equal(checkScenario(scenario, page, rules), null);
  mutate(page.result);
  assert.equal(validate("getOrders", page), null);
  assert.deepEqual(checkScenario(scenario, page, rules), {
    scenario: scenario.name,
    code,
    pointer,
  });
}

test("a valid response can break line identity, references or weekday evidence", () => {
  const second = "/result/0/lineItems/1";
  reject(
    weekdays,
    ([order]) => {
      order.lineItems[1].id = order.lineItems[0].id;
    },
    "DUPLICATE_ID",
    `${second}/id`,
  );
  reject(weekdays, ([order]) => order.lineItems.pop(), "MISSING_RECORD", "/result/0/lineItems");
  for (const key of ["sku", "variantId", "productId"]) {
    reject(
      weekdays,
      ([order]) => {
        order.lineItems[1][key] = "other";
      },
      "REFERENCE_MISMATCH",
      `${second}/${key}`,
    );
  }
  reject(
    weekdays,
    ([order]) => {
      order.lineItems[1].customizations[0].value = "Monday";
    },
    "SCENARIO_MISMATCH",
    `${second}/customizations/0/value`,
  );
  reject(
    weekdays,
    ([order]) => {
      order.lineItems[1].customizations = [];
    },
    "SCENARIO_MISMATCH",
    `${second}/customizations`,
  );
  reject(weekdays, (orders) => orders.shift(), "MISSING_RECORD", "/result");
});

test("a duplicate Order or number across pages points to the second occurrence", () => {
  for (const key of ["id", "orderNumber"]) {
    const pages = [orders("two-services.json"), orders(weekdays.file)];
    assert.equal(checkCollection(pages), null);
    pages[1].result[0][key] = pages[0].result[0][key];
    assert.equal(validate("getOrders", pages[1]), null);
    assert.deepEqual(checkCollection(pages), {
      scenario: "order collection",
      code: "DUPLICATE_ID",
      pointer: `/result/0/${key}`,
    });
  }
});

test("a contact mismatch reports only a fixed scenario, code and pointer", () => {
  const gift = scenarios.find((s) => s.name === "gift delivery");
  reject(
    gift,
    (rows) => {
      rows[2].customerEmail = "private@example.test";
    },
    "SCENARIO_MISMATCH",
    "/result/2/customerEmail",
  );
});

test("swapping review and quantity rules cannot pass with the same purchased quantity", () => {
  const days = scenarios.find((s) => s.name === "day pricing");
  const page = orders(days.file);
  assert.equal(checkScenario(days, page, rules), null);
  const swapped = structuredClone(rules);
  for (const { rule } of swapped) {
    if (rule.kind === "quantity") rule.kind = "review";
    else if (rule.kind === "review") rule.kind = "quantity";
  }
  assert.deepEqual(checkScenario(days, page, swapped), {
    scenario: days.name,
    code: "REFERENCE_MISMATCH",
    pointer: "/result/2/lineItems/0/sku",
  });
});

test("a phone copied to another recipient and a trimmed historical label fail independently", () => {
  const recipients = scenarios.find((s) => s.name === "multiple recipients");
  reject(
    recipients,
    (rows) => {
      const [first, second] = rows[2].lineItems;
      first.customizations.unshift(second.customizations.find((x) => x.label === "电话 Phone"));
    },
    "SCENARIO_MISMATCH",
    "/result/2/lineItems/0/customizations/0/value",
  );
  const choices = scenarios.find((s) => s.name === "other choices");
  reject(
    choices,
    (rows) => {
      const field = rows[2].lineItems[1].customizations.find(
        (x) => x.label === "饮食偏好 Food Preference ",
      );
      field.label = field.label.trim();
    },
    "SCENARIO_MISMATCH",
    "/result/2/lineItems/1/customizations",
  );
});

test("a variant must keep its product and SKU across pages", () => {
  const pages = [orders("people.json"), orders(weekdays.file)];
  assert.equal(checkCollection(pages), null);
  pages[1].result[0].lineItems[0].sku = "changed";
  assert.equal(validate("getOrders", pages[1]), null);
  assert.deepEqual(checkCollection(pages), {
    scenario: "order collection",
    code: "REFERENCE_MISMATCH",
    pointer: "/result/0/lineItems/0/sku",
  });
});
