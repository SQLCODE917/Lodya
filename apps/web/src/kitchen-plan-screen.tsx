import type {
  ApiIssueJson,
  CustomerJson,
  KitchenDayPlanJson,
  PlanRevisionJson,
  RecipeJson,
  RecipeMealTypeJson,
  StoredPlanJson,
} from "@lodya/api-contracts";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import {
  createKitchenPlanApiClient,
  type KitchenPlanApiClient,
} from "./kitchen-plan-api-client.js";

const DEFAULT_CLIENT = createKitchenPlanApiClient();

export type KitchenPlanScreenProps = Readonly<{ client?: KitchenPlanApiClient }>;

export function KitchenPlanScreen({ client = DEFAULT_CLIENT }: KitchenPlanScreenProps) {
  const [serviceDate, setServiceDate] = useState("");
  const [searchBudget, setSearchBudget] = useState("100000");
  const [storedPlan, setStoredPlan] = useState<StoredPlanJson | null>(null);
  const [editedPlan, setEditedPlan] = useState<KitchenDayPlanJson | null>(null);
  const [revisions, setRevisions] = useState<readonly PlanRevisionJson[]>([]);
  const [inspectedRevision, setInspectedRevision] = useState<PlanRevisionJson | null>(null);
  const [recipes, setRecipes] = useState<readonly RecipeJson[]>([]);
  const [customers, setCustomers] = useState<readonly CustomerJson[]>([]);
  const [reason, setReason] = useState("");
  const [issues, setIssues] = useState<readonly ApiIssueJson[]>([]);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");

  const refreshReferences = useCallback(async () => {
    const [nextRecipes, nextCustomers] = await Promise.all([
      client.listRecipes(),
      client.listCustomers(),
    ]);
    setRecipes(nextRecipes);
    setCustomers(nextCustomers);
  }, [client]);

  const loadDate = useCallback(
    async (date: string) => {
      if (date.length === 0) {
        setStoredPlan(null);
        setEditedPlan(null);
        setRevisions([]);
        return;
      }
      setLoading(true);
      setStatus("");
      try {
        const [current, history] = await Promise.all([
          client.getKitchenPlan(date),
          client.listRevisions(date),
          refreshReferences(),
        ]);
        setStoredPlan(current);
        setEditedPlan(
          current === null ? null : structuredClone(current.current_revision.kitchen_day_plan),
        );
        setRevisions(history);
        setInspectedRevision(null);
        setIssues([]);
      } catch {
        setStatus("The Kitchen Plan could not be loaded from the local API.");
      } finally {
        setLoading(false);
      }
    },
    [client, refreshReferences],
  );

  useEffect(() => {
    void refreshReferences().catch(() => {
      setStatus("Recipe and Customer names could not be loaded from the local API.");
    });
  }, [refreshReferences]);

  const issueByPath = useMemo(() => new Map(issues.map((issue) => [issue.path, issue])), [issues]);
  const recipeNames = useMemo(
    () => new Map(recipes.map((recipe) => [recipe.id, recipe.name])),
    [recipes],
  );
  const customerNames = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer.display_name])),
    [customers],
  );

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setIssues([]);
    setStatus("");
    try {
      const result = await client.generateKitchenPlan(serviceDate, Number(searchBudget));
      if (result.kind === "error") {
        setIssues(result.error.issues);
        setStatus(result.error.message);
        return;
      }
      await loadDate(serviceDate);
      setStatus("Kitchen Plan generated and stored.");
    } catch {
      setStatus("The Kitchen Plan request could not reach the local API.");
    } finally {
      setPending(false);
    }
  }

  async function replace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (storedPlan === null || editedPlan === null) return;
    setPending(true);
    setIssues([]);
    setStatus("");
    try {
      const result = await client.replaceKitchenPlan(
        serviceDate,
        storedPlan.current_revision_id,
        reason,
        editedPlan,
      );
      if (result.kind === "error") {
        setIssues(result.error.issues);
        setStatus(result.error.message);
        return;
      }
      setReason("");
      await loadDate(serviceDate);
      setStatus("A new manual Plan Revision was stored.");
    } catch {
      setStatus("The Plan Revision request could not reach the local API.");
    } finally {
      setPending(false);
    }
  }

  function replaceAssignment(
    menuIndex: number,
    mealIndex: number,
    recipeIndex: number,
    value: string,
  ) {
    if (editedPlan === null) return;
    setEditedPlan({
      ...editedPlan,
      customer_menus: editedPlan.customer_menus.map((menu, currentMenuIndex) =>
        currentMenuIndex !== menuIndex
          ? menu
          : {
              ...menu,
              planned_meals: menu.planned_meals.map((meal, currentMealIndex) =>
                currentMealIndex !== mealIndex
                  ? meal
                  : {
                      ...meal,
                      recipe_ids: meal.recipe_ids.map((recipeId, currentRecipeIndex) =>
                        currentRecipeIndex === recipeIndex ? value : recipeId,
                      ),
                    },
              ),
            },
      ),
    });
  }

  return (
    <main className="schedule-shell">
      <header>
        <p className="eyebrow">Lodya · Local Kitchen Day Planner</p>
        <h1>Kitchen Plans</h1>
        <p>Generate an exact plan, review kitchen quantities, and preserve every revision.</p>
      </header>

      <section className="catalog-panel" aria-labelledby="plan-date-heading">
        <h2 id="plan-date-heading">Service Date</h2>
        <label htmlFor="kitchen-plan-date">Service Date</label>
        <input
          id="kitchen-plan-date"
          type="date"
          value={serviceDate}
          onChange={(event) => {
            const date = event.target.value;
            setServiceDate(date);
            void loadDate(date);
          }}
        />
        {loading ? <p role="status">Loading Kitchen Plan…</p> : null}
        {status.length > 0 ? <p role={issues.length > 0 ? "alert" : "status"}>{status}</p> : null}
      </section>

      {serviceDate.length === 0 ? (
        <section className="catalog-panel">
          <h2>No Service Date selected</h2>
          <p>Select a date to review or generate its Kitchen Plan.</p>
          <button type="button" disabled>
            Generate Kitchen Plan
          </button>
        </section>
      ) : storedPlan === null && !loading ? (
        <section className="catalog-panel" aria-labelledby="generate-plan-heading">
          <h2 id="generate-plan-heading">No Kitchen Plan stored</h2>
          <form onSubmit={generate} noValidate>
            <label htmlFor="search-budget">Maximum explored nodes</label>
            <input
              id="search-budget"
              type="number"
              min="0"
              step="1"
              value={searchBudget}
              aria-describedby={fieldErrorId(issueByPath, "/search_budget/maximum_explored_nodes")}
              onChange={(event) => setSearchBudget(event.target.value)}
            />
            <FieldError issues={issueByPath} path="/search_budget/maximum_explored_nodes" />
            <button type="submit" disabled={pending}>
              {pending ? "Generating…" : "Generate Kitchen Plan"}
            </button>
          </form>
        </section>
      ) : storedPlan !== null && editedPlan !== null ? (
        <>
          <RevisionSummary revision={storedPlan.current_revision} />
          <section className="catalog-panel" aria-labelledby="current-plan-heading">
            <h2 id="current-plan-heading">Current Customer Menus</h2>
            <form onSubmit={replace} noValidate>
              {editedPlan.customer_menus.map((menu, menuIndex) => (
                <fieldset key={menu.subscription_id}>
                  <legend>{customerNames.get(menu.customer_id) ?? menu.customer_id}</legend>
                  <p>Subscription {menu.subscription_id}</p>
                  {menu.planned_meals.map((meal, mealIndex) => (
                    <fieldset key={meal.meal_type} className="meal-requirement">
                      <legend>{displayMealType(meal.meal_type)}</legend>
                      {meal.recipe_ids.length === 0 ? <p>No Recipe required.</p> : null}
                      {meal.recipe_ids.map((recipeId, recipeIndex) => {
                        const path = `/kitchen_day_plan/customer_menus/${menuIndex}/planned_meals/${mealIndex}/recipe_ids/${recipeIndex}`;
                        const identifier = `assignment-${menuIndex}-${mealIndex}-${recipeIndex}`;
                        return (
                          // Assignment slots are positional by contract and cannot be reordered.
                          // biome-ignore lint/suspicious/noArrayIndexKey: stable slot identity
                          <div className="tag-row" key={`${meal.meal_type}-${recipeIndex}`}>
                            <label htmlFor={identifier}>
                              {displayMealType(meal.meal_type)} Recipe {recipeIndex + 1} for{" "}
                              {customerNames.get(menu.customer_id) ?? menu.customer_id}
                            </label>
                            <select
                              id={identifier}
                              value={recipeId}
                              aria-describedby={fieldErrorId(issueByPath, path)}
                              onChange={(event) =>
                                replaceAssignment(
                                  menuIndex,
                                  mealIndex,
                                  recipeIndex,
                                  event.target.value,
                                )
                              }
                            >
                              {recipesForMeal(recipes, meal.meal_type).map((recipe) => (
                                <option key={recipe.id} value={recipe.id}>
                                  {recipe.name}
                                </option>
                              ))}
                            </select>
                            <FieldError issues={issueByPath} path={path} />
                          </div>
                        );
                      })}
                    </fieldset>
                  ))}
                </fieldset>
              ))}
              <label htmlFor="revision-reason">Reason for manual revision</label>
              <input
                id="revision-reason"
                value={reason}
                aria-describedby={fieldErrorId(issueByPath, "/reason")}
                onChange={(event) => setReason(event.target.value)}
              />
              <FieldError issues={issueByPath} path="/reason" />
              <button type="submit" disabled={pending}>
                {pending ? "Saving…" : "Save complete Plan Revision"}
              </button>
            </form>
          </section>

          <section className="catalog-panel" aria-labelledby="dish-heading">
            <h2 id="dish-heading">Dish Requirements</h2>
            <DishRequirements revision={storedPlan.current_revision} recipeNames={recipeNames} />
          </section>

          <section className="catalog-panel" aria-labelledby="history-heading">
            <h2 id="history-heading">Revision History</h2>
            <ol>
              {revisions.map((revision) => (
                <li key={revision.id}>
                  Revision {revision.revision_number}: {revision.reason}{" "}
                  <button type="button" onClick={() => setInspectedRevision(revision)}>
                    Inspect revision {revision.revision_number}
                  </button>
                </li>
              ))}
            </ol>
            {inspectedRevision === null ? null : (
              <section aria-label={`Revision ${inspectedRevision.revision_number} inspection`}>
                <RevisionSummary revision={inspectedRevision} />
                <ReadOnlyMenus
                  revision={inspectedRevision}
                  customerNames={customerNames}
                  recipeNames={recipeNames}
                />
                <DishRequirements revision={inspectedRevision} recipeNames={recipeNames} />
              </section>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}

function RevisionSummary({ revision }: Readonly<{ revision: PlanRevisionJson }>) {
  return (
    <section className="catalog-panel" aria-label={`Current revision ${revision.revision_number}`}>
      <h2>Revision {revision.revision_number}</h2>
      <dl>
        <dt>Source</dt>
        <dd>{revision.source}</dd>
        <dt>Reason</dt>
        <dd>{revision.reason}</dd>
        <dt>Planner version</dt>
        <dd>{revision.planner_version ?? "Not applicable"}</dd>
        <dt>Optimality</dt>
        <dd>
          {revision.source === "manual"
            ? "no optimality claim"
            : `Proven minimum of ${revision.optimal_daily_dish_count} dishes`}
        </dd>
      </dl>
    </section>
  );
}

function DishRequirements({
  revision,
  recipeNames,
}: Readonly<{ revision: PlanRevisionJson; recipeNames: ReadonlyMap<string, string> }>) {
  return revision.dish_requirements.length === 0 ? (
    <p>No dishes are required.</p>
  ) : (
    <ul>
      {revision.dish_requirements.map((requirement) => (
        <li key={requirement.recipe_id}>
          {recipeNames.get(requirement.recipe_id) ?? requirement.recipe_id}: {requirement.quantity}
        </li>
      ))}
    </ul>
  );
}

function ReadOnlyMenus({
  revision,
  customerNames,
  recipeNames,
}: Readonly<{
  revision: PlanRevisionJson;
  customerNames: ReadonlyMap<string, string>;
  recipeNames: ReadonlyMap<string, string>;
}>) {
  return (
    <div>
      {revision.kitchen_day_plan.customer_menus.map((menu) => (
        <section key={menu.subscription_id}>
          <h3>{customerNames.get(menu.customer_id) ?? menu.customer_id}</h3>
          {menu.planned_meals.map((meal) => (
            <p key={meal.meal_type}>
              {displayMealType(meal.meal_type)}:{" "}
              {meal.recipe_ids.map((id) => recipeNames.get(id) ?? id).join(", ") || "None"}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}

function FieldError({
  issues,
  path,
}: Readonly<{ issues: ReadonlyMap<string, ApiIssueJson>; path: string }>) {
  const issue = issues.get(path);
  return issue === undefined ? null : (
    <p id={fieldErrorId(issues, path)} className="field-error">
      {issue.message}
    </p>
  );
}

function fieldErrorId(issues: ReadonlyMap<string, ApiIssueJson>, path: string): string | undefined {
  return issues.has(path) ? `plan-error-${path.replaceAll("/", "-")}` : undefined;
}

function recipesForMeal(
  recipes: readonly RecipeJson[],
  mealType: RecipeMealTypeJson,
): readonly RecipeJson[] {
  return recipes.filter((recipe) => recipe.meal_types.includes(mealType));
}

function displayMealType(mealType: RecipeMealTypeJson): string {
  return mealType[0] + mealType.slice(1).toLowerCase();
}
