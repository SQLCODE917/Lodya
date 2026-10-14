import { PLANNING_DAYS, type Customer } from "@lodya/core";
export function changeCustomerCell(customer: Customer, field: string, value: string): Customer {
  if (field === "displayName")
    return customer.displayName === value ? customer : { ...customer, displayName: value };
  const day = PLANNING_DAYS.find((candidate) => candidate === field);
  if (day === undefined) return customer;
  const number = value === "" ? null : Number(value);
  return customer.days[day] === number
    ? customer
    : { ...customer, days: { ...customer.days, [day]: number } };
}
