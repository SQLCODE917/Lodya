import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { LodyaApplicationShell } from "./application-shell.js";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("Lodya Application Shell root element is missing.");

createRoot(root).render(
  <StrictMode>
    <LodyaApplicationShell />
  </StrictMode>,
);
