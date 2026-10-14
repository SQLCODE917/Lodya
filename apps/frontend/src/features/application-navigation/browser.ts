import {
  APPLICATION_SECTIONS,
  createApplicationNavigationState,
  updateApplicationNavigation,
} from "./controller.js";
import { projectApplicationNavigation } from "./view-model.js";
import { renderApplicationNavigation } from "./view.js";

export function mountApplicationNavigation(
  root: Document,
  browserWindow: Window,
  selected: (id: string) => void = () => undefined,
): () => void {
  const navigationElement = root.querySelector<HTMLElement>("#application-navigation");
  if (navigationElement === null) throw new Error("Application navigation root is missing.");
  const navigation = navigationElement;

  const sections = new Map(
    APPLICATION_SECTIONS.map(({ id }) => {
      const section = root.getElementById(id);
      if (section === null) throw new Error(`Application section "${id}" is missing.`);
      return [id, section] as const;
    }),
  );
  let state = createApplicationNavigationState(browserWindow.location.hash);

  function normalizeFragment(): void {
    if (browserWindow.location.hash !== `#${state.selected}`) {
      browserWindow.history.replaceState(null, "", `#${state.selected}`);
    }
  }

  function render(focusHeading: boolean): void {
    navigation.innerHTML = renderApplicationNavigation(projectApplicationNavigation(state));
    for (const [id, section] of sections) section.hidden = id !== state.selected;
    if (focusHeading) sections.get(state.selected)?.querySelector<HTMLElement>("h2")?.focus();
  }

  function onHashChange(): void {
    state = updateApplicationNavigation(state, {
      type: "fragment-changed",
      fragment: browserWindow.location.hash,
    });
    normalizeFragment();
    selected(state.selected);
    render(true);
  }

  normalizeFragment();
  selected(state.selected);
  render(false);
  browserWindow.addEventListener("hashchange", onHashChange);
  return () => browserWindow.removeEventListener("hashchange", onHashChange);
}
