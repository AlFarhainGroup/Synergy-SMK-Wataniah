import { defineConfig, loadEnv } from "vite";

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
