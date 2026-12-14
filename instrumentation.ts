export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureLiveWatch } = await import("@/lib/live");
    ensureLiveWatch();
  }
}
