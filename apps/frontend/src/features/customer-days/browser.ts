import { LIST_CUSTOMERS_CONTRACT, UPDATE_CUSTOMER_CONTRACT } from "@lodya/core";
import {
  mountRecordWorkflow,
  type WorkflowHandle,
  type WorkflowOptions,
} from "../../adapters/browser/record-workflow.js";
import { createSaveExecutor } from "../../adapters/http/save-executor.js";
import type { NetworkExecutor } from "../../adapters/http/fetch-executor.js";
import { changeCustomerCell } from "./controller.js";
import { projectCustomerDays } from "./view-model.js";
import { renderCustomerDays } from "./view.js";
/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountCustomerDays(
  root: ParentNode,
  execute: NetworkExecutor,
  hooks: WorkflowOptions = {},
): Promise<WorkflowHandle | null> {
  const container = root.querySelector<HTMLElement>("#customer-days-view");
  if (container === null) return null;
  const save = createSaveExecutor(execute);
  return mountRecordWorkflow(container, {
    ...hooks,
    load: () => execute(LIST_CUSTOMERS_CONTRACT, undefined),
    key: (record) => record.customerId,
    change: changeCustomerCell,
    async save(customer) {
      const ack = await save(UPDATE_CUSTOMER_CONTRACT, customer);
      if (ack.outcome === "superseded") return ack;
      const result = ack.result;
      if (result.outcome === "updated") return { outcome: "saved", record: result.customer };
      return {
        outcome: "failed",
        message:
          result.outcome === "not_found"
            ? "This Customer no longer exists."
            : result.diagnostics.map(({ message }) => message).join(" "),
      };
    },
    project: projectCustomerDays,
    render: renderCustomerDays,
    cells: (view) => view.rows.flatMap((row) => row.cells),
  });
}
/* v8 ignore stop */
