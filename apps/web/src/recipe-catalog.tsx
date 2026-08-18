import {
  type ApiIssueJson,
  RECIPE_MEAL_TYPES,
  type RecipeJson,
  type RecipeMealTypeJson,
} from "@lodya/api-contracts";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { createRecipeApiClient, type RecipeApiClient } from "./recipe-api-client.js";

const DEFAULT_CLIENT = createRecipeApiClient();

type RecipeForm = {
  id: string;
  name: string;
  mealTypes: RecipeMealTypeJson[];
  customerConstraintTags: string[];
  withinMealTags: string[];
  betweenDayTags: string[];
};

export type RecipeCatalogProps = Readonly<{
  client?: RecipeApiClient;
  createRecipeId?: () => string;
}>;

export function RecipeCatalog({
  client = DEFAULT_CLIENT,
  createRecipeId = () => crypto.randomUUID(),
}: RecipeCatalogProps) {
  const [recipes, setRecipes] = useState<readonly RecipeJson[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<RecipeForm>(() => emptyForm(createRecipeId()));
  const [issues, setIssues] = useState<readonly ApiIssueJson[]>([]);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRecipes(await client.listRecipes());
      setLoadError(null);
    } catch {
      setLoadError("Recipes could not be loaded from the local API.");
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const errors = useMemo(
    () => new Map(issues.map((issue) => [issue.path, issue.message])),
    [issues],
  );

  function beginCreate() {
    setEditing(false);
    setForm(emptyForm(createRecipeId()));
    setIssues([]);
    setStatus("");
  }

  function beginEdit(recipe: RecipeJson) {
    setEditing(true);
    setForm({
      id: recipe.id,
      name: recipe.name,
      mealTypes: [...recipe.meal_types],
      customerConstraintTags: [...recipe.customer_constraint_tags],
      withinMealTags: [...recipe.within_meal_tags],
      betweenDayTags: [...recipe.between_day_tags],
    });
    setIssues([]);
    setStatus(`Editing ${recipe.name}.`);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setIssues([]);
    setStatus("");
    const value = toRecipeJson(form);
    try {
      const result = editing
        ? await client.updateRecipe(form.id, mutableRecipe(value))
        : await client.createRecipe(value);
      if (result.kind === "error") {
        setIssues(result.error.issues);
        setStatus(result.error.message);
        return;
      }
      await refresh();
      setStatus(editing ? "Recipe updated." : "Recipe created.");
      setEditing(false);
      setForm(emptyForm(createRecipeId()));
    } catch {
      setStatus("The Recipe request could not reach the local API.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="catalog-shell">
      <header>
        <p className="eyebrow">Lodya · Local Kitchen Day Planner</p>
        <h1>Recipe Catalog</h1>
        <p>Maintain the dishes available to kitchen planning.</p>
      </header>

      <section aria-labelledby="catalog-heading" className="catalog-panel">
        <div className="section-heading">
          <h2 id="catalog-heading">Recipes</h2>
          <button type="button" onClick={beginCreate}>
            New Recipe
          </button>
        </div>
        {loading && recipes === null ? <p role="status">Loading Recipes…</p> : null}
        {loadError === null ? null : (
          <p role="alert" className="error-message">
            {loadError}
          </p>
        )}
        {recipes?.length === 0 ? <p>No Recipes have been added.</p> : null}
        {recipes === null || recipes.length === 0 ? null : (
          <ul className="recipe-list">
            {recipes.map((recipe) => (
              <li key={recipe.id}>
                <div>
                  <strong>{recipe.name}</strong>
                  <span>{recipe.meal_types.join(", ")}</span>
                </div>
                <button type="button" onClick={() => beginEdit(recipe)}>
                  Edit {recipe.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {loading && recipes !== null ? <p role="status">Refreshing Recipes…</p> : null}
      </section>

      <section aria-labelledby="form-heading" className="catalog-panel">
        <h2 id="form-heading">{editing ? "Edit Recipe" : "Create Recipe"}</h2>
        <form onSubmit={submit} noValidate>
          <label htmlFor="recipe-id">Recipe identifier</label>
          <input id="recipe-id" value={form.id} readOnly />

          <label htmlFor="recipe-name">Recipe name</label>
          <input
            id="recipe-name"
            value={form.name}
            aria-describedby={errorId(errors, "/name")}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
          <FieldError errors={errors} path="/name" />

          <fieldset aria-describedby={errorId(errors, "/meal_types")}>
            <legend>Meal Types</legend>
            {RECIPE_MEAL_TYPES.map((mealType) => (
              <label key={mealType} className="check-label">
                <input
                  type="checkbox"
                  checked={form.mealTypes.includes(mealType)}
                  onChange={() =>
                    setForm({ ...form, mealTypes: toggleMeal(form.mealTypes, mealType) })
                  }
                />
                {mealType}
              </label>
            ))}
          </fieldset>
          <FieldError errors={errors} path="/meal_types" />

          <TagInputs
            label="Customer Constraint Tags"
            path="/customer_constraint_tags"
            values={form.customerConstraintTags}
            errors={errors}
            onChange={(customerConstraintTags) => setForm({ ...form, customerConstraintTags })}
          />
          <TagInputs
            label="Within-Meal Tags"
            path="/within_meal_tags"
            values={form.withinMealTags}
            errors={errors}
            onChange={(withinMealTags) => setForm({ ...form, withinMealTags })}
          />
          <TagInputs
            label="Between-Day Tags"
            path="/between_day_tags"
            values={form.betweenDayTags}
            errors={errors}
            onChange={(betweenDayTags) => setForm({ ...form, betweenDayTags })}
          />

          <div className="form-actions">
            <button type="submit" disabled={pending}>
              {pending ? "Saving…" : editing ? "Update Recipe" : "Create Recipe"}
            </button>
            {editing ? (
              <button type="button" onClick={beginCreate}>
                Cancel edit
              </button>
            ) : null}
          </div>
          <p className={issues.length > 0 ? "error-message" : ""} aria-live="polite">
            {status}
          </p>
        </form>
      </section>
    </main>
  );
}

type TagInputsProps = Readonly<{
  label: string;
  path: string;
  values: readonly string[];
  errors: ReadonlyMap<string, string>;
  onChange(values: string[]): void;
}>;

function TagInputs({ label, path, values, errors, onChange }: TagInputsProps) {
  return (
    <fieldset>
      <legend>{label}</legend>
      {values.map((value, index) => {
        const inputId = `${path.slice(1)}-${index}`;
        const issuePath = `${path}/${index}`;
        return (
          <div className="tag-row" key={inputId}>
            <label htmlFor={inputId}>
              {label} {index + 1}
            </label>
            <input
              id={inputId}
              value={value}
              aria-describedby={errorId(errors, issuePath)}
              onChange={(event) => onChange(replaceAt(values, index, event.target.value))}
            />
            <button
              type="button"
              onClick={() => onChange(values.filter((_, item) => item !== index))}
            >
              Remove {label} {index + 1}
            </button>
            <FieldError errors={errors} path={issuePath} />
          </div>
        );
      })}
      <button type="button" onClick={() => onChange([...values, ""])}>
        Add {label}
      </button>
    </fieldset>
  );
}

function FieldError({ errors, path }: { errors: ReadonlyMap<string, string>; path: string }) {
  const message = errors.get(path);
  return message === undefined ? null : (
    <p id={fieldErrorId(path)} className="field-error">
      {message}
    </p>
  );
}

function emptyForm(id: string): RecipeForm {
  return {
    id,
    name: "",
    mealTypes: [],
    customerConstraintTags: [],
    withinMealTags: [],
    betweenDayTags: [],
  };
}

function toRecipeJson(form: RecipeForm): RecipeJson {
  return {
    id: form.id,
    name: form.name,
    meal_types: form.mealTypes,
    customer_constraint_tags: form.customerConstraintTags,
    within_meal_tags: form.withinMealTags,
    between_day_tags: form.betweenDayTags,
  };
}

function mutableRecipe(recipe: RecipeJson) {
  const { id: _id, ...mutable } = recipe;
  return mutable;
}

function toggleMeal(values: readonly RecipeMealTypeJson[], value: RecipeMealTypeJson) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

function replaceAt(values: readonly string[], index: number, value: string): string[] {
  return values.map((item, itemIndex) => (itemIndex === index ? value : item));
}

function errorId(errors: ReadonlyMap<string, string>, path: string): string | undefined {
  return errors.has(path) ? fieldErrorId(path) : undefined;
}

function fieldErrorId(path: string): string {
  return `error-${path.replaceAll("/", "-")}`;
}
