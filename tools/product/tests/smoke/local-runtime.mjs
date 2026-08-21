import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const directory = await mkdtemp(join(tmpdir(), "lodya-local-runtime-smoke-"));
const databasePath = join(directory, "lodya.sqlite");
const port = await availablePort();
let processState;

try {
  processState = startRoot(databasePath, port);
  const origin = `http://127.0.0.1:${port}`;
  const landing = await waitFor(`${origin}/`, processState);
  assert.equal(landing.status, 200);
  const html = await landing.text();
  assert.match(html, /<div id="root"><\/div>/);
  const assetPath = html.match(/(?:src|href)="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.notEqual(assetPath, undefined);
  assert.equal((await fetch(`${origin}${assetPath}`)).status, 200);

  for (const path of ["/recipes", "/customers", "/schedule", "/plans", "/unknown"]) {
    assert.equal((await fetch(`${origin}${path}`)).status, 200, path);
  }
  const recipe = {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Runtime Oats",
    meal_types: ["BREAKFAST"],
    customer_constraint_tags: [],
    within_meal_tags: [],
    between_day_tags: [],
  };
  const created = await fetch(`${origin}/api/recipes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(recipe),
  });
  assert.equal(created.status, 201);

  await stopRoot(processState);
  processState = startRoot(databasePath, port);
  const reopened = await waitFor(`${origin}/api/recipes`, processState);
  assert.equal(reopened.status, 200);
  assert.deepEqual(await reopened.json(), { recipes: [recipe] });
  await stopRoot(processState);
  processState = undefined;
  await assert.rejects(fetch(`${origin}/api/recipes`));

  const invalid = startRoot(directory, await availablePort());
  const exit = await waitForExit(invalid);
  assert.notEqual(exit.code, 0);
  assert.deepEqual(invalid.stderr.trim().split("\n"), [
    `Lodya failed to start: Unable to open SQLite database at "${directory}".`,
  ]);

  process.stdout.write(
    "Root production runtime, same-origin assets, restart, and cleanup passed.\n",
  );
} finally {
  if (processState !== undefined) await stopRoot(processState);
  await rm(directory, { recursive: true, force: true });
}

function startRoot(path, selectedPort) {
  const child = spawn(npmCommand, ["start", "--silent"], {
    cwd: REPOSITORY_ROOT,
    detached: process.platform !== "win32",
    env: {
      ...process.env,
      LODYA_DATABASE_PATH: path,
      LODYA_HOST: "127.0.0.1",
      LODYA_PORT: String(selectedPort),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const state = { child, stdout: "", stderr: "" };
  child.stdout.on("data", (chunk) => {
    state.stdout += String(chunk);
  });
  child.stderr.on("data", (chunk) => {
    state.stderr += String(chunk);
  });
  return state;
}

async function waitFor(url, state) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (state.child.exitCode !== null) {
      throw new Error(`Local Runtime exited early.\n${state.stdout}\n${state.stderr}`);
    }
    try {
      return await fetch(url);
    } catch {
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 50));
    }
  }
  throw new Error(`Local Runtime did not start.\n${state.stdout}\n${state.stderr}`);
}

async function stopRoot(state) {
  if (state.child.exitCode !== null) return;
  if (process.platform === "win32" || state.child.pid === undefined) state.child.kill("SIGTERM");
  else process.kill(-state.child.pid, "SIGTERM");
  await waitForExit(state);
}

async function waitForExit(state) {
  if (state.child.exitCode !== null) {
    return { code: state.child.exitCode, signal: state.child.signalCode };
  }
  return new Promise((resolvePromise, reject) => {
    const timeout = setTimeout(
      () => reject(new Error(`Process did not exit.\n${state.stdout}\n${state.stderr}`)),
      10_000,
    );
    state.child.once("exit", (code, signal) => {
      clearTimeout(timeout);
      resolvePromise({ code, signal });
    });
  });
}

async function availablePort() {
  const server = createServer();
  await new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolvePromise);
  });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("No temporary port.");
  await new Promise((resolvePromise, reject) =>
    server.close((error) => (error === undefined ? resolvePromise() : reject(error))),
  );
  return address.port;
}
