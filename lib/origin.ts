const PINNED = /^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?$/;

export function publicOrigin(request: Request) {
  const env = process.env;
  const netlify = (env["URL"] || env["DEPLOY_PRIME_URL"] || "").trim().replace(/\/$/, "");
  if (PINNED.test(netlify)) return netlify;
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || url.host;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto || url.protocol.replace(":", "");
  if (!host) return "";
  return `${proto}://${host}`;
}
