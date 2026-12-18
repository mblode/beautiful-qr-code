import { readFileSync } from "node:fs";
import { extname, resolve } from "node:path";

const URL_SCHEME_REGEX = /^[a-z][a-z\d+.-]*:/i;
// `C:\logo.png` and `C:/logo.png` also match URL_SCHEME_REGEX, but a single
// letter, a colon and a slash is a Windows drive path, not a URL scheme.
const WINDOWS_DRIVE_PATH_REGEX = /^[a-z]:[\\/]/i;
const IMAGE_TYPES: Record<string, string> = {
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

// Core fetches a logo URL, but Node's fetch cannot read a local path, so the
// SVG kept the bare path and showed no logo once it moved. Embed local files.
export const toLogoUrl = (logo: string, cwd = process.cwd()): string => {
  if (URL_SCHEME_REGEX.test(logo) && !WINDOWS_DRIVE_PATH_REGEX.test(logo)) {
    return logo;
  }
  const type =
    IMAGE_TYPES[extname(logo).toLowerCase()] ?? "application/octet-stream";
  const bytes = readFileSync(resolve(cwd, logo));
  return `data:${type};base64,${bytes.toString("base64")}`;
};
