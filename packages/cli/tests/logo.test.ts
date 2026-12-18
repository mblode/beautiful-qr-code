// Unit tests for toLogoUrl: which --logo values are URLs and which are files.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { toLogoUrl } from "../src/logo";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const PNG_DATA_URL = `data:image/png;base64,${PNG.toString("base64")}`;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "bqr-logo-"));
});
afterEach(() => {
  rmSync(dir, { force: true, recursive: true });
});

describe("toLogoUrl", () => {
  it.each([
    "https://example.com/logo.png",
    "data:image/png;base64,AAAA",
    "file:///tmp/logo.png",
  ])("passes the URL %s through", (url) => {
    expect(toLogoUrl(url, dir)).toBe(url);
  });

  it("embeds a relative path as a data URL", () => {
    writeFileSync(join(dir, "logo.png"), PNG);
    expect(toLogoUrl("./logo.png", dir)).toBe(PNG_DATA_URL);
  });

  // Regression: a Windows drive path matched the URL scheme pattern (`C:`),
  // so it went to fetch as a URL and the logo never appeared. On POSIX these
  // resolve under `dir`, which lets the test create the files they name.
  it.each(["C:\\logo.png", "c:\\logo.png"])(
    "embeds the Windows path %s as a data URL",
    (path) => {
      writeFileSync(join(dir, path), PNG);
      expect(toLogoUrl(path, dir)).toBe(PNG_DATA_URL);
    }
  );

  it.each(["C:/logo.png", "d:/logo.png"])(
    "embeds the Windows path %s as a data URL",
    (path) => {
      mkdirSync(join(dir, path.slice(0, 2)));
      writeFileSync(join(dir, path), PNG);
      expect(toLogoUrl(path, dir)).toBe(PNG_DATA_URL);
    }
  );
});
