import type { OrderSourceRow } from "@lodya/core";

export const ORDER_HEADERS = [
  "orderNumber",
  "customerEmail",
  "firstName",
  "lastName",
  "billingAddress",
  "shippingAddress",
  "phone",
  "lineItemQuantity",
  "lineItemProductName",
  "lineItemSKU",
  "freeTastingDeliveryDate",
  "deliveryDayNextWeek",
  "healthyMealsDeliveryDate",
  "createdOn",
  "sub" + "scriptionDeliveryAddress",
  "sub" + "scriptionCustomerName",
  "healthyMealsNote",
  "freeTasingDueDate",
] as const;

export class WorkbookOrderSheetError extends Error {
  readonly code = "WORKBOOK_ORDER_SHEET_INVALID";
  readonly sheet = "Orders";
  constructor(
    readonly cell: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "WorkbookOrderSheetError";
  }
}

function column(index: number): string {
  return String.fromCharCode("A".charCodeAt(0) + index);
}

function address(index: number, row: number): string {
  return `${column(index)}${row}`;
}

function text(value: unknown, cell: string, required: boolean): string | null {
  if (value === null || value === undefined || value === "") {
    if (!required) return null;
    throw new WorkbookOrderSheetError(cell, `Orders!${cell} must contain text.`);
  }
  if (typeof value !== "string")
    throw new WorkbookOrderSheetError(cell, `Orders!${cell} must contain text.`);
  return value;
}

function date(value: unknown, cell: string, required: boolean, timestamp = false): string | null {
  if (value === null || value === undefined || value === "") {
    if (!required) return null;
    throw new WorkbookOrderSheetError(cell, `Orders!${cell} must contain a date.`);
  }
  if (!(value instanceof Date) || Number.isNaN(value.valueOf()))
    throw new WorkbookOrderSheetError(cell, `Orders!${cell} must contain a valid date.`);
  return timestamp ? value.toISOString() : value.toISOString().slice(0, 10);
}

export function mapOrderSheet(rows: readonly (readonly unknown[])[]): OrderSourceRow[] {
  const header = rows[0];
  if (header === undefined) throw new WorkbookOrderSheetError("A1", "The Orders sheet is empty.");
  ORDER_HEADERS.forEach((expected, index) => {
    if (header[index] !== expected) {
      const cell = address(index, 1);
      throw new WorkbookOrderSheetError(
        cell,
        `Orders!${cell} must have the exact header "${expected}".`,
      );
    }
  });
  return rows.slice(1).map((row, index) => {
    const sourceRow = index + 2;
    const orderNumber = row[0];
    const quantity = row[7];
    if (
      typeof orderNumber !== "number" ||
      !Number.isFinite(orderNumber) ||
      !Number.isInteger(orderNumber)
    )
      throw new WorkbookOrderSheetError(
        `A${sourceRow}`,
        `Orders!A${sourceRow} must contain an integer order number.`,
      );
    if (typeof quantity !== "number" || !Number.isFinite(quantity))
      throw new WorkbookOrderSheetError(
        `H${sourceRow}`,
        `Orders!H${sourceRow} must contain a finite quantity.`,
      );
    return {
      sourceRow,
      orderNumber: String(orderNumber),
      customerEmail: text(row[1], `B${sourceRow}`, true) as string,
      firstName: text(row[2], `C${sourceRow}`, true) as string,
      lastName: text(row[3], `D${sourceRow}`, true) as string,
      billingAddress: text(row[4], `E${sourceRow}`, true) as string,
      shippingAddress: text(row[5], `F${sourceRow}`, false),
      phone: text(row[6], `G${sourceRow}`, true) as string,
      lineItemQuantity: quantity,
      lineItemProductName: text(row[8], `I${sourceRow}`, true) as string,
      lineItemSku: text(row[9], `J${sourceRow}`, true) as string,
      freeTastingDeliveryDate: date(row[10], `K${sourceRow}`, false),
      deliveryDayNextWeek: text(row[11], `L${sourceRow}`, false),
      healthyMealsDeliveryDate: date(row[12], `M${sourceRow}`, false),
      createdOn: date(row[13], `N${sourceRow}`, true, true) as string,
      recurringDeliveryAddress: text(row[14], `O${sourceRow}`, false),
      recurringCustomerName: text(row[15], `P${sourceRow}`, false),
      healthyMealsNote: text(row[16], `Q${sourceRow}`, false),
      freeTastingDueDate: text(row[17], `R${sourceRow}`, false),
    };
  });
}
