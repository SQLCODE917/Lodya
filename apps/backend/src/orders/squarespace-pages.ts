import { object, OrderInputError } from "./input.js";

function nextCursor(value: unknown, endpoint: string): string | null {
  if (value == null) return null;
  const page = object(value, "pagination");
  if (page.hasNextPage === false) return null;
  if (page.hasNextPage !== undefined && page.hasNextPage !== true)
    throw new OrderInputError("pagination.hasNextPage");
  if (typeof page.nextPageCursor === "string" && page.nextPageCursor.trim())
    return page.nextPageCursor;
  if (page.nextPageUrl) {
    let url: URL;
    try {
      url = new URL(String(page.nextPageUrl), endpoint);
    } catch {
      throw new OrderInputError("pagination.nextPageUrl");
    }
    const cursor = url.searchParams.get("cursor");
    if (url.origin + url.pathname !== endpoint || !cursor)
      throw new OrderInputError("pagination.nextPageUrl");
    return cursor;
  }
  if (page.hasNextPage || page.nextPageCursor != null)
    throw new OrderInputError("pagination.nextPageCursor");
  return null;
}

export type SquarespaceOptions = {
  apiKey: string;
  timeZone?: string | undefined;
  request?: typeof fetch;
};

export async function squarespacePages(
  start: URL,
  { apiKey, request = fetch }: SquarespaceOptions,
  accept: (body: string) => unknown,
  resource = "Squarespace",
) {
  if (!apiKey.trim()) throw new OrderInputError("SQUARESPACE_API_KEY required");
  if (start.origin !== "https://api.squarespace.com")
    throw new OrderInputError("Invalid Squarespace endpoint");
  const endpoint = start.origin + start.pathname;
  let page = 1;
  const seen = new Set<string>();
  let cursor: string | null = null;
  do {
    const url = cursor === null ? start : new URL(endpoint);
    if (cursor !== null) url.searchParams.set("cursor", cursor);
    let response: Response;
    let body: string;
    try {
      response = await request(url, {
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          "User-Agent": "Lodya kitchen backoffice",
          Accept: "application/json",
        },
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      body = await response.text();
    } catch {
      throw new OrderInputError(`${resource} request failed on page ${page}`);
    }
    if (!response.ok)
      throw new OrderInputError(`${resource} HTTP ${response.status} on page ${page}`);
    cursor = nextCursor(await accept(body), endpoint);
    page++;
    if (cursor !== null) {
      if (seen.has(cursor)) throw new OrderInputError("Repeated Squarespace cursor");
      seen.add(cursor);
    }
  } while (cursor !== null);
}
