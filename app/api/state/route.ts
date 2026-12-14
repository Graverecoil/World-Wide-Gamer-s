import { emptyState, readDb, serialize } from "@/lib/db";
import { ensureLiveWatch } from "@/lib/live";
import { currentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  ensureLiveWatch();
  const { user } = await currentUser();
  if (!user || user.banned) return Response.json(emptyState());
  return Response.json(serialize(readDb(), user.id));
}
