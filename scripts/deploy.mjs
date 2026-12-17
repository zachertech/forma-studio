import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";

// Only pass the named credential to Wrangler. A local .env file can contain
// unrelated secrets that should never be uploaded with this Worker.
const key =
  process.env.OPENAI_API_KEY?.trim() ||
  (existsSync(".env.local")
    ? parseEnv(readFileSync(".env.local", "utf8")).OPENAI_API_KEY?.trim()
    : undefined);
const folder = mkdtempSync(join(tmpdir(), "forma-deploy-"));
try {
  const args = ["deploy"];
  if (key) {
    for (const file of readdirSync("out", { recursive: true })) {
      const path = join("out", file);
      if (statSync(path).isFile() && readFileSync(path).includes(key))
        throw Error("Aborting: secret in public assets");
    }
    const file = join(folder, "secret.json");
    writeFileSync(file, JSON.stringify({ OPENAI_API_KEY: key }), {
      mode: 0o600,
    });
    args.push("--secrets-file", file);
  }
  const result = spawnSync("wrangler", args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
