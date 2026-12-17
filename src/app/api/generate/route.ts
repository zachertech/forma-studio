import { generate } from "@/server/generate";
export const runtime = "nodejs";
export const maxDuration = 120;
export function POST(req: Request) {
  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0] ||
    "local";
  return generate(
    req,
    {
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      OPENAI_BASE_URL: process.env.OPENAI_BASE_URL,
      OPENAI_MODEL: process.env.OPENAI_MODEL,
    },
    ip,
  );
}
