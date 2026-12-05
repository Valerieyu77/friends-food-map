import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  build: {
    // The map's chunk is the map library itself (about 1.2 MB), which cannot be split and is downloaded only when a
    // map is first shown (see src/screens/LazyFoodMap.tsx). Anything else this large should still warn.
    chunkSizeWarningLimit: 1300,
  },
  test: { include: ["src/**/*.test.ts", "server/**/*.test.ts", "shared/**/*.test.ts"] },
});
