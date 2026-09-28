import {
  INTERNAL_ERROR_FAILURE,
  RUNTIME_STATUS,
  RUNTIME_STATUS_CONTRACT,
  encodeApiFailure,
} from "@lodya/core";
import { describe, expect, it, vi } from "vitest";

import { type NetworkContractError, createFetchExecutor } from "./fetch-executor.js";

describe("Fetch executor", () => {
  it("uses the Core contract for request encoding and response parsing", async () => {
    const response = RUNTIME_STATUS_CONTRACT.encodeResponse(RUNTIME_STATUS);
    const fetchFunction = vi.fn(async () =>
      Promise.resolve(
        new Response(response.body, { status: response.status, headers: response.headers }),
      ),
    );
    const execute = createFetchExecutor(fetchFunction);

    await expect(execute(RUNTIME_STATUS_CONTRACT, undefined)).resolves.toEqual(RUNTIME_STATUS);
    expect(fetchFunction).toHaveBeenCalledWith(RUNTIME_STATUS_CONTRACT.path, {
      method: RUNTIME_STATUS_CONTRACT.method,
      headers: { accept: "application/json" },
    });
  });

  it("rejects a response that fails Core contract parsing", async () => {
    const execute = createFetchExecutor(async () =>
      Promise.resolve(
        new Response('{"status":"wrong"}', {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    await expect(execute(RUNTIME_STATUS_CONTRACT, undefined)).rejects.toMatchObject({
      name: "NetworkContractError",
      code: "NETWORK_CONTRACT_INVALID",
      method: "GET",
      path: "/api/status",
      status: 200,
      diagnosticCode: "INVALID_RESPONSE",
      failure: null,
    } satisfies Partial<NetworkContractError>);
  });

  it("preserves a typed Core failure and reports it through the diagnostic sink", async () => {
    const response = encodeApiFailure(INTERNAL_ERROR_FAILURE);
    const errors: NetworkContractError[] = [];
    const execute = createFetchExecutor(
      async () =>
        new Response(response.body, { status: response.status, headers: response.headers }),
      (error) => {
        if (error.name === "NetworkContractError") errors.push(error as NetworkContractError);
      },
    );

    await expect(execute(RUNTIME_STATUS_CONTRACT, undefined)).rejects.toMatchObject({
      method: "GET",
      path: "/api/status",
      status: 500,
      diagnosticCode: "INTERNAL_ERROR",
      failure: INTERNAL_ERROR_FAILURE,
    });
    expect(errors).toHaveLength(1);
  });

  it("wraps transport failures with request context", async () => {
    const cause = new Error("offline");
    const errors: Error[] = [];
    const execute = createFetchExecutor(
      async () => Promise.reject(cause),
      (error) => errors.push(error),
    );
    await expect(execute(RUNTIME_STATUS_CONTRACT, undefined)).rejects.toMatchObject({
      name: "NetworkTransportError",
      method: "GET",
      path: "/api/status",
      cause,
    });
    expect(errors).toHaveLength(1);
  });
});
