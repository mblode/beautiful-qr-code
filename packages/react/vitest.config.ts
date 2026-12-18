import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Test against core's source, so a core change is tested here without a
    // rebuild.
    alias: {
      "beautiful-qr-code": fileURLToPath(
        new URL("../core/src/index.ts", import.meta.url)
      ),
    },
  },
  test: { environment: "happy-dom" },
});
