import QRCodeModel from "qrcode-generator";

import type { QRCodeOptions, TypeNumber } from "./types";
import { generateMoves } from "./utils";

interface QRCodeInstance {
  addData(data: string, mode?: string): void;
  make(): void;
  getModuleCount(): number;
  isDark(row: number, col: number): boolean;
}

// Colours and the logo URL come from the caller and land in XML attributes,
// so escape them: a quote would break out of the attribute (and inject
// markup when the SVG is set as innerHTML), a bare & is invalid XML, and
// parsers turn raw line breaks and tabs in an attribute into spaces.
const ATTRIBUTE_SPECIAL_REGEX = /[&"<>\t\n\r\u0085\u2028]/g;
const escapeAttribute = (value: string): string =>
  value.replaceAll(
    ATTRIBUTE_SPECIAL_REGEX,
    (char) => `&#${char.codePointAt(0)};`
  );

// Cache for generateMoves() results to avoid regenerating on every SVG render
// Key: radius value (0-1), Value: moves object with path strings
const movesCache = new Map<number, Record<string, string>>();

interface PathState {
  x: number;
  y: number;
  dir: number;
}

interface PathContext {
  lpaths: string[];
  moves: Record<string, string>;
  f: boolean[][];
}

const handleRightPath = (state: PathState, context: PathContext): PathState => {
  const { x, y, dir } = state;
  const { lpaths, moves, f } = context;
  const newX = x + 1;

  if (f[y / 2 + 1][1 + newX]) {
    if (f[y / 2][1 + newX]) {
      lpaths.push(moves.ru);
      return { dir: 0, x: newX, y: y - 1 };
    }
    lpaths.push(moves.r);
    return { dir, x: newX, y };
  }
  lpaths.push(moves.rd);
  return { dir: 1, x: newX, y: y + 1 };
};

const handleLeftPath = (state: PathState, context: PathContext): PathState => {
  const { x, y, dir } = state;
  const { lpaths, moves, f } = context;

  if (f[y / 2][x]) {
    if (f[y / 2 + 1][x]) {
      lpaths.push(moves.ld);
      return { dir: 1, x, y: y + 1 };
    }
    lpaths.push(moves.l);
    return { dir, x: x - 1, y };
  }
  lpaths.push(moves.lu);
  return { dir: 0, x, y: y - 1 };
};

const handleUpPath = (state: PathState, context: PathContext): PathState => {
  const { x, y } = state;
  const { lpaths, moves, f } = context;

  if (f[(y - 1) / 2][1 + x]) {
    if (f[(y - 1) / 2][1 + x - 1]) {
      lpaths.push(moves.ul);
      return { dir: 1, x: x - 1, y: y - 1 };
    }
    lpaths.push(moves.u);
    return { dir: 0, x, y: y - 2 };
  }
  lpaths.push(moves.ur);
  return { dir: 0, x, y: y - 1 };
};

const handleDownPath = (state: PathState, context: PathContext): PathState => {
  const { x, y } = state;
  const { lpaths, moves, f } = context;

  if (f[(y + 3) / 2][1 + x - 1]) {
    if (f[(y + 3) / 2][1 + x]) {
      lpaths.push(moves.dr);
      return { dir: 0, x, y: y + 1 };
    }
    lpaths.push(moves.d);
    return { dir: 1, x, y: y + 2 };
  }
  lpaths.push(moves.dl);
  return { dir: 1, x: x - 1, y: y + 1 };
};

const processPathDirection = (
  state: PathState,
  context: PathContext
): PathState => {
  const caseValue = (state.y % 2) * 2 + state.dir;

  switch (caseValue) {
    case 0b00: {
      // Path going right
      return handleRightPath(state, context);
    }
    case 0b01: {
      // Path going left
      return handleLeftPath(state, context);
    }
    case 0b10: {
      // Path going up
      return handleUpPath(state, context);
    }
    case 0b11: {
      // Path going down
      return handleDownPath(state, context);
    }
    default: {
      return state;
    }
  }
};

const generateSvgPath = (
  matrix: boolean[][],
  options: QRCodeOptions
): string => {
  const size = matrix.length;
  const radius = options.radius == null ? 1 : options.radius;

  // Check cache first, generate and cache if not found
  let moves = movesCache.get(radius);
  if (!moves) {
    moves = generateMoves(options);
    movesCache.set(radius, moves);
  }

  const d /*drawn*/ = new Array(size * 2 + 3)
    .fill(0)
    .map(() => new Array(size + 1).fill(false) as boolean[]);
  const f /*filled*/ = [
    new Array(size).fill(false) as boolean[],
    ...matrix,
    new Array(size).fill(false) as boolean[],
  ].map((a) => [false, ...a, false] as boolean[]);

  const paths: string[] = [];
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size * 2; y += 2) {
      if (!(d[y][x] || f[y / 2][1 + x]) && f[y / 2 + 1][1 + x]) {
        const lpaths = [`M${x * 2 + 1} ${y}`];
        const context: PathContext = { f, lpaths, moves };
        let state: PathState = { dir: 0, x, y };

        while (!d[state.y][state.x]) {
          d[state.y][state.x] = true;
          state = processPathDirection(state, context);
        }

        paths.push(lpaths.join(""));
      }
    }
  }
  return paths.join("");
};

