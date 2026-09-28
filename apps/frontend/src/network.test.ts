import { RUNTIME_STATUS, RUNTIME_STATUS_CONTRACT } from "@lodya/core";
import { describe, expect, it, vi } from "vitest";

import { type NetworkContractError, createFetchExecutor } from "./network.js";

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
      diagnosticCode: "INVALID_RESPONSE",
    } satisfies Partial<NetworkContractError>);
  });
});
