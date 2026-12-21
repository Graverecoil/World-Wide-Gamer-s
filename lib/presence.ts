import { prisma } from "@/lib/prisma";

export const ONLINE_MS = 2 * 60_000;

export function isOnline(lastSeenAt: number | undefined, now = Date.now()) {
  return typeof lastSeenAt === "number" && lastSeenAt > now - ONLINE_MS;
}

export async function touchPresence(userId: string, at = Date.now()) {
  await prisma.user.update({
    where: { id: userId },
    data: { lastSeenAt: BigInt(at) },
  });
}

export async function clearPresence(userId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { lastSeenAt: BigInt(0) },
  });
}
