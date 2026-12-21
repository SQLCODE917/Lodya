import type { SyncState } from "./controller.js";

export function projectSync(state: SyncState) {
  const pending = state.intake === "pending";
  const result = pending ? undefined : state.intake;
  const report = result?.report;
  const messages: string[] = [];
  if (pending) messages.push("Syncing Squarespace orders, products and inventory…");
  if (report === null) messages.push("Could not confirm the order sync. Try again.");
  if (report) {
    if (report.failure === "SQUARESPACE_API_KEY required") {
      messages.push(
        "Using local data. Set SQUARESPACE_API_KEY in .local/squarespace.env and restart Lodya.",
      );
    } else {
      if (report.failure) messages.push(`Fetch interrupted. ${report.failure}. Try again.`);
      const added =
        report.added === 0 && !report.failure && !report.errors.length
          ? "No new orders"
          : `${report.added} ${report.added === 1 ? "order" : "orders"} added`;
      const counts = [`Squarespace · ${added}`];
      if (report.existing) counts.push(`${report.existing} already saved`);
      if (report.testOrders > 0)
        counts.push(
          `${report.testOrders} test ${report.testOrders === 1 ? "order" : "orders"} skipped`,
        );
      messages.push(counts.join(" · "));
    }
  }
  const catalog = result?.catalog;
  if (catalog === null) messages.push("Could not confirm the catalog sync.");
  else if (catalog?.status === "updated")
    messages.push(
      `· ${catalog.products} ${catalog.products === 1 ? "product" : "products"} · ${catalog.inventory} inventory ${catalog.inventory === 1 ? "record" : "records"}`,
    );
  else if (catalog) {
    const source =
      catalog.status === "cached"
        ? "Using saved products and inventory."
        : "No saved catalog. Healthy Meals is unavailable.";
    messages.push(
      catalog.failure === "SQUARESPACE_API_KEY required"
        ? source
        : `Catalog sync failed. ${catalog.failure}. ${source}`,
    );
  }
  if (!pending && state.ledgerFailed)
    messages.push("Could not refresh the ledger. Retry the sync.");
  const missingKey = report?.failure === "SQUARESPACE_API_KEY required";
  const attention =
    !pending &&
    (state.ledgerFailed ||
      (catalog !== undefined && catalog?.status !== "updated") ||
      report === null ||
      !!report?.failure ||
      !!report?.errors.length);
  if (report?.errors.length) messages.push("Some purchases could not be imported.");
  return {
    pending,
    attention,
    retry: attention && (!missingKey || state.ledgerFailed),
    message: messages.join(" "),
    errors: report?.errors ?? [],
    warnings: report?.warnings ?? [],
  };
}
