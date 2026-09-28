import type { HealthyMealRow } from "@lodya/core";

import type { HealthyMealsState } from "./controller.js";

export type HealthyMealsViewModel = Readonly<{
  phase: HealthyMealsState["phase"];
  rows: readonly Readonly<{
    firstName: string;
    lastName: string;
    shippingAddress: string;
    phone: string;
    orderNumber: string;
    healthyMealsDeliveryDate: string;
    healthyMealsNote: string;
    lineItemProductName: string;
    lineItemQuantity: string;
  }>[];
}>;

function display(value: string | null): string {
  return value ?? "";
}

function projectRow(row: HealthyMealRow): HealthyMealsViewModel["rows"][number] {
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    shippingAddress: display(row.shippingAddress),
    phone: row.phone,
    orderNumber: row.orderNumber,
    healthyMealsDeliveryDate: display(row.healthyMealsDeliveryDate),
    healthyMealsNote: display(row.healthyMealsNote),
    lineItemProductName: row.lineItemProductName,
    lineItemQuantity: String(row.lineItemQuantity),
  };
}

export function projectHealthyMeals(state: HealthyMealsState): HealthyMealsViewModel {
  return { phase: state.phase, rows: state.rows.map(projectRow) };
}
