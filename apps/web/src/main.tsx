import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { LodyaWorkspace } from "./workspace.js";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("Lodya workspace root element is missing.");

createRoot(root).render(
  <StrictMode>
    <LodyaWorkspace />
  </StrictMode>,
);
