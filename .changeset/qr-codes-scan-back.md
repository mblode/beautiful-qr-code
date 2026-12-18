---
"beautiful-qr-code": patch
---

Fix QR codes that did not scan back to their text. Characters above U+00FF (CJK, symbols such as ✓, emoji) were garbled; text is now stored as UTF-8. With a logo, an automatically sized code is now at least version 3, because versions 1 and 2 could not be read with their centre blanked even at level H. A logo with level M now warns, as level L already did.
