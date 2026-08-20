import {
  type ApiIssueJson,
  type CustomerJson,
  type PlanTemplateJson,
  RECIPE_MEAL_TYPES,
  type RecipeJson,
  type RecipeMealTypeJson,
  type SubscriptionJson,
} from "@lodya/api-contracts";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { createScheduleApiClient, type ScheduleApiClient } from "./schedule-api-client.js";

const DEFAULT_CLIENT = createScheduleApiClient();

type RequirementForm = {
  mealType: RecipeMealTypeJson;
  requiredRecipeCount: string;
  fixedRecipes: { key: string; recipeId: string }[];
};

type TemplateDayForm = { key: string; requirements: RequirementForm[] };
type PlanTemplateForm = { id: string; name: string; templateDays: TemplateDayForm[] };
type SubscriptionForm = {
  id: string;
  customerId: string;
  planTemplateId: string;
  startDate: string;
  endDate: string;
};

export type ScheduleScreenProps = Readonly<{
  client?: ScheduleApiClient;
  createPlanTemplateId?: () => string;
  createSubscriptionId?: () => string;
}>;

export function ScheduleScreen({
  client = DEFAULT_CLIENT,
  createPlanTemplateId = () => crypto.randomUUID(),
  createSubscriptionId = () => crypto.randomUUID(),
}: ScheduleScreenProps) {
  const [planTemplates, setPlanTemplates] = useState<readonly PlanTemplateJson[] | null>(null);
  const [subscriptions, setSubscriptions] = useState<readonly SubscriptionJson[] | null>(null);
  const [recipes, setRecipes] = useState<readonly RecipeJson[]>([]);
  const [customers, setCustomers] = useState<readonly CustomerJson[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [templateEditing, setTemplateEditing] = useState(false);
  const [subscriptionEditing, setSubscriptionEditing] = useState(false);
  const [templateForm, setTemplateForm] = useState<PlanTemplateForm>(() =>
    emptyTemplate(createPlanTemplateId()),
  );
  const [subscriptionForm, setSubscriptionForm] = useState<SubscriptionForm>(() =>
    emptySubscription(createSubscriptionId()),
  );
  const [templateIssues, setTemplateIssues] = useState<readonly ApiIssueJson[]>([]);
  const [subscriptionIssues, setSubscriptionIssues] = useState<readonly ApiIssueJson[]>([]);
  const [templatePending, setTemplatePending] = useState(false);
  const [subscriptionPending, setSubscriptionPending] = useState(false);
  const [templateStatus, setTemplateStatus] = useState("");
  const [subscriptionStatus, setSubscriptionStatus] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [nextTemplates, nextSubscriptions, nextRecipes, nextCustomers] = await Promise.all([
        client.listPlanTemplates(),
        client.listSubscriptions(),
        client.listRecipes(),
        client.listCustomers(),
      ]);
      setPlanTemplates(nextTemplates);
      setSubscriptions(nextSubscriptions);
      setRecipes(nextRecipes);
      setCustomers(nextCustomers);
      setLoadError(null);
    } catch {
      setLoadError("The Schedule could not be loaded from the local API.");
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const templateErrors = useMemo(() => issueMap(templateIssues), [templateIssues]);
  const subscriptionErrors = useMemo(() => issueMap(subscriptionIssues), [subscriptionIssues]);

  function beginCreateTemplate() {
    setTemplateEditing(false);
    setTemplateForm(emptyTemplate(createPlanTemplateId()));
    setTemplateIssues([]);
    setTemplateStatus("");
  }

  function beginEditTemplate(planTemplate: PlanTemplateJson) {
    setTemplateEditing(true);
    setTemplateForm({
      id: planTemplate.id,
      name: planTemplate.name,
      templateDays: planTemplate.template_days.map((day) => ({
        key: formKey("day"),
        requirements: day.meal_requirements.map((requirement) => ({
          mealType: requirement.meal_type,
          requiredRecipeCount: String(requirement.required_recipe_count),
          fixedRecipes: requirement.fixed_recipe_ids.map((recipeId) => ({
            key: formKey("fixed"),
            recipeId,
          })),
        })),
      })),
    });
    setTemplateIssues([]);
    setTemplateStatus(`Editing ${planTemplate.name}.`);
  }

  function beginCreateSubscription() {
    setSubscriptionEditing(false);
    setSubscriptionForm(emptySubscription(createSubscriptionId()));
    setSubscriptionIssues([]);
    setSubscriptionStatus("");
  }

  function beginEditSubscription(subscription: SubscriptionJson) {
    setSubscriptionEditing(true);
    setSubscriptionForm({
      id: subscription.id,
      customerId: subscription.customer_id,
      planTemplateId: subscription.plan_template_id,
      startDate: subscription.start_date,
      endDate: subscription.end_date,
    });
    setSubscriptionIssues([]);
    setSubscriptionStatus(`Editing Subscription ${subscription.id}.`);
  }

  async function submitTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTemplatePending(true);
    setTemplateIssues([]);
    setTemplateStatus("");
    const value = templateJson(templateForm);
    try {
      const result = templateEditing
        ? await client.updatePlanTemplate(templateForm.id, mutable(value))
        : await client.createPlanTemplate(value);
      if (result.kind === "error") {
        setTemplateIssues(result.error.issues);
        setTemplateStatus(result.error.message);
        return;
      }
      await refresh();
      setTemplateStatus(templateEditing ? "Plan Template updated." : "Plan Template created.");
      setTemplateEditing(false);
      setTemplateForm(emptyTemplate(createPlanTemplateId()));
    } catch {
      setTemplateStatus("The Plan Template request could not reach the local API.");
    } finally {
      setTemplatePending(false);
    }
  }

  async function submitSubscription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubscriptionPending(true);
    setSubscriptionIssues([]);
    setSubscriptionStatus("");
    const value = subscriptionJson(subscriptionForm);
    try {
      const result = subscriptionEditing
        ? await client.updateSubscription(subscriptionForm.id, mutable(value))
        : await client.createSubscription(value);
      if (result.kind === "error") {
        setSubscriptionIssues(result.error.issues);
        setSubscriptionStatus(result.error.message);
        return;
      }
      await refresh();
      setSubscriptionStatus(
        subscriptionEditing ? "Subscription updated." : "Subscription created.",
      );
      setSubscriptionEditing(false);
      setSubscriptionForm(emptySubscription(createSubscriptionId()));
    } catch {
      setSubscriptionStatus("The Subscription request could not reach the local API.");
    } finally {
      setSubscriptionPending(false);
    }
  }

  function updateRequirement(
    dayIndex: number,
    requirementIndex: number,
    update: (requirement: RequirementForm) => RequirementForm,
  ) {
    setTemplateForm((current) => ({
      ...current,
      templateDays: current.templateDays.map((day, index) =>
        index === dayIndex
          ? {
              ...day,
              requirements: day.requirements.map((requirement, item) =>
                item === requirementIndex ? update(requirement) : requirement,
              ),
            }
          : day,
      ),
    }));
  }

  function moveDay(dayIndex: number, offset: -1 | 1) {
    setTemplateForm((current) => {
      const target = dayIndex + offset;
      if (target < 0 || target >= current.templateDays.length) return current;
      const templateDays = [...current.templateDays];
      const currentDay = templateDays[dayIndex];
      const targetDay = templateDays[target];
      if (currentDay === undefined || targetDay === undefined) return current;
      [templateDays[dayIndex], templateDays[target]] = [targetDay, currentDay];
      return { ...current, templateDays };
    });
  }

  return (
    <main className="schedule-shell">
      <header>
        <p className="eyebrow">Lodya · Local Kitchen Day Planner</p>
        <h1>Schedule</h1>
        <p>Maintain reusable Plan Templates and inclusive Customer Subscriptions.</p>
      </header>

      {loading && planTemplates === null ? <p role="status">Loading Schedule…</p> : null}
      {loadError === null ? null : (
        <p role="alert" className="error-message">
          {loadError}
        </p>
      )}
      {loading && planTemplates !== null ? <p role="status">Refreshing Schedule…</p> : null}

      <section aria-labelledby="template-list-heading" className="catalog-panel">
        <div className="section-heading">
          <h2 id="template-list-heading">Plan Templates</h2>
          <button type="button" onClick={beginCreateTemplate}>
            New Plan Template
          </button>
        </div>
        {planTemplates?.length === 0 ? <p>No Plan Templates have been added.</p> : null}
        {planTemplates === null || planTemplates.length === 0 ? null : (
          <ul className="recipe-list">
            {planTemplates.map((planTemplate) => (
              <li key={planTemplate.id}>
                <div>
                  <strong>{planTemplate.name}</strong>
                  <span>{planTemplate.template_days.length} Template Days</span>
                </div>
                <button type="button" onClick={() => beginEditTemplate(planTemplate)}>
                  Edit {planTemplate.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="template-form-heading"
        className="catalog-panel schedule-form-panel"
      >
        <h2 id="template-form-heading">
          {templateEditing ? "Edit Plan Template" : "Create Plan Template"}
        </h2>
        <form onSubmit={submitTemplate} noValidate>
          <label htmlFor="plan-template-id">Plan Template identifier</label>
          <input id="plan-template-id" value={templateForm.id} readOnly />
          <label htmlFor="plan-template-name">Plan Template name</label>
          <input
            id="plan-template-name"
            value={templateForm.name}
            aria-describedby={errorId(templateErrors, "/name", "template")}
            onChange={(event) => setTemplateForm({ ...templateForm, name: event.target.value })}
          />
          <FieldError errors={templateErrors} path="/name" family="template" />

          {templateForm.templateDays.map((day, dayIndex) => (
            <fieldset key={day.key}>
              <legend>Template Day {dayIndex + 1}</legend>
              <div className="form-actions">
                <button
                  type="button"
                  disabled={dayIndex === 0}
                  onClick={() => moveDay(dayIndex, -1)}
                >
                  Move Template Day {dayIndex + 1} up
                </button>
                <button
                  type="button"
                  disabled={dayIndex === templateForm.templateDays.length - 1}
                  onClick={() => moveDay(dayIndex, 1)}
                >
                  Move Template Day {dayIndex + 1} down
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTemplateForm({
                      ...templateForm,
                      templateDays: templateForm.templateDays.filter(
                        (_, index) => index !== dayIndex,
                      ),
                    })
                  }
                >
                  Remove Template Day {dayIndex + 1}
                </button>
              </div>
              {day.requirements.map((requirement, requirementIndex) => {
                const requirementPath = `/template_days/${dayIndex}/meal_requirements/${requirementIndex}`;
                const count = Number(requirement.requiredRecipeCount);
                const availableRecipes = recipes.filter((recipe) =>
                  recipe.meal_types.includes(requirement.mealType),
                );
                return (
                  <fieldset className="meal-requirement" key={requirement.mealType}>
                    <legend>
                      {displayMealType(requirement.mealType)} · Template Day {dayIndex + 1}
                    </legend>
                    <label htmlFor={`count-${dayIndex}-${requirement.mealType}`}>
                      {displayMealType(requirement.mealType)} required Recipe count, day{" "}
                      {dayIndex + 1}
                    </label>
                    <input
                      id={`count-${dayIndex}-${requirement.mealType}`}
                      type="number"
                      min="0"
                      step="1"
                      value={requirement.requiredRecipeCount}
                      aria-describedby={errorId(
                        templateErrors,
                        `${requirementPath}/required_recipe_count`,
                        "template",
                      )}
                      onChange={(event) => {
                        const value = event.target.value;
                        const maximum = Number(value);
                        updateRequirement(dayIndex, requirementIndex, (current) => ({
                          ...current,
                          requiredRecipeCount: value,
                          fixedRecipes:
                            Number.isInteger(maximum) && maximum >= 0
                              ? current.fixedRecipes.slice(0, maximum)
                              : current.fixedRecipes,
                        }));
                      }}
                    />
                    <FieldError
                      errors={templateErrors}
                      path={`${requirementPath}/required_recipe_count`}
                      family="template"
                    />
                    {requirement.fixedRecipes.map((fixedRecipe, fixedIndex) => {
                      const fixedPath = `${requirementPath}/fixed_recipe_ids/${fixedIndex}`;
                      return (
                        <div className="tag-row" key={fixedRecipe.key}>
                          <label
                            htmlFor={`fixed-${dayIndex}-${requirement.mealType}-${fixedIndex}`}
                          >
                            {displayMealType(requirement.mealType)} Fixed Recipe {fixedIndex + 1},
                            day {dayIndex + 1}
                          </label>
                          <select
                            id={`fixed-${dayIndex}-${requirement.mealType}-${fixedIndex}`}
                            value={fixedRecipe.recipeId}
                            aria-describedby={errorId(templateErrors, fixedPath, "template")}
                            onChange={(event) =>
                              updateRequirement(dayIndex, requirementIndex, (current) => ({
                                ...current,
                                fixedRecipes: replaceAt(current.fixedRecipes, fixedIndex, {
                                  ...fixedRecipe,
                                  recipeId: event.target.value,
                                }),
                              }))
                            }
                          >
                            <option value="">Select a Recipe</option>
                            {availableRecipes.map((recipe) => (
                              <option key={recipe.id} value={recipe.id}>
                                {recipe.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              updateRequirement(dayIndex, requirementIndex, (current) => ({
                                ...current,
                                fixedRecipes: current.fixedRecipes.filter(
                                  (item) => item.key !== fixedRecipe.key,
                                ),
                              }))
                            }
                          >
                            Remove {displayMealType(requirement.mealType)} Fixed Recipe{" "}
                            {fixedIndex + 1}, day {dayIndex + 1}
                          </button>
                          <FieldError errors={templateErrors} path={fixedPath} family="template" />
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      disabled={
                        !Number.isInteger(count) ||
                        count < 1 ||
                        requirement.fixedRecipes.length >= count
                      }
                      onClick={() =>
                        updateRequirement(dayIndex, requirementIndex, (current) => ({
                          ...current,
                          fixedRecipes: [
                            ...current.fixedRecipes,
                            { key: formKey("fixed"), recipeId: "" },
                          ],
                        }))
                      }
                    >
                      Add {displayMealType(requirement.mealType)} Fixed Recipe, day {dayIndex + 1}
                    </button>
                  </fieldset>
                );
              })}
            </fieldset>
          ))}
          <button
            type="button"
            onClick={() =>
              setTemplateForm({
                ...templateForm,
                templateDays: [...templateForm.templateDays, emptyDay()],
              })
            }
          >
            Add Template Day
          </button>
          <div className="form-actions">
            <button type="submit" disabled={templatePending}>
              {templatePending
                ? "Saving Plan Template…"
                : templateEditing
                  ? "Update Plan Template"
                  : "Create Plan Template"}
            </button>
            {templateEditing ? (
              <button type="button" onClick={beginCreateTemplate}>
                Cancel Plan Template edit
              </button>
            ) : null}
          </div>
          <p className={templateIssues.length > 0 ? "error-message" : ""} aria-live="polite">
            {templateStatus}
          </p>
        </form>
      </section>

      <section aria-labelledby="subscription-list-heading" className="catalog-panel">
        <div className="section-heading">
          <h2 id="subscription-list-heading">Subscriptions</h2>
          <button type="button" onClick={beginCreateSubscription}>
            New Subscription
          </button>
        </div>
        {subscriptions?.length === 0 ? <p>No Subscriptions have been added.</p> : null}
        {subscriptions === null || subscriptions.length === 0 ? null : (
          <ul className="recipe-list">
            {subscriptions.map((subscription) => (
              <li key={subscription.id}>
                <div>
                  <strong>{customerName(customers, subscription.customer_id)}</strong>
                  <span>
                    {templateName(planTemplates ?? [], subscription.plan_template_id)} ·{" "}
                    {subscription.start_date}–{subscription.end_date}
                  </span>
                </div>
                <button type="button" onClick={() => beginEditSubscription(subscription)}>
                  Edit Subscription {subscription.id}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="subscription-form-heading"
        className="catalog-panel schedule-form-panel"
      >
        <h2 id="subscription-form-heading">
          {subscriptionEditing ? "Edit Subscription" : "Create Subscription"}
        </h2>
        <form onSubmit={submitSubscription} noValidate>
          <label htmlFor="subscription-id">Subscription identifier</label>
          <input id="subscription-id" value={subscriptionForm.id} readOnly />
          <label htmlFor="subscription-customer">Customer</label>
          <select
            id="subscription-customer"
            value={subscriptionForm.customerId}
            aria-describedby={errorId(subscriptionErrors, "/customer_id", "subscription")}
            onChange={(event) =>
              setSubscriptionForm({ ...subscriptionForm, customerId: event.target.value })
            }
          >
            <option value="">Select a Customer</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.display_name}
              </option>
            ))}
          </select>
          <FieldError errors={subscriptionErrors} path="/customer_id" family="subscription" />
          <label htmlFor="subscription-template">Plan Template</label>
          <select
            id="subscription-template"
            value={subscriptionForm.planTemplateId}
            aria-describedby={errorId(subscriptionErrors, "/plan_template_id", "subscription")}
            onChange={(event) =>
              setSubscriptionForm({ ...subscriptionForm, planTemplateId: event.target.value })
            }
          >
            <option value="">Select a Plan Template</option>
            {(planTemplates ?? []).map((planTemplate) => (
              <option key={planTemplate.id} value={planTemplate.id}>
                {planTemplate.name}
              </option>
            ))}
          </select>
          <FieldError errors={subscriptionErrors} path="/plan_template_id" family="subscription" />
          <label htmlFor="subscription-start-date">Start date</label>
          <input
            id="subscription-start-date"
            type="date"
            value={subscriptionForm.startDate}
            aria-describedby={errorId(subscriptionErrors, "/start_date", "subscription")}
            onChange={(event) =>
              setSubscriptionForm({ ...subscriptionForm, startDate: event.target.value })
            }
          />
          <FieldError errors={subscriptionErrors} path="/start_date" family="subscription" />
          <label htmlFor="subscription-end-date">End date</label>
          <input
            id="subscription-end-date"
            type="date"
            value={subscriptionForm.endDate}
            aria-describedby={errorId(subscriptionErrors, "/end_date", "subscription")}
            onChange={(event) =>
              setSubscriptionForm({ ...subscriptionForm, endDate: event.target.value })
            }
          />
          <FieldError errors={subscriptionErrors} path="/end_date" family="subscription" />
          <div className="form-actions">
            <button type="submit" disabled={subscriptionPending}>
              {subscriptionPending
                ? "Saving Subscription…"
                : subscriptionEditing
                  ? "Update Subscription"
                  : "Create Subscription"}
            </button>
            {subscriptionEditing ? (
              <button type="button" onClick={beginCreateSubscription}>
                Cancel Subscription edit
              </button>
            ) : null}
          </div>
          <p className={subscriptionIssues.length > 0 ? "error-message" : ""} aria-live="polite">
            {subscriptionStatus}
          </p>
        </form>
      </section>
    </main>
  );
}

function FieldError({
  errors,
  path,
  family,
}: {
  errors: ReadonlyMap<string, string>;
  path: string;
  family: "template" | "subscription";
}) {
  const message = errors.get(path);
  return message === undefined ? null : (
    <p id={fieldErrorId(path, family)} className="field-error">
      {message}
    </p>
  );
}

function emptyDay(): TemplateDayForm {
  return {
    key: formKey("day"),
    requirements: RECIPE_MEAL_TYPES.map((mealType) => ({
      mealType,
      requiredRecipeCount: "0",
      fixedRecipes: [],
    })),
  };
}

function emptyTemplate(id: string): PlanTemplateForm {
  return { id, name: "", templateDays: [emptyDay()] };
}

function emptySubscription(id: string): SubscriptionForm {
  return { id, customerId: "", planTemplateId: "", startDate: "", endDate: "" };
}

function templateJson(form: PlanTemplateForm): PlanTemplateJson {
  return {
    id: form.id,
    name: form.name,
    template_days: form.templateDays.map((day) => ({
      meal_requirements: day.requirements.map((requirement) => ({
        meal_type: requirement.mealType,
        required_recipe_count:
          requirement.requiredRecipeCount === ""
            ? Number.NaN
            : Number(requirement.requiredRecipeCount),
        fixed_recipe_ids: requirement.fixedRecipes.map(({ recipeId }) => recipeId),
      })),
    })),
  };
}

function subscriptionJson(form: SubscriptionForm): SubscriptionJson {
  return {
    id: form.id,
    customer_id: form.customerId,
    plan_template_id: form.planTemplateId,
    start_date: form.startDate,
    end_date: form.endDate,
  };
}

function mutable<T extends { id: string }>(value: T): Omit<T, "id"> {
  const { id: _id, ...candidate } = value;
  return candidate;
}

function issueMap(issues: readonly ApiIssueJson[]): ReadonlyMap<string, string> {
  return new Map(issues.map((issue) => [issue.path, issue.message]));
}

function errorId(
  errors: ReadonlyMap<string, string>,
  path: string,
  family: "template" | "subscription",
): string | undefined {
  return errors.has(path) ? fieldErrorId(path, family) : undefined;
}

function fieldErrorId(path: string, family: "template" | "subscription"): string {
  return `${family}-error-${path.replaceAll("/", "-")}`;
}

function replaceAt<T>(values: readonly T[], index: number, value: T): T[] {
  return values.map((item, itemIndex) => (itemIndex === index ? value : item));
}

let nextFormKey = 0;

function formKey(prefix: string): string {
  nextFormKey += 1;
  return `${prefix}-${nextFormKey}`;
}

function displayMealType(mealType: string): string {
  return mealType.charAt(0) + mealType.slice(1).toLowerCase();
}

function customerName(customers: readonly CustomerJson[], id: string): string {
  return customers.find((customer) => customer.id === id)?.display_name ?? id;
}

function templateName(planTemplates: readonly PlanTemplateJson[], id: string): string {
  return planTemplates.find((planTemplate) => planTemplate.id === id)?.name ?? id;
}
