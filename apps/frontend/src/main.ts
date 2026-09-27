import { isRuntimeStatus } from "@lodya/core";

import styles from "./app.module.css";

const applicationClass = styles.application;
if (applicationClass === undefined) throw new Error("Frontend styles did not build.");
document.documentElement.classList.add(applicationClass);

const output = document.querySelector<HTMLOutputElement>("#runtime-status");

async function showRuntimeStatus(): Promise<void> {
  if (output === null) return;
  try {
    const response = await fetch("/api/status", { headers: { accept: "application/json" } });
    const value: unknown = await response.json();
    if (!response.ok || !isRuntimeStatus(value)) throw new Error("Invalid runtime status.");
    output.textContent = `${value.status}; ${value.store}`;
  } catch {
    output.textContent = "Unavailable";
  }
}

void showRuntimeStatus();
