import { timingSafeEqual } from "crypto";
import { syncLivePings } from "@/lib/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: Request) {
  const expected = Buffer.from(process.env.CRON_SECRET ?? "");
  const header = request.headers.get("authorization") ?? "";
  const given = Buffer.from(header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "");
  if (expected.length < 16 || expected.length !== given.length) return false;
  return timingSafeEqual(expected, given);
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Refused." }, { status: 401 });
  await syncLivePings();
  return Response.json({ ok: true });
}
