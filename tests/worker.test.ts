import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker";
import { readCompletion } from "../src/lib/generate";

const origin = "https://forma.test";
const valid = () =>
  new Request(origin + "/api/generate", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      "cf-connecting-ip": "192.0.2.12",
      "x-real-ip": "192.0.2.3",
    },
    body: JSON.stringify({ prompt: "Add a button" }),
  });
const env = {
  OPENAI_API_KEY: "test-only",
  GENERATION_LIMIT: {
    async limit({ key }: { key: string }) {
      assert.equal(key, "192.0.2.12");
      return { success: false };
    },
  },
};
test("Worker blocks cross-site and rate-limited requests before generation", async (t) => {
  const upstream = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("Unexpected"),
  );
  const bad = valid();
  bad.headers.set("origin", "https://other.test");
  assert.equal((await worker.fetch(bad, env)).status, 403);
  const noOrigin = valid();
  noOrigin.headers.delete("origin");
  assert.equal((await worker.fetch(noOrigin, env)).status, 403);
  const req = valid();
  req.headers.set("host", "forma.test");
  assert.equal((await worker.fetch(req, env)).status, 429);
  assert.equal(
    (await worker.fetch(new Request(origin + "/api/generate"), env)).status,
    405,
  );
  assert.equal(
    (await worker.fetch(new Request(origin + "/.env.local"), env)).status,
    404,
  );
  assert.equal(upstream.mock.callCount(), 0);
});
test("Worker accepts a complete stream and omits private response headers", async (t) => {
  const req = valid();
  req.headers.set("host", "forma.test");
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        'data: {"choices":[{"delta":{"content":"<html>"}}]}\n\ndata: {"choices":[{"delta":{"content":"test</html>"},"finish_reason":"stop"}]}\n\n',
        { headers: { "x-private": "not-for-clients" } },
      ),
  );
  const result = await worker.fetch(req, {
    ...env,
    GENERATION_LIMIT: {
      async limit() {
        return { success: true };
      },
    },
  });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("x-private"), null);
  let full = "";
  for await (const part of readCompletion(result.body!)) full += part;
  assert.equal(full, "<html>test</html>");
});
test("Incomplete streams cannot become saved projects", async () => {
  const r = new Response(
    'data: {"choices":[{"delta":{"content":"<html>"}}]}\n',
  );
  await assert.rejects(async () => {
    for await (const part of readCompletion(r.body!))
      assert.equal(part, "<html>");
  }, /中断/);
});
