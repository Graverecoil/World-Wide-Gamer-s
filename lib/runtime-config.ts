export function usesDatabase() {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

export function assertProductionConfig() {
  if (process.env.WWG_DEMO === "1") throw new Error("WWG_DEMO must not be set on the live server.");
  const url = required("SUPABASE_URL");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) {
    throw new Error("SUPABASE_URL must be the project URL from Supabase.");
  }
  assertServiceKey(required("SUPABASE_SERVICE_ROLE_KEY"));
  if (required("WWG_SETUP_KEY").length < 16) throw new Error("WWG_SETUP_KEY must be at least 16 characters.");
  const origin = required("WWG_ORIGIN").replace(/\/$/, "");
  if (!/^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(origin)) {
    throw new Error("WWG_ORIGIN must be the https address of the live site.");
  }
  if (required("CRON_SECRET").length < 16) throw new Error("CRON_SECRET must be at least 16 characters.");
}

function required(name: string) {
  const value = process.env[name]?.trim() ?? "";
  if (!value) throw new Error(`Set ${name} before starting the live server.`);
  return value;
}

function assertServiceKey(key: string) {
  if (key.startsWith("sb_publishable_")) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY must be the secret key, kept only on the server.");
  }
  if (key.startsWith("sb_secret_")) return;
  const role = jwtRole(key);
  if (role && role !== "service_role") {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY must be the service role key, kept only on the server.");
  }
}

function jwtRole(key: string) {
  const payload = key.split(".")[1];
  if (!payload) return "";
  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = JSON.parse(atob(padded)) as { role?: string };
    return json.role ?? "";
  } catch {
    return "";
  }
}
