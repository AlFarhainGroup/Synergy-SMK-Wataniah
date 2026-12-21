import { defineConfig, loadEnv } from "vite";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Builds dist/sw.js from src/pwa/sw-template.js with the list of files to precache.
// The version changes whenever any built file changes, so phones pick up new releases.
function serviceWorker() {
  return {
    name: "sinergy-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const publicDir = path.resolve("public");
      const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : [path.relative(publicDir, path.join(dir, e.name)).replace(/\\/g, "/")]);
      const files = [
        "index.html",
        ...Object.keys(bundle).filter((f) => !f.endsWith(".map") && f !== "index.html"),
        // og-image: only for link previews; the payment QR (594 KB) loads when first shown.
        ...walk(publicDir).filter((f) => f !== "og-image.png" && f !== "qr-duitnow-pibg.png"),
      ];
      const precache = [...new Set(files)].sort().map((f) => "./" + f);
      const template = fs.readFileSync(path.resolve("src/pwa/sw-template.js"), "utf8");
      const version = createHash("sha256").update(template + precache.join()).digest("hex").slice(0, 12);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: template.replace("__VERSION__", version).replace("__PRECACHE__", JSON.stringify(precache, null, 2)),
      });
    },
  };
}

// Supabase settings can come from our own names (VITE_SUPABASE_*) or from the names
// the Supabase <-> Vercel integration creates (NEXT_PUBLIC_SUPABASE_*, SUPABASE_*).
const pick = (env, names) => names.map((n) => env[n]).find((v) => v && v.trim())?.trim() || "";

// The secret / service_role key bypasses all security rules and must never reach a browser.
function assertPublicKey(key) {
  if (!key) return;
  let role = "";
  if (key.startsWith("eyJ")) {
    try {
      role = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role;
    } catch { /* not a JWT */ }
  }
  if (key.startsWith("sb_secret_") || role === "service_role") {
    throw new Error("Refusing to build: the Supabase key given is the SECRET / service_role key. Use the anon or publishable key.");
  }
}

// Link previews (WhatsApp, Facebook) need an absolute og:image URL. Vercel provides the host.
function absoluteOgImage(host) {
  return {
    name: "sinergy-og-image",
    transformIndexHtml: (html) =>
      host ? html.replace('content="./og-image.png"', `content="https://${host}/og-image.png"`) : html,
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const url = pick(env, ["VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"]);
  const key = pick(env, [
    "VITE_SUPABASE_ANON_KEY",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
    "SUPABASE_PUBLISHABLE_KEY",
  ]);
  assertPublicKey(key);
  console.log(`[sinergy] Supabase: ${url && key ? "connected to " + url : "not configured, building DEMO mode"}`);

  return {
    base: "./",
    plugins: [serviceWorker(), absoluteOgImage(env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL)],
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(url),
      "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(key),
    },
    build: {
      // Top-level await (demo-mode loader in src/lib/supabase.js) needs ES2022.
      target: "es2022",
    },
  };
});
