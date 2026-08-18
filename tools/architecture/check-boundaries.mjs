#!/usr/bin/env node

import { resolve } from "node:path";

import { checkRepository, formatBoundaryResult } from "./src/workspace-policy.mjs";

function requestedRoot(arguments_) {
  if (arguments_.length === 0) return process.cwd();
  if (arguments_.length === 2 && arguments_[0] === "--root") return resolve(arguments_[1]);
  process.stderr.write("Usage: check-boundaries.mjs [--root DIRECTORY]\n");
  process.exitCode = 2;
  return null;
}

const root = requestedRoot(process.argv.slice(2));
if (root !== null) {
  const result = checkRepository(root);
  process.stdout.write(formatBoundaryResult(result));
  if (!result.ok) process.exitCode = 1;
}
