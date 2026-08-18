#!/usr/bin/env node

import { checkNodeVersion } from "./src/node-version.mjs";

function requestedVersion(arguments_) {
  if (arguments_.length === 0) {
    return process.version;
  }
  if (arguments_.length === 2 && arguments_[0] === "--version") {
    return arguments_[1];
  }
  process.stderr.write("Usage: check-node-version.mjs [--version VERSION]\n");
  process.exitCode = 2;
  return null;
}

const version = requestedVersion(process.argv.slice(2));
if (version !== null) {
  const result = checkNodeVersion(version);
  if (!result.ok) {
    process.stderr.write(`${result.diagnostic}\n`);
    process.exitCode = 1;
  }
}
