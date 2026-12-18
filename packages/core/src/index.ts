import { generateCanvas } from "./canvas";
import { DEFAULT_OPTIONS } from "./constants";
import { generateSVG } from "./svg";
import type { FileExtension, QRCodeConfig, QRCodeOptions } from "./types";
import {
  downloadPNG,
  downloadSVG,
  getErrorCorrectionLevel,
  imageUrlToDataUrl,
} from "./utils";

// The latest render started for each container. A render that finishes after
// a newer one started (a slow logo fetch, say) must not overwrite it, whether
// the newer render came from this instance or another on the same element.
const latestRender = new WeakMap<HTMLElement, symbol>();

export class QRCodeStyling {
  private config: QRCodeConfig;
  private element: HTMLElement | null = null;

  constructor(config: QRCodeConfig) {
    this.config = {
      ...DEFAULT_OPTIONS,
      data: config.data,
      type: "svg",
      ...this.normalizeConfig(config),
    };
  }

  /**
   * Strips keys whose value is `undefined` (so an explicit `undefined` can't
   * clobber a default and emit e.g. `fill="undefined"`) and clamps `radius`
   * into the valid 0-1 range. Shared by the constructor and `update()`.
   */
  private normalizeConfig(
    partial: Partial<QRCodeConfig>
  ): Partial<QRCodeConfig> {
    // Object.fromEntries widens key/value types, so cast back to the config
    // shape after filtering. Values are copied unchanged, so this is safe.
    const cleaned = Object.fromEntries(
      Object.entries(partial).filter(([, value]) => value !== undefined)
    ) as Partial<QRCodeConfig>;

    // NaN or Infinity would reach the SVG path and viewBox as text, so fall
    // back to the default. A negative padding crops into the code itself.
    if (cleaned.radius !== undefined) {
      if (Number.isFinite(cleaned.radius)) {
        cleaned.radius = Math.max(0, Math.min(1, cleaned.radius));
      } else {
        delete cleaned.radius;
      }
    }
    if (cleaned.padding !== undefined) {
      if (Number.isFinite(cleaned.padding)) {
        cleaned.padding = Math.max(0, cleaned.padding);
      } else {
        delete cleaned.padding;
      }
    }

    return cleaned;
  }

  async append(container: HTMLElement | null): Promise<void> {
    if (!container) {
      return;
    }

    this.element = container;
    await this.render();
  }

  private async render(): Promise<void> {
    const { element } = this;
    if (!element) {
      return;
    }
    const renderId = Symbol("render");
    latestRender.set(element, renderId);

    // Validate data before rendering
    if (!this.config.data || this.config.data.trim().length === 0) {
      console.warn("QR code data is empty, skipping render");
      return;
    }

    const { type } = this.config;

    try {
      if (type === "canvas") {
        const canvas = await this.getCanvas();
        if (latestRender.get(element) !== renderId) {
          return;
        }
        element.innerHTML = "";
        element.append(canvas);
      } else {
        const svg = await this.getSVG();
        if (latestRender.get(element) !== renderId) {
          return;
        }
        element.innerHTML = svg;
      }
    } catch (error) {
      console.error("Failed to render QR code:", error);
      throw error;
    }
  }

  async download(
    options: { name?: string; extension?: FileExtension } = {}
  ): Promise<void> {
    const { name = "qr", extension = "svg" } = options;

    if (extension === "png") {
      const canvas = await this.getCanvas();
      downloadPNG(canvas, name);
    } else {
      const svg = await this.getSVG();
      downloadSVG(svg, name);
    }
  }

  async getSVG(): Promise<string> {
    // Read the config once: an update() during the logo fetch must not mix
    // the new data with the old options.
    const { data } = this.config;
    const options = this.buildOptions();

    // Generate SVG with base64 images
    let { logoUrl } = options;
    if (logoUrl && !logoUrl.startsWith("data:")) {
      try {
        logoUrl = await imageUrlToDataUrl(logoUrl);
      } catch (error) {
        console.error("Failed to load logo:", error);
      }
    }

    return generateSVG(data, {
      ...options,
      logoUrl,
    });
  }

  async getCanvas(): Promise<HTMLCanvasElement> {
    const options = this.buildOptions();
    return await generateCanvas(this.config.data, options);
  }

  async update(newConfig: Partial<QRCodeConfig>): Promise<void> {
    this.config = { ...this.config, ...this.normalizeConfig(newConfig) };
    if (this.element) {
      await this.render();
    }
  }

  private buildOptions(): QRCodeOptions {
    const hasLogo = this.config.hasLogo === true || !!this.config.logoUrl;

    return {
      ...DEFAULT_OPTIONS,
      ...this.config,
      errorCorrectionLevel: getErrorCorrectionLevel(
        hasLogo,
        this.config.errorCorrectionLevel
      ),
      hasLogo,
    };
  }
}

// Legacy functional API (deprecated)
export const createQRCode = async (
  config: QRCodeConfig
): Promise<string | HTMLCanvasElement> => {
  const qr = new QRCodeStyling(config);

  if (config.type === "canvas") {
    return await qr.getCanvas();
  }

  return await qr.getSVG();
};

// Re-export types and constants for external use
// biome-ignore lint/performance/noBarrelFile: Intentional public API exports
export { DEFAULT_OPTIONS } from "./constants";
export type { FileExtension, QRCodeConfig, QRCodeOptions } from "./types";
