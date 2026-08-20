import type { ServiceDate, Subscription, SubscriptionId } from "@lodya/domain";

export type SubscriptionInsertResult =
  | Readonly<{ kind: "inserted" }>
  | Readonly<{ kind: "id_conflict" }>
  | Readonly<{ kind: "overlap" }>;

export type SubscriptionReplaceResult =
  | Readonly<{ kind: "replaced" }>
  | Readonly<{ kind: "not_found" }>
  | Readonly<{ kind: "overlap" }>;

export interface SubscriptionRepository {
  list(): Promise<readonly Subscription[]>;
  find(id: SubscriptionId): Promise<Subscription | null>;
  findActive(serviceDate: ServiceDate): Promise<readonly Subscription[]>;
  findOverlapping(subscription: Subscription): Promise<Subscription | null>;
  insert(subscription: Subscription): Promise<SubscriptionInsertResult>;
  replace(subscription: Subscription): Promise<SubscriptionReplaceResult>;
}
