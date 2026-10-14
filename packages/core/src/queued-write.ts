import { contractFailure, type FirstPartyNetworkContract } from "./network-contract.js";

export type SaveEnvelope<T> = Readonly<{ editSessionId: string; sequence: number; record: T }>;
export type SaveAcknowledgement<T> =
  | Readonly<{ outcome: "completed"; sequence: number; result: T }>
  | Readonly<{ outcome: "superseded"; sequence: number }>;

export function completedWrite<T>(sequence: number, result: T): SaveAcknowledgement<T> {
  return { outcome: "completed", sequence, result };
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exact(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return (
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
  );
}

function sequence(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}

export function queuedWriteContract<T, R>(
  contract: FirstPartyNetworkContract<T, R>,
): FirstPartyNetworkContract<SaveEnvelope<T>, SaveAcknowledgement<R>> {
  return Object.freeze({
    method: contract.method,
    path: contract.path,
    allowedMethods: contract.allowedMethods,
    encodeRequest(value: SaveEnvelope<T>) {
      return { ...contract.encodeRequest(value.record), body: JSON.stringify(value) };
    },
    parseRequest(request) {
      let value: unknown;
      try {
        value = JSON.parse(request.body) as unknown;
      } catch {
        return contractFailure("INVALID_JSON", "The save envelope must be valid JSON.");
      }
      if (
        !object(value) ||
        !exact(value, ["editSessionId", "sequence", "record"]) ||
        typeof value.editSessionId !== "string" ||
        value.editSessionId.trim().length === 0 ||
        !sequence(value.sequence)
      ) {
        return contractFailure("INVALID_REQUEST", "The save envelope has an invalid shape.");
      }
      const parsed = contract.parseRequest({ ...request, body: JSON.stringify(value.record) });
      return parsed.ok
        ? {
            ok: true,
            value: {
              editSessionId: value.editSessionId,
              sequence: value.sequence,
              record: parsed.value,
            },
          }
        : parsed;
    },
    encodeResponse(value: SaveAcknowledgement<R>) {
      const response =
        value.outcome === "completed"
          ? contract.encodeResponse(value.result)
          : {
              status: 200,
              headers: { "content-type": "application/json; charset=utf-8" },
              body: "",
            };
      return { ...response, body: JSON.stringify(value) };
    },
    parseResponse(response) {
      if (
        !Object.entries(response.headers).some(
          ([key, value]) =>
            key.toLowerCase() === "content-type" &&
            value.toLowerCase().startsWith("application/json"),
        )
      ) {
        return contractFailure(
          "INVALID_RESPONSE",
          "The save acknowledgement content type is invalid.",
        );
      }
      let value: unknown;
      try {
        value = JSON.parse(response.body) as unknown;
      } catch {
        return contractFailure("INVALID_JSON", "The save acknowledgement must be valid JSON.");
      }
      if (!object(value) || !sequence(value.sequence))
        return contractFailure(
          "INVALID_RESPONSE",
          "The save acknowledgement has an invalid sequence.",
        );
      if (
        value.outcome === "superseded" &&
        exact(value, ["outcome", "sequence"]) &&
        response.status === 200
      ) {
        return { ok: true, value: { outcome: "superseded", sequence: value.sequence } };
      }
      if (value.outcome !== "completed" || !exact(value, ["outcome", "sequence", "result"]))
        return contractFailure(
          "INVALID_RESPONSE",
          "The save acknowledgement has an invalid shape.",
        );
      const parsed = contract.parseResponse({ ...response, body: JSON.stringify(value.result) });
      return parsed.ok ? { ok: true, value: completedWrite(value.sequence, parsed.value) } : parsed;
    },
  });
}
