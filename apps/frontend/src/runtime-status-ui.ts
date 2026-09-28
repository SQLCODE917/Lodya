import type { RuntimeStatus } from "@lodya/core";

export type RuntimeStatusViewModel = Readonly<{
  text: string;
  state: "checking" | "ready" | "unavailable";
}>;

export const CHECKING_RUNTIME_STATUS: RuntimeStatusViewModel = Object.freeze({
  text: "Checking…",
  state: "checking",
});

export const UNAVAILABLE_RUNTIME_STATUS: RuntimeStatusViewModel = Object.freeze({
  text: "Unavailable",
  state: "unavailable",
});

export function projectRuntimeStatus(status: RuntimeStatus): RuntimeStatusViewModel {
  return { text: `${status.status}; ${status.store}; ${status.dataState}`, state: "ready" };
}

export async function resolveRuntimeStatus(
  loadStatus: () => Promise<RuntimeStatus>,
): Promise<RuntimeStatusViewModel> {
  try {
    return projectRuntimeStatus(await loadStatus());
  } catch {
    return UNAVAILABLE_RUNTIME_STATUS;
  }
}

export function renderRuntimeStatus(root: ParentNode, viewModel: RuntimeStatusViewModel): void {
  const output = root.querySelector<HTMLOutputElement>("#runtime-status");
  if (output === null) return;
  output.textContent = viewModel.text;
  output.dataset.state = viewModel.state;
}

export async function mountRuntimeStatus(
  root: ParentNode,
  loadStatus: () => Promise<RuntimeStatus>,
): Promise<void> {
  renderRuntimeStatus(root, CHECKING_RUNTIME_STATUS);
  renderRuntimeStatus(root, await resolveRuntimeStatus(loadStatus));
}
