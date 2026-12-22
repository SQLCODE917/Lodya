import { PurchaseUpgradeError } from "./sqlite/purchase-upgrade.js";
import type { tastingConfiguration } from "./runtime-config.js";
import type { PackageRule } from "@lodya/core";
import { access, readFile } from "node:fs/promises";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import { extname, isAbsolute, join, normalize, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import type { SquarespaceOptions } from "./orders/squarespace.js";
import { openLodyaApplication } from "./composition.js";
import { type LodyaHttpRuntime, startHttpListener } from "./http-listener.js";
import { SILENT_RUNTIME_LOGGER, type RuntimeLogger } from "./runtime-logger.js";

const DEFAULT_WEB_ROOT = fileURLToPath(new URL("../../../build/frontend", import.meta.url));

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

export type StartLodyaRuntimeOptions = Readonly<{
  databasePath: string;
  host?: string;
  port?: number;
  webRoot?: string;
  logger?: RuntimeLogger;
  squarespace?: SquarespaceOptions;
  packageRules?: ReadonlyMap<string, PackageRule>;
  tasting?: ReturnType<typeof tastingConfiguration>;
  today?: () => string;
}>;

export type LodyaRuntime = LodyaHttpRuntime;

export class LodyaStartupError extends Error {
  readonly code = "SQLITE_OPEN_FAILED";

  constructor(
    readonly databasePath: string,
    options?: ErrorOptions,
  ) {
    super(`Unable to open SQLite database at "${databasePath}".`, options);
    this.name = "LodyaStartupError";
  }
}

export class LodyaWebRootError extends Error {
  readonly code = "WEB_ROOT_INVALID";

  constructor(
    readonly webRoot: string,
    options?: ErrorOptions,
  ) {
    super(`Unable to read the built Frontend at "${webRoot}".`, options);
    this.name = "LodyaWebRootError";
  }
}

function sendText(
  response: ServerResponse,
  status: number,
  message: string,
  method: string | undefined,
): void {
  const body = Buffer.from(`${message}\n`);
  response.writeHead(status, {
    "content-length": body.byteLength,
    "content-type": "text/plain; charset=utf-8",
  });
  response.end(method === "HEAD" ? undefined : body);
}

function isInside(root: string, candidate: string): boolean {
  const pathFromRoot = relative(root, candidate);
  return (
    pathFromRoot === "" ||
    (pathFromRoot !== ".." && !pathFromRoot.startsWith(`..${sep}`) && !isAbsolute(pathFromRoot))
  );
}

async function serveWebRequest(
  request: IncomingMessage,
  response: ServerResponse,
  webRoot: string,
): Promise<void> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("allow", "GET, HEAD");
    sendText(response, 405, "Method not allowed.", request.method);
    return;
  }

  const rawPath = (request.url ?? "/").split("?", 1)[0] ?? "/";
  if (/%2f|%5c/i.test(rawPath)) {
    sendText(response, 400, "Invalid browser path.", request.method);
    return;
  }

  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(rawPath, "http://lodya.local").pathname);
  } catch {
    sendText(response, 400, "Invalid browser path.", request.method);
    return;
  }
  /* v8 ignore next 4 -- URL parsing normalizes these segments before this defense. */
  if (pathname.includes("\\") || pathname.split("/").includes("..")) {
    sendText(response, 400, "Invalid browser path.", request.method);
    return;
  }

  const requestedAsset = pathname.startsWith("/assets/") || extname(pathname) !== "";
  const requestedPath = requestedAsset ? pathname.slice(1) : "index.html";
  const candidate = resolve(webRoot, normalize(requestedPath));
  /* v8 ignore next 4 -- normalized URL paths stay inside root after the checks above. */
  if (!isInside(webRoot, candidate)) {
    sendText(response, 400, "Invalid browser path.", request.method);
    return;
  }

  try {
    const body = await readFile(candidate);
    response.writeHead(200, {
      "cache-control": requestedAsset ? "public, max-age=31536000, immutable" : "no-store",
      "content-length": body.byteLength,
      "content-type": CONTENT_TYPES[extname(candidate)] ?? "application/octet-stream",
    });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      sendText(response, 404, "Browser resource not found.", request.method);
      return;
    }
    sendText(response, 500, "Unable to read browser resource.", request.method);
  }
}

export function createLocalRuntimeHandler(
  apiHandler: RequestListener,
  webRoot: string,
  logger: RuntimeLogger = SILENT_RUNTIME_LOGGER,
): RequestListener {
  return (request, response) => {
    const started = performance.now();
    response.once("finish", () => {
      logger.debug({
        event: "http_request",
        method: request.method ?? "",
        path: new URL(request.url ?? "/", "http://lodya.local").pathname,
        status: response.statusCode,
        durationMs: Math.round((performance.now() - started) * 100) / 100,
      });
    });
    const pathname = (request.url ?? "/").split("?", 1)[0] ?? "/";
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      apiHandler(request, response);
      return;
    }
    void serveWebRequest(request, response, resolve(webRoot));
  };
}

export async function startLodyaRuntime(options: StartLodyaRuntimeOptions): Promise<LodyaRuntime> {
  let application: Awaited<ReturnType<typeof openLodyaApplication>>;
  try {
    application = await openLodyaApplication(
      options.databasePath,
      options.logger,
      options.squarespace,
      options.packageRules,
      options.tasting,
      options.today,
    );
  } catch (error) {
    if (error instanceof PurchaseUpgradeError) throw error;
    throw new LodyaStartupError(options.databasePath, { cause: error });
  }

  const webRoot = resolve(options.webRoot ?? DEFAULT_WEB_ROOT);
  try {
    await access(join(webRoot, "index.html"));
  } catch (error) {
    await application.close();
    throw new LodyaWebRootError(webRoot, { cause: error });
  }

  return startHttpListener({
    handler: createLocalRuntimeHandler(application.apiHandler, webRoot, options.logger),
    host: options.host ?? "127.0.0.1",
    port: options.port ?? 8001,
    closeResources: application.close,
  });
}
