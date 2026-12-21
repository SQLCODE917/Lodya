import { expect, it } from "vitest";
import { SOUP_MENU_PREVIEW_CONTRACT as contract } from "./soup-menu-contract.js";

it("round-trips explicit preview facts and rejects extra or malformed values", () => {
  const query = {
    lineId: 2,
    date: "2027-01-08",
    weekTwoStart: "2027-01-08",
    weekOneConfirmed: false,
    portions: 2,
    weekOneRecipeKeys: ["one"],
    weekTwoRecipeKeys: ["two"],
  };
  const request = contract.encodeRequest(query);
  expect(contract.parseRequest(request)).toEqual({ ok: true, value: query });
  for (const body of [
    { ...query, birthDate: "2026-12-31" },
    { ...query, weekTwoRecipeKeys: [2] },
    { ...query, lineId: 0 },
  ]) {
    expect(contract.parseRequest({ ...request, body: JSON.stringify(body) })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_REQUEST" },
    });
  }
  const value = {
    outcome: "ready",
    draft: {
      date: query.date,
      customerId: "customer:2",
      recipient: "Recipient",
      mealPlanDay: 1,
      week: 2,
      portions: 2,
      recipe: { key: "two", name: "Test soup" },
      issue: null,
    },
  } as const;
  const response = contract.encodeResponse(value);
  expect(contract.parseResponse(response)).toEqual({ ok: true, value });
  expect(
    contract.parseResponse({
      ...response,
      body: JSON.stringify({ ...value, draft: { ...value.draft, week: 5 } }),
    }),
  ).toMatchObject({
    ok: false,
    diagnostic: { code: "INVALID_RESPONSE" },
  });
  const rejected = { outcome: "rejected", reason: "Choose an existing Order Line." } as const;
  expect(contract.parseResponse(contract.encodeResponse(rejected))).toEqual({
    ok: true,
    value: rejected,
  });
});

it("accepts a pair with one date and requires complete nested recipient facts", () => {
  const first = { lineId: 2, weekTwoStart: null, weekOneConfirmed: true, portions: 2 };
  const second = { lineId: 3, weekTwoStart: "2027-01-08", weekOneConfirmed: false, portions: 3 };
  const pair = {
    date: "2027-01-08",
    weekOneRecipeKeys: ["shared"],
    weekTwoRecipeKeys: ["shared"],
    first,
    second,
  };
  const request = contract.encodeRequest(pair);
  expect(contract.parseRequest(request)).toEqual({ ok: true, value: pair });
  for (const body of [
    { ...pair, second: { ...second, date: "2027-01-09" } },
    { ...pair, second: { ...second, portions: undefined } },
    { ...pair, second: { ...second, weekOneConfirmed: "false" } },
  ]) {
    expect(contract.parseRequest({ ...request, body: JSON.stringify(body) })).toMatchObject({
      ok: false,
      diagnostic: { code: "INVALID_REQUEST" },
    });
  }
  const recipe = { key: "shared", name: "Soup" };
  const firstDraft = {
    date: pair.date,
    customerId: "customer:2",
    recipient: "First",
    mealPlanDay: 1,
    week: 1,
    portions: 2,
    recipe,
    issue: null,
  } as const;
  const value = {
    outcome: "pair",
    drafts: [
      firstDraft,
      { ...firstDraft, customerId: "customer:3", recipient: "Second", week: 2, portions: 3 },
    ],
    totals: [{ recipe, portions: 5 }],
  } as const;
  const response = contract.encodeResponse(value);
  expect(contract.parseResponse(response)).toEqual({ ok: true, value });
  expect(
    contract.parseResponse({
      ...response,
      body: JSON.stringify({ ...value, totals: [{ recipe, portions: -5 }] }),
    }),
  ).toMatchObject({ ok: false, diagnostic: { code: "INVALID_RESPONSE" } });
});
