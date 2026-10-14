import type { FirstPartyNetworkContract, SaveEnvelope, SaveAcknowledgement } from "@lodya/core";
import type { NetworkExecutor } from "./fetch-executor.js";

export function createSaveSession(editSessionId: string) {
  let sequence = 0;
  return { editSessionId, nextSequence: () => ++sequence };
}

const PAGE_EDIT_SESSION = createSaveSession(globalThis.crypto.randomUUID());

export function createSaveExecutor(execute: NetworkExecutor, session = PAGE_EDIT_SESSION) {
  return async <T, R>(
    contract: FirstPartyNetworkContract<SaveEnvelope<T>, SaveAcknowledgement<R>>,
    record: T,
  ) => {
    const requested = session.nextSequence();
    const acknowledgement = await execute(contract, {
      editSessionId: session.editSessionId,
      sequence: requested,
      record,
    });
    if (acknowledgement.sequence !== requested)
      throw new Error("The save acknowledgement does not match its request sequence.");
    return acknowledgement;
  };
}
