import { syncLivePings } from "@/lib/live";
import { secretsMatch } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!secret || !secretsMatch(given, secret)) return Response.json({ error: "Refused." }, { status: 401 });
  await syncLivePings();
  return Response.json({ ok: true });
}
