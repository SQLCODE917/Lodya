import type { FirstPartyNetworkContract, SaveEnvelope, SaveAcknowledgement } from "@lodya/core";
import type { NetworkExecutor } from "./fetch-executor.js";

const PAGE_EDIT_SESSION_ID = globalThis.crypto.randomUUID();

export function createSaveExecutor(
  execute: NetworkExecutor,
  editSessionId: string = PAGE_EDIT_SESSION_ID,
) {
  let sequence = 0;
  return <T, R>(
    contract: FirstPartyNetworkContract<SaveEnvelope<T>, SaveAcknowledgement<R>>,
    record: T,
  ) => execute(contract, { editSessionId, sequence: ++sequence, record });
}
