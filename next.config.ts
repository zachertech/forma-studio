import type { NextConfig } from "next";

const cloudflare = process.env.FORMA_STATIC === "1";

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  // On Cloudflare the Worker serves /api/generate, so export only the page.
  ...(cloudflare
    ? { output: "export" as const, pageExtensions: ["tsx", "jsx"] }
    : {
        async headers() {
          return [
            {
              source: "/:path*",
              headers: [
                { key: "X-Content-Type-Options", value: "nosniff" },
                { key: "Referrer-Policy", value: "no-referrer" },
                {
                  key: "Permissions-Policy",
                  value: "camera=(), microphone=(), geolocation=(), payment=()",
                },
                {
                  key: "Content-Security-Policy",
                  value:
                    "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
                },
              ],
            },
          ];
        },
      }),
};
export default config;
