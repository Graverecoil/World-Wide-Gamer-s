import { createClient } from "@supabase/supabase-js";
import { readFile } from "fs/promises";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
  process.exit(1);
}

const raw = JSON.parse(await readFile(new URL("../data/forum.json", import.meta.url), "utf8"));
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const existing = await supabase.from("forum_state").select("id").eq("id", 1).maybeSingle();
if (existing.error) {
  console.error(existing.error.message);
  process.exit(1);
}
if (existing.data) {
  console.error("Supabase already has a forum. This import will not overwrite it.");
  process.exit(1);
}
const { error } = await supabase.rpc("forum_write", { expected_revision: 0, next_document: raw });
if (error) {
  console.error(error.message);
  process.exit(1);
}
console.log("Imported data/forum.json into Supabase.");
