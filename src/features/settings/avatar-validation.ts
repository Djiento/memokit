export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export type AvatarValidationError = "size" | "type" | "content";

export function validateAvatarFile(
  type: string,
  size: number,
  bytes: Uint8Array,
): AvatarValidationError | null {
  if (size === 0 || size > MAX_AVATAR_BYTES) return "size";
  if (!allowedTypes.has(type)) return "type";

  if (type === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      ? null
      : "content";
  }
  if (type === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
      ? null
      : "content";
  }
  if (type === "image/webp") {
    return bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
      ? null
      : "content";
  }
  return "type";
}
