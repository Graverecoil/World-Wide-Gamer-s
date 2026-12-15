export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NETLIFY !== "true") {
    const { ensureLiveWatch } = await import("@/lib/live");
    await ensureLiveWatch();
  }
}
