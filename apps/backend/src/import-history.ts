import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  HistoryError,
  initializeHistory,
  parseHistory,
  type HistoryPort,
  type PackageRule,
} from "@lodya/core";
import type { DatabaseSync } from "node:sqlite";
import { kitchenDate, DEFAULT_DATABASE_PATH } from "./runtime-config.js";
import { readPackageRules } from "./package-rules.js";
import { openDatabase } from "./sqlite/open-database.js";
import { SqliteScheduleReads } from "./sqlite/schedule-reads.js";
import { SqliteServiceSchedules } from "./sqlite/service-schedules.js";
import { SqliteCustomerDays } from "./sqlite/customer-days.js";
import { appendPendingPurchase } from "./sqlite/purchase-writer.js";

function historyStore(db: DatabaseSync, rules: ReadonlyMap<string, PackageRule>): HistoryPort {
  const reads = new SqliteScheduleReads(db, rules);
  const store = new SqliteServiceSchedules(db);
  const customers = new SqliteCustomerDays(db);
  const find = db.prepare("SELECT source_row FROM order_lines WHERE order_number=?");
  return {
    transaction(run) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const report = run();
        db.exec("COMMIT");
        return report;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    manual(orderNumber, name) {
      const lines = find.all(orderNumber);
      if (lines.length > 1) throw new HistoryError("Manual purchase has multiple lines.");
      const line = lines[0];
      return line
        ? { lineId: Number(line.source_row), added: false }
        : { lineId: appendPendingPurchase(db, orderNumber, name), added: true };
    },
    lookup: (id) => reads.exact([id])[0],
    recipient: (id) => customers.find(id)?.displayName,
    create: (schedule, name) => store.save(schedule, null, name),
  };
}

export async function importHistory(
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  log: (message: string) => void,
) {
  try {
    if (args.length !== 1 || !args[0]) throw new HistoryError("Supply one local history file.");
    const raw = await readFile(args[0], "utf8").catch(() => {
      throw new HistoryError("Cannot read history file.");
    });
    let sheet: unknown;
    try {
      sheet = JSON.parse(raw);
    } catch {
      throw new HistoryError("Invalid history JSON.");
    }
    const input = parseHistory(sheet, kitchenDate(env.LODYA_TIME_ZONE)());
    const rules = await readPackageRules(env.LODYA_PACKAGE_RULES_FILE);
    using db = await openDatabase(
      env.LODYA_DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
      env.LODYA_TIME_ZONE,
    );
    log(JSON.stringify(initializeHistory(input, historyStore(db, rules))));
    return 0;
  } catch (error) {
    log(
      error instanceof HistoryError
        ? error.message
        : "Cannot initialize history. Check local configuration and storage.",
    );
    return 1;
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  process.exitCode = await importHistory(process.argv.slice(2), process.env, console.log);
