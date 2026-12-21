// PRD DON-05: read a bank statement CSV and SUGGEST matches with donation notices.
// Nothing is matched automatically: every suggestion is confirmed by the Bendahari.
// Pure functions (no DOM, no network) so they can be unit-tested.

/** Parse CSV text (comma or semicolon, quoted fields, CRLF) into rows of strings. */
export function parseCsv(text) {
  const src = String(text).replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] || "";
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell.trim()); cell = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some((x) => x !== "")) rows.push(row);
  return rows;
}

const MONTHS = { jan: 1, feb: 2, mac: 3, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, ogo: 8, aug: 8,
  sep: 9, okt: 10, oct: 10, nov: 11, dis: 12, dec: 12 };
const iso = (y, m, d) => {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
    ? dt.toISOString().slice(0, 10) : null;
};

/** Malaysian bank dates: 21/12/2026, 21-12-2026, 2026-12-21, 21 Dec 2026, 21-Dis-26. Day first. */
export function parseDate(s) {
  const t = String(s || "").trim();
  let m;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) return iso(+m[3], +m[2], +m[1]);
  if ((m = t.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s-](\d{2,4})/))) {
    const mon = MONTHS[m[2].toLowerCase()];
    return mon ? iso(+m[3], mon, +m[1]) : null;
  }
  return null;
}

/** "RM1,250.50", "1250.50 CR", "(50.00)", "-50" (Malaysian format: comma thousands). Number or null. */
export function parseAmount(s) {
  let t = String(s || "").toUpperCase().replace(/RM|MYR|\s/g, "").replace(/,/g, "");
  if (!t) return null;
  const neg = /^-|^\(|DR$/.test(t);
  t = t.replace(/(CR|DR)$/, "").replace(/[()+-]/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = parseFloat(t);
  return neg ? -n : n;
}

/** Guess which columns hold the date, the credit amount and the description. */
export function guessColumns(header) {
  const h = header.map((x) => String(x).toLowerCase());
  const find = (re) => h.findIndex((x) => re.test(x));
  const credit = find(/kredit|credit|deposit|masuk/);
  return {
    date: find(/tarikh|date/),
    amount: credit >= 0 ? credit : find(/amaun|amount|jumlah/),
    desc: find(/keterangan|description|butiran|details|rujukan|reference|ref|particular/),
  };
}

/** Turn statement rows into credits: [{ line, date, amount, desc }]. Debits and bad rows are skipped. */
export function readCredits(rows, cols, { headerRow = true } = {}) {
  const out = [];
  rows.forEach((r, i) => {
    if (headerRow && i === 0) return;
    const date = parseDate(r[cols.date]);
    const amount = parseAmount(r[cols.amount]);
    if (!date || !(amount > 0)) return;
    out.push({ line: i + 1, date, amount: Math.round(amount * 100) / 100, desc: String(r[cols.desc] ?? "").slice(0, 200) });
  });
  return out;
}

const norm = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const days = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 864e5);

/**
 * Suggest one bank credit per notice: same amount, date within `windowDays`.
 * A matching payment reference scores highest, then the same date. Each credit is
 * suggested at most once (best scores first).
 */
export function suggestMatches(notices, credits, { windowDays = 3 } = {}) {
  const pairs = [];
  for (const n of notices) {
    for (const c of credits) {
      if (Math.abs(Number(n.amount) - c.amount) > 0.005) continue;
      const d = days(n.paid_date, c.date);
      if (d > windowDays) continue;
      const ref = norm(n.payment_ref);
      const refHit = ref.length >= 4 && norm(c.desc).includes(ref);
      const score = (refHit ? 100 : 0) + (d === 0 ? 10 : 0) - d;
      pairs.push({ notice: n, credit: c, score, reason: refHit ? "Rujukan sepadan" : d === 0 ? "Amaun & tarikh sama" : `Amaun sama, beza ${d} hari` });
    }
  }
  pairs.sort((a, b) => b.score - a.score);
  const usedN = new Set(), usedC = new Set(), out = [];
  for (const p of pairs) {
    if (usedN.has(p.notice.id) || usedC.has(p.credit.line)) continue;
    usedN.add(p.notice.id); usedC.add(p.credit.line);
    out.push(p);
  }
  return out;
}
