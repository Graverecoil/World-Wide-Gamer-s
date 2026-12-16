export default async () => {
  const url = process.env.URL || process.env.DEPLOY_PRIME_URL;
  const secret = process.env.CRON_SECRET;
  if (!url || !secret) return new Response("Live check is not configured.", { status: 500 });
  const response = await fetch(`${url}/api/cron/live`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  return new Response(String(response.status), { status: response.ok ? 200 : 502 });
};

export const config = {
  schedule: "*/2 * * * *",
};
