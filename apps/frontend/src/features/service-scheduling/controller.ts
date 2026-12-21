import type {
  SaveServiceSchedule,
  ScheduleCustomer,
  ScheduleLine,
  ServiceSchedule,
} from "@lodya/core";

export type SchedulingState = Readonly<{
  customers: readonly ScheduleCustomer[];
  lines: readonly ScheduleLine[];
  selectedLineId: number | null;
  expectedRevision: number | null;
}>;

export const INITIAL_SCHEDULING_STATE: SchedulingState = {
  customers: [],
  lines: [],
  selectedLineId: null,
  expectedRevision: null,
};

export function selectScheduleLine(state: SchedulingState, lineId: number): SchedulingState {
  const line = state.lines.find((line) => line.lineId === lineId);
  return {
    ...state,
    selectedLineId: line?.lineId ?? null,
    expectedRevision: line?.schedule?.revision ?? null,
  };
}

export function acceptSchedule(state: SchedulingState, schedule: ServiceSchedule): SchedulingState {
  return { ...state, expectedRevision: schedule.revision };
}

export function scheduleCommand(
  state: SchedulingState,
  fields: Readonly<{
    customerId: string;
    firstServiceDate: string;
    allowance: string;
    allocationConfirmed?: boolean;
    skips: string;
  }>,
): SaveServiceSchedule | null {
  if (state.selectedLineId === null) return null;
  return {
    lineId: state.selectedLineId,
    expectedRevision: state.expectedRevision,
    ...(fields.allocationConfirmed ? { allocationConfirmed: true as const } : {}),
    customerId: fields.customerId,
    firstServiceDate: fields.firstServiceDate,
    deliveryAllowance: fields.allowance === "" ? null : Number(fields.allowance),
    skippedDates: fields.skips.split(/[\s,]+/).filter(Boolean),
  };
}
