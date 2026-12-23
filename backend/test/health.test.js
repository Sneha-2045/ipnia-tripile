const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/app");
const { safeError } = require("../src/config/safeError");

test("health distinguishes HTTP liveness from database readiness", async (t) => {
  let state = { ready: false, database: "connecting" };
  const server = createApp({ getReadiness: () => state }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + "/health/live")).status, 200);
  const starting = await fetch(base + "/health");
  assert.equal(starting.status, 503);
  assert.equal((await starting.json()).database, "connecting");
  state = { ready: true, database: "connected" };
  const ready = await fetch(base + "/health");
  assert.equal(ready.status, 200);
  assert.equal((await ready.json()).status, "ready");
  state = { ready: false, database: "disconnected" };
  assert.equal((await fetch(base + "/health")).status, 503);
});

test("startup errors redact MongoDB credentials", () => {
  const result = safeError(new Error("Connection failed for mongodb+srv://user:password@example.net/db"));
  assert.doesNotMatch(result.message, /user|password|example\.net/);
});
