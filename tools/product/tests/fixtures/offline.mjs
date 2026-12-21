import assert from "node:assert/strict";
import { Socket } from "node:net";

// A swallowed error must still fail an offline test.
export function blockNetwork(t) {
  const deny = () => {
    throw new Error("Unexpected network access");
  };
  const fetch = t.mock.method(globalThis, "fetch", deny);
  const connect = t.mock.method(Socket.prototype, "connect", deny);
  t.after(() => {
    assert.equal(fetch.mock.callCount(), 0);
    assert.equal(connect.mock.callCount(), 0);
  });
}
