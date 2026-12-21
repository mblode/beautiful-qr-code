// Fuzz tests for what the caller controls: colours, the logo URL and the
// numeric options. Whatever they hold, the output must be well-formed SVG with
// no extra markup, and the values must round-trip through the attributes.

import { DOMParser } from "@xmldom/xmldom";
import * as fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fitInside } from "../src/canvas";
import { QRCodeStyling } from "../src/index";
import type { QRCodeConfig } from "../src/types";

const ALLOWED_ELEMENTS = new Set([
  "svg",
  "rect",
  "g",
  "title",
  "path",
  "image",
]);

// xmldom warns about U+FFFD because it can mean a file was decoded with the
// wrong charset. The character is legal XML, and these strings are never
// decoded from bytes, so here the warning says nothing about the output.
const DECODING_HINT = "Unicode replacement character detected";

interface ParsedSvg {
  elements: Set<string>;
  errors: string[];
  root: Element;
}

const parse = (svg: string): ParsedSvg => {
  const errors: string[] = [];
  const doc = new DOMParser({
    onError: (level, message) => {
      if (!message.includes(DECODING_HINT)) {
        errors.push(`${level}: ${message}`);
      }
    },
  }).parseFromString(svg, "image/svg+xml");
  const elements = new Set<string>();
  const walk = (node: Node) => {
    if (node.nodeType === 1) {
      elements.add(node.nodeName);
    }
    for (let child = node.firstChild; child; child = child.nextSibling) {
      walk(child);
    }
  };
  walk(doc as unknown as Node);
  return {
    elements,
    errors,
    root: doc.documentElement as unknown as Element,
  };
};

const svgFor = (config: Partial<QRCodeConfig>) =>
  new QRCodeStyling({ data: "https://example.com", ...config }).getSVG();

// Any text, biased towards the characters that break XML attributes.
const hostile = fc.oneof(
  fc.string({ unit: "grapheme" }),
  fc
    .array(fc.constantFrom('"', "'", "<", ">", "&", "/", "=", " ", "a", "#"))
    .map((parts) => parts.join(""))
);

describe("caller-controlled strings", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("stay inside their attributes, as well-formed SVG", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await fc.assert(
      fc.asyncProperty(
        hostile,
        hostile,
        hostile,
        async (foreground, background, logo) => {
          // A data: URL is used as-is; anything else would be fetched.
          const logoUrl = `data:${logo}`;
          const svg = await svgFor({
            backgroundColor: background || "transparent",
            foregroundColor: foreground,
            logoUrl,
          });
          const { elements, errors, root } = parse(svg);

          expect(errors).toEqual([]);
          for (const element of elements) {
            expect(ALLOWED_ELEMENTS).toContain(element);
          }
          // xmldom has no querySelector.
          // oxlint-disable-next-line unicorn/prefer-query-selector
          const image = root.getElementsByTagName("image").item(0);
          expect(image?.getAttribute("href")).toBe(logoUrl);
          // oxlint-disable-next-line unicorn/prefer-query-selector
          const code = root.getElementsByTagName("path").item(0);
          expect(code?.getAttribute("fill")).toBe(foreground);
        }
      ),
      { examples: [["\uFFFD", "", ""]], numRuns: 200 }
    );
  });

  it("does not inject markup through a logo URL", async () => {
    const svg = await svgFor({
      logoUrl: 'data:x"/><script>alert(1)</script><image href="y',
    });
    expect(parse(svg).elements).not.toContain("script");
  });

  it("keeps a logo URL with a query string well-formed", async () => {
    const svg = await svgFor({ logoUrl: "data:image/png;a=1&b=2" });
    expect(parse(svg).errors).toEqual([]);
  });
});

describe("numeric options", () => {
  // Up to 1000 modules of padding; beyond that the viewBox arithmetic, not
  // the option handling, is what overflows.
  const anyNumber = fc.oneof(
    fc.double({ max: 1000, min: -1000 }),
    fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, -1, 0, 1)
  );

  it("never put NaN or Infinity in the SVG, or crop into the code", async () => {
    await fc.assert(
      fc.asyncProperty(anyNumber, anyNumber, async (radius, padding) => {
        const svg = await svgFor({ padding, radius });
        expect(/NaN|Infinity/.test(svg)).toBe(false);
        const [x, y, width, height] = (
          parse(svg).root.getAttribute("viewBox") ?? ""
        )
          .split(" ")
          .map(Number);
        // The code starts at 0,0; the view must start at or before it.
        expect(x).toBeLessThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(0);
        expect(width).toBeGreaterThan(0);
        expect(height).toBe(width);
      })
    );
  });
});

