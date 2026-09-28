import type { RuntimeStatusViewModel } from "./view-model.js";

export function renderRuntimeStatus(viewModel: RuntimeStatusViewModel): string {
  return viewModel.text;
}
