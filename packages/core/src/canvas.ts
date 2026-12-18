import { CANVAS_SIZE } from "./constants";
import { generateSVG } from "./svg";
import type { QRCodeOptions } from "./types";

const renderPath = (
  ctx: CanvasRenderingContext2D,
  pathElement: Element
): void => {
  const d = pathElement.getAttribute("d");
  const fill = pathElement.getAttribute("fill");

  if (d && fill) {
    const path = new Path2D(d);
    ctx.fillStyle = fill;
    ctx.fill(path);
  }
};

const renderPaths = (
  ctx: CanvasRenderingContext2D,
  svgElement: Element
): void => {
  const paths = svgElement.querySelectorAll("path");
  for (const pathElement of [...paths]) {
    renderPath(ctx, pathElement);
  }
};

const loadImage = async (href: string): Promise<HTMLImageElement> => {
  const img = new Image();
  img.crossOrigin = "anonymous";

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = reject;
    img.src = href;
  });

  return img;
};

interface Box {
  height: number;
  width: number;
  x: number;
  y: number;
}

// The SVG draws the logo with preserveAspectRatio="xMidYMid meet": scaled to
// fit inside the box and centred. drawImage stretches to the box instead, so
// fit it the same way here, or a wide logo would be squashed in the PNG.
export const fitInside = (
  box: Box,
  imageWidth: number,
  imageHeight: number
): Box => {
  if (imageWidth <= 0 || imageHeight <= 0) {
    return box;
  }
  const scale = Math.min(box.width / imageWidth, box.height / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    height,
    width,
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
  };
};

const renderImage = async (
  ctx: CanvasRenderingContext2D,
  imageElement: Element
): Promise<void> => {
  const href = imageElement.getAttribute("href");
  if (!href) {
    return;
  }

  const x = Number(imageElement.getAttribute("x") || 0);
  const y = Number(imageElement.getAttribute("y") || 0);
  const width = Number(imageElement.getAttribute("width") || 0);
  const height = Number(imageElement.getAttribute("height") || 0);

  try {
    const img = await loadImage(href);
    const fit = fitInside(
      { height, width, x, y },
      img.naturalWidth,
      img.naturalHeight
    );
    ctx.drawImage(img, fit.x, fit.y, fit.width, fit.height);
  } catch (error) {
    console.error("Failed to load logo:", error);
  }
};

const renderImages = async (
  ctx: CanvasRenderingContext2D,
  svgElement: Element
): Promise<void> => {
  const images = [...svgElement.querySelectorAll("image")];
  for (const imageElement of images) {
    await renderImage(ctx, imageElement);
  }
};

const renderCompleteSVGToCanvas = async (
  ctx: CanvasRenderingContext2D,
  svgString: string,
  canvasSize: number
) => {
  const parser = new DOMParser();
  const svgDoc = parser.parseFromString(svgString, "image/svg+xml");
  const svgElement = svgDoc.documentElement;

  const viewBox = svgElement.getAttribute("viewBox");
  if (!viewBox) {
    return;
  }

  const [vbX, vbY, vbWidth, vbHeight] = viewBox.split(" ").map(Number);
  const scale = canvasSize / Math.max(vbWidth, vbHeight);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-vbX, -vbY);

  renderPaths(ctx, svgElement);
  await renderImages(ctx, svgElement);

  ctx.restore();
};

export const generateCanvas = async (
  data: string,
  options: QRCodeOptions
): Promise<HTMLCanvasElement> => {
  const svgString = generateSVG(data, options);

  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to get canvas context");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Set background color
  if (options.backgroundColor === "transparent") {
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  } else {
    ctx.fillStyle = options.backgroundColor;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  }

  await renderCompleteSVGToCanvas(ctx, svgString, CANVAS_SIZE);

  return canvas;
};
