const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");

process.env.NODE_ENV = "test";
process.env.FRONTEND_ORIGIN = "https://frontend.example";
process.env.GROQ_API_KEY = "";
process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
process.env.SESSION_SECRET = "test-session-secret-that-is-long-enough";
process.env.MONGODB_URI = "";

const jwt = require("jsonwebtoken");
const validSessionCookie = `ai_chat_session=${jwt.sign(
  { googleId: "test-google-user" },
  process.env.SESSION_SECRET,
  { expiresIn: "1h" }
)}`;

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
  const preflight = await fetch(`${baseUrl}/api/conversations`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://frontend.example",
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "content-type",
    },
  });
  const blocked = await fetch(`${baseUrl}/healthz`, {
    headers: { Origin: "https://untrusted.example" },
  });

  assert.equal(
    allowed.headers.get("access-control-allow-origin"),
    "https://frontend.example"
  );
  assert.match(
    preflight.headers.get("access-control-allow-headers"),
    /content-type/i
  );
  assert.equal(
    preflight.headers.get("access-control-allow-credentials"),
    "true"
  );
  assert.equal(blocked.status, 403);
});

test("chat, conversation, and session endpoints require a valid session cookie", async () => {
  const chatResponse = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "hello" }),
  });
  const conversationsResponse = await fetch(
    `${baseUrl}/api/conversations`
  );
  const sessionResponse = await fetch(`${baseUrl}/api/auth/me`);

  assert.equal(chatResponse.status, 401);
  assert.equal(conversationsResponse.status, 401);
  assert.equal(sessionResponse.status, 401);
});

test("session restore reports a missing database after validating the cookie", async () => {
  const response = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: validSessionCookie },
  });

  assert.equal(response.status, 503);
});

test("logout clears the persistent session cookie with local-development attributes", async () => {
  const response = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
  });
  const cookie = response.headers.get("set-cookie");

  assert.equal(response.status, 204);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.doesNotMatch(cookie, /;\s*Secure/i);
});

test("chat endpoint rejects invalid and oversized messages", async () => {
  const headers = {
    Cookie: validSessionCookie,
    "Content-Type": "application/json",
  };
  const empty = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({ message: "  " }),
  });
  const tooLong = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({ message: "a".repeat(4001) }),
  });

  assert.equal(empty.status, 400);
  assert.equal(tooLong.status, 400);
});

test("chat endpoint reports missing provider configuration", async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: {
      Cookie: validSessionCookie,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message: "hello" }),
  });

  assert.equal(response.status, 503);
});

test("chat endpoint identifies the assistant as Qurtuba", async () => {
  const originalFetch = global.fetch;
  const originalApiKey = process.env.GROQ_API_KEY;
  let completionRequest;
  process.env.GROQ_API_KEY = "test-groq-api-key";
  global.fetch = async (url, options) => {
    if (String(url).startsWith("https://api.groq.com/openai/v1/")) {
      completionRequest = JSON.parse(options.body);
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "I am Qurtuba." } }],
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    return originalFetch(url, options);
  };

  try {
    const response = await originalFetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        Cookie: validSessionCookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: "Who are you?" }),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(completionRequest.messages, [
      {
        role: "system",
        content:
          "You are Qurtuba, a helpful AI assistant. Do not identify yourself as ChatGPT or claim to be a different assistant.",
      },
      { role: "user", content: "Who are you?" },
    ]);
    assert.deepEqual(await response.json(), { reply: "I am Qurtuba." });
  } finally {
    global.fetch = originalFetch;
    if (originalApiKey === undefined) {
      delete process.env.GROQ_API_KEY;
    } else {
      process.env.GROQ_API_KEY = originalApiKey;
    }
  }
});

test("conversation endpoint reports missing MongoDB configuration", async () => {
  const response = await fetch(`${baseUrl}/api/conversations`, {
    headers: { Cookie: validSessionCookie },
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
    body: JSON.stringify({ message: "a".repeat(2100000) }),
  });

  assert.equal(malformed.status, 400);
  assert.equal(tooLarge.status, 413);
});
