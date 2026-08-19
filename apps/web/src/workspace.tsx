import type { CustomerCatalogProps } from "./customer-catalog.js";
import { CustomerCatalog } from "./customer-catalog.js";
import type { RecipeCatalogProps } from "./recipe-catalog.js";
import { RecipeCatalog } from "./recipe-catalog.js";

export type LodyaWorkspaceProps = Readonly<{
  pathname?: string;
  customerCatalogProps?: CustomerCatalogProps;
  recipeCatalogProps?: RecipeCatalogProps;
}>;

export function LodyaWorkspace({
  pathname = globalThis.location.pathname,
  customerCatalogProps,
  recipeCatalogProps,
}: LodyaWorkspaceProps) {
  return pathname === "/customers" ? (
    <CustomerCatalog {...customerCatalogProps} />
  ) : (
    <RecipeCatalog {...recipeCatalogProps} />
  );
}
