import react from "@astrojs/react";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [react()],
  build: { format: "directory" },
  devToolbar: { enabled: false },
  vite: {
    // MapLibre 6 carga su worker por URL relativa: no debe pasar por el pre-empaquetado.
    optimizeDeps: { exclude: ["maplibre-gl"] },
    build: { chunkSizeWarningLimit: 1200 },
    worker: { format: "es" },
  },
});
