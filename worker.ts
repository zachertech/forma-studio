import { generate, type ModelConfig } from "./src/server/generate";

interface Env extends ModelConfig {
  GENERATION_LIMIT: {
    limit(options: { key: string }): Promise<{ success: boolean }>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/api/generate")
      return new Response("Not found", { status: 404 });
    if (request.method !== "POST")
      return new Response("Method not allowed", {
        status: 405,
        headers: { Allow: "POST" },
      });
    if (request.headers.get("Origin") !== url.origin) {
      return Response.json(
        { message: "请从 Forma 页面发起请求。" },
        { status: 403 },
      );
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    return generate(
      request,
      env,
      ip,
      async () => (await env.GENERATION_LIMIT.limit({ key: ip })).success,
    );
  },
};
