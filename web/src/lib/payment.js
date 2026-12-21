// The official PIBG payment channel shown by "Derma" and on Sumbang & bayaran.
// The DuitNow QR in public/qr-duitnow-pibg.png (PIBG SMKA WATANIAH, Bank Rakyat) was supplied
// by the PIBG as the official channel, so it is always shown. A QR and account details saved
// by the Bendahari in Tetapan laman ("bayaran") take priority over it.
import { publicUrl } from "./supabase.js";
import { state } from "../state.js";

export const OFFICIAL_QR = "./qr-duitnow-pibg.png";

export function paymentChannel() {
  const b = state.settings.bayaran || {};
  return {
    nama_akaun: b.nama_akaun || "PIBG SMKA Wataniah",
    bank: b.bank || "Bank Rakyat (DuitNow QR)",
    no_akaun: b.no_akaun || "",
    qr: b.qr_path ? publicUrl("awam", b.qr_path) : OFFICIAL_QR,
  };
}