const generateLogo = (size: number, logoUrl?: string): string => {
  const logoSize = size / 2;
  const logoOffset = size - logoSize / 2;

  const logoPos = {
    h: logoSize.toFixed(2),
    w: logoSize.toFixed(2),
    x: logoOffset.toFixed(2),
    y: logoOffset.toFixed(2),
  };

  if (logoUrl) {
    return `<g>
      <image href="${escapeAttribute(logoUrl)}" x="${logoPos.x}" y="${logoPos.y}" width="${logoPos.w}" height="${logoPos.h}" preserveAspectRatio="xMidYMid meet" />
    </g>`;
  }

  // No default logo - return empty string
  return "";
};

const generateEyePath = (x: number, y: number, r: number): string => {
  // Outer ring (14x14) with inner hole (10x10 at offset 2,2)
  const outer = `M${x + r},${y}h${14 - 2 * r}a${r},${r} 0 0,1 ${r},${r}v${
    14 - 2 * r
  }a${r},${r} 0 0,1 -${r},${r}h-${14 - 2 * r}a${r},${r} 0 0,1 -${r},-${r}v-${
    14 - 2 * r
  }a${r},${r} 0 0,1 ${r},-${r}z`;
  const innerR = r * 0.7;
  const inner = `M${x + 2 + innerR},${
    y + 2
  }a${innerR},${innerR} 0 0,0 -${innerR},${innerR}v${
    10 - 2 * innerR
  }a${innerR},${innerR} 0 0,0 ${innerR},${innerR}h${
    10 - 2 * innerR
  }a${innerR},${innerR} 0 0,0 ${innerR},-${innerR}v-${
    10 - 2 * innerR
  }a${innerR},${innerR} 0 0,0 -${innerR},-${innerR}h-${10 - 2 * innerR}z`;

  // Center dot (6x6 at offset 4,4)
  const centerR = r * 0.5;
  const center = `M${x + 4 + centerR},${y + 4}h${
    6 - 2 * centerR
  }a${centerR},${centerR} 0 0,1 ${centerR},${centerR}v${
    6 - 2 * centerR
  }a${centerR},${centerR} 0 0,1 -${centerR},${centerR}h-${
    6 - 2 * centerR
  }a${centerR},${centerR} 0 0,1 -${centerR},-${centerR}v-${
    6 - 2 * centerR
  }a${centerR},${centerR} 0 0,1 ${centerR},-${centerR}z`;

  return `${outer}${inner}${center}`;
};

const generateEyes = (size: number, color: string, radius: number): string => {
  const r = Math.max(0.5, radius * 3);
  const positions = [
    [0, 0], // top-left
    [size * 2 - 14, 0], // top-right
    [0, size * 2 - 14], // bottom-left
  ];

  return positions
    .map(
      ([x, y]) =>
        `<path d="${generateEyePath(
          x,
          y,
          r
        )}" fill="${escapeAttribute(color)}" fill-rule="evenodd"/>`
    )
    .join("\n");
};

const isInLogoArea = (
  i: number,
  j: number,
  centerStart: number,
  centerEnd: number,
  hasLogo: boolean
): boolean => {
  if (!hasLogo) {
    return false;
  }
  return i >= centerStart && i < centerEnd && j >= centerStart && j < centerEnd;
};

const isInEyeArea = (i: number, j: number, size: number): boolean => {
  // top-left corner
  if (i < 7 && j < 7) {
    return true;
  }
  // top-right corner
  if (i < 7 && j >= size - 7) {
    return true;
  }
  // bottom-left corner
  if (i >= size - 7 && j < 7) {
    return true;
  }
  return false;
};

