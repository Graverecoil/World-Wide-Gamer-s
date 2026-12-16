import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DB } from "@/lib/types";

const ATTEMPTS = 8;

export type GuardDoc = {
  login: [string, { count: number; reset: number }][];
  signup: { count: number; reset: number };
};

type WriteResult = { ok?: boolean; revision?: number | string };
type DbError = { message?: string; code?: string } | null;

let client: SupabaseClient | null = null;

function supabaseAdmin() {
  const url = process.env.SUPABASE_URL?.trim() ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  if (!client) {
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

function raise(error: DbError, action: string): never {
  const missing =
    error?.code === "42P01" ||
    error?.code === "PGRST202" ||
    error?.code === "PGRST205" ||
    /forum_state|auth_guard|forum_write|guard_write/i.test(error?.message ?? "");
  if (missing) throw new Error("Run supabase/schema.sql in the Supabase SQL editor, then restart.");
  throw new Error(`The forum database could not ${action}.`);
}

async function writeRow(fn: "forum_write" | "guard_write", args: Record<string, unknown>) {
  const { data, error } = await supabaseAdmin().rpc(fn, args);
  if (error) raise(error, "save");
  const result = (data ?? {}) as WriteResult;
  return { ok: result.ok === true, revision: Number(result.revision ?? 0) };
}

function asDoc(value: unknown): Partial<DB> {
  return value && typeof value === "object" ? (value as Partial<DB>) : {};
}

async function readForum() {
  const { data, error } = await supabaseAdmin().from("forum_state").select("revision, doc, recovery_marker").eq("id", 1).maybeSingle();
  if (error) raise(error, "be read");
  if (!data) return { revision: 0, doc: {} as Partial<DB>, marker: "" };
  return {
    revision: Number(data.revision ?? 0),
    doc: asDoc(data.doc),
    marker: typeof data.recovery_marker === "string" ? data.recovery_marker : "",
  };
}

function emptyGuard(): GuardDoc {
  return { login: [], signup: { count: 0, reset: 0 } };
}

function parseGuard(value: unknown): GuardDoc {
  if (!value || typeof value !== "object") return emptyGuard();
  const record = value as Partial<GuardDoc>;
  const signup = record.signup;
  return {
    login: Array.isArray(record.login) ? record.login : [],
    signup: signup && typeof signup.count === "number" && typeof signup.reset === "number" ? signup : { count: 0, reset: 0 },
  };
}

async function readGuard() {
  const { data, error } = await supabaseAdmin().from("auth_guard").select("revision, doc").eq("id", 1).maybeSingle();
  if (error) raise(error, "be read");
  if (!data) return { revision: 0, doc: emptyGuard() };
  return { revision: Number(data.revision ?? 0), doc: parseGuard(data.doc) };
}

export async function withForumLock<T>(
  fn: (state: { doc: Partial<DB>; marker: string }) => Promise<{ result: T; doc?: DB; marker?: string }>,
): Promise<T> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const row = await readForum();
    const outcome = await fn({ doc: row.doc, marker: row.marker });
    if (!outcome.doc) return outcome.result;
    const saved = await writeRow("forum_write", {
      expected_revision: row.revision,
      next_doc: outcome.doc,
      next_marker: outcome.marker ?? row.marker,
    });
    if (saved.ok) return outcome.result;
  }
  throw new Error("The forum was busy. Try again.");
}

export async function withGuard<T>(fn: (doc: GuardDoc) => T): Promise<T> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const row = await readGuard();
    const before = JSON.stringify(row.doc);
    const result = fn(row.doc);
    if (JSON.stringify(row.doc) === before) return result;
    const saved = await writeRow("guard_write", {
      expected_revision: row.revision,
      next_doc: row.doc,
    });
    if (saved.ok) return result;
  }
  throw new Error("The forum was busy. Try again.");
}
