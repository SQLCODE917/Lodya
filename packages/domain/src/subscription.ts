import { type CustomerId, isCustomerId } from "./customer.js";
import { type PlanTemplate, type PlanTemplateId, isPlanTemplateId } from "./plan-template.js";

declare const subscriptionIdBrand: unique symbol;
declare const serviceDateBrand: unique symbol;

export type SubscriptionId = string & { readonly [subscriptionIdBrand]: "SubscriptionId" };
export type ServiceDate = string & { readonly [serviceDateBrand]: "ServiceDate" };

export type Subscription = Readonly<{
  id: SubscriptionId;
  customerId: CustomerId;
  planTemplateId: PlanTemplateId;
  startDate: ServiceDate;
  endDate: ServiceDate;
}>;

export type SubscriptionCandidate = Readonly<{
  id: string;
  customerId: string;
  planTemplateId: string;
  startDate: string;
  endDate: string;
}>;

export type SubscriptionValidationIssue = Readonly<{
  path: string;
  code:
    | "required"
    | "invalid_subscription_id"
    | "invalid_customer_id"
    | "invalid_plan_template_id"
    | "invalid_service_date"
    | "reversed_date_range";
  message: string;
}>;

export type SubscriptionValidationResult =
  | Readonly<{ kind: "valid"; subscription: Subscription }>
  | Readonly<{ kind: "invalid"; issues: readonly SubscriptionValidationIssue[] }>;

export type ServiceDateValidationResult =
  | Readonly<{ kind: "valid"; serviceDate: ServiceDate }>
  | Readonly<{ kind: "invalid"; issues: readonly SubscriptionValidationIssue[] }>;

export type SelectedTemplateDay = Readonly<{
  position: number;
  templateDay: PlanTemplate["templateDays"][number];
}>;

const SUBSCRIPTION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SERVICE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isSubscriptionId(value: string): value is SubscriptionId {
  return SUBSCRIPTION_ID.test(value);
}

export function isServiceDate(value: string): value is ServiceDate {
  const match = SERVICE_DATE.exec(value);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

export function validateServiceDate(value: string): ServiceDateValidationResult {
  if (isServiceDate(value)) {
    return Object.freeze({ kind: "valid", serviceDate: value });
  }
  return invalid([
    {
      path: "/service_date",
      code: "invalid_service_date",
      message: "Service Dates must be real calendar dates in YYYY-MM-DD format.",
    },
  ]);
}

export function validateSubscription(
  candidate: SubscriptionCandidate,
): SubscriptionValidationResult {
  const issues: SubscriptionValidationIssue[] = [];
  validateIdentifier(candidate.id, issues);
  validateCustomerReference(candidate.customerId, issues);
  validatePlanTemplateReference(candidate.planTemplateId, issues);
  validateDate(candidate.startDate, "/start_date", issues);
  validateDate(candidate.endDate, "/end_date", issues);
  if (
    isServiceDate(candidate.startDate) &&
    isServiceDate(candidate.endDate) &&
    candidate.startDate > candidate.endDate
  ) {
    issues.push({
      path: "/end_date",
      code: "reversed_date_range",
      message: "Subscription end date cannot precede its start date.",
    });
  }
  if (issues.length > 0) return invalid(issues);

  return Object.freeze({
    kind: "valid",
    subscription: Object.freeze({
      id: candidate.id as SubscriptionId,
      customerId: candidate.customerId as CustomerId,
      planTemplateId: candidate.planTemplateId as PlanTemplateId,
      startDate: candidate.startDate as ServiceDate,
      endDate: candidate.endDate as ServiceDate,
    }),
  });
}

export function isSubscriptionActive(
  subscription: Subscription,
  serviceDate: ServiceDate,
): boolean {
  return subscription.startDate <= serviceDate && serviceDate <= subscription.endDate;
}

export function subscriptionRangesOverlap(left: Subscription, right: Subscription): boolean {
  return left.startDate <= right.endDate && right.startDate <= left.endDate;
}

export function selectTemplateDay(
  planTemplate: PlanTemplate,
  startDate: ServiceDate,
  serviceDate: ServiceDate,
): SelectedTemplateDay {
  const elapsedDays = calendarOrdinal(serviceDate) - calendarOrdinal(startDate);
  const position =
    ((elapsedDays % planTemplate.templateDays.length) + planTemplate.templateDays.length) %
    planTemplate.templateDays.length;
  const templateDay = planTemplate.templateDays[position] as PlanTemplate["templateDays"][number];
  return Object.freeze({ position, templateDay });
}

export function previousServiceDate(serviceDate: ServiceDate): ServiceDate | null {
  if (serviceDate === "0001-01-01") return null;
  const [yearText, monthText, dayText] = serviceDate.split("-");
  let year = Number(yearText);
  let month = Number(monthText);
  let day = Number(dayText) - 1;
  if (day === 0) {
    month -= 1;
    if (month === 0) {
      year -= 1;
      month = 12;
    }
    day = daysInMonth(year, month);
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` as ServiceDate;
}

function validateIdentifier(id: string, issues: SubscriptionValidationIssue[]): void {
  if (id === "") {
    issues.push({ path: "/id", code: "required", message: "Enter a Subscription identifier." });
  } else if (!isSubscriptionId(id)) {
    issues.push({
      path: "/id",
      code: "invalid_subscription_id",
      message: "Subscription identifiers must be canonical lowercase UUID v4 values.",
    });
  }
}

function validateCustomerReference(
  customerId: string,
  issues: SubscriptionValidationIssue[],
): void {
  if (customerId === "") {
    issues.push({ path: "/customer_id", code: "required", message: "Select a Customer." });
  } else if (!isCustomerId(customerId)) {
    issues.push({
      path: "/customer_id",
      code: "invalid_customer_id",
      message: "Customer references must be canonical lowercase UUID v4 values.",
    });
  }
}

function validatePlanTemplateReference(
  planTemplateId: string,
  issues: SubscriptionValidationIssue[],
): void {
  if (planTemplateId === "") {
    issues.push({
      path: "/plan_template_id",
      code: "required",
      message: "Select a Plan Template.",
    });
  } else if (!isPlanTemplateId(planTemplateId)) {
    issues.push({
      path: "/plan_template_id",
      code: "invalid_plan_template_id",
      message: "Plan Template references must be canonical lowercase UUID v4 values.",
    });
  }
}

function validateDate(
  value: string,
  path: "/start_date" | "/end_date",
  issues: SubscriptionValidationIssue[],
): void {
  if (value === "") {
    issues.push({ path, code: "required", message: "Enter a Service Date." });
  } else if (!isServiceDate(value)) {
    issues.push({
      path,
      code: "invalid_service_date",
      message: "Service Dates must be real calendar dates in YYYY-MM-DD format.",
    });
  }
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function calendarOrdinal(value: ServiceDate): number {
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const precedingYears = year - 1;
  let ordinal =
    precedingYears * 365 +
    Math.floor(precedingYears / 4) -
    Math.floor(precedingYears / 100) +
    Math.floor(precedingYears / 400);
  for (let currentMonth = 1; currentMonth < month; currentMonth += 1) {
    ordinal += daysInMonth(year, currentMonth);
  }
  return ordinal + day;
}

function invalid(
  issues: SubscriptionValidationIssue[],
): Readonly<{ kind: "invalid"; issues: readonly SubscriptionValidationIssue[] }> {
  return Object.freeze({
    kind: "invalid",
    issues: Object.freeze(issues.map((issue) => Object.freeze(issue))),
  });
}
