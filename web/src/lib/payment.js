// The official PIBG payment channel shown by "Derma" and on Sumbang & bayaran.
// The DuitNow QR in public/qr-duitnow-pibg.png and Bank Rakyat account 1102511391 (PIBG SMKA
// WATANIAH) were supplied by the PIBG as the official channel, so they are always shown. A QR and account details saved
// by the Bendahari in Tetapan laman ("bayaran") take priority over it.
import { publicUrl } from "./supabase.js";
import { state } from "../state.js";

export const OFFICIAL_QR = "./qr-duitnow-pibg.png";

export function paymentChannel() {
  const b = state.settings.bayaran || {};
  return {
    nama_akaun: b.nama_akaun || "PIBG SMKA Wataniah",
    bank: b.bank || "Bank Rakyat",
    no_akaun: b.no_akaun || "1102511391",
    qr: b.qr_path ? publicUrl("awam", b.qr_path) : OFFICIAL_QR,
  };
}
