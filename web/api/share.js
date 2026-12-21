// PRD ANN-03: link preview for one announcement. WhatsApp and Facebook do not run the app's
// JavaScript, so a shared "#pengumuman/<id>" link would always show the site's general title.
// This Vercel function returns the announcement's own title, summary and picture as Open Graph
// tags, then sends people on to the page in the app.
// It reads only the public view (public_announcements) with the public anon key.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const env = (...names) => names.map((n) => process.env[n]).find(Boolean) || "";

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const clip = (s, n) => {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

/** Build the preview page. `site` is the absolute origin, e.g. https://example.vercel.app */
export function shareHtml({ site, supabaseUrl, ann }) {
  const target = `${site}/#pengumuman${ann ? "/" + ann.id : ""}`;
  const title = ann ? clip(ann.title, 90) : "Pengumuman PIBG";
  const desc = ann ? clip(ann.summary || ann.body, 200) : "Pengumuman dan program PIBG SMKA Wataniah, Machang.";
  const image =
    ann?.image_path && supabaseUrl
      ? `${supabaseUrl}/storage/v1/object/public/awam/${ann.image_path.split("/").map(encodeURIComponent).join("/")}`
      : `${site}/og-image.png`;
  return `<!doctype html><html lang="ms"><head><meta charset="utf-8">
<title>${esc(title)} · SINERGY PIBG</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="SINERGY PIBG · SMKA Wataniah">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:url" content="${esc(target)}">
<meta property="og:locale" content="ms_MY">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0;url=${esc(target)}">
<link rel="canonical" href="${esc(target)}">
</head><body><p><a href="${esc(target)}">${esc(title)}</a></p>
<script>location.replace(${JSON.stringify(target).replace(/</g, "\\u003c")})</script></body></html>`;
}

export default async function handler(req, res) {
  // Prefer the fixed production host over request headers.
  const host = String(process.env.VERCEL_PROJECT_PRODUCTION_URL || req.headers["x-forwarded-host"] || req.headers.host || "").replace(/[^a-z0-9.:-]/gi, "");
  const site = `https://${host}`;
  const id = String(new URL(req.url, site).searchParams.get("id") || "");
  const supabaseUrl = env("VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL").replace(/\/+$/, "");
  const key = env("VITE_SUPABASE_ANON_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY");

  let ann = null;
  if (UUID.test(id) && supabaseUrl && key) {
    try {
      const r = await fetch(
        `${supabaseUrl}/rest/v1/public_announcements?id=eq.${id}&select=id,title,summary,body,image_path&limit=1`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(4000) },
      );
      if (r.ok) ann = (await r.json())[0] || null;
    } catch {
      // Fall back to the general announcements page.
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", ann ? "public, s-maxage=600, stale-while-revalidate=86400" : "public, s-maxage=60");
  res.status(200).send(shareHtml({ site, supabaseUrl, ann }));
}
