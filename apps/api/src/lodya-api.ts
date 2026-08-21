import { openLodyaApplication } from "./composition.js";
import { type LodyaHttpRuntime, startHttpListener } from "./http-listener.js";

export type StartLodyaApiOptions = Readonly<{
  databasePath: string;
  host?: string;
  port?: number;
}>;

export type LodyaApiRuntime = LodyaHttpRuntime;

export async function startLodyaApi(options: StartLodyaApiOptions): Promise<LodyaApiRuntime> {
  const application = await openLodyaApplication(options.databasePath);
  return startHttpListener({
    handler: application.apiHandler,
    host: options.host ?? "127.0.0.1",
    port: options.port ?? 8001,
    closeResources: application.close,
  });
}
