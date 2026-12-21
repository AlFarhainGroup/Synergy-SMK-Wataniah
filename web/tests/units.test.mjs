// Unit tests: bank statement matching (PRD DON-05) and announcement link previews (ANN-03).
// Run: node tests/units.test.mjs
import { guessColumns, parseAmount, parseCsv, parseDate, readCredits, suggestMatches } from "../src/lib/bankmatch.js";
import handler, { shareHtml } from "../api/share.js";

let pass = 0, fail = 0;
const t = (name, ok) => (ok ? pass++ : fail++, console.log(`${ok ? "PASS" : "FAIL"}  ${name}`));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- parsing
t("csv: quotes, commas inside quotes, CRLF, BOM", eq(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n'), [["a", "b"], ["x, y", 'say "hi"']]));
t("csv: semicolon separator detected", eq(parseCsv("a;b\n1,50;2"), [["a", "b"], ["1,50", "2"]]));
t("csv: blank lines skipped", parseCsv("a\n\n\nb\n").length === 2);
t("date dd/mm/yyyy", parseDate("05/12/2026") === "2026-12-05");
t("date dd-mm-yy", parseDate("05-12-26") === "2026-12-05");
t("date yyyy-mm-dd with time", parseDate("2026-12-05 10:31") === "2026-12-05");
t("date dd Mon yyyy (English)", parseDate("5 Dec 2026") === "2026-12-05");
t("date dd-Mon-yy (Malay)", parseDate("21-Dis-26") === "2026-12-21");
t("date invalid 31/02", parseDate("31/02/2026") === null);
t("date garbage", parseDate("Baki awal") === null);
t("amount RM1,250.50", parseAmount("RM1,250.50") === 1250.5);
t("amount CR suffix", parseAmount("300.00 CR") === 300);
t("amount DR negative", parseAmount("300.00DR") === -300);
t("amount (50.00) negative", parseAmount("(50.00)") === -50);
t("amount empty", parseAmount("") === null);
t("amount text", parseAmount("abc") === null);
t("columns guessed (Malay headers)", eq(guessColumns(["Tarikh", "Keterangan", "Debit", "Kredit", "Baki"]), { date: 0, amount: 3, desc: 1 }));
t("columns guessed (English headers)", eq(guessColumns(["Date", "Description", "Amount"]), { date: 0, amount: 2, desc: 1 }));

const csv = `Tarikh,Keterangan,Debit,Kredit,Baki
01/12/2026,DUITNOW AHMAD REF SBG123,,100.00,1100.00
02/12/2026,BAYARAN BIL,50.00,,1050.00
03/12/2026,IBG TRANSFER,,100.00,1150.00
04/12/2026,DUITNOW SITI,,250.00,1400.00
,Jumlah,,,`;
const rows = parseCsv(csv);
const credits = readCredits(rows, guessColumns(rows[0]));
t("credits: debits and totals skipped", credits.length === 3 && credits.every((c) => c.amount > 0));

// --- matching
const notices = [
  { id: "n1", amount: 100, paid_date: "2026-12-03", payment_ref: null },
  { id: "n2", amount: 100, paid_date: "2026-12-02", payment_ref: "SBG123" },
  { id: "n3", amount: 250, paid_date: "2026-12-10", payment_ref: null }, // 6 days away
  { id: "n4", amount: 99.99, paid_date: "2026-12-04", payment_ref: null }, // amount differs
];
const m = suggestMatches(notices, credits);
const by = Object.fromEntries(m.map((p) => [p.notice.id, p.credit.line]));
t("reference match wins its credit", by.n2 === 2);
t("other same-amount notice takes the remaining credit", by.n1 === 4);
t("outside ±3 days not suggested", !("n3" in by));
t("different amount not suggested", !("n4" in by));
t("each credit used once", new Set(m.map((p) => p.credit.line)).size === m.length);
t("reason given", m.find((p) => p.notice.id === "n2").reason === "Rujukan sepadan");
t("short refs ignored (no false hit on 'SBG')", suggestMatches([{ id: "x", amount: 100, paid_date: "2026-12-01", payment_ref: "SB" }], credits)[0].reason !== "Rujukan sepadan");

// --- share page
const site = "https://example.vercel.app";
const ann = { id: "8b1e1c0e-0000-4000-8000-000000000001", title: 'Mesyuarat "Agung" <PIBG>', summary: "Semua ibu bapa\ndijemput.", image_path: "pengumuman/a b.png" };
const html = shareHtml({ site, supabaseUrl: "https://x.supabase.co", ann });
t("share: title escaped", html.includes('content="Mesyuarat &quot;Agung&quot; &lt;PIBG&gt;"') && !html.includes("<PIBG>"));
t("share: summary whitespace collapsed", html.includes('content="Semua ibu bapa dijemput."'));
t("share: image from public bucket, encoded", html.includes("https://x.supabase.co/storage/v1/object/public/awam/pengumuman/a%20b.png"));
t("share: forwards to the announcement", html.includes(`url=${site}/#pengumuman/${ann.id}`) && html.includes(`location.replace("${site}/#pengumuman/${ann.id}")`));
const html2 = shareHtml({ site, supabaseUrl: "", ann: null });
t("share: no announcement falls back to the list and site image", html2.includes(`${site}/#pengumuman"`) && html2.includes(`${site}/og-image.png`));
t("share: script cannot be closed by a title", !shareHtml({ site, ann: { ...ann, id: "</script><b>" } }).includes("</script><b>"));

// handler: invalid id makes no network request
let fetched = 0;
globalThis.fetch = async () => (fetched++, { ok: false });
const res = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, send(b) { this.body = b; } };
process.env.VITE_SUPABASE_URL = "https://x.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "anon";
await handler({ url: "/api/share?id=1%27%20or%201=1", headers: { host: "example.vercel.app" } }, res);
t("handler: invalid id, no lookup, still 200", fetched === 0 && res.code === 200 && res.body.includes("#pengumuman\""));
await handler({ url: `/api/share?id=${ann.id}`, headers: { host: "evil.example\"><script>" } }, res);
t("handler: valid id looked up; host header sanitised", fetched === 1 && !res.body.includes("<script>location.replace(\"https://evil.example\"><"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
