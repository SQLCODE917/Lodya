import type { ContractDiagnosticCode, FirstPartyNetworkContract, WireResponse } from "@lodya/core";

export type FetchFunction = (
  input: string,
  init: RequestInit,
) => Promise<Pick<Response, "headers" | "status" | "text">>;

export type NetworkExecutor = <RequestValue, ResponseValue>(
  contract: FirstPartyNetworkContract<RequestValue, ResponseValue>,
  request: RequestValue,
) => Promise<ResponseValue>;

export class NetworkContractError extends Error {
  readonly code = "NETWORK_CONTRACT_INVALID";

  constructor(readonly diagnosticCode: ContractDiagnosticCode) {
    super(`The network response failed contract parsing: ${diagnosticCode}.`);
    this.name = "NetworkContractError";
  }
}

export function createFetchExecutor(fetchFunction: FetchFunction): NetworkExecutor {
  return async <RequestValue, ResponseValue>(
    contract: FirstPartyNetworkContract<RequestValue, ResponseValue>,
    requestValue: RequestValue,
  ): Promise<ResponseValue> => {
    const request = contract.encodeRequest(requestValue);
    const init: RequestInit = { method: request.method, headers: request.headers };
    if (request.body.length > 0) init.body = request.body;
    const response = await fetchFunction(request.path, init);
    const headers: Record<string, string> = {};
    response.headers.forEach((value, name) => {
      headers[name] = value;
    });
    const wireResponse: WireResponse = {
      status: response.status,
      headers,
      body: await response.text(),
    };
    const parsed = contract.parseResponse(wireResponse);
    if (!parsed.ok) throw new NetworkContractError(parsed.diagnostic.code);
    return parsed.value;
  };
}
