// PWA on the page side: service worker registration, "new version" prompt,
// install button (Android/desktop) with iPhone instructions, offline banner,
// and printing chart tables (NFR-10).
import { closeDialog, openDialog, toast } from "../lib/ui.js";

const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// ---- offline banner -----------------------------------------------------------
function offlineBanner() {
  const bar = Object.assign(document.createElement("div"), {
    className: "net-banner",
    role: "status",
    hidden: navigator.onLine,
    innerHTML: "<b>Anda di luar talian.</b> Memaparkan data terakhir yang disimpan. Borang tidak boleh dihantar sehingga sambungan pulih.",
  });
  document.querySelector(".page")?.prepend(bar);
  const show = () => (bar.hidden = false);
  addEventListener("offline", show);
  addEventListener("sinergy:offline", show); // a data request failed (e.g. Wi-Fi without internet)
  navigator.serviceWorker?.addEventListener("message", (e) => e.data?.type === "SERVED_FROM_CACHE" && show());
  // The browser can switch to offline just after this runs; check again once loaded.
  addEventListener("load", () => !navigator.onLine && show());
  setTimeout(() => !navigator.onLine && show(), 500);
  addEventListener("online", () => {
    bar.hidden = true;
    toast("Sambungan internet pulih.");
    dispatchEvent(new HashChangeEvent("hashchange")); // reload the current view with fresh data
  });
}

// ---- install ------------------------------------------------------------------
let deferredPrompt = null;

function installButton() {
  const btn = Object.assign(document.createElement("button"), {
    type: "button",
    className: "install-btn",
    hidden: true,
    innerHTML: "⬇ <span>Pasang aplikasi</span>",
  });
  btn.setAttribute("aria-label", "Pasang SINERGY PIBG di skrin utama");
  const bar = document.querySelector(".topbar");
  bar?.insertBefore(btn, bar.querySelector("#mode-tag"));

  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    btn.hidden = false;
  });
  addEventListener("appinstalled", () => {
    btn.hidden = true;
    deferredPrompt = null;
    toast("SINERGY PIBG dipasang di skrin utama.");
  });
  // iPhone/iPad have no install prompt: show the steps instead.
  if (isIOS() && !standalone()) btn.hidden = false;

  btn.onclick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (outcome === "accepted") btn.hidden = true;
      return;
    }
    openDialog(
      "PASANG APLIKASI",
      `<h2>Tambah ke skrin utama</h2>
      <ol class="install-steps">
        <li>Buka portal ini dalam <b>Safari</b>.</li>
        <li>Tekan butang <b>Kongsi</b> (petak dengan anak panah ke atas).</li>
        <li>Pilih <b>Add to Home Screen / Tambah ke Skrin Utama</b>, kemudian <b>Add</b>.</li>
      </ol>
      <p class="fine">Selepas dipasang, SINERGY PIBG dibuka seperti aplikasi dan halaman yang pernah dibuka boleh dilihat tanpa internet.</p>
      <button class="primary full" data-close>Faham</button>`,
    ).querySelector("[data-close]").onclick = closeDialog;
  };
}

// ---- service worker + update prompt -------------------------------------------
let updateRequested = false;

function showUpdate(worker) {
  if (document.querySelector(".update-bar")) return;
  const bar = Object.assign(document.createElement("div"), {
    className: "update-bar",
    role: "status",
    innerHTML: '<span>Versi baharu SINERGY PIBG tersedia.</span><button type="button" class="primary">Muat semula</button>',
  });
  bar.querySelector("button").onclick = () => {
    updateRequested = true;
    worker.postMessage({ type: "SKIP_WAITING" });
  };
  document.body.append(bar);
}

async function registerWorker() {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
  let reloading = false;
  // Reload only when the user asked for the new version. On a first visit the worker
  // also takes control (clients.claim), and that must not reload the page.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (updateRequested && !reloading) {
      reloading = true;
      location.reload();
    }
  });
  try {
    const reg = await navigator.serviceWorker.register("./sw.js");
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      w?.addEventListener("statechange", () => {
        if (w.state === "installed" && navigator.serviceWorker.controller) showUpdate(w);
      });
    });
    // Check for a new release when the app comes back to the foreground.
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && reg.update());
  } catch (e) {
    console.warn("Service worker:", e.message);
  }
}

// When an admin signs out, drop any cached data so the next user of a shared phone
// cannot see it (only public data is cached, this is a second safeguard).
export function clearCachedData() {
  navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_DATA" });
}

export function initPwa() {
  offlineBanner();
  installButton();
  registerWorker();
  addEventListener("beforeprint", () => document.querySelectorAll("details.table-view").forEach((d) => (d.open = true)));
}
