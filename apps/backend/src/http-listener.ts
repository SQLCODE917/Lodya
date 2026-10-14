import { createServer, type RequestListener } from "node:http";

export type LodyaHttpRuntime = Readonly<{
  origin: string;
  close(): Promise<void>;
}>;

export async function startHttpListener(options: {
  handler: RequestListener;
  host: string;
  port: number;
  closeResources(): void | Promise<void>;
}): Promise<LodyaHttpRuntime> {
  const server = createServer(options.handler);
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(options.port, options.host, () => {
        server.off("error", reject);
        resolve();
      });
    });
  } catch (error) {
    await options.closeResources();
    throw error;
  }

  const address = server.address();
  /* v8 ignore next 4 -- a listening TCP server always exposes an address object. */
  if (address === null || typeof address === "string") {
    server.close();
    await options.closeResources();
    throw new Error("Lodya did not expose a TCP address.");
  }

  let closed = false;
  return {
    origin: `http://${options.host}:${address.port}`,
    async close() {
      if (closed) return;
      closed = true;
      try {
        await new Promise<void>((resolve, reject) => {
          server.close((error) => (error === undefined ? resolve() : reject(error)));
        });
      } finally {
        await options.closeResources();
      }
    },
  };
}
