import { spawn, type ChildProcess } from "child_process";
import path from "path";

type Service = Readonly<{
  name: string;
  command: string;
  args: readonly string[];
}>;

const isDevelopmentLauncher = path.extname(__filename) === ".ts";
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const services: readonly Service[] = isDevelopmentLauncher
  ? [
      {
        name: "@lodya/api",
        command: npmCommand,
        args: ["run", "dev", "--workspace", "@lodya/api"],
      },
      {
        name: "@lodya/web",
        command: npmCommand,
        args: ["run", "dev", "--workspace", "@lodya/web"],
      },
    ]
  : [
      {
        name: "Local Runtime",
        command: process.execPath,
        args: [path.resolve("apps/api/dist/production.js")],
      },
    ];

const children = new Map<number, ChildProcess>();
let stopping = false;

function stopChild(child: ChildProcess, signal: NodeJS.Signals): void {
  if (child.exitCode !== null || child.signalCode !== null || child.pid === undefined) return;
  if (process.platform !== "win32") {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {
      // The process may have exited between the status check and signal delivery.
    }
  }
  child.kill(signal);
}

function stopAll(signal: NodeJS.Signals): void {
  if (stopping) return;
  stopping = true;
  for (const child of children.values()) stopChild(child, signal);
}

for (const service of services) {
  const child = spawn(service.command, [...service.args], {
    cwd: process.cwd(),
    detached: process.platform !== "win32",
    env: process.env,
    stdio: "inherit",
  });
  if (child.pid !== undefined) children.set(child.pid, child);
  child.once("error", (error) => {
    process.stderr.write(`${service.name} failed to start: ${error.message}\n`);
    process.exitCode = 1;
    stopAll("SIGTERM");
  });
  child.once("exit", (code, signal) => {
    if (child.pid !== undefined) children.delete(child.pid);
    if (!stopping) {
      process.exitCode = code ?? (signal === null ? 1 : 128);
      stopAll("SIGTERM");
    }
  });
}

process.once("SIGINT", () => stopAll("SIGINT"));
process.once("SIGTERM", () => stopAll("SIGTERM"));
