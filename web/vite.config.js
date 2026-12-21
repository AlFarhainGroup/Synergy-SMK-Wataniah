import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    // Top-level await (demo-mode loader in src/lib/supabase.js) needs ES2022.
    target: "es2022",
  },
});
