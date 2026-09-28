import type { RuntimeStatus } from "@lodya/core";

import {
  INITIAL_RUNTIME_STATUS_STATE,
  reduceRuntimeStatus,
  type RuntimeStatusAction,
} from "./controller.js";
import { renderRuntimeStatus } from "./view.js";
import { projectRuntimeStatus } from "./view-model.js";

/* v8 ignore start -- Playwright covers the browser adapter. */
export async function mountRuntimeStatus(
  root: ParentNode,
  loadStatus: () => Promise<RuntimeStatus>,
): Promise<void> {
  const output = root.querySelector<HTMLOutputElement>("#runtime-status");
  if (output === null) return;
  let state = INITIAL_RUNTIME_STATUS_STATE;
  const render = () => {
    const viewModel = projectRuntimeStatus(state);
    output.textContent = renderRuntimeStatus(viewModel);
    output.dataset.state = viewModel.state;
  };
  const dispatch = (action: RuntimeStatusAction) => {
    state = reduceRuntimeStatus(state, action);
    render();
  };
  render();
  try {
    dispatch({ type: "loaded", status: await loadStatus() });
  } catch {
    dispatch({ type: "failed" });
  }
}
/* v8 ignore stop */
