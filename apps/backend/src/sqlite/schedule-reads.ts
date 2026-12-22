import {
  type PackageRule,
  namesForPurchase,
  searchText,
  decideScheduleEntitlement,
  schedulePurchaseEvidence,
  SCHEDULE_PAGE_SIZE,
  type SchedulePurchaseOrigin,
  type ScheduleDiscoveryPage,
  type ScheduleDiscoveryQuery,
  type ScheduleLine,
  type ScheduleReadPort,
} from "@lodya/core";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { ORDER_ALIASES, storedNames } from "./order-aliases.js";
import { mapSchedule, type ScheduleRow } from "./service-schedules.js";

const ORDER_NAME = `schedule_order_names(o.first_name,o.last_name,
  concat_ws(' ',o.purchaser_first_name,o.purchaser_last_name),
  concat_ws(' ',o.shipping_first_name,o.shipping_last_name),${ORDER_ALIASES},
  (SELECT json_group_array(r.recurring_customer_name ORDER BY r.source_row) FROM order_lines r
   WHERE r.order_number=o.order_number AND r.recurring_customer_name IS NOT NULL))`;
const SELECT_LINE = `SELECT l.source_row AS source_row, l.order_number, ${ORDER_NAME} AS order_name,
  l.sku, l.product_name, l.quantity, o.origin, s.line_id, s.customer_id,
  s.first_service_date, s.delivery_allowance, s.skipped_dates, s.revision`;

const FROM_LEDGER = `FROM order_lines l JOIN orders o USING (order_number)
  LEFT JOIN service_schedules s ON s.line_id = l.source_row`;

const MATCH = `WHERE (:search = '' OR schedule_contains(:search, ${ORDER_NAME},
  l.order_number, l.sku, l.product_name, CAST(l.source_row AS TEXT), s.customer_id, c.display_name))
  AND (:status = 'all' OR schedule_needs_review(o.origin, l.sku, l.quantity,
    s.line_id, s.delivery_allowance) = (:status = 'review'))`;

type LedgerFields = Readonly<{
  source_row: number;
  order_number: string;
  order_name: string;
  sku: string;
  product_name: string;
  quantity: number;
  origin: SchedulePurchaseOrigin;
}>;

type ReadRow = LedgerFields & (ScheduleRow | { readonly line_id: null });

export class SqliteScheduleReads implements ScheduleReadPort {
  constructor(
    private readonly database: DatabaseSync,
    private readonly rules: ReadonlyMap<string, PackageRule> = new Map(),
  ) {
    database.function(
      "schedule_order_names",
      { deterministic: true },
      (first, last, purchaser, shipping, aliases, recurring) =>
        JSON.stringify(
          namesForPurchase(
            `${first} ${last}`,
            storedNames(recurring),
            String(purchaser),
            String(shipping),
            storedNames(aliases),
          ),
        ),
    );
    database.function("schedule_fold", { deterministic: true }, (value) =>
      String(value ?? "").toLowerCase(),
    );
    database.function(
      "schedule_contains",
      { deterministic: true, varargs: true },
      (search, names, ...fields) =>
        Number(
          [...JSON.parse(String(names)), ...fields].some((field) =>
            String(field ?? "")
              .toLowerCase()
              .includes(String(search)),
          ),
        ),
    );
    database.function(
      "schedule_needs_review",
      { deterministic: true },
      (origin, sku, quantity, scheduleId, allowance) => {
        const decision = this.entitlement(
          origin as SchedulePurchaseOrigin,
          String(sku),
          Number(quantity),
          scheduleId === null ? undefined : allowance === null ? null : Number(allowance),
        );
        return Number(decision.status !== "confirmed");
      },
    );
  }

  private entitlement(
    origin: SchedulePurchaseOrigin,
    sku: string,
    quantity: number,
    allowance: number | null | undefined,
  ) {
    return decideScheduleEntitlement(
      schedulePurchaseEvidence(origin, sku, quantity, this.rules),
      allowance === undefined ? { kind: "unscheduled" } : { kind: "saved", allowance },
    );
  }

  private map(row: ReadRow): ScheduleLine {
    const [orderName = "", ...otherNames] = JSON.parse(row.order_name) as string[];
    const schedule = row.line_id === null ? null : mapSchedule(row);
    return {
      lineId: row.source_row,
      orderNumber: row.order_number,
      orderName,
      ...(otherNames.length ? { otherNames } : {}),
      sku: row.sku,
      productName: row.product_name,
      quantity: row.quantity,
      schedule,
      entitlement: this.entitlement(row.origin, row.sku, row.quantity, schedule?.deliveryAllowance),
    };
  }

  discover(query: ScheduleDiscoveryQuery): ScheduleDiscoveryPage {
    const filter = `${FROM_LEDGER} LEFT JOIN customers c ON c.customer_id = s.customer_id ${MATCH}`;
    const bindings = { search: searchText(query.search), status: query.status };
    const { total } = this.database.prepare(`SELECT COUNT(*) AS total ${filter}`).get(bindings) as {
      total: number;
    };
    const page = Math.min(query.page, Math.max(0, Math.ceil(total / SCHEDULE_PAGE_SIZE) - 1));
    const ranking =
      query.search === ""
        ? "l.source_row"
        : `CASE
          WHEN schedule_fold(l.order_number) = :search THEN 0
          WHEN CAST(l.source_row AS TEXT) = :search THEN 1
          ELSE 2 END, l.source_row`;
    const rows = this.database
      .prepare(`${SELECT_LINE} ${filter} ORDER BY ${ranking} LIMIT :limit OFFSET :offset`)
      .all({ ...bindings, limit: SCHEDULE_PAGE_SIZE, offset: page * SCHEDULE_PAGE_SIZE });
    const lines = (rows as unknown as ReadRow[]).map((row) => this.map(row));
    const selected =
      query.selectedLineId === null
        ? null
        : (lines.find((line) => line.lineId === query.selectedLineId) ??
          this.exact([query.selectedLineId])[0] ??
          null);
    return { lines, total, page, selected };
  }

  candidates(through: string): readonly ScheduleLine[] {
    // Start from schedules so unrelated Order Lines need no lookup or projection.
    const sql = `${SELECT_LINE} FROM service_schedules s
      CROSS JOIN order_lines l ON l.source_row = s.line_id
      CROSS JOIN orders o ON o.order_number = l.order_number
      WHERE s.first_service_date <= ? AND s.delivery_allowance IS NOT NULL
      ORDER BY s.line_id`;
    return this.read(sql, [through]);
  }

  exact(lineIds: readonly number[]): readonly ScheduleLine[] {
    if (lineIds.length === 0) return [];
    const markers = lineIds.map(() => "?").join(", ");
    return this.read(`${SELECT_LINE} ${FROM_LEDGER} WHERE l.source_row IN (${markers})`, lineIds);
  }

  private read(sql: string, params: readonly SQLInputValue[]): readonly ScheduleLine[] {
    const rows = this.database.prepare(sql).all(...params) as unknown as ReadRow[];
    return rows.map((row) => this.map(row));
  }
}
