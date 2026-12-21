const esc = (a) =>
  String(a ?? "").replace(
    /[&<>"']/g,
    (n) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[n],
  );

const rm = (a) =>
  "RM" +
  Number(a || 0).toLocaleString("en-MY", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

const rm2 = (a) =>
  "RM" +
  Number(a || 0).toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const TZ = "Asia/Kuala_Lumpur";

const fmtDate = (a) =>
  a
    ? new Date(a.length === 10 ? a + "T00:00:00+08:00" : a).toLocaleDateString(
        "ms-MY",
        {
          timeZone: TZ,
          day: "numeric",
          month: "short",
          year: "numeric",
        },
      )
    : "—";

const fmtDateTime = (a) =>
  a
    ? new Date(a).toLocaleString("ms-MY", {
        timeZone: TZ,
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

function todayMYT() {
  const a = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date()),
    n = (t) => a.find((e) => e.type === t).value;
  return `${n("year")}-${n("month")}-${n("day")}`;
}

const safeFileName = (a) =>
  a
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(-80);

const sumBy = (a, n) => a.reduce((t, e) => t + Number(e[n] || 0), 0);

const pct = (a, n) => (n > 0 ? Math.min(100, (a / n) * 100) : 0);

const rmOrNone = (a) => (Number(a) > 0 ? rm(a) : "Tiada rekod diluluskan");

export {
  esc,
  rm,
  rm2,
  TZ,
  fmtDate,
  fmtDateTime,
  todayMYT,
  safeFileName,
  sumBy,
  pct,
  rmOrNone,
};
