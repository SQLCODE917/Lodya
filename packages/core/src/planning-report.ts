import { parsePlanningWeek, planningHeaders } from "./editable-settings.js";
import {
  contractFailure,
  parseResponseStatus,
  type FirstPartyNetworkContract,
} from "./network-contract.js";

// The two reports share calendar inputs and error semantics. Each owns its result schema.
export function planningReport<Result>(
  path: string,
  title: string,
  valid: (value: unknown) => value is Result,
): FirstPartyNetworkContract<string | undefined, Result> {
  return {
    method: "GET",
    path,
    allowedMethods: ["GET", "HEAD"],
    encodeRequest: (monday) => ({
      method: "GET",
      path,
      headers: planningHeaders(monday),
      body: "",
    }),
    parseRequest(request) {
      if (request.path !== path)
        return contractFailure("ROUTE_NOT_FOUND", `The ${title} path is invalid.`);
      if (!this.allowedMethods.includes(request.method))
        return contractFailure("METHOD_NOT_ALLOWED", `The ${title} method is invalid.`);
      if (request.body)
        return contractFailure("BODY_NOT_ALLOWED", `The ${title} body must be empty.`);
      return parsePlanningWeek(request.headers);
    },
    encodeResponse: (value) => ({
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      body: `${JSON.stringify(value)}\n`,
    }),
    parseResponse(response) {
      const status = parseResponseStatus(response, [200]);
      if (!status.ok) return status;
      if (
        !Object.entries(response.headers).some(
          ([k, v]) =>
            k.toLowerCase() === "content-type" &&
            v.split(";")[0]?.trim().toLowerCase() === "application/json",
        )
      )
        return contractFailure("INVALID_RESPONSE", `The ${title} response is invalid.`);
      let body: unknown;
      try {
        body = JSON.parse(response.body);
      } catch {
        return contractFailure("INVALID_JSON", `The ${title} response must be valid JSON.`);
      }
      return valid(body)
        ? { ok: true, value: body }
        : contractFailure("INVALID_RESPONSE", `The ${title} body has an invalid shape.`);
    },
  };
}
