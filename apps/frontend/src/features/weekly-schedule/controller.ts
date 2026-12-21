import { orderRecipientId, type SaveServiceSchedule, type ScheduleLine } from "@lodya/core";

export function scheduleOrder(
  line: ScheduleLine,
  recipient: string,
  start: string,
  allowance: string,
  confirmed: boolean,
): SaveServiceSchedule {
  const purchase = line.entitlement.evidence.purchase;
  return {
    lineId: line.lineId,
    customerId: orderRecipientId(line.lineId),
    orderRecipient: recipient,
    firstServiceDate: start,
    deliveryAllowance: "days" in purchase ? purchase.days : Number(allowance),
    skippedDates: [],
    expectedRevision: null,
    ...(confirmed ? { allocationConfirmed: true } : {}),
  };
}
