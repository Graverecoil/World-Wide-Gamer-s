export type MentionDraft = {
  start: number;
  query: string;
};

export function taggedNames(text: string) {
  const names: string[] = [];
  const seen = new Set<string>();
  const add = (name: string) => {
    const clean = name.replace(/\s+/g, " ").trim();
    const key = clean.toLowerCase();
    if (!clean || key === "everyone" || seen.has(key)) return;
    seen.add(key);
    names.push(clean);
  };
  for (const match of text.matchAll(/@\(([^)]{1,40})\)/g)) add(match[1] ?? "");
  for (const match of text.matchAll(/(^|[\s])@([A-Za-z0-9_]{3,16})\b/g)) add(match[2] ?? "");
  return names;
}

export function mentionDraft(text: string, caret: number): MentionDraft | null {
  const before = text.slice(0, Math.max(0, caret));
  const paren = before.match(/(^|[\s])@\(([^)\n]*)$/);
  if (paren) {
    const token = paren[0].slice(paren[1].length);
    return { start: before.length - token.length, query: paren[2] ?? "" };
  }
  const plain = before.match(/(^|[\s])@([A-Za-z0-9_]*)$/);
  if (!plain) return null;
  const token = plain[0].slice(plain[1].length);
  return { start: before.length - token.length, query: plain[2] ?? "" };
}

export function insertMention(text: string, caret: number, name: string) {
  const draft = mentionDraft(text, caret);
  if (!draft) return { text, caret };
  const tag = name.toLowerCase() === "everyone" ? "@everyone " : `@(${name}) `;
  const next = `${text.slice(0, draft.start)}${tag}${text.slice(caret)}`;
  return { text: next, caret: draft.start + tag.length };
}
