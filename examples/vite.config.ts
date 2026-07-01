import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Serves examples/index.html and imports the library straight from ../src.
export default defineConfig({
  root: __dirname,
  plugins: [react()],
  server: { open: true },
});
