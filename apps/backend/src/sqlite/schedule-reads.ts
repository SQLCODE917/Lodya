import {
  type PackageRule,
  type DemandRange,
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
import { ORDER_NAME, registerOrderSearch } from "./order-aliases.js";
import { mapSchedule, type ScheduleRow } from "./service-schedules.js";

const SELECT_LINE = `SELECT l.source_row AS source_row, l.order_number, ${ORDER_NAME} AS order_name,
  l.sku, l.product_name, l.quantity, o.origin, s.line_id, s.customer_id,
  s.closed, s.revision, (SELECT json_group_array(json_object(
    'date', service_date, 'mealPlanDay', meal_plan_day,
    'skipped', json(CASE skipped WHEN 1 THEN 'true' ELSE 'false' END)
  ) ORDER BY service_date) FROM schedule_days WHERE line_id = s.line_id) AS days`;

const FROM_LEDGER = `FROM order_lines l JOIN orders o USING (order_number)
  LEFT JOIN service_schedules s ON s.line_id = l.source_row`;

const MATCH = `WHERE (:search = '' OR purchase_contains(:search, ${ORDER_NAME},
  l.order_number, l.sku, l.product_name, CAST(l.source_row AS TEXT), s.customer_id, c.display_name))
  AND (:status = 'all' OR schedule_needs_review(o.origin, l.sku, l.quantity,
    (SELECT MAX(meal_plan_day) FROM schedule_days WHERE line_id=s.line_id)) = (:status = 'review'))`;

type LedgerFields = Readonly<{
  source_row: number;
  order_number: string;
  order_name: string;
  sku: string | null;
  product_name: string | null;
  quantity: number | null;
  origin: SchedulePurchaseOrigin;
}>;

type ReadRow = LedgerFields & (ScheduleRow | { readonly line_id: null });

export class SqliteScheduleReads implements ScheduleReadPort {
  constructor(
    private readonly database: DatabaseSync,
    private readonly rules: ReadonlyMap<string, PackageRule> = new Map(),
  ) {
    registerOrderSearch(database);
    database.function(
      "schedule_needs_review",
      { deterministic: true },
      (origin, sku, quantity, highestDay) => {
        const decision = this.entitlement(
          origin as SchedulePurchaseOrigin,
          sku === null ? null : String(sku),
          quantity === null ? null : Number(quantity),
          Number(highestDay),
        );
        return Number(decision.status !== "confirmed");
      },
    );
  }

  private entitlement(
    origin: SchedulePurchaseOrigin,
    sku: string | null,
    quantity: number | null,
    highestDay: number,
  ) {
    return decideScheduleEntitlement(
      schedulePurchaseEvidence(origin, sku, quantity, this.rules),
      highestDay,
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
      entitlement: this.entitlement(
        row.origin,
        row.sku,
        row.quantity,
        Math.max(0, ...(schedule?.days.map((d) => d.mealPlanDay ?? 0) ?? [])),
      ),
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

  candidates(range: DemandRange, includeOpen = false): readonly ScheduleLine[] {
    const sql = `${SELECT_LINE} FROM service_schedules s
      JOIN order_lines l ON l.source_row = s.line_id
      JOIN orders o ON o.order_number = l.order_number
      WHERE s.line_id IN (SELECT line_id FROM schedule_days WHERE service_date BETWEEN ? AND ?)
      OR (? AND s.closed=0 AND EXISTS (
        SELECT 1 FROM schedule_days d WHERE d.line_id=s.line_id AND d.service_date<=?
      ))
      ORDER BY s.line_id`;
    return this.read(sql, [range.from, range.through, Number(includeOpen), range.through]);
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
