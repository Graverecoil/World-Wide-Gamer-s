export default async function liveCron() {
  const base = process.env.URL || process.env.DEPLOY_PRIME_URL || "";
  const secret = process.env.CRON_SECRET || "";
  if (!base || secret.length < 16) return new Response("Live check is not configured.", { status: 500 });
  const response = await fetch(new URL("/api/cron/live", base), {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  return new Response(response.ok ? "ok" : "live check failed", { status: response.ok ? 200 : 502 });
}

export const config = {
  schedule: "*/2 * * * *",
};
