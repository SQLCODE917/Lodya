import type { CustomerCatalogProps } from "./customer-catalog.js";
import { CustomerCatalog } from "./customer-catalog.js";
import type { KitchenPlanScreenProps } from "./kitchen-plan-screen.js";
import { KitchenPlanScreen } from "./kitchen-plan-screen.js";
import type { RecipeCatalogProps } from "./recipe-catalog.js";
import { RecipeCatalog } from "./recipe-catalog.js";
import type { ScheduleScreenProps } from "./schedule-screen.js";
import { ScheduleScreen } from "./schedule-screen.js";

export type LodyaWorkspaceProps = Readonly<{
  pathname?: string;
  customerCatalogProps?: CustomerCatalogProps;
  recipeCatalogProps?: RecipeCatalogProps;
  kitchenPlanScreenProps?: KitchenPlanScreenProps;
  scheduleScreenProps?: ScheduleScreenProps;
}>;

export function LodyaWorkspace({
  pathname = globalThis.location.pathname,
  customerCatalogProps,
  recipeCatalogProps,
  kitchenPlanScreenProps,
  scheduleScreenProps,
}: LodyaWorkspaceProps) {
  return pathname === "/plans" ? (
    <KitchenPlanScreen {...kitchenPlanScreenProps} />
  ) : pathname === "/schedule" ? (
    <ScheduleScreen {...scheduleScreenProps} />
  ) : pathname === "/customers" ? (
    <CustomerCatalog {...customerCatalogProps} />
  ) : (
    <RecipeCatalog {...recipeCatalogProps} />
  );
}
