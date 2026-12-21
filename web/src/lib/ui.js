import { esc } from "./format.js";
import { LABELS } from "./labels.js";

const qs = (a, n = document) => n.querySelector(a);

const qsa = (a, n = document) => [...n.querySelectorAll(a)];

function formData(a) {
  const n = {};
  for (const [t, e] of new FormData(a).entries())
    n[t] = typeof e == "string" ? e.trim() : e;
  for (const t of a.querySelectorAll("input[type=checkbox][name]"))
    t.dataset.multi || (n[t.name] = t.checked);
  return n;
}

let toastTimer;

function toast(a, n = "ok") {
  const t = document.getElementById("toast");
  ((t.textContent = a),
    (t.className = "toast " + n),
    (t.hidden = !1),
    clearTimeout(toastTimer),
    (toastTimer = setTimeout(() => (t.hidden = !0), n === "err" ? 7e3 : 4e3)));
}

function openDialog(a, n) {
  const t = document.getElementById("dlg");
  document.getElementById("dlg-eyebrow").textContent = a;
  const e = document.getElementById("dlg-body");
  return ((e.innerHTML = n), t.open || t.showModal(), e);
}

function closeDialog() {
  const a = document.getElementById("dlg");
  a.open && a.close();
}

function askConfirm(
  a,
  n,
  {
    okLabel: t = "Teruskan",
    withNote: e = !1,
    noteLabel: i = "Nota",
    noteRequired: o = !1,
    danger: l = !1,
  } = {},
) {
  return new Promise((d) => {
    const u = openDialog(
      "PENGESAHAN",
      `<h2>${esc(a)}</h2><p>${esc(n)}</p>
      <form id="ask-form">${e ? `<label for="ask-note">${esc(i)}</label><textarea id="ask-note" name="note" rows="3" ${o ? "required" : ""} maxlength="1000"></textarea>` : ""}
      <div class="actions" style="margin-top:18px"><button type="button" class="secondary" id="ask-no">Batal</button><button class="primary ${l ? "danger" : ""}" type="submit">${esc(t)}</button></div></form>`,
    );
    let c = !1;
    const r = (k) => {
      c || ((c = !0), closeDialog(), d(k));
    };
    ((u.querySelector("#ask-no").onclick = () => r(null)),
      (u.querySelector("#ask-form").onsubmit = (k) => {
        (k.preventDefault(),
          r(e ? u.querySelector("#ask-note").value.trim() : "ok"));
      }),
      document.getElementById("dlg").addEventListener("close", () => r(null), {
        once: !0,
      }));
  });
}

const optionsHtml = (a, n) =>
  Object.entries(a)
    .map(
      ([t, e]) =>
        `<option value="${esc(t)}" ${t === n ? "selected" : ""}>${esc(e)}</option>`,
    )
    .join("");

const tag = (a, n = "") => `<span class="tag ${n}">${esc(a)}</span>`;

function statusTag(a, n) {
  var e;
  const t =
    {
      diluluskan: "ok",
      disahkan_siap: "ok",
      selesai: "ok",
      dipadankan: "ok",
      dibayar: "ok",
      ditolak: "bad",
      dibatalkan: "bad",
      merah: "bad",
      tidak_dijumpai: "bad",
      menunggu: "warn",
      kuning: "warn",
      baru: "warn",
      bayaran_dihantar: "warn",
      dilaporkan_siap: "info",
      hijau: "ok",
      diterbitkan: "ok",
      dibuka: "info",
      dianugerahkan: "ok",
      dihantar: "ok",
      sebahagian: "warn",
      gagal: "bad",
      tiada_penerima: "warn",
      menghantar: "info",
      ujian: "info",
    }[n] || "";
  return tag(((e = LABELS[a]) == null ? void 0 : e[n]) || n || "—", t);
}

export {
  qs,
  qsa,
  formData,
  toastTimer,
  toast,
  openDialog,
  closeDialog,
  askConfirm,
  optionsHtml,
  tag,
  statusTag,
};
