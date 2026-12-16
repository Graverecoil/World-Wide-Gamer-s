import { after } from "next/server";
import { emptyState, readDb, serialize } from "@/lib/db";
import { syncLivePings } from "@/lib/live";
import { currentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { user } = await currentUser();
  if (!user || user.banned) return Response.json(emptyState());
  after(() => syncLivePings());
  return Response.json(serialize(await readDb(), user.id));
}
