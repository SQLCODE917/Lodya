import type { ApiErrorJson, CustomerJson, CustomerUpdateJson } from "@lodya/api-contracts";
import { describe, expect, it, vi } from "vitest";

import {
  createCustomerApiClient,
  CustomerApiClientError,
  type CustomerApiResponseError,
} from "./customer-api-client.js";

const CUSTOMER: CustomerJson = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  display_name: "Ada",
  constraints: [{ constraint_tag: "NO_PORK" }],
};

const API_ERROR: ApiErrorJson = {
  error: {
    code: "INVALID_CUSTOMER",
    message: "Customer is invalid.",
    issues: [{ path: "/display_name", code: "required", message: "Enter a name." }],
  },
};

describe("Customer API client", () => {
  it("parses lists and normalizes a trailing base URL slash", async () => {
    const fetchValue = responseFetch({ customers: [CUSTOMER] });
    await expect(
      createCustomerApiClient(fetchValue, "http://local.test/").listCustomers(),
    ).resolves.toEqual([CUSTOMER]);
    expect(fetchValue).toHaveBeenCalledWith("http://local.test/api/customers");
  });

  it("sends complete creates and parses successful responses", async () => {
    const fetchValue = responseFetch({ customer: CUSTOMER }, 201);
    await expect(createCustomerApiClient(fetchValue).createCustomer(CUSTOMER)).resolves.toEqual({
      kind: "success",
      customer: CUSTOMER,
    });
    expect(fetchValue).toHaveBeenCalledWith("/api/customers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CUSTOMER),
    });
  });

  it("sends encoded updates and returns parsed expected errors", async () => {
    const update: CustomerUpdateJson = {
      display_name: CUSTOMER.display_name,
      constraints: CUSTOMER.constraints,
    };
    const fetchValue = responseFetch(API_ERROR, 422);
    await expect(
      createCustomerApiClient(fetchValue).updateCustomer("id with space", update),
    ).resolves.toEqual({
      kind: "error",
      error: API_ERROR.error,
    });
    expect(fetchValue).toHaveBeenCalledWith("/api/customers/id%20with%20space", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(update),
    });
  });

  it("rejects malformed success, error, and JSON responses", async () => {
    await expect(
      createCustomerApiClient(responseFetch({ customer: {} })).createCustomer(CUSTOMER),
    ).rejects.toBeInstanceOf(CustomerApiClientError);
    await expect(
      createCustomerApiClient(responseFetch({ message: "no" }, 500)).createCustomer(CUSTOMER),
    ).rejects.toBeInstanceOf(CustomerApiClientError);
    const invalidJson = vi.fn<typeof fetch>().mockResolvedValue(new Response("not json"));
    await expect(createCustomerApiClient(invalidJson).listCustomers()).rejects.toBeInstanceOf(
      CustomerApiClientError,
    );
  });

  it("exposes parsed list failures without losing issues", async () => {
    await expect(
      createCustomerApiClient(responseFetch(API_ERROR, 500)).listCustomers(),
    ).rejects.toMatchObject({
      name: "CustomerApiResponseError",
      error: API_ERROR.error,
    } satisfies Partial<CustomerApiResponseError>);
  });
});

function responseFetch(value: unknown, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue(
    new Response(JSON.stringify(value), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}
