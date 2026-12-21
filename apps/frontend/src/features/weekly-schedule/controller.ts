import { orderRecipientId, type SaveServiceSchedule, type ScheduleLine } from "@lodya/core";

type ScheduleEdit = Readonly<{
  recipient: { customerId: string } | { orderRecipient: string };
  start: string;
  allowance: string;
  confirmed: boolean;
  skips: string;
}>;

export function scheduleOrder(line: ScheduleLine, edit: ScheduleEdit): SaveServiceSchedule {
  const { recipient, start, allowance, confirmed, skips } = edit;
  const purchase = line.entitlement.evidence.purchase;
  return {
    lineId: line.lineId,
    ...("customerId" in recipient
      ? recipient
      : { customerId: orderRecipientId(line.lineId), ...recipient }),
    firstServiceDate: start,
    deliveryAllowance:
      "days" in purchase ? purchase.days : allowance === "" ? null : Number(allowance),
    skippedDates: skips.split(/[\s,]+/).filter(Boolean),
    expectedRevision: line.schedule?.revision ?? null,
    ...(confirmed ? { allocationConfirmed: true } : {}),
  };
}
