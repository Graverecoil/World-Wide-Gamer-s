const PINNED = /^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?$/;

export function publicOrigin(request: Request) {
  const pinned = process.env.WWG_ORIGIN?.trim().replace(/\/$/, "") ?? "";
  if (PINNED.test(pinned)) return pinned;
  if (process.env.NODE_ENV === "production") return "";
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || url.host;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto || url.protocol.replace(":", "");
  return `${proto}://${host}`;
}
