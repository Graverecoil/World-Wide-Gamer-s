function databaseUrl() {
  return process.env["SUPABASE_URL"]?.trim() ?? "";
}

export function databaseConfigured() {
  return /^postgres(?:ql)?:\/\//i.test(databaseUrl());
}

export function assertProductionConfig() {
  if (process.env.WWG_DEMO === "1") throw new Error("WWG_DEMO must not be set on the live server.");
  if (!databaseConfigured()) {
    throw new Error("Set SUPABASE_URL to the Supabase Postgres connection string.");
  }
}
