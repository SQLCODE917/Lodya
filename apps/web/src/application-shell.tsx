import { type MouseEvent, useEffect, useRef, useState } from "react";

import type { CustomerCatalogProps } from "./customer-catalog.js";
import { CustomerCatalog } from "./customer-catalog.js";
import type { KitchenPlanScreenProps } from "./kitchen-plan-screen.js";
import { KitchenPlanScreen } from "./kitchen-plan-screen.js";
import type { RecipeCatalogProps } from "./recipe-catalog.js";
import { RecipeCatalog } from "./recipe-catalog.js";
import type { ScheduleScreenProps } from "./schedule-screen.js";
import { ScheduleScreen } from "./schedule-screen.js";

export const APPLICATION_ROUTES = [
  { path: "/recipes", label: "Recipes" },
  { path: "/customers", label: "Customers" },
  { path: "/schedule", label: "Schedule" },
  { path: "/plans", label: "Plans" },
] as const;

export type ApplicationRoute = (typeof APPLICATION_ROUTES)[number]["path"];
export type ResolvedApplicationRoute = ApplicationRoute | "not_found";

export function resolveApplicationRoute(pathname: string): ResolvedApplicationRoute {
  const normalized = pathname === "/" ? "/recipes" : pathname.replace(/\/$/, "");
  return APPLICATION_ROUTES.some(({ path }) => path === normalized)
    ? (normalized as ApplicationRoute)
    : "not_found";
}

export type LodyaApplicationShellProps = Readonly<{
  pathname?: string;
  customerCatalogProps?: CustomerCatalogProps;
  recipeCatalogProps?: RecipeCatalogProps;
  kitchenPlanScreenProps?: KitchenPlanScreenProps;
  scheduleScreenProps?: ScheduleScreenProps;
}>;

function browserPathname(): string {
  return typeof window === "undefined" ? "/" : window.location.pathname;
}

export function LodyaApplicationShell({
  pathname,
  customerCatalogProps,
  recipeCatalogProps,
  kitchenPlanScreenProps,
  scheduleScreenProps,
}: LodyaApplicationShellProps) {
  const [currentPathname, setCurrentPathname] = useState(browserPathname);
  const content = useRef<HTMLDivElement>(null);
  const route = resolveApplicationRoute(pathname ?? currentPathname);

  useEffect(() => {
    if (pathname !== undefined) return;
    const restoreRoute = () => {
      setCurrentPathname(window.location.pathname);
      content.current?.focus();
    };
    window.addEventListener("popstate", restoreRoute);
    return () => window.removeEventListener("popstate", restoreRoute);
  }, [pathname]);

  function navigate(event: MouseEvent<HTMLAnchorElement>, destination: ApplicationRoute): void {
    if (
      pathname !== undefined ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    window.history.pushState({}, "", destination);
    setCurrentPathname(destination);
    content.current?.focus();
  }

  return (
    <div className="application-shell">
      <a className="skip-link" href="#workspace-content">
        Skip to workspace
      </a>
      <header className="application-header">
        <div>
          <p className="eyebrow">Local Kitchen Day Planner</p>
          <p className="application-name">Lodya</p>
        </div>
        <nav aria-label="Kitchen workspaces">
          <ul>
            {APPLICATION_ROUTES.map((item) => (
              <li key={item.path}>
                <a
                  href={item.path}
                  aria-current={route === item.path ? "page" : undefined}
                  onClick={(event) => navigate(event, item.path)}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <div id="workspace-content" ref={content} tabIndex={-1}>
        {route === "/plans" ? (
          <KitchenPlanScreen {...kitchenPlanScreenProps} />
        ) : route === "/schedule" ? (
          <ScheduleScreen {...scheduleScreenProps} />
        ) : route === "/customers" ? (
          <CustomerCatalog {...customerCatalogProps} />
        ) : route === "/recipes" ? (
          <RecipeCatalog {...recipeCatalogProps} />
        ) : (
          <main className="not-found-view">
            <p className="eyebrow">Local route</p>
            <h1>Page not found</h1>
            <p>The requested workspace does not exist in this local Lodya application.</p>
            <a href="/recipes" onClick={(event) => navigate(event, "/recipes")}>
              Open Recipes
            </a>
          </main>
        )}
      </div>
    </div>
  );
}
