const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");

process.env.NODE_ENV = "production";
process.env.FRONTEND_ORIGIN = "https://frontend.example";
process.env.GROQ_API_KEY = "";

const app = require("../server");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
});

test("health endpoint responds without exposing Express", async () => {
  const response = await fetch(`${baseUrl}/healthz`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
  assert.equal(response.headers.get("x-powered-by"), null);
});

test("CORS allows the configured frontend and rejects other origins", async () => {
  const allowed = await fetch(`${baseUrl}/healthz`, {
    headers: { Origin: "https://frontend.example" },
  });
  const blocked = await fetch(`${baseUrl}/healthz`, {
    headers: { Origin: "https://untrusted.example" },
  });

  assert.equal(
    allowed.headers.get("access-control-allow-origin"),
    "https://frontend.example"
  );
  assert.equal(blocked.status, 403);
});

test("chat endpoint rejects invalid and oversized messages", async () => {
  const empty = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "  " }),
  });
  const tooLong = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "a".repeat(4001) }),
  });

  assert.equal(empty.status, 400);
  assert.equal(tooLong.status, 400);
});

test("chat endpoint reports missing provider configuration", async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "hello" }),
  });

  assert.equal(response.status, 503);
});

test("malformed and oversized request bodies have client error responses", async () => {
  const malformed = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  });
  const tooLarge = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "a".repeat(40000) }),
  });

  assert.equal(malformed.status, 400);
  assert.equal(tooLarge.status, 413);
});
