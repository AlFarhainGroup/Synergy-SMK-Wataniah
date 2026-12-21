import { esc, fmtDateTime, rm2 } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { formData, toast } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";

async function viewSemak(a) {
  ((a.innerHTML = `${pageHeading("SEMAKAN", "Semak status", "Gunakan no. rujukan dan kod semakan yang diberikan semasa menghantar.")}
  <div class="toilet-grid"><article class="white-card"><h2>Status aduan</h2>
    <form id="s-c"><label for="s-c-ref">No. rujukan aduan</label><input id="s-c-ref" name="ref" required placeholder="ADN-XXXXXX" autocomplete="off">
    <label for="s-c-tok">Kod semakan</label><input id="s-c-tok" name="token" required autocomplete="off">
    <button class="primary full" type="submit" style="margin-top:16px">Semak aduan</button></form><div id="s-c-out"></div></article>
  <article class="white-card"><h2>Status pesanan Kedai</h2>
    <form id="s-o"><label for="s-o-no">No. pesanan</label><input id="s-o-no" name="no" required placeholder="KDP-2026-0001" autocomplete="off">
    <label for="s-o-tok">Kod semakan</label><input id="s-o-tok" name="token" required autocomplete="off">
    <button class="primary full" type="submit" style="margin-top:16px">Semak pesanan</button></form><div id="s-o-out"></div></article></div>`),
    (a.querySelector("#s-c").onsubmit = async (n) => {
      n.preventDefault();
      const t = formData(n.target),
        e = a.querySelector("#s-c-out");
      try {
        const i = await unwrap(
          sb.rpc("complaint_status", {
            p_ref: t.ref,
            p_token: t.token,
          }),
        );
        e.innerHTML = `<div class="result"><b>${esc(LABELS.complaint_status[i.status] || i.status)}</b><br>Diterima: ${fmtDateTime(i.diterima)} · Kemas kini: ${fmtDateTime(i.dikemas_kini)}${i.kemas_kini ? `<p>${esc(i.kemas_kini)}</p>` : ""}</div>`;
      } catch (i) {
        e.innerHTML = `<p class="bad-text">${esc(i.message)}</p>`;
      }
    }),
    (a.querySelector("#s-o").onsubmit = async (n) => {
      n.preventDefault();
      const t = formData(n.target),
        e = a.querySelector("#s-o-out");
      try {
        const i = await unwrap(
          sb.rpc("order_status", {
            p_order_no: t.no,
            p_token: t.token,
          }),
        );
        e.innerHTML = `<div class="result"><b>${esc(LABELS.order_status[i.status] || i.status)}</b> · ${rm2(i.total)}
        <ul>${(i.items || []).map((l) => `<li>${esc(l.name)} × ${esc(l.qty)}</li>`).join("")}</ul></div>
        ${["menunggu_bayaran", "bayaran_dihantar"].includes(i.status) ? '<form id="s-pay"><label for="s-pay-ref">Rujukan bayaran (No. transaksi bank / DuitNow)</label><input id="s-pay-ref" name="ref" required maxlength="120"><button class="primary full" type="submit" style="margin-top:12px">Hantar rujukan bayaran</button></form>' : ""}`;
        const o = e.querySelector("#s-pay");
        o &&
          (o.onsubmit = async (l) => {
            l.preventDefault();
            try {
              (await unwrap(
                sb.rpc("submit_order_payment", {
                  p_order_no: t.no,
                  p_token: t.token,
                  p_payment_ref: formData(o).ref,
                }),
              ),
                toast(
                  "Rujukan bayaran dihantar. Pengurus Kedai akan mengesahkan.",
                ),
                n.target.requestSubmit());
            } catch (d) {
              toast(d.message, "err");
            }
          });
      } catch (i) {
        e.innerHTML = `<p class="bad-text">${esc(i.message)}</p>`;
      }
    }));
}

export { viewSemak };
