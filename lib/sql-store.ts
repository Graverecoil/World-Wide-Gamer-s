import { Pool, type PoolClient } from "pg";
import type { DB } from "@/lib/types";

function asDoc(value: unknown): Partial<DB> {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === "object" ? (parsed as Partial<DB>) : {};
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" ? (value as Partial<DB>) : {};
}

export function databaseUrl() {
  return process.env.DATABASE_URL || process.env.NETLIFY_DB_URL || "";
}

export function usesPostgres() {
  return Boolean(databaseUrl());
}

let pool: Pool | null = null;
let schemaReady: Promise<void> | null = null;

function sslFor(url: string) {
  try {
    const mode = new URL(url).searchParams.get("sslmode");
    if (mode === "require" || mode === "prefer" || mode === "verify-ca" || mode === "verify-full") {
      return { rejectUnauthorized: mode === "verify-ca" || mode === "verify-full" };
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function getPool() {
  const connectionString = databaseUrl();
  if (!connectionString) throw new Error("DATABASE_URL is not set.");
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 4,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 5_000,
      ssl: sslFor(connectionString),
    });
    pool.on("error", (error) => {
      console.error("Postgres connection dropped.", error);
    });
  }
  return pool;
}

async function ensureSchema(client: PoolClient) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS forum_state (
      id integer PRIMARY KEY,
      doc jsonb NOT NULL,
      recovery_marker text NOT NULL DEFAULT ''
    )
  `);
  await client.query(`
    CREATE TABLE IF NOT EXISTS auth_guard (
      id integer PRIMARY KEY,
      doc jsonb NOT NULL
    )
  `);
  await client.query(
    "INSERT INTO forum_state (id, doc, recovery_marker) VALUES (1, $1::jsonb, '') ON CONFLICT (id) DO NOTHING",
    ["{}"],
  );
  await client.query(
    "INSERT INTO auth_guard (id, doc) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING",
    ['{"login":[],"signup":{"count":0,"reset":0}}'],
  );
}

async function connect() {
  const client = await getPool().connect();
  try {
    if (!schemaReady) {
      schemaReady = ensureSchema(client).catch((error) => {
        schemaReady = null;
        throw error;
      });
    }
    await schemaReady;
    return client;
  } catch (error) {
    client.release();
    throw error;
  }
}

export async function withForumLock<T>(
  fn: (state: { doc: Partial<DB>; marker: string }) => Promise<{ result: T; doc?: DB; marker?: string }>,
): Promise<T> {
  const client = await connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query("SELECT doc, recovery_marker FROM forum_state WHERE id = 1 FOR UPDATE");
    const row = rows[0] as { doc?: unknown; recovery_marker?: unknown } | undefined;
    const doc = asDoc(row?.doc);
    const marker = typeof row?.recovery_marker === "string" ? row.recovery_marker : "";
    const outcome = await fn({ doc, marker });
    if (outcome.doc) {
      await client.query("UPDATE forum_state SET doc = $1::jsonb, recovery_marker = $2 WHERE id = 1", [
        JSON.stringify(outcome.doc),
        outcome.marker ?? marker,
      ]);
    }
    await client.query("COMMIT");
    return outcome.result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export type GuardDoc = { login: [string, { count: number; reset: number }][]; signup: { count: number; reset: number } };

function parseGuard(value: unknown): GuardDoc {
  let raw = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      raw = null;
    }
  }
  if (!raw || typeof raw !== "object") return { login: [], signup: { count: 0, reset: 0 } };
  const record = raw as Partial<GuardDoc>;
  const signup = record.signup;
  return {
    login: Array.isArray(record.login) ? record.login : [],
    signup: signup && typeof signup.count === "number" && typeof signup.reset === "number" ? signup : { count: 0, reset: 0 },
  };
}

export async function withGuard<T>(fn: (doc: GuardDoc) => T): Promise<T> {
  const client = await connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query("SELECT doc FROM auth_guard WHERE id = 1 FOR UPDATE");
    const row = rows[0] as { doc?: unknown } | undefined;
    const doc = parseGuard(row?.doc);
    const result = fn(doc);
    await client.query("UPDATE auth_guard SET doc = $1::jsonb WHERE id = 1", [JSON.stringify(doc)]);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
