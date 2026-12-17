import test from "node:test";
import assert from "node:assert/strict";
import { readEvents, readCompletion, extractHTML } from "../src/lib/generate";
import { previewSource, isAppData } from "../src/lib/sandbox";
import { POST } from "../src/app/api/generate/route";
import { examples } from "../src/lib/examples";
test("complete HTML only, strip wrapping markdown", () => {
  for (const example of examples)
    assert.equal(
      extractHTML("~~~html\n" + example.html + "\n~~~"),
      example.html,
    );
  assert.throws(() => extractHTML("<html><body>partial"));
  assert.throws(() => extractHTML("not a web page"));
});
test("decode split UTF-8 and CRLF events, ignore heartbeats and stop at DONE", async () => {
  const bytes = new TextEncoder().encode(
    ': ping\r\ndata: {"text":"生成应用"}\r\n\r\ndata: [DONE]\n\ndata: {}',
  );
  const stream = new ReadableStream({
    start(c) {
      for (const b of bytes) c.enqueue(Uint8Array.of(b));
      c.close();
    },
  });
  const events = [];
  for await (const e of readEvents(stream)) events.push(e);
  assert.deepEqual(events, [{ text: "生成应用" }, { done: true }]);
});
test("storage rejects oversized or complex records, seed cannot close bootstrap", () => {
  assert.equal(isAppData({ n: 1 }), false);
  assert.equal(isAppData({ n: "x".repeat(513000) }), false);
  assert.equal(isAppData({ n: "123" }), true);
  const html = previewSource("", { k: "</script><img src=x>" }, "test");
  assert.equal(html.includes("<img src=x>"), false);
  assert.match(html, /connect-src 'none'/);
});
function request(payload: unknown, origin = "https://example.test") {
  return new Request("https://example.test/api/generate", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      host: "example.test",
    },
    body: JSON.stringify(payload),
  });
}
test("missing key, cross-origin and invalid requests fail before contacting a provider", async () => {
  process.env.OPENAI_API_KEY = "";
  assert.equal((await POST(request({ prompt: "hi" }))).status, 503);
  process.env.OPENAI_API_KEY = "only-in-tests";
  assert.equal(
    (await POST(request({ prompt: "hi" }, "https://another.test"))).status,
    403,
  );
  assert.equal((await POST(request({ prompt: "  " }))).status, 400);
  assert.equal((await POST(request({ prompt: "test", html: [] }))).status, 400);
});
test("compatible streaming route forwards edits and does not leak provider diagnostics", async (t) => {
  process.env.OPENAI_API_KEY = "only-in-tests";
  process.env.OPENAI_BASE_URL = "https://example.test/v1/";
  const html = "<html><body>OK</body></html>";
  const fake = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init: RequestInit) => {
      assert.equal(url, "https://example.test/v1/chat/completions");
      const input = JSON.parse(String(init.body));
      assert.equal(input.stream, true);
      assert.equal(input.messages[1].content, html);
      assert.equal(
        new Headers(init.headers).get("authorization"),
        "Bearer only-in-tests",
      );
      return new Response(
        "data: " +
          JSON.stringify({ choices: [{ delta: { content: html } }] }) +
          "\n\ndata: [DONE]\n",
      );
    },
  );
  const result = await POST(request({ html, prompt: "add a button" }));
  let output = "";
  for await (const delta of readCompletion(result.body!)) output += delta;
  assert.equal(output, html);
  assert.equal(fake.mock.callCount(), 1);
  fake.mock.mockImplementation(
    async () => new Response("only-in-tests", { status: 401 }),
  );
  const error = await (await POST(request({ prompt: "retry" }))).text();
  assert.match(error, /API Key/);
  assert.doesNotMatch(error, /only-in-tests/);
});
test("supplemental QA requests require source and use a bounded JSON response", async (t) => {
  process.env.OPENAI_API_KEY = "only-in-tests";
  process.env.OPENAI_BASE_URL = "https://api.openai.com/v1";
  const payload = { mode: "scenario", prompt: "保存计数" };
  const html = "<html><body><button>Count</button></body></html>";
  const fake = t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      const input = JSON.parse(String(init.body));
      assert.equal(input.max_completion_tokens, 900);
      assert.equal(input.response_format.type, "json_object");
      assert.equal(JSON.parse(input.messages[1].content).source, html);
      return Response.json({ choices: [{ message: { content: "{}" } }] });
    },
  );
  assert.equal((await POST(request(payload))).status, 400);
  assert.equal(
    (await POST(request({ ...payload, html, mode: "arbitrary" }))).status,
    400,
  );
  assert.equal(
    (await POST(request({ ...payload, html, baseline: "not expected" })))
      .status,
    400,
  );
  const response = await POST(request({ ...payload, html }));
  assert.equal(response.status, 200);
  assert.equal(fake.mock.callCount(), 1);
});
