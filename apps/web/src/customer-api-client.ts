import {
  type ApiErrorJson,
  type CustomerJson,
  type CustomerUpdateJson,
  parseApiErrorResponse,
  parseCustomerListResponse,
  parseCustomerMutationResponse,
} from "@lodya/api-contracts";

export type CustomerWriteResult =
  | Readonly<{ kind: "success"; customer: CustomerJson }>
  | Readonly<{ kind: "error"; error: ApiErrorJson["error"] }>;

export interface CustomerApiClient {
  listCustomers(): Promise<readonly CustomerJson[]>;
  createCustomer(customer: CustomerJson): Promise<CustomerWriteResult>;
  updateCustomer(id: string, customer: CustomerUpdateJson): Promise<CustomerWriteResult>;
}

export class CustomerApiClientError extends Error {
  readonly code = "INVALID_API_RESPONSE";

  constructor(message = "The Customer API returned an invalid response.") {
    super(message);
    this.name = "CustomerApiClientError";
  }
}

export class CustomerApiResponseError extends Error {
  constructor(readonly error: ApiErrorJson["error"]) {
    super(error.message);
    this.name = "CustomerApiResponseError";
  }
}

export function createCustomerApiClient(
  fetchValue: typeof fetch = globalThis.fetch,
  baseUrl = "",
): CustomerApiClient {
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return {
    async listCustomers() {
      const response = await fetchValue(`${base}/api/customers`);
      const value = await readJson(response);
      if (!response.ok) throw new CustomerApiResponseError(errorFromResponse(value).error);
      const parsed = parseCustomerListResponse(value);
      if (parsed.kind === "invalid") throw new CustomerApiClientError();
      return parsed.value.customers;
    },

    async createCustomer(customer) {
      return writeCustomer(fetchValue, `${base}/api/customers`, "POST", customer);
    },

    async updateCustomer(id, customer) {
      return writeCustomer(
        fetchValue,
        `${base}/api/customers/${encodeURIComponent(id)}`,
        "PUT",
        customer,
      );
    },
  };
}

async function writeCustomer(
  fetchValue: typeof fetch,
  url: string,
  method: "POST" | "PUT",
  customer: CustomerJson | CustomerUpdateJson,
): Promise<CustomerWriteResult> {
  const response = await fetchValue(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(customer),
  });
  const value = await readJson(response);
  if (!response.ok) return { kind: "error", error: errorFromResponse(value).error };
  const parsed = parseCustomerMutationResponse(value);
  if (parsed.kind === "invalid") throw new CustomerApiClientError();
  return { kind: "success", customer: parsed.value.customer };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new CustomerApiClientError();
  }
}

function errorFromResponse(value: unknown): ApiErrorJson {
  const parsed = parseApiErrorResponse(value);
  if (parsed.kind === "invalid") throw new CustomerApiClientError();
  return parsed.value;
}
