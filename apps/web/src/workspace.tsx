import type { CustomerCatalogProps } from "./customer-catalog.js";
import { CustomerCatalog } from "./customer-catalog.js";
import type { RecipeCatalogProps } from "./recipe-catalog.js";
import { RecipeCatalog } from "./recipe-catalog.js";
import type { ScheduleScreenProps } from "./schedule-screen.js";
import { ScheduleScreen } from "./schedule-screen.js";

export type LodyaWorkspaceProps = Readonly<{
  pathname?: string;
  customerCatalogProps?: CustomerCatalogProps;
  recipeCatalogProps?: RecipeCatalogProps;
  scheduleScreenProps?: ScheduleScreenProps;
}>;

export function LodyaWorkspace({
  pathname = globalThis.location.pathname,
  customerCatalogProps,
  recipeCatalogProps,
  scheduleScreenProps,
}: LodyaWorkspaceProps) {
  return pathname === "/schedule" ? (
    <ScheduleScreen {...scheduleScreenProps} />
  ) : pathname === "/customers" ? (
    <CustomerCatalog {...customerCatalogProps} />
  ) : (
    <RecipeCatalog {...recipeCatalogProps} />
  );
}
