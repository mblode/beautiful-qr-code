---
"beautiful-qr-code": patch
---

Remove `"Kanji"` from the `Mode` type. It never worked: the underlying encoder needs a Shift_JIS converter this package does not ship, so every Kanji code threw. Japanese text already scans back in the default `"Byte"` mode, which stores text as UTF-8.
