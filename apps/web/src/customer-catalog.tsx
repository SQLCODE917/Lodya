import type { ApiIssueJson, CustomerJson } from "@lodya/api-contracts";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { createCustomerApiClient, type CustomerApiClient } from "./customer-api-client.js";

const DEFAULT_CLIENT = createCustomerApiClient();

type CustomerForm = {
  id: string;
  displayName: string;
  constraints: string[];
};

export type CustomerCatalogProps = Readonly<{
  client?: CustomerApiClient;
  createCustomerId?: () => string;
}>;

export function CustomerCatalog({
  client = DEFAULT_CLIENT,
  createCustomerId = () => crypto.randomUUID(),
}: CustomerCatalogProps) {
  const [customers, setCustomers] = useState<readonly CustomerJson[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<CustomerForm>(() => emptyForm(createCustomerId()));
  const [issues, setIssues] = useState<readonly ApiIssueJson[]>([]);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setCustomers(await client.listCustomers());
      setLoadError(null);
    } catch {
      setLoadError("Customers could not be loaded from the local API.");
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
    setForm(emptyForm(createCustomerId()));
    setIssues([]);
    setStatus("");
  }

  function beginEdit(customer: CustomerJson) {
    setEditing(true);
    setForm({
      id: customer.id,
      displayName: customer.display_name,
      constraints: customer.constraints.map(({ constraint_tag }) => constraint_tag),
    });
    setIssues([]);
    setStatus(`Editing ${customer.display_name}.`);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setIssues([]);
    setStatus("");
    const value = toCustomerJson(form);
    try {
      const result = editing
        ? await client.updateCustomer(form.id, mutableCustomer(value))
        : await client.createCustomer(value);
      if (result.kind === "error") {
        setIssues(result.error.issues);
        setStatus(result.error.message);
        return;
      }
      await refresh();
      setStatus(editing ? "Customer updated." : "Customer created.");
      setEditing(false);
      setForm(emptyForm(createCustomerId()));
    } catch {
      setStatus("The Customer request could not reach the local API.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="catalog-shell">
      <header>
        <p className="eyebrow">Lodya · Local Kitchen Day Planner</p>
        <h1>Customers</h1>
        <p>Maintain meal recipients and their hard Recipe exclusions.</p>
      </header>

      <section aria-labelledby="customer-list-heading" className="catalog-panel">
        <div className="section-heading">
          <h2 id="customer-list-heading">Customer list</h2>
          <button type="button" onClick={beginCreate}>
            New Customer
          </button>
        </div>
        {loading && customers === null ? <p role="status">Loading Customers…</p> : null}
        {loadError === null ? null : (
          <p role="alert" className="error-message">
            {loadError}
          </p>
        )}
        {customers?.length === 0 ? <p>No Customers have been added.</p> : null}
        {customers === null || customers.length === 0 ? null : (
          <ul className="recipe-list">
            {customers.map((customer) => (
              <li key={customer.id}>
                <div>
                  <strong>{customer.display_name}</strong>
                  <span>
                    {customer.constraints.length === 0
                      ? "No Customer Constraints"
                      : customer.constraints.map(({ constraint_tag }) => constraint_tag).join(", ")}
                  </span>
                </div>
                <button type="button" onClick={() => beginEdit(customer)}>
                  Edit {customer.display_name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {loading && customers !== null ? <p role="status">Refreshing Customers…</p> : null}
      </section>

      <section aria-labelledby="customer-form-heading" className="catalog-panel">
        <h2 id="customer-form-heading">{editing ? "Edit Customer" : "Create Customer"}</h2>
        <form onSubmit={submit} noValidate>
          <label htmlFor="customer-id">Customer identifier</label>
          <input id="customer-id" value={form.id} readOnly />

          <label htmlFor="customer-display-name">Customer display name</label>
          <input
            id="customer-display-name"
            value={form.displayName}
            aria-describedby={errorId(errors, "/display_name")}
            onChange={(event) => setForm({ ...form, displayName: event.target.value })}
          />
          <FieldError errors={errors} path="/display_name" />

          <fieldset>
            <legend>Customer Constraints</legend>
            {form.constraints.map((value, index) => {
              const inputId = `customer-constraint-${index}`;
              const path = `/constraints/${index}/constraint_tag`;
              return (
                <div className="tag-row" key={inputId}>
                  <label htmlFor={inputId}>Customer Constraint {index + 1}</label>
                  <input
                    id={inputId}
                    value={value}
                    aria-describedby={errorId(errors, path)}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        constraints: replaceAt(form.constraints, index, event.target.value),
                      })
                    }
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        constraints: form.constraints.filter((_, item) => item !== index),
                      })
                    }
                  >
                    Remove Customer Constraint {index + 1}
                  </button>
                  <FieldError errors={errors} path={path} />
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setForm({ ...form, constraints: [...form.constraints, ""] })}
            >
              Add Customer Constraint
            </button>
          </fieldset>

          <div className="form-actions">
            <button type="submit" disabled={pending}>
              {pending ? "Saving…" : editing ? "Update Customer" : "Create Customer"}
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

function FieldError({ errors, path }: { errors: ReadonlyMap<string, string>; path: string }) {
  const message = errors.get(path);
  return message === undefined ? null : (
    <p id={fieldErrorId(path)} className="field-error">
      {message}
    </p>
  );
}

function emptyForm(id: string): CustomerForm {
  return { id, displayName: "", constraints: [] };
}

function toCustomerJson(form: CustomerForm): CustomerJson {
  return {
    id: form.id,
    display_name: form.displayName,
    constraints: form.constraints.map((constraint_tag) => ({ constraint_tag })),
  };
}

function mutableCustomer(customer: CustomerJson) {
  const { id: _id, ...mutable } = customer;
  return mutable;
}

function replaceAt(values: readonly string[], index: number, value: string): string[] {
  return values.map((item, itemIndex) => (itemIndex === index ? value : item));
}

function errorId(errors: ReadonlyMap<string, string>, path: string): string | undefined {
  return errors.has(path) ? fieldErrorId(path) : undefined;
}

function fieldErrorId(path: string): string {
  return `customer-error-${path.replaceAll("/", "-")}`;
}
