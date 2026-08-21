import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const directory = await mkdtemp(join(tmpdir(), "lodya-development-runtime-smoke-"));
const apiPort = await availablePort();
const webPort = await availablePort();
const apiOrigin = `http://127.0.0.1:${apiPort}`;
const webOrigin = `http://127.0.0.1:${webPort}`;
const child = spawn(npmCommand, ["run", "dev", "--silent"], {
  cwd: REPOSITORY_ROOT,
  detached: process.platform !== "win32",
  env: {
    ...process.env,
    LODYA_DATABASE_PATH: join(directory, "lodya.sqlite"),
    LODYA_HOST: "127.0.0.1",
    LODYA_PORT: String(apiPort),
    LODYA_WEB_PORT: String(webPort),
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

try {
  const api = await waitFor(`${apiOrigin}/api/recipes`);
  assert.equal(api.status, 200);
  assert.deepEqual(await api.json(), { recipes: [] });

  const page = await waitFor(`${webOrigin}/customers`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<div id="root"><\/div>/);
  const proxied = await fetch(`${webOrigin}/api/customers`);
  assert.equal(proxied.status, 200);
  assert.deepEqual(await proxied.json(), { customers: [] });

  await stop();
  await assert.rejects(fetch(`${apiOrigin}/api/recipes`));
  await assert.rejects(fetch(`${webOrigin}/recipes`));
  assert.match(state.stdout, /Lodya API listening|VITE/);
  process.stdout.write("Root development command started API, Vite, proxy, and clean shutdown.\n");
} finally {
  await stop();
  await rm(directory, { recursive: true, force: true });
}

async function waitFor(url) {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Development runtime exited early.\n${state.stdout}\n${state.stderr}`);
    }
    try {
      return await fetch(url);
    } catch {
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 50));
    }
  }
  throw new Error(`Development runtime did not start.\n${state.stdout}\n${state.stderr}`);
}

async function stop() {
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32" || child.pid === undefined) child.kill("SIGTERM");
  else process.kill(-child.pid, "SIGTERM");
  await new Promise((resolvePromise, reject) => {
    const timeout = setTimeout(
      () =>
        reject(new Error(`Development runtime did not stop.\n${state.stdout}\n${state.stderr}`)),
      10_000,
    );
    child.once("exit", () => {
      clearTimeout(timeout);
      resolvePromise();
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
