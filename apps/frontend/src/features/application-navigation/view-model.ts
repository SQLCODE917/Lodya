import { APPLICATION_SECTIONS, type ApplicationNavigationState } from "./controller.js";

export type ApplicationNavigationViewModel = Readonly<{
  links: readonly Readonly<{
    label: string;
    href: string;
    current: boolean;
  }>[];
}>;

export function projectApplicationNavigation(
  state: ApplicationNavigationState,
): ApplicationNavigationViewModel {
  return {
    links: APPLICATION_SECTIONS.map(({ id, label }) => ({
      label,
      href: `#${id}`,
      current: id === state.selected,
    })),
  };
}
