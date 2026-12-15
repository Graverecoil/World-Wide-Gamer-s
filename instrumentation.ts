export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") return;
  if (process.env.NODE_ENV === "production") {
    if (process.env.WWG_DEMO === "1") throw new Error("WWG_DEMO must not be set on the live server.");
    if (!process.env.DATABASE_URL) {
      throw new Error("Set DATABASE_URL before starting the live server. Members are not stored in a file.");
    }
  }
  const { ensureLiveWatch } = await import("@/lib/live");
  await ensureLiveWatch();
}
