export const USERNAME = /^[A-Za-z0-9_]{3,16}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PRESETS = ["orbit", "split", "earth", "signal", "vice"] as const;

export function clean(input: unknown, max: number) {
  if (typeof input !== "string") return "";
  return input.replace(/\s+/g, " ").trim().slice(0, max);
}

export function cleanBlock(input: unknown, max: number) {
  if (typeof input !== "string") return "";
  return input.replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function safeHttpUrl(input: unknown, max = 400) {
  if (typeof input !== "string" || !input.trim()) return "";
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:" || url.username || url.password) return "";
    return url.toString().slice(0, max);
  } catch {
    return "";
  }
}

export function parseImage(input: unknown): { value: string; error?: string } {
  if (typeof input !== "string" || !input.trim()) return { value: "", error: "Add an image." };
  const value = input.trim();
  if (value.startsWith("preset:")) {
    const id = value.slice(7);
    if ((PRESETS as readonly string[]).includes(id)) return { value };
    return { value: "", error: "Pick one of the community styles." };
  }
  if (value.startsWith("data:image/")) {
    if (value.length > 900_000) return { value: "", error: "That image is too large. Keep it under about 700KB." };
    if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(value)) {
      return { value: "", error: "Use a PNG, JPG, WEBP, or GIF." };
    }
    const payload = value.slice(value.indexOf(",") + 1);
    if (payload.length < 32 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) {
      return { value: "", error: "That image file could not be read." };
    }
    return { value };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { value: "", error: "Image links need to be a valid https URL." };
  }
  if (url.protocol !== "https:") return { value: "", error: "Image links need to be a valid https URL." };
  return { value: url.toString().slice(0, 500) };
}