const buildQRMatrix = (
  qr: QRCodeInstance,
  options: QRCodeOptions
): boolean[][] => {
  const size = qr.getModuleCount();
  // Blank the middle quarter of the code, the square the logo image covers
  // (see generateLogo), to the nearest module.
  const centerSpaceStart = Math.round((size * 3) / 8);
  const centerSpaceEnd = Math.round((size * 5) / 8);
  const matrix: boolean[][] = [];

  for (let i = 0; i < size; i++) {
    matrix[i] = [];
    for (let j = 0; j < size; j++) {
      if (
        isInLogoArea(i, j, centerSpaceStart, centerSpaceEnd, options.hasLogo)
      ) {
        matrix[i][j] = false;
      } else if (isInEyeArea(i, j, size)) {
        matrix[i][j] = false;
      } else {
        matrix[i][j] = qr.isDark(i, j);
      }
    }
  }

  return matrix;
};

const MIN_LOGO_TYPE_NUMBER = 3;
// Version n has 17 + 4n modules a side.
const MIN_LOGO_MODULE_COUNT = 17 + 4 * MIN_LOGO_TYPE_NUMBER;

// qrcode-generator's byte mode keeps only the low 8 bits of each UTF-16 code
// unit, which garbles any character above U+00FF. Encode as UTF-8 first and
// pass one character per byte, which it stores unchanged.
const toUtf8ByteString = (data: string): string => {
  let bytes = "";
  for (const byte of new TextEncoder().encode(data)) {
    bytes += String.fromCodePoint(byte);
  }
  return bytes;
};

const makeQR = (
  data: string,
  typeNumber: TypeNumber,
  options: QRCodeOptions
): QRCodeInstance => {
  const qr = QRCodeModel(
    typeNumber,
    options.errorCorrectionLevel || "M"
  ) as QRCodeInstance;
  qr.addData(data, options.mode);
  qr.make();
  return qr;
};

const getMatrix = (data: string, options: QRCodeOptions): boolean[][] => {
  // Validate input data
  if (!data || data.trim().length === 0) {
    throw new Error("QR code data cannot be empty");
  }

  // Validate typeNumber is within valid range (0-40)
  if (options.typeNumber < 0 || options.typeNumber > 40) {
    throw new Error("TypeNumber must be between 0 and 40");
  }

  try {
    const encoded = options.mode === "Byte" ? toUtf8ByteString(data) : data;
    let qr = makeQR(encoded, options.typeNumber, options);

    // A logo blanks the middle quarter of the code. At levels Q and H every
    // version still scans, but at level M version 2 mostly does not (4 of 25
    // sampled codes) while version 3 does (25 of 25), so an automatic size
    // starts at version 3 when there is a logo.
    if (
      options.hasLogo &&
      options.typeNumber === 0 &&
      qr.getModuleCount() < MIN_LOGO_MODULE_COUNT
    ) {
      qr = makeQR(encoded, MIN_LOGO_TYPE_NUMBER, options);
    }

    return buildQRMatrix(qr, options);
  } catch (error) {
    // qrcode-generator throws bare strings ("illegal char", "code length
    // overflow"), which have no message or stack, so wrap them in an Error.
    if (typeof error === "string") {
      throw new TypeError(`Failed to generate QR code: ${error}`, {
        cause: error,
      });
    }
    if (error instanceof RangeError) {
      throw new TypeError(
        `Failed to generate QR code: Data may be too large or invalid. Try using a smaller URL or enabling a higher error correction level. Original error: ${error.message}`,
        { cause: error }
      );
    }
    throw error;
  }
};

export const generateSVG = (data: string, options: QRCodeOptions): string => {
  const matrix = getMatrix(data, options);
  const size = matrix.length;
  const svgPath = generateSvgPath(matrix, options);
  const padding = 2 * options.padding;

  const viewBox = `${0 - padding} ${0 - padding} ${(size + padding) * 2} ${
    (size + padding) * 2
  }`;

  const logo = options.hasLogo ? generateLogo(size, options.logoUrl) : "";

  const eyes = generateEyes(size, options.foregroundColor, options.radius);

  // Add background rectangle if backgroundColor is not transparent
  const background =
    options.backgroundColor === "transparent"
      ? ""
      : `<rect x="${0 - padding}" y="${0 - padding}" width="${
          (size + padding) * 2
        }" height="${(size + padding) * 2}" fill="${escapeAttribute(options.backgroundColor)}"/>`;

  return `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" version="1.1" viewBox="${viewBox}">${background}<g class="layer">
  <title>Layer 1</title><path d="${svgPath}" fill-rule="evenodd" fill="${escapeAttribute(options.foregroundColor)}" id="svg_1" /></g>${eyes}${logo}</svg>`;
};
