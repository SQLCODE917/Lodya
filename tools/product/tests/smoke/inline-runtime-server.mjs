import { createWorkbookRuntime } from "./seeded-runtime.mjs";

const runtime = await createWorkbookRuntime();
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await runtime.close();
  process.exit(0);
}
process.on("message", (message) => {
  if (message === "restart") {
    void runtime.restart().then(() => process.send?.({ origin: runtime.origin }));
  } else if (message === "close") void close();
});
process.once("SIGTERM", () => void close());
process.once("SIGINT", () => void close());
process.send?.({ origin: runtime.origin });
