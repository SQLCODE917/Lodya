import { orderRecipientId, type SaveServiceSchedule, type ScheduleLine } from "@lodya/core";

type ScheduleEdit = Readonly<{
  recipient: { customerId: string } | { orderRecipient: string };
  date: string;
  mealPlanDay: number;
}>;

export function scheduleOrder(line: ScheduleLine, edit: ScheduleEdit): SaveServiceSchedule {
  const { recipient, date, mealPlanDay } = edit;
  return {
    lineId: line.lineId,
    ...("customerId" in recipient
      ? recipient
      : { customerId: orderRecipientId(line.lineId), ...recipient }),
    date,
    mealPlanDay,
    expectedRevision: line.schedule?.revision ?? null,
  };
}