describe("update()", () => {
  const partialConfig = fc.record(
    {
      backgroundColor: fc.constantFrom("transparent", "#fff", "#f0f8ff"),
      data: fc.constantFrom("a", "https://example.com", "日本語"),
      errorCorrectionLevel: fc.constantFrom("L", "M", "Q", "H" as const),
      foregroundColor: fc.constantFrom("#000", "#1a73e8"),
      hasLogo: fc.boolean(),
      padding: fc.integer({ max: 4, min: 0 }),
      radius: fc.double({ max: 1, min: 0, noNaN: true }),
    },
    { requiredKeys: [] }
  );

  it("after any sequence of updates, matches a fresh instance", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await fc.assert(
      fc.asyncProperty(
        partialConfig,
        fc.array(partialConfig, { maxLength: 5 }),
        async (initial, updates) => {
          const qr = new QRCodeStyling({ data: "start", ...initial });
          const merged: QRCodeConfig = { data: "start", ...initial };
          for (const update of updates) {
            await qr.update(update);
            Object.assign(merged, update);
          }
          expect(await qr.getSVG()).toBe(
            await new QRCodeStyling(merged).getSVG()
          );
        }
      )
    );
    vi.restoreAllMocks();
  });

  it("shows the latest config when an earlier logo fetch is slower", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      const call = calls;
      // The first fetch resolves last.
      await new Promise((resolve) => {
        setTimeout(resolve, call === 1 ? 50 : 1);
      });
      return new Response(new Uint8Array([call]), {
        headers: { "content-type": "image/png" },
      });
    });
    const element = { innerHTML: "" } as unknown as HTMLElement;
    const qr = new QRCodeStyling({
      data: "first",
      logoUrl: "https://example.com/a.png",
    });

    await Promise.all([
      qr.append(element),
      qr.update({ data: "second", logoUrl: "https://example.com/b.png" }),
    ]);

    // Byte 2 (AQ== would be the stale first fetch).
    expect(element.innerHTML).toContain("base64,Ag==");
    vi.unstubAllGlobals();
  });
});

describe("data the encoder rejects", () => {
  // qrcode-generator throws bare strings; callers should get an Error.
  it.each([
    { data: "hello", mode: "Alphanumeric" as const },
    { data: "12a", mode: "Numeric" as const },
    { data: "x".repeat(200), typeNumber: 1 as const },
  ])("throws an Error for %o", async (config) => {
    await expect(new QRCodeStyling(config).getSVG()).rejects.toThrow(
      /Failed to generate QR code/
    );
  });
});

// The PNG path draws the logo itself; it must fit it as the SVG's
// preserveAspectRatio="xMidYMid meet" does, not stretch it.
describe("canvas logo fit", () => {
  const box = { height: 10, width: 10, x: 5, y: 5 };

  it("centres a wide logo without stretching it", () => {
    expect(fitInside(box, 200, 100)).toEqual({
      height: 5,
      width: 10,
      x: 5,
      y: 7.5,
    });
  });

  it("keeps the aspect ratio and stays inside the box", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ max: 4000, min: 1 }),
        fc.integer({ max: 4000, min: 1 }),
        (w, h) => {
          const fit = fitInside(box, w, h);
          expect(fit.width / fit.height).toBeCloseTo(w / h, 6);
          expect(fit.x).toBeGreaterThanOrEqual(box.x - 1e-9);
          expect(fit.y).toBeGreaterThanOrEqual(box.y - 1e-9);
          expect(fit.x + fit.width).toBeLessThanOrEqual(
            box.x + box.width + 1e-9
          );
          expect(fit.y + fit.height).toBeLessThanOrEqual(
            box.y + box.height + 1e-9
          );
          expect(Math.max(fit.width, fit.height)).toBeCloseTo(10, 9);
        }
      )
    );
  });
});
