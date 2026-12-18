---
"beautiful-qr-code": minor
"@beautiful-qr-code/react": patch
"@beautiful-qr-code/cli": patch
---

The logo now blanks the middle quarter of the code instead of the middle third, matching the size the logo image is drawn at. Fewer modules are cleared, so codes with a logo scan more reliably: levels Q and H now scan at every version (versions 1 and 2 used to fail), and level M scans at most sizes. Level L still cannot recover a logo and keeps its warning, as does M. Visible change: the empty area around the logo is smaller.
