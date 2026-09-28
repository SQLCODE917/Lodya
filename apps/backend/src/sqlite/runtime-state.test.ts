import { StoreUnavailableError } from "@lodya/core";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

import { runMigrations } from "./migrations.js";
import { SqliteRuntimeState } from "./runtime-state.js";

const databases: DatabaseSync[] = [];

function openState() {
  const database = new DatabaseSync(":memory:");
  runMigrations(database);
  databases.push(database);
  return { database, state: new SqliteRuntimeState(database) };
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("SqliteRuntimeState", () => {
  it("reports empty only after querying every canonical table", () => {
    const { database, state } = openState();
    expect(state.inspect()).toBe("empty");
    database.prepare("INSERT INTO editable_settings VALUES (1, '2026-01-01', '2026-01-02')").run();
    expect(state.inspect()).toBe("present");
  });

  it("maps an unavailable canonical table to a stable Core error", () => {
    const { database, state } = openState();
    database.exec("DROP TABLE orders");
    expect(() => state.inspect()).toThrowError(StoreUnavailableError);
  });
});
