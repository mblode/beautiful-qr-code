// Scan tests: render each generated QR code to pixels and read it back with
// ZXing, the decoder most Android scanner apps are built on. The rule is that
// a code built from some text scans back to exactly that text, whatever the
// style options. fast-check tries random text and styles, and shrinks any
// failure to the smallest case that still breaks.

import { Resvg } from "@resvg/resvg-js";
import * as fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { readBarcodes } from "zxing-wasm/reader";

import { QRCodeStyling } from "../src/index";
import type { ErrorCorrectionLevel, QRCodeConfig } from "../src/types";

const PIXELS_PER_SVG_UNIT = 4;
const VIEWBOX_REGEX = /viewBox="([^"]+)"/;
// A scanner sees the code on a page, so frame it in white. Four modules is
// the quiet zone the QR spec asks for; each module is two SVG units.
const QUIET_ZONE_PX = 4 * 2 * PIXELS_PER_SVG_UNIT;
const utf8 = new TextEncoder();

const rasterize = (svg: string) => {
  const viewBoxWidth = Number(svg.match(VIEWBOX_REGEX)?.[1].split(" ")[2]);
  const rendered = new Resvg(svg, {
    background: "#ffffff",
    fitTo: { mode: "width", value: viewBoxWidth * PIXELS_PER_SVG_UNIT },
  }).render();
  // `pixels` copies the whole buffer on every read, so read it once.
  const { pixels, width, height } = rendered;
  const framedWidth = width + 2 * QUIET_ZONE_PX;
  const framedHeight = height + 2 * QUIET_ZONE_PX;
  const data = new Uint8ClampedArray(framedWidth * framedHeight * 4).fill(255);
  for (let row = 0; row < height; row++) {
    data.set(
      pixels.subarray(row * width * 4, (row + 1) * width * 4),
      ((row + QUIET_ZONE_PX) * framedWidth + QUIET_ZONE_PX) * 4
    );
  }
  return { data, height: framedHeight, width: framedWidth };
};

// Returns the bytes stored in the code, or null when it does not scan.
// Bytes, not text: a decoder has to guess the character set of text without
// an ECI marker, and the bytes are what every decoder reads the same way.
const scan = async (svg: string): Promise<Uint8Array | null> => {
  const image = rasterize(svg);
  const results = await readBarcodes(
    { ...image, colorSpace: "srgb" } as ImageData,
    { formats: ["QRCode"], tryHarder: true }
  );
  return results.find((result) => result.isValid)?.bytes ?? null;
};

const expectScansAs = async (config: QRCodeConfig) => {
  const svg = await new QRCodeStyling(config).getSVG();
  expect(await scan(svg)).toEqual(utf8.encode(config.data));
};

// Text that is not blank (blank text is rejected by design), drawn from the
// whole of Unicode so accents, CJK and emoji are all tried.
const text = (maxLength: number) =>
  fc
    .string({ maxLength, minLength: 1, unit: "grapheme" })
    .filter((value) => value.trim().length > 0);

const style = fc.record({
  padding: fc.integer({ max: 4, min: 0 }),
  radius: fc.double({ max: 1, min: 0, noNaN: true }),
});

const errorCorrectionLevel = fc.constantFrom<ErrorCorrectionLevel>(
  "L",
  "M",
  "Q",
  "H"
);

describe("generated codes scan back to their text", () => {
  it("without a logo, at any error correction level and style", async () => {
    await fc.assert(
      fc.asyncProperty(
        text(120),
        errorCorrectionLevel,
        style,
        async (data, level, { padding, radius }) => {
          await expectScansAs({
            data,
            errorCorrectionLevel: level,
            padding,
            radius,
          });
        }
      ),
      { numRuns: 60 }
    );
  }, 120_000);

  // A logo blanks the middle quarter. Levels Q and H recover that at every
  // size; L and M do not reliably (they warn), so they are not promised here.
  it("with a logo, at levels Q and H", async () => {
    await fc.assert(
      fc.asyncProperty(
        text(120),
        fc.constantFrom<ErrorCorrectionLevel>("Q", "H"),
        style,
        async (data, level, { padding, radius }) => {
          await expectScansAs({
            data,
            errorCorrectionLevel: level,
            hasLogo: true,
            padding,
            radius,
          });
        }
      ),
      { numRuns: 60 }
    );
  }, 120_000);

  it("with a logo, at levels Q and H, at every small explicit version", async () => {
    for (const level of ["Q", "H"] as const) {
      for (const typeNumber of [1, 2, 3, 4] as const) {
        await expectScansAs({
          data: "qr",
          errorCorrectionLevel: level,
          hasLogo: true,
          typeNumber,
        });
      }
    }
  }, 120_000);

  it("keeps text outside Latin-1", async () => {
    for (const data of [
      "日本語",
      "https://example.com/✓",
      "party 🎉",
      "café",
    ]) {
      await expectScansAs({ data });
    }
  });

  it("in Numeric and Alphanumeric mode", async () => {
    const numeric = fc.string({
      minLength: 1,
      maxLength: 80,
      unit: fc.constantFrom(..."0123456789"),
    });
    const alphanumeric = fc
      .string({
        minLength: 1,
        maxLength: 60,
        unit: fc.constantFrom(
          ..."0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:"
        ),
      })
      .filter((value) => value.trim().length > 0);
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(
          numeric.map((data) => ({ data, mode: "Numeric" as const })),
          alphanumeric.map((data) => ({ data, mode: "Alphanumeric" as const }))
        ),
        errorCorrectionLevel,
        async ({ data, mode }, level) => {
          await expectScansAs({ data, errorCorrectionLevel: level, mode });
        }
      ),
      { numRuns: 40 }
    );
  }, 120_000);

  it("at every explicit version from 1 to 40", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ max: 40, min: 1 }),
        errorCorrectionLevel,
        async (typeNumber, level) => {
          await expectScansAs({
            // Version 1 at level H holds 7 bytes, so keep the text short.
            data: "qr.io",
            errorCorrectionLevel: level,
            typeNumber: typeNumber as QRCodeConfig["typeNumber"],
          });
        }
      ),
      { numRuns: 25 }
    );
  }, 120_000);

  // Proves the scan check can fail: level L cannot recover the middle
  // quarter a logo blanks.
  it("rejects a code that cannot be read", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const svg = await new QRCodeStyling({
      data: "https://example.com",
      errorCorrectionLevel: "L",
      hasLogo: true,
      typeNumber: 3,
    }).getSVG();
    warn.mockRestore();
    expect(await scan(svg)).toBeNull();
  });
});
