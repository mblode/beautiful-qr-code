---
"beautiful-qr-code": patch
"@beautiful-qr-code/react": patch
"@beautiful-qr-code/cli": patch
---

Fix several bugs found by property, fuzz and integration tests:

- Escape colours and the logo URL in the SVG, so a quote can no longer inject markup and a logo URL with `&` stays valid XML.
- A slower render can no longer overwrite a newer one in the same container.
- Treat NaN, infinite and negative `radius`/`padding` as defaults or zero instead of emitting a broken viewBox.
- Throw an `Error` (not a bare string) when data does not fit the chosen mode or version.
- PNG output fits the logo inside its box like the SVG does, instead of stretching it.
- React: removing the `logoUrl` prop now removes the logo.
- CLI: `--logo ./file.png` embeds the local file instead of failing.
