import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function connectionString() {
  const fromProcess = process.env.SUPABASE_URL?.trim();
  if (fromProcess) return fromProcess;
  let text = "";
  try {
    text = readFileSync(path.join(root, ".env"), "utf8");
  } catch {
    return "";
  }
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq).trim() !== "SUPABASE_URL") continue;
    return trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
  }
  return "";
}

export function sessionUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("SUPABASE_URL must be the Supabase Postgres connection string.");
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error("SUPABASE_URL must be the Supabase Postgres connection string.");
  }
  if (url.port === "6543") url.port = "5432";
  url.searchParams.delete("pgbouncer");
  url.searchParams.delete("connection_limit");
  if (!url.searchParams.has("sslmode")) url.searchParams.set("sslmode", "require");
  return url.toString();
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Usage: node scripts/prisma.mjs <prisma arguments>");
  process.exit(1);
}

const raw = connectionString();
if (args[0] === "generate" && !raw) {
  const generated = spawnSync("npx", ["prisma", "generate"], {
    cwd: root,
    env: { ...process.env, SUPABASE_URL: "postgresql://placeholder:placeholder@127.0.0.1:5432/placeholder" },
    stdio: "inherit",
    shell: true,
  });
  process.exit(generated.status ?? 1);
}
if (!raw) {
  console.error("Set SUPABASE_URL to the Supabase Postgres connection string.");
  process.exit(1);
}

let direct = raw;
try {
  direct = sessionUrl(raw);
} catch (error) {
  console.error(error instanceof Error ? error.message : "SUPABASE_URL is not a Postgres connection string.");
  process.exit(1);
}

const env = { ...process.env, SUPABASE_URL: direct };
const result = spawnSync("npx", ["prisma", ...args], {
  cwd: root,
  env,
  stdio: "inherit",
  shell: true,
});

process.exit(result.status ?? 1);
