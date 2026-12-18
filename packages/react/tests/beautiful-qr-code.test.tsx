// Integration tests: mount the component with React DOM and compare what it
// puts on the page with what core makes for the same config.

import { QRCodeStyling } from "beautiful-qr-code";
import type { QRCodeConfig } from "beautiful-qr-code";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BeautifulQRCode } from "../src/index";
import type { BeautifulQRCodeProps } from "../src/index";

// A 1×1 PNG, so no logo is fetched over the network.
const LOGO =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = async (props: BeautifulQRCodeProps) => {
  await act(() => {
    root.render(<BeautifulQRCode {...props} />);
  });
};

// What core's SVG looks like once set as innerHTML (the HTML parser turns the
// <?xml?> prolog into a comment, as browsers do).
const coreSVG = async (config: QRCodeConfig) => {
  const div = document.createElement("div");
  div.innerHTML = await new QRCodeStyling(config).getSVG();
  return div.innerHTML;
};

// The component's own div holds the SVG.
const rendered = () => container.firstElementChild?.innerHTML ?? "";

describe("BeautifulQRCode", () => {
  it("renders the same SVG as core", async () => {
    const config = {
      data: "https://example.com",
      foregroundColor: "#123456",
      padding: 2,
      radius: 0.5,
    };
    await render(config);
    const expected = await coreSVG(config);
    await vi.waitFor(() => expect(rendered()).toBe(expected));
  });

  it("follows prop changes", async () => {
    await render({ data: "first" });
    await render({ data: "second" });
    const expected = await coreSVG({ data: "second" });
    await vi.waitFor(() => expect(rendered()).toBe(expected));
  });

  // Regression: the component used to call update(), which merges, so a
  // removed logoUrl kept the old logo.
  it("removes the logo when logoUrl is removed", async () => {
    await render({ data: "https://example.com", logoUrl: LOGO });
    await vi.waitFor(() => expect(rendered()).toContain("<image"));
    await render({ data: "https://example.com" });
    const expected = await coreSVG({ data: "https://example.com" });
    await vi.waitFor(() => expect(rendered()).toBe(expected));
    expect(rendered()).not.toContain("<image");
  });

  it("takes the code off the page on unmount", async () => {
    await render({ data: "bye" });
    await vi.waitFor(() => expect(rendered()).toContain("<svg"));
    act(() => root.unmount());
    expect(container.innerHTML).toBe("");
    root = createRoot(container);
  });
});
