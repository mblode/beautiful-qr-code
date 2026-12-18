---
"@beautiful-qr-code/cli": patch
---

Treat a Windows drive path such as `C:\logo.png` or `C:/logo.png` passed to `--logo` as a local file and embed it as a data URL. It was read as a URL with a `C:` scheme, so the logo never appeared.
