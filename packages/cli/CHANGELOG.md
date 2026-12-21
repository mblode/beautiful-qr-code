# @beautiful-qr-code/cli

## 1.1.0

### Patch Changes

- 98b2769: Fix several bugs found by property, fuzz and integration tests:
  
  - Escape colours and the logo URL in the SVG, so a quote can no longer inject markup and a logo URL with `&` stays valid XML.
  - A slower render can no longer overwrite a newer one in the same container.
  - Treat NaN, infinite and negative `radius`/`padding` as defaults or zero instead of emitting a broken viewBox.
  - Throw an `Error` (not a bare string) when data does not fit the chosen mode or version.
  - PNG output fits the logo inside its box like the SVG does, instead of stretching it.
  - React: removing the `logoUrl` prop now removes the logo.
  - CLI: `--logo ./file.png` embeds the local file instead of failing.
- 98b2769: The logo now blanks the middle quarter of the code instead of the middle third, matching the size the logo image is drawn at. Fewer modules are cleared, so codes with a logo scan more reliably: levels Q and H now scan at every version (versions 1 and 2 used to fail), and level M scans at most sizes. Level L still cannot recover a logo and keeps its warning, as does M. Visible change: the empty area around the logo is smaller.
- d41f1ee: Treat a Windows drive path such as `C:\logo.png` or `C:/logo.png` passed to `--logo` as a local file and embed it as a data URL. It was read as a URL with a `C:` scheme, so the logo never appeared.
- Updated dependencies [98b2769]
- Updated dependencies [98b2769]
- Updated dependencies [a4a582d]
- Updated dependencies [98b2769]
  - beautiful-qr-code@1.1.0

## 1.0.11

### Patch Changes

- 0133fea: Point the npm author and homepage at blode.co

  The published packages carried `https://mblode.com` as the author URL and
  `m@mblode.com` as the author email. That domain does not resolve, so every
  package page on npm has been crediting a dead origin, and the contact address
  bounced.

  `homepage` now points at https://blode.co/beautiful-qr-code, the page that
  actually documents the project, rather than the GitHub readme.

  The web app already had this right, with a comment explaining that the identity
  edge has to point at the site publishing `https://blode.co/#person` or it
  credits an unrelated origin. The package metadata was simply missed.

- Updated dependencies [0133fea]
  - beautiful-qr-code@1.0.11

## 1.0.10

### Patch Changes

- a966141: Fix bugs and clean up code across core, React, and CLI packages.

  - Core: stop emitting a literal `null` text node in logo-less SVGs; strip explicit `undefined` config values so they no longer clobber defaults (e.g. `fill="undefined"`); make `imageUrlToDataUrl` work in Node (fetch + `response.ok` check + chunked base64) so `--logo` and SSR no longer crash; `update()` now awaits `render()` and returns a `Promise`; warn when a logo is combined with error-correction level `L`.
  - React: remove the `@ts-expect-error` config-copy loop now that core strips `undefined`, and handle async render rejections.
  - CLI: default invocation now writes a valid `qr-code.svg` and exits 0, infers format from the output extension, reports the real package version, and guards `--radius`/`--padding` against `NaN`.

- Updated dependencies [a966141]
  - beautiful-qr-code@1.0.10

## 1.0.9

### Patch Changes

- b6eb96e: Improved CI/CD workflows with streamlined npm publishing using changesets action and added pre-commit formatting hooks with Ultracite
- Updated dependencies [b6eb96e]
  - beautiful-qr-code@1.0.9

## 1.0.8

### Patch Changes

- 03139dd: Improved CI/CD workflows with streamlined npm publishing using changesets action and added pre-commit formatting hooks with Ultracite. Updated documentation including new AGENTS.md guidelines and refreshed the web demo app with improved UI components and playground experience.
- Updated dependencies [03139dd]
  - beautiful-qr-code@1.0.8

## 1.0.7

### Patch Changes

- 4d048bb: chore: update npm publish workflow for trusted publishing
- Updated dependencies [4d048bb]
  - beautiful-qr-code@1.0.7
