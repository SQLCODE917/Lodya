export async function exchange(origin, contract, value) {
  const request = contract.encodeRequest(value);
  const response = await fetch(`${origin}${request.path}`, {
    method: request.method,
    headers: request.headers,
    body: request.body || undefined,
  });
  const parsed = contract.parseResponse({
    status: response.status,
    headers: Object.fromEntries(response.headers.entries()),
    body: await response.text(),
  });
  if (!parsed.ok)
    throw new Error(`The ${contract.method} contract failed: ${parsed.diagnostic.code}`);
  return parsed.value;
}
