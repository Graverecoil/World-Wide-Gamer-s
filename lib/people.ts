import type { Creator } from "@/lib/types";

export function creatorIsUser(creator: Pick<Creator, "name" | "handle" | "userId">, user: { id: string; username: string }) {
  if (creator.userId && creator.userId === user.id) return true;
  const name = user.username.toLowerCase();
  return creator.name.toLowerCase() === name || creator.handle.toLowerCase() === name;
}

export function isStreamer(creators: Pick<Creator, "name" | "handle" | "userId">[], user: { id: string; username: string }) {
  return creators.some((creator) => creatorIsUser(creator, user));
}
