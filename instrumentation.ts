export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") return;
  if (process.env.NODE_ENV !== "production") return;
  const { assertProductionConfig } = await import("@/lib/runtime-config");
  assertProductionConfig();
}
