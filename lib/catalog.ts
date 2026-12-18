import { BOARDS } from "@/lib/constants";
import type { CatalogEdit } from "@/lib/types";

export type { CatalogEdit };

export const FLOOR_ITEMS = [
  { key: "floor:/chat", href: "/chat", name: "Chat rooms · text" },
  { key: "floor:/voice", href: "/voice", name: "Voice chat" },
  { key: "floor:/streamers", href: "/streamers", name: "Streamers" },
  { key: "floor:/creators", href: "/creators", name: "Supported creators" },
  { key: "floor:/appreciation", href: "/appreciation", name: "Appreciation" },
  { key: "floor:/artwork", href: "/artwork", name: "Artwork" },
  { key: "floor:/clips", href: "/clips", name: "Video clips" },
  { key: "floor:/rewards", href: "/rewards", name: "Member rewards" },
  { key: "floor:/rules", href: "/rules", name: "Rules" },
] as const;

export const GROUP_ITEMS = [
  { key: "group:cod", name: "Call of Duty" },
  { key: "group:tech", name: "Tech help" },
] as const;

export function catalogEdit(edits: CatalogEdit[] | undefined, key: string) {
  return edits?.find((item) => item.key === key);
}

export function displayName(edits: CatalogEdit[] | undefined, key: string, fallback: string) {
  const name = catalogEdit(edits, key)?.name?.trim() ?? "";
  return name.length >= 2 ? name : fallback;
}

export function isHidden(edits: CatalogEdit[] | undefined, key: string) {
  return catalogEdit(edits, key)?.hidden === true;
}

export function knownCatalogKey(key: string) {
  if (BOARDS.some((board) => key === `board:${board.slug}`)) return true;
  if (FLOOR_ITEMS.some((item) => item.key === key)) return true;
  if (GROUP_ITEMS.some((item) => item.key === key)) return true;
  return /^custom:[a-z0-9-]{2,32}$/.test(key);
}
