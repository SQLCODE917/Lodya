// Only the test child loads this file. The runtime must never open a client connection.
import { Server, Socket } from "node:net";
import { mock } from "node:test";

const deny = () => {
  throw Error("Unexpected network access");
};
const connect = mock.method(Socket.prototype, "connect", deny);
const fetch = mock.method(globalThis, "fetch", deny);
process.on("exit", () => {
  if (connect.mock.callCount() || fetch.mock.callCount()) process.exitCode = 2;
});

if (process.env.DEMO_FAULT === "listen") {
  mock.method(Server.prototype, "listen", () => {
    throw Error("Simulated listener failure");
  });
}
if (process.env.DEMO_FAULT === "refresh") {
  // Corrupt one outgoing request after a valid catalog has been published.
  let inventories = 0;
  globalThis.Request = class extends Request {
    constructor(...args) {
      super(...args);
      if (new URL(this.url).pathname.endsWith("/inventory") && ++inventories === 2)
        this.headers.delete("authorization");
    }
  };
}
