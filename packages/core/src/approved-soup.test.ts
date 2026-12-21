import { expect, it } from "vitest";
import {
  APPROVED_SOUP_CONTRACT,
  APPROVE_SOUP_CONTRACT,
  approveSoupMenu,
  listApprovedSoup,
  type ApprovedSoupPort,
  type StoredSoupPlacement,
} from "./approved-soup.js";
import { buildCustomerSeed } from "./customer-days.js";
import { schedulePurchaseEvidence, decideScheduleEntitlement } from "./purchased-days.js";
import { buildRecipeSeed } from "./recipe-seed.js";
import type { ScheduleLine } from "./service-scheduling.js";
import { previewSoupMenu, type SoupMenuPairQuery } from "./soup-menu-preview.js";

const date = "2027-01-08";

function fixture() {
  const sourceRows = [2, 3, 4, 5];
  const customers = {
    list: () =>
      buildCustomerSeed(
        sourceRows.map((sourceRow) => ({
          sourceRow,
          displayName: "Synthetic Recipient",
          days: {
            monday: null,
            tuesday: null,
            wednesday: null,
            thursday: null,
            friday: null,
            saturday: null,
            sunday: null,
            nextMonday: null,
          },
        })),
      ),
  };
  const catalog = {
    list: () =>
      buildRecipeSeed(
        ["Shared", "Other"].map((name, index) => ({
          sourceRow: index + 2,
          englishDishName: name,
          englishRawIngredient: "Water",
          chineseDishName: null,
          rawIngredient: null,
          rawAmount: null,
          cookedIngredient: null,
          cookedAmount: null,
          chineseNote: null,
          englishAmount: null,
          englishNote: null,
        })),
      ).seed.recipes,
  };
  const lines: ScheduleLine[] = sourceRows.map((lineId) => ({
    lineId,
    orderNumber: "SYNTHETIC",
    orderName: "Buyer",
    sku: "SYNTHETIC",
    productName: "Package",
    quantity: 1,
    entitlement: decideScheduleEntitlement(
      schedulePurchaseEvidence("manual", "SYNTHETIC", 1, new Map()),
      { kind: "saved", allowance: 1 },
    ),
    schedule: {
      lineId,
      customerId: `customer:${lineId}`,
      firstServiceDate: date,
      deliveryAllowance: 1,
      skippedDates: [],
      revision: 1,
    },
  }));
  const reads = {
    candidates: () => lines,
    exact: (ids: readonly number[]) => lines.filter(({ lineId }) => ids.includes(lineId)),
  };
  const records: StoredSoupPlacement[] = [];
  const store: ApprovedSoupPort = {
    list: (day) => records.filter((record) => record.date === day),
    insert: (pair) => {
      records.push(...pair);
    },
  };
  const [shared, alternate] = catalog.list();
  if (!shared || !alternate) throw new Error("Synthetic Recipe fixture is missing.");
  const query: SoupMenuPairQuery = {
    date,
    first: { lineId: 2, weekOneConfirmed: true, weekTwoStart: null, portions: 2 },
    second: { lineId: 3, weekOneConfirmed: false, weekTwoStart: date, portions: 3 },
    weekOneRecipeKeys: [shared.sourceKey],
    weekTwoRecipeKeys: [shared.sourceKey],
  };
  const preview = (input: SoupMenuPairQuery, enabled = true, currentMonday?: string) =>
    previewSoupMenu(input, customers, reads, catalog, enabled, currentMonday);

  return {
    query,
    preview,
    alternate: alternate.sourceKey,
    approve: (input: SoupMenuPairQuery, review: string, enabled = true, currentMonday?: string) =>
      approveSoupMenu(
        { query: input, review },
        enabled,
        customers,
        reads,
        catalog,
        store,
        currentMonday,
      ),
    snapshot: () => listApprovedSoup(date, store),
  };
}

async function reviewFrom(result: ReturnType<ReturnType<typeof fixture>["preview"]>) {
  const preview = await result;
  if (preview.outcome !== "pair" || preview.approval === undefined)
    throw new Error("Synthetic Soup preview was incomplete.");
  return preview.approval;
}

it("keeps identity and prep units independent, and rejects a later pair that would replace one placement", async () => {
  const { query, preview, approve, snapshot } = fixture();
  const review = await reviewFrom(preview(query));
  await expect(approve(query, review)).resolves.toEqual({ outcome: "approved" });
  const approved = snapshot();
  expect(approved.placements).toMatchObject([
    {
      customerId: "customer:2",
      orderLineId: 2,
      portions: 2,
      unit: "portion",
      slot: "Soup",
      week: 1,
    },
    {
      customerId: "customer:3",
      orderLineId: 3,
      portions: 3,
      unit: "portion",
      slot: "Soup",
      week: 2,
    },
  ]);
  expect(approved.prep).toMatchObject([{ portions: 5, unit: "portion" }]);

  const reversed = { ...query, first: query.second, second: query.first };
  expect(await reviewFrom(preview(reversed))).toBe(review);
  await expect(approve(reversed, review)).resolves.toEqual({ outcome: "unchanged" });

  const changed = { ...query, second: { ...query.second, lineId: 4 } };
  await expect(approve(changed, await reviewFrom(preview(changed)))).resolves.toEqual({
    outcome: "rejected",
    reason: "An approved Soup placement already exists for this recipient and date.",
  });
  expect(snapshot()).toEqual(approved);
});

