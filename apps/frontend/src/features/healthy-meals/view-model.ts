import { contactLabel, destinationLabel, reviewLabel } from "../../shared/presentation/delivery.js";
import type { HealthyMealRow } from "@lodya/core";

import type { HealthyMealsState } from "./controller.js";

export type HealthyMealsViewModel = Readonly<{
  phase: HealthyMealsState["phase"];
  rows: readonly Readonly<{
    line: string;
    role: string;
    destination: string;
    source: string;
    review: string;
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
    line: String(row.sourceRow),
    role: contactLabel(row.contactRole),
    destination: row.destination.address ?? "—",
    source: destinationLabel(row.destination.source),
    review: reviewLabel(row.reviewFields),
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
