// PRD PRV-01: a short privacy notice in Malay on every form that collects personal data
// (what is collected, why, who sees it, how long it is kept). Periods follow PRV-03.
const NOTICES = {
  aduan: {
    what: "Kandungan aduan, lokasi dan tarikh kejadian, kumpulan pengadu, dan (hanya jika anda isi) nama, telefon dan e-mel.",
    why: "Untuk menyaring, menyiasat dan menyelesaikan aduan, serta menghubungi anda jika perlu.",
    who: "Penyaring aduan PIBG. Identiti anda hanya boleh dilihat oleh pegawai yang diberi kuasa khas, dan setiap paparan direkod. Statistik awam hanya kiraan, tanpa butiran aduan.",
    keep: "Butiran hubungan dipadam 12 bulan selepas aduan ditutup.",
    extra: "Aduan yang melibatkan keselamatan murid juga dirujuk mengikut prosedur perlindungan sedia ada sekolah.",
  },
  sumbang: {
    what: "Projek, amaun, tarikh dan rujukan bayaran, dan (pilihan) nama, nombor telefon serta slip pindahan.",
    why: "Untuk memadankan sumbangan dengan penyata bank PIBG dan menghubungi anda jika ada pertanyaan.",
    who: "Bendahari dan YDP sahaja. Nama, telefon dan slip tidak dipaparkan kepada umum. Slip disimpan dalam storan peribadi.",
    keep: "Nombor telefon dipadam 24 bulan selepas sumbangan dipadankan.",
  },
  kedai: {
    what: "Nama, nombor telefon, cara serahan dan nota pesanan.",
    why: "Untuk memproses, menyerahkan dan mengesahkan bayaran pesanan anda.",
    who: "Pengurus kedai, Bendahari dan YDP sahaja.",
    keep: "Nama dan telefon dipadam 12 bulan selepas pesanan selesai atau dibatalkan.",
  },
};

export function privacyHtml(kind) {
  const n = NOTICES[kind];
  return `<details class="privacy"><summary>Notis privasi (PDPA)</summary><dl>
    <dt>Apa yang dikumpul</dt><dd>${n.what}</dd>
    <dt>Mengapa</dt><dd>${n.why}</dd>
    <dt>Siapa boleh lihat</dt><dd>${n.who}</dd>
    <dt>Tempoh simpanan</dt><dd>${n.keep}</dd></dl>
    ${n.extra ? `<p>${n.extra}</p>` : ""}<p>Data disimpan di pelayan Supabase (Singapura). Pertanyaan: hubungi Setiausaha PIBG.</p></details>`;
}
