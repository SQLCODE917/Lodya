import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { RecipeCatalog } from "./recipe-catalog.js";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("Recipe Catalog root element is missing.");

createRoot(root).render(
  <StrictMode>
    <RecipeCatalog />
  </StrictMode>,
);
