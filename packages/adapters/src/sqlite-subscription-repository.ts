import type {
  SubscriptionInsertResult,
  SubscriptionReplaceResult,
  SubscriptionRepository,
} from "@lodya/application";
import type { ServiceDate, Subscription, SubscriptionId } from "@lodya/domain";
import type { DatabaseSync } from "node:sqlite";

import {
  mapRowToSubscription,
  mapSubscriptionToRow,
  type SqliteSubscriptionRow,
} from "./sqlite-schedule-mapping.js";
import { SUBSCRIPTION_OVERLAP_DIAGNOSTIC } from "./sqlite-schedule-migration.js";

export class SqliteSubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly database: DatabaseSync) {}

  async list(): Promise<readonly Subscription[]> {
    return this.select(
      "SELECT id, customer_id AS customerId, plan_template_id AS planTemplateId, start_date AS startDate, end_date AS endDate FROM subscriptions ORDER BY id",
    ).map(mapRowToSubscription);
  }

  async find(id: SubscriptionId): Promise<Subscription | null> {
    const row = this.database
      .prepare(
        "SELECT id, customer_id AS customerId, plan_template_id AS planTemplateId, start_date AS startDate, end_date AS endDate FROM subscriptions WHERE id = ?",
      )
      .get(id) as SqliteSubscriptionRow | undefined;
    return row === undefined ? null : mapRowToSubscription(row);
  }

  async findActive(serviceDate: ServiceDate): Promise<readonly Subscription[]> {
    return this.select(
      "SELECT id, customer_id AS customerId, plan_template_id AS planTemplateId, start_date AS startDate, end_date AS endDate FROM subscriptions WHERE start_date <= ? AND end_date >= ? ORDER BY id",
      serviceDate,
      serviceDate,
    ).map(mapRowToSubscription);
  }

  async findOverlapping(subscription: Subscription): Promise<Subscription | null> {
    const row = this.database
      .prepare(
        `SELECT id, customer_id AS customerId, plan_template_id AS planTemplateId,
          start_date AS startDate, end_date AS endDate
         FROM subscriptions
         WHERE customer_id = ? AND id <> ? AND start_date <= ? AND ? <= end_date
         ORDER BY id LIMIT 1`,
      )
      .get(
        subscription.customerId,
        subscription.id,
        subscription.endDate,
        subscription.startDate,
      ) as SqliteSubscriptionRow | undefined;
    return row === undefined ? null : mapRowToSubscription(row);
  }

  async insert(subscription: Subscription): Promise<SubscriptionInsertResult> {
    const row = mapSubscriptionToRow(subscription);
    try {
      this.database
        .prepare(
          "INSERT INTO subscriptions (id, customer_id, plan_template_id, start_date, end_date) VALUES (?, ?, ?, ?, ?)",
        )
        .run(row.id, row.customerId, row.planTemplateId, row.startDate, row.endDate);
      return { kind: "inserted" };
    } catch (error) {
      if (isOverlapError(error)) return { kind: "overlap" };
      if (isIdConflictError(error)) return { kind: "id_conflict" };
      throw error;
    }
  }

  async replace(subscription: Subscription): Promise<SubscriptionReplaceResult> {
    const row = mapSubscriptionToRow(subscription);
    try {
      const result = this.database
        .prepare(
          "UPDATE subscriptions SET customer_id = ?, plan_template_id = ?, start_date = ?, end_date = ? WHERE id = ?",
        )
        .run(row.customerId, row.planTemplateId, row.startDate, row.endDate, row.id);
      return Number(result.changes) === 0 ? { kind: "not_found" } : { kind: "replaced" };
    } catch (error) {
      if (isOverlapError(error)) return { kind: "overlap" };
      throw error;
    }
  }

  private select(sql: string, ...parameters: (string | number)[]): SqliteSubscriptionRow[] {
    return this.database.prepare(sql).all(...parameters) as SqliteSubscriptionRow[];
  }
}

function isOverlapError(error: unknown): boolean {
  return error instanceof Error && error.message === SUBSCRIPTION_OVERLAP_DIAGNOSTIC;
}

function isIdConflictError(error: unknown): boolean {
  return error instanceof Error && error.message === "UNIQUE constraint failed: subscriptions.id";
}
