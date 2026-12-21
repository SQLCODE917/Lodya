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
