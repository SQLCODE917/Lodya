import { fileURLToPath } from "node:url";

export type LodyaRuntimeConfiguration = Readonly<{
  databasePath: string;
  host: string;
  port: number;
}>;

export const DEFAULT_DATABASE_PATH = fileURLToPath(
  new URL("../../../.local/lodya.sqlite", import.meta.url),
);

export function squarespaceConfiguration(environment: NodeJS.ProcessEnv) {
  return {
    apiKey: environment.SQUARESPACE_API_KEY ?? "",
    timeZone: environment.LODYA_TIME_ZONE,
  };
}

export function lodyaRuntimeConfiguration(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): LodyaRuntimeConfiguration {
  const portText = environment.LODYA_PORT ?? "8001";
  const port = Number(portText);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new Error(`LODYA_PORT must be an integer from 0 through 65535; received "${portText}".`);
  }
  return {
    databasePath: environment.LODYA_DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
    host: environment.LODYA_HOST ?? "127.0.0.1",
    port,
  };
}

export function tastingConfiguration(environment: NodeJS.ProcessEnv) {
  return {
    freeTastingSku: environment.LODYA_FREE_TASTING_SKU?.trim() || "SQ6072850",
    oneDayTastingSku: environment.LODYA_ONE_DAY_TASTING_SKU?.trim() || "SQ5664035",
  };
}

export function kitchenDate(timeZone = "America/New_York") {
  const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone });
  return () => calendar.format(new Date());
}