it("withholds approval evidence from separate Recipes and rejects an overflowing date total", async () => {
  const { query, preview, approve, alternate, snapshot } = fixture();
  const separate = { ...query, weekTwoRecipeKeys: [alternate] };
  const split = await preview(separate);
  expect(split).toMatchObject({ outcome: "pair", totals: [{ portions: 2 }, { portions: 3 }] });
  expect(split).not.toHaveProperty("approval");
  const unconfigured = await preview(query, false);
  expect(unconfigured).not.toHaveProperty("approval");
  await expect(approve(query, "synthetic", false)).resolves.toMatchObject({ outcome: "rejected" });
  const review = await reviewFrom(preview(query));
  await expect(approve(separate, review)).resolves.toMatchObject({ outcome: "rejected" });
  expect(snapshot().placements).toEqual([]);

  const maximum = {
    ...query,
    first: { ...query.first, portions: Number.MAX_SAFE_INTEGER - 3 },
  };
  await expect(approve(maximum, await reviewFrom(preview(maximum)))).resolves.toEqual({
    outcome: "approved",
  });
  const disjoint = {
    ...query,
    first: { ...query.first, lineId: 4 },
    second: { ...query.second, lineId: 5 },
  };
  await expect(approve(disjoint, await reviewFrom(preview(disjoint)))).resolves.toEqual({
    outcome: "rejected",
    reason: "The approved Soup portions exceed the supported whole number range.",
  });
  expect(snapshot().placements).toHaveLength(2);
  expect(snapshot().prep).toMatchObject([{ portions: Number.MAX_SAFE_INTEGER }]);
});

it("validates the approval and dated placement contracts, including prep units", async () => {
  const { query, preview, approve, snapshot } = fixture();
  const command = { query, review: await reviewFrom(preview(query)) };
  const request = APPROVE_SOUP_CONTRACT.encodeRequest(command);
  expect(APPROVE_SOUP_CONTRACT.parseRequest(request)).toEqual({ ok: true, value: command });
  for (const invalid of [null, { ...command, review: "" }, { ...command, query: query.first }]) {
    expect(
      APPROVE_SOUP_CONTRACT.parseRequest({ ...request, body: JSON.stringify(invalid) }),
    ).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_REQUEST" },
    });
  }
  const result = await approve(query, command.review);
  expect(APPROVE_SOUP_CONTRACT.parseResponse(APPROVE_SOUP_CONTRACT.encodeResponse(result))).toEqual(
    { ok: true, value: result },
  );
  const dateRequest = APPROVED_SOUP_CONTRACT.encodeRequest(date);
  expect(APPROVED_SOUP_CONTRACT.parseRequest(dateRequest)).toEqual({ ok: true, value: date });
  expect(
    APPROVED_SOUP_CONTRACT.parseRequest({ ...dateRequest, body: '"2027-02-29"' }),
  ).toMatchObject({
    ok: false,
    diagnostic: { code: "INVALID_REQUEST" },
  });
  const snapshotResponse = APPROVED_SOUP_CONTRACT.encodeResponse(snapshot());
  expect(APPROVED_SOUP_CONTRACT.parseResponse(snapshotResponse)).toEqual({
    ok: true,
    value: snapshot(),
  });
  for (const [field, replacement] of [
    ['"slot":"Soup"', '"slot":"Snack"'],
    ['"unit":"portion"', '"unit":"tray"'],
    ['"portions":2', '"portions":0'],
    ['"scheduleRevision":1', '"scheduleRevision":0'],
    ['"week":1', '"week":3'],
  ] as const) {
    expect(
      APPROVED_SOUP_CONTRACT.parseResponse({
        ...snapshotResponse,
        body: snapshotResponse.body.replace(field, replacement),
      }),
    ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_RESPONSE" } });
  }
});

it("blocks a historical draft and a previously reviewed draft submitted after the week closes", async () => {
  const { query, preview, approve, snapshot } = fixture();
  const review = await reviewFrom(preview(query));
  const denied = {
    outcome: "rejected",
    reason: "Previous weeks are read-only. Choose the current week or a future week.",
  };
  await expect(preview(query, true, "2027-01-11")).resolves.toEqual(denied);
  await expect(approve(query, review, true, "2027-01-11")).resolves.toEqual(denied);
  expect(snapshot().placements).toHaveLength(0);
});
