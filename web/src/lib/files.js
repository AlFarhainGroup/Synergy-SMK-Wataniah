// File helpers: CSV export and uploads to the public "awam" bucket.
import { safeFileName } from "./format.js";
import { sb } from "./supabase.js";

/** Download rows as a CSV file that opens correctly in Excel (UTF-8 with BOM). */
export function downloadCsv(filename, headers, rows) {
  const cell = (v) => {
    const s = v == null ? "" : String(v);
    // Quote everything; neutralise formulas (=, +, -, @) so Excel does not run them.
    const safe = /^[=+\-@]/.test(s) ? "'" + s : s;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const text = [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const blob = new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * Upload a file to the public "awam" bucket under a folder and return its path.
 * Returns null when no file was chosen.
 */
export async function uploadPublicFile(folder, file, { maxMb = 2, types = [] } = {}) {
  if (!file || !file.size) return null;
  if (file.size > maxMb * 1024 * 1024) throw new Error(`Fail melebihi ${maxMb} MB.`);
  if (types.length && !types.includes(file.type)) throw new Error("Jenis fail tidak dibenarkan.");
  const path = `${folder}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error } = await sb.storage.from("awam").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PDF_TYPES = ["application/pdf"];

// PRD DON-03: optional transfer slip with a donation notice. JPG, PNG or PDF up to 5 MB,
// stored privately as bukti/slip/<uuid>.<ext>; only the Bendahari and YDP can open it.
const SLIP_TYPES = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };
export const SLIP_ACCEPT = Object.keys(SLIP_TYPES).join(",");

export async function uploadSlip(file) {
  if (!file || !file.size) return null;
  const ext = SLIP_TYPES[file.type];
  if (!ext) throw new Error("Slip mesti JPG, PNG atau PDF.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Slip melebihi 5 MB. Sila guna gambar yang lebih kecil.");
  const path = `slip/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from("bukti").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error("Slip tidak dapat dimuat naik: " + error.message);
  return path;
}
