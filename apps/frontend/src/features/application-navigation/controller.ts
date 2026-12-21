export const APPLICATION_SECTIONS = [
  { id: "week", label: "Weekly schedule" },
  { id: "customer-menus", label: "Customer Menus" },
  { id: "production-list", label: "Production List" },
  { id: "orders", label: "Orders" },
  { id: "recipes", label: "Recipes" },
  { id: "healthy-meals", label: "Healthy Meals" },
  { id: "free-tastings", label: "Free Tastings" },
] as const;

export type ApplicationSectionId = (typeof APPLICATION_SECTIONS)[number]["id"];

export type ApplicationNavigationState = Readonly<{
  selected: ApplicationSectionId;
}>;

export type ApplicationNavigationAction = Readonly<{
  type: "fragment-changed";
  fragment: string;
}>;

const DEFAULT_SECTION: ApplicationSectionId = "week";

function sectionFromFragment(fragment: string): ApplicationSectionId {
  const sectionId = fragment.startsWith("#") ? fragment.slice(1) : fragment;
  return APPLICATION_SECTIONS.find(({ id }) => id === sectionId)?.id ?? DEFAULT_SECTION;
}

export function createApplicationNavigationState(fragment: string): ApplicationNavigationState {
  return { selected: sectionFromFragment(fragment) };
}

export function updateApplicationNavigation(
  _state: ApplicationNavigationState,
  action: ApplicationNavigationAction,
): ApplicationNavigationState {
  return { selected: sectionFromFragment(action.fragment) };
}
