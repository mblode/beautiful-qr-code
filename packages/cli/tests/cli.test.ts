// Integration tests: run the built CLI as a user would and check the file it
// writes against what core makes for the same options. `turbo test` builds
// first, so dist/ is current.

import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { QRCodeStyling } from "beautiful-qr-code";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const CLI = fileURLToPath(new URL("../dist/index.mjs", import.meta.url));
const run = promisify(execFile);

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "bqr-cli-"));
});
afterEach(() => {
  rmSync(dir, { force: true, recursive: true });
});

const cli = (...args: string[]) =>
  run(process.execPath, [CLI, ...args], { cwd: dir });

describe("beautiful-qr-code CLI", () => {
  it("writes the same SVG as core", async () => {
    await cli("https://example.com", "--color", "#123456", "--radius", "0.5");
    const expected = await new QRCodeStyling({
      backgroundColor: "transparent",
      data: "https://example.com",
      foregroundColor: "#123456",
      padding: 1,
      radius: 0.5,
    }).getSVG();
    expect(readFileSync(join(dir, "qr-code.svg"), "utf-8")).toBe(expected);
  });

  // Regression: a local --logo path was passed to fetch, which failed, and the
  // SVG kept a relative href that broke once the file moved.
  it("embeds a local logo file", async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    writeFileSync(join(dir, "logo.png"), png);
    await cli("https://example.com", "--logo", "./logo.png", "-o", "out.svg");
    const svg = readFileSync(join(dir, "out.svg"), "utf-8");
    expect(svg).toContain(
      `href="data:image/png;base64,${png.toString("base64")}"`
    );
  });

  it("fails clearly when the logo file is missing", async () => {
    await expect(cli("x", "--logo", "./missing.png")).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("missing.png"),
    });
  });

  it("does not crop the code for negative padding", async () => {
    await cli("https://example.com", "--padding=-3");
    const svg = readFileSync(join(dir, "qr-code.svg"), "utf-8");
    expect(svg).toMatch(/viewBox="0 0 /);
  });

  it("refuses PNG output", async () => {
    await expect(cli("x", "-o", "out.png")).rejects.toMatchObject({ code: 1 });
  });
});
