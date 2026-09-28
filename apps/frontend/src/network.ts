import {
  parseApiFailure,
  type ApiFailure,
  type ContractDiagnosticCode,
  type FirstPartyNetworkContract,
  type WireResponse,
} from "@lodya/core";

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

  constructor(
    readonly method: string,
    readonly path: string,
    readonly status: number,
    readonly diagnosticCode: ContractDiagnosticCode,
    readonly failure: ApiFailure | null,
  ) {
    super(`The network response failed contract parsing: ${diagnosticCode}.`);
    this.name = "NetworkContractError";
  }
}

export class NetworkTransportError extends Error {
  readonly code = "NETWORK_TRANSPORT_FAILED";

  constructor(
    readonly method: string,
    readonly path: string,
    options: ErrorOptions,
  ) {
    super(`The ${method} request to ${path} failed.`, options);
    this.name = "NetworkTransportError";
  }
}

export type NetworkDiagnosticSink = (error: NetworkContractError | NetworkTransportError) => void;

const SILENT_DIAGNOSTIC_SINK: NetworkDiagnosticSink = () => undefined;

export function createFetchExecutor(
  fetchFunction: FetchFunction,
  report: NetworkDiagnosticSink = SILENT_DIAGNOSTIC_SINK,
): NetworkExecutor {
  return async <RequestValue, ResponseValue>(
    contract: FirstPartyNetworkContract<RequestValue, ResponseValue>,
    requestValue: RequestValue,
  ): Promise<ResponseValue> => {
    const request = contract.encodeRequest(requestValue);
    const init: RequestInit = { method: request.method, headers: request.headers };
    if (request.body.length > 0) init.body = request.body;
    let response: Awaited<ReturnType<FetchFunction>>;
    try {
      response = await fetchFunction(request.path, init);
    } catch (cause) {
      const error = new NetworkTransportError(request.method, request.path, { cause });
      report(error);
      throw error;
    }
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
    if (!parsed.ok) {
      const parsedFailure = response.status >= 400 ? parseApiFailure(wireResponse) : null;
      const error = new NetworkContractError(
        request.method,
        request.path,
        response.status,
        parsed.diagnostic.code,
        parsedFailure?.ok === true ? parsedFailure.value : null,
      );
      report(error);
      throw error;
    }
    return parsed.value;
  };
}
