export type RecordEdit<T> = Readonly<{
  record: T;
  acknowledged: T;
  attempt: number;
  acknowledgedAttempt: number;
  pending: readonly number[];
  error: string | null;
}>;

export type EditStatus = "saved" | "saving" | "failed" | "unsaved";

export function createRecordEdit<T>(record: T): RecordEdit<T> {
  return {
    record,
    acknowledged: record,
    attempt: 0,
    acknowledgedAttempt: 0,
    pending: [],
    error: null,
  };
}

export function commitRecord<T>(state: RecordEdit<T>, record: T): RecordEdit<T> {
  if (record === state.record) return state;
  return retryRecord({ ...state, record });
}

export function retryRecord<T>(state: RecordEdit<T>): RecordEdit<T> {
  const attempt = state.attempt + 1;
  return { ...state, attempt, pending: [...state.pending, attempt], error: null };
}

export function acknowledgeRecord<T>(
  state: RecordEdit<T>,
  attempt: number,
  record: T,
): RecordEdit<T> {
  const pending = state.pending.filter((value) => value !== attempt);
  if (attempt <= state.acknowledgedAttempt) return { ...state, pending };
  return {
    ...state,
    pending,
    acknowledged: record,
    acknowledgedAttempt: attempt,
    record: attempt === state.attempt ? record : state.record,
    error: attempt === state.attempt ? null : state.error,
  };
}

export function failRecord<T>(state: RecordEdit<T>, attempt: number, error: string): RecordEdit<T> {
  return {
    ...state,
    pending: state.pending.filter((value) => value !== attempt),
    error: attempt === state.attempt ? error : state.error,
  };
}

export function supersedeRecord<T>(state: RecordEdit<T>, attempt: number): RecordEdit<T> {
  return { ...state, pending: state.pending.filter((value) => value !== attempt) };
}

export function recordStatus<T>(state: RecordEdit<T>): EditStatus {
  if (state.acknowledgedAttempt === state.attempt) return "saved";
  if (state.error !== null) return "failed";
  return state.pending.includes(state.attempt) ? "saving" : "unsaved";
}

export type CellDraft = Readonly<{ original: string; value: string }>;
export function beginDraft(value: string): CellDraft {
  return { original: value, value };
}
export function changeDraft(draft: CellDraft, value: string): CellDraft {
  return { ...draft, value };
}
export function draftChanged(draft: CellDraft): boolean {
  return draft.original !== draft.value;
}
