import { describe, expect, it } from "vitest";

import { lodyaRuntimeConfiguration, recipeApiConfiguration } from "./runtime-config.js";

describe("Lodya Runtime configuration", () => {
  it("defaults to a repository-local database and loopback listener", () => {
    const configuration = lodyaRuntimeConfiguration({});
    expect(configuration.databasePath).toMatch(/\/\.local\/lodya\.sqlite$/);
    expect(configuration.host).toBe("127.0.0.1");
    expect(configuration.port).toBe(8001);
  });

  it("accepts explicit database, host, and port values", () => {
    expect(
      lodyaRuntimeConfiguration({
        LODYA_DATABASE_PATH: "/tmp/recipe.sqlite",
        LODYA_HOST: "127.0.0.2",
        LODYA_PORT: "8123",
      }),
    ).toEqual({ databasePath: "/tmp/recipe.sqlite", host: "127.0.0.2", port: 8123 });
  });

  it.each(["-1", "65536", "1.5", "invalid"])("rejects invalid port %s", (port) => {
    expect(() => lodyaRuntimeConfiguration({ LODYA_PORT: port })).toThrow(
      `LODYA_PORT must be an integer from 0 through 65535; received "${port}".`,
    );
  });

  it("retains the Recipe API configuration name for protected API-only callers", () => {
    expect(recipeApiConfiguration).toBe(lodyaRuntimeConfiguration);
  });
});
