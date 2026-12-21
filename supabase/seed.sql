-- SINERGY PIBG · seed data
-- Real planning content (settings, projects, phases, tasks) taken from the preview.
-- No sample transactions, orders, complaints or products: those were demo data.
-- Payment details start UNVERIFIED with no account number (PRD BR-07).
-- Safe to run once on an empty database.

insert into public.settings (key, value, is_public)
select key, value, is_public
from jsonb_populate_recordset(null::public.settings, $json$[
 {
  "key": "umum",
  "value": {
   "nama": "SINERGY PIBG",
   "lokasi": "Machang, Kelantan",
   "sekolah": "SMKA Wataniah",
   "tagline": "Bersama Membina. Telus Mengurus. Generasi Cemerlang.",
   "hala_tuju": "Sekolah selamat, fasiliti bermaruah, akademik cemerlang dan komuniti yang memiliki sekolah.",
   "banner_teks": "Angka kutipan dan perbelanjaan di laman ini hanya dipaparkan selepas direkod oleh Bendahari dan diluluskan oleh pelulus kedua.",
   "banner_tajuk": "Kenyataan ketelusan",
   "mesyuarat_seterusnya": "Mesyuarat AJK · 21 Dis 2026 · 9 malam"
  },
  "is_public": true
 },
 {
  "key": "mat",
  "value": {
   "masa": null,
   "nota": "Tarikh tepat, masa dan tempat belum dimuktamadkan. AJK perlu memutuskan pilihan utama dan tarikh gantian.",
   "tajuk": "MAT PIBG 2027",
   "lokasi": null,
   "tarikh": null,
   "perasmi": "Encik Ismail, KPPD Machang",
   "sasaran": "Hujung Januari 2027",
   "perasmi_status": "Persetujuan dimaklumkan"
  },
  "is_public": true
 },
 {
  "key": "bayaran",
  "value": {
   "bank": null,
   "nama_akaun": "PIBG SMKA Wataniah",
   "no_akaun": null,
   "qr_path": null,
   "disahkan": false,
   "nota": "Saluran sumbangan akan dipaparkan selepas QR, penerima dan akaun disahkan oleh Bendahari."
  },
  "is_public": true
 },
 {
  "key": "aduan",
  "value": {
   "dibuka": true,
   "kecemasan": "Jika murid dalam bahaya sekarang, hubungi 999 atau pihak sekolah dengan segera."
  },
  "is_public": true
 },
 {
  "key": "kedai",
  "value": {
   "nota": "Produk, harga, kos, kaedah penghantaran dan pengurus jualan belum disahkan.",
   "dibuka": false,
   "cara_ambil": "Ambil di pejabat PIBG atau serah kepada anak di sekolah.",
   "projek_dana": "dana-kecemerlangan"
  },
  "is_public": true
 }
]$json$::jsonb);

insert into public.projects (id, slug, name, pillar, priority_label, summary, description, budget, budget_label, budget_status, status_text, pic_text, scope, is_featured, is_fund, is_public, sort)
select id, slug, name, pillar, priority_label, summary, description, budget, budget_label, budget_status, status_text, pic_text, scope, is_featured, is_fund, is_public, sort
from jsonb_populate_recordset(null::public.projects, $json$[
 {
  "id": "a52ad6fa-22c1-45c9-ba83-05dd0a73e3d6",
  "slug": "tandas",
  "name": "Naik taraf tandas masjid & awam",
  "pillar": "CARE",
  "priority_label": "Projek perintis",
  "summary": "Kebersihan, keselamatan dan kemudahan bermaruah kepada pelajar dan komuniti.",
  "description": "Menambah baik kebersihan, privasi, aksesibiliti dan keselesaan penggunaan tandas bagi warga sekolah dan pengguna masjid. Rekod tandas masjid/awam dan tandas murid perlu diasingkan; bilangan unit dan pemetaan fasa belum dimuktamadkan.",
  "budget": 36000,
  "budget_label": "Anggaran kasar tiga fasa",
  "budget_status": "anggaran",
  "status_text": "Fasa 1 dilaporkan siap; pengesahan dokumen diperlukan",
  "pic_text": "Cadangan: Cikgu Mad (Pembangunan) + wakil AJK; Bendahari menyemak kos",
  "scope": [
   {
    "text": "Pembaikan paip, kebocoran, saliran serta permukaan yang mudah dibersihkan.",
    "title": "Kebersihan dan saliran"
   },
   {
    "text": "Permukaan anti-gelincir, pintu dan kunci yang berfungsi, pencahayaan dan pengudaraan.",
    "title": "Keselamatan dan privasi"
   },
   {
    "text": "Semak cadangan tandas mesra OKU dan kemudahan tambahan mengikut ukuran tapak dan kos sebenar.",
    "title": "Akses yang bermaruah"
   },
   {
    "text": "Jadual pembersihan, pemeriksaan berkala dan saluran aduan kerosakan.",
    "title": "Penyelenggaraan berterusan"
   }
  ],
  "is_featured": true,
  "is_fund": false,
  "is_public": true,
  "sort": 1
 },
 {
  "id": "2548e62b-3671-4e98-86c9-010ad52881f9",
  "slug": "air",
  "name": "Penapis air utama asrama",
  "pillar": "CARE",
  "priority_label": "Kebajikan pelajar",
  "summary": "Kemudahan air minuman kepada penghuni asrama.",
  "description": "Spesifikasi, ujian kualiti air dan penyelenggaraan perlu dimuktamadkan.",
  "budget": 5000,
  "budget_label": "Anggaran cadangan",
  "budget_status": "anggaran",
  "status_text": "Kemajuan fizikal: belum disahkan",
  "pic_text": null,
  "scope": [],
  "is_featured": false,
  "is_fund": false,
  "is_public": true,
  "sort": 3
 },
 {
  "id": "866f97d5-6bda-4d6e-a2af-7cd057c6c661",
  "slug": "garaj",
  "name": "Naik taraf garaj pentadbir",
  "pillar": "SAFE",
  "priority_label": "Sokongan operasi",
  "summary": "Kemudahan sokongan operasi sekolah, berasingan daripada keutamaan langsung pelajar.",
  "description": "Keperluan dan skop perlu disahkan sebelum dana diperuntukkan.",
  "budget": 5000,
  "budget_label": "Anggaran cadangan",
  "budget_status": "anggaran",
  "status_text": "Kemajuan fizikal: belum disahkan",
  "pic_text": null,
  "scope": [],
  "is_featured": false,
  "is_fund": false,
  "is_public": true,
  "sort": 4
 },
 {
  "id": "2dabca83-765b-489a-8b8c-9b017e86c455",
  "slug": "dana-kecemerlangan",
  "name": "Dana Kecemerlangan",
  "pillar": "EXCELLENT",
  "priority_label": "Dana umum",
  "summary": "Menerima lebihan jualan Kedai PIBG dan sumbangan umum untuk program kecemerlangan murid.",
  "description": "Hasil jualan, kos produk dan lebihan direkod berasingan.",
  "budget": 0,
  "budget_label": "Dana terbuka",
  "budget_status": "anggaran",
  "status_text": null,
  "pic_text": "Bendahari",
  "scope": [],
  "is_featured": false,
  "is_fund": true,
  "is_public": true,
  "sort": 9
 },
 {
  "id": "852dca9b-34db-4bb6-9017-17508fd33aad",
  "slug": "laluan",
  "name": "Drop-off zone & laluan berbumbung",
  "pillar": "SAFE",
  "priority_label": "Keselamatan",
  "summary": "Cadangan laluan 70 hingga 80 meter bagi pergerakan lebih selamat.",
  "description": "Skop, ukuran dan kelulusan lokasi perlu disahkan.",
  "budget": 30000,
  "budget_label": "Anggaran cadangan",
  "budget_status": "anggaran",
  "status_text": "Ukuran tapak dibuat",
  "pic_text": null,
  "scope": [],
  "is_featured": false,
  "is_fund": false,
  "is_public": true,
  "sort": 2
 }
]$json$::jsonb);

insert into public.project_phases (id, project_id, phase_no, name, budget, status, progress_pct, progress_verified, description, pic_text, target_date)
select id, project_id, phase_no, name, budget, status, progress_pct, progress_verified, description, pic_text, target_date
from jsonb_populate_recordset(null::public.project_phases, $json$[
 {
  "id": "f3b99638-23ea-44f9-ba7b-43f6e7b41fdf",
  "project_id": "a52ad6fa-22c1-45c9-ba83-05dd0a73e3d6",
  "phase_no": 1,
  "name": "Fasa 1",
  "budget": 12000,
  "status": "dilaporkan_siap",
  "progress_pct": null,
  "progress_verified": false,
  "description": "Dalam 7 hari selepas mandat AJK (cadangan), sahkan skop sebenar, tarikh serahan, gambar selepas dan invois.",
  "pic_text": "Cikgu Mad + wakil sekolah; Bendahari semak kos",
  "target_date": null
 },
 {
  "id": "a6f01490-6809-46e8-8fd9-3669ef5e9074",
  "project_id": "a52ad6fa-22c1-45c9-ba83-05dd0a73e3d6",
  "phase_no": 2,
  "name": "Fasa 2",
  "budget": 12000,
  "status": "untuk_semakan",
  "progress_pct": 80,
  "progress_verified": false,
  "description": "Perbincangan menyebut sekitar 80% siap. Sahkan sama ada ini kemajuan sebenar atau unjuran selepas kerja fasa ini; bawa skop, dana dan sebut harga kepada AJK.",
  "pic_text": "Cikgu Mad, wakil sekolah dan Bendahari",
  "target_date": null
 },
 {
  "id": "f493cda3-351c-4202-a34a-f6166e1f79da",
  "project_id": "a52ad6fa-22c1-45c9-ba83-05dd0a73e3d6",
  "phase_no": 3,
  "name": "Fasa 3",
  "budget": 12000,
  "status": "cadangan",
  "progress_pct": null,
  "progress_verified": false,
  "description": "Siapkan baki skop selepas Fasa 2 diterima dan dana Fasa 3 mencukupi. Semakan 30 hari selepas serahan.",
  "pic_text": "Wakil sekolah, AJK projek dan Bendahari",
  "target_date": null
 }
]$json$::jsonb);

insert into public.tasks (id, module, project_id, title, description, pic_text, due_date, status, status_label, is_public, sort)
select id, module, project_id, title, description, pic_text, due_date, status, status_label, is_public, sort
from jsonb_populate_recordset(null::public.tasks, $json$[
 {
  "id": "cc4cb872-b5c9-4f1b-befc-eb9e2b7d9569",
  "module": "projek",
  "project_id": "a52ad6fa-22c1-45c9-ba83-05dd0a73e3d6",
  "title": "Semakan Fasa 1: dokumen & serahan",
  "description": "Sahkan kerja dilaporkan selesai, minit, gambar, invois, resit dan rekod pembayaran.",
  "pic_text": null,
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Tindakan AJK",
  "is_public": true,
  "sort": 1
 },
 {
  "id": "c8cdfaa1-cfee-44ca-b50d-7e8ad6335fbe",
  "module": "projek",
  "project_id": "a52ad6fa-22c1-45c9-ba83-05dd0a73e3d6",
  "title": "Semakan Fasa 2: skop & sebut harga",
  "description": "Semak ukuran, kos teduhan, mozek, bahan, upah serta status fizikal dan asingkan rekod.",
  "pic_text": null,
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Tindakan AJK",
  "is_public": true,
  "sort": 2
 },
 {
  "id": "c6914f0e-52a2-4c89-a7b7-cc836dd6b447",
  "module": "projek",
  "project_id": "a52ad6fa-22c1-45c9-ba83-05dd0a73e3d6",
  "title": "Pelaksanaan: pembelian & kerja",
  "description": "Jalankan kerja yang diluluskan mengikut kemampuan dana, pantau gambar dan kuantiti kerja.",
  "pic_text": null,
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Selepas kelulusan",
  "is_public": true,
  "sort": 3
 },
 {
  "id": "bacdf692-31dd-4163-90cc-279b53c64a95",
  "module": "projek",
  "project_id": "a52ad6fa-22c1-45c9-ba83-05dd0a73e3d6",
  "title": "Fasa 3 / serahan: laporan & impak",
  "description": "Lengkapkan skop baki, pemeriksaan keselamatan, pengesahan bendahari dan laporan awam.",
  "pic_text": null,
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Selepas siap",
  "is_public": true,
  "sort": 4
 },
 {
  "id": "f6d16ed5-963b-459e-87c9-7748dd565c52",
  "module": "mat",
  "project_id": null,
  "title": "Tarikh, venue dan notis",
  "description": "Kunci tarikh, masa, tempat, tempoh notis, senarai jemputan dan keperluan kuorum mengikut perlembagaan PIBG.",
  "pic_text": "Setiausaha + pentadbir sekolah",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Untuk keputusan AJK",
  "is_public": true,
  "sort": 1
 },
 {
  "id": "15c34aa1-1842-4f07-ae34-c9b13da4563d",
  "module": "mat",
  "project_id": null,
  "title": "Pencalonan dan pemilihan YDP serta AJK",
  "description": "Semak jawatan terlibat, kelayakan, kaedah dan tarikh tutup pencalonan, persetujuan calon serta kaedah pemilihan. Susun proses untuk penyandang dan calon baharu tanpa mengandaikan siapa yang akan dilantik.",
  "pic_text": "Setiausaha + jawatankuasa MAT",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Sahkan prosedur",
  "is_public": true,
  "sort": 2
 },
 {
  "id": "b990e5d8-7666-447d-9297-47c7ad31056f",
  "module": "mat",
  "project_id": null,
  "title": "Dokumen untuk ahli",
  "description": "Sediakan agenda, minit MAT lepas, laporan aktiviti, penyata kewangan yang disemak mengikut tatacara PIBG, usul dan borang pencalonan. Tetapkan tarikh edaran.",
  "pic_text": "Setiausaha + Bendahari",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Sediakan draf",
  "is_public": true,
  "sort": 3
 },
 {
  "id": "09d403ec-7a60-406c-9147-077a7b7bc20a",
  "module": "mat",
  "project_id": null,
  "title": "Perasmi dan protokol",
  "description": "Sediakan surat rasmi untuk perasmi selepas tarikh muktamad. Sahkan slot ucapan, ketibaan, penyambut tetamu dan atur cara.",
  "pic_text": "Setiausaha + urus setia protokol",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Persetujuan dimaklumkan",
  "is_public": true,
  "sort": 4
 },
 {
  "id": "01f4ea72-6d56-44cc-b225-09cd617ef2b3",
  "module": "mat",
  "project_id": null,
  "title": "Hari MAT dan serah tugas",
  "description": "Sediakan daftar hadir, semakan kuorum, rekod usul dan keputusan. Selepas MAT, serahkan minit, dokumen dan projek belum selesai kepada barisan AJK yang dipilih.",
  "pic_text": "Urus setia MAT",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Rancang awal",
  "is_public": true,
  "sort": 5
 },
 {
  "id": "4763fdf6-2e79-48ce-91dd-9938134d5ba3",
  "module": "pengesahan",
  "project_id": null,
  "title": "Kutipan & kedudukan dana",
  "description": "Penyata bank terkini, tarikh tutup laporan, jumlah kutipan, perbelanjaan dan komitmen yang telah disahkan.",
  "pic_text": "Bendahari",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Menunggu data",
  "is_public": true,
  "sort": 1
 },
 {
  "id": "ca2e9688-81b1-46a8-a52f-36aec7f5b19c",
  "module": "pengesahan",
  "project_id": null,
  "title": "Kelulusan & peranan",
  "description": "Resolusi berkaitan projek, nama bendahari, pihak pelulus dan pegawai yang dibenarkan mengemas kini rekod.",
  "pic_text": "Setiausaha",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Menunggu pengesahan",
  "is_public": true,
  "sort": 2
 },
 {
  "id": "9d9007c5-0706-462f-8c50-1fd6e5c9e11d",
  "module": "pengesahan",
  "project_id": null,
  "title": "Butiran empat projek",
  "description": "Bajet akhir, skop, PIC, jadual, gambar tapak dan kemajuan fizikal yang sebenar.",
  "pic_text": "PIC projek",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Menunggu pengesahan",
  "is_public": true,
  "sort": 3
 },
 {
  "id": "ade1a953-29df-4c23-b89d-33fb8cd062db",
  "module": "pengesahan",
  "project_id": null,
  "title": "QR & saluran sumbangan PIBG",
  "description": "QR asal, nama penerima, tujuan akaun dan pengesahan saluran dana pembangunan berbanding yuran rasmi PIBG.",
  "pic_text": "Bendahari",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Belum disemak",
  "is_public": true,
  "sort": 4
 },
 {
  "id": "97ea264d-b70a-488b-bbb8-b30fed2ec157",
  "module": "pengesahan",
  "project_id": null,
  "title": "Bukti & laporan ketelusan",
  "description": "Resit, invois dan format laporan yang boleh dipaparkan kepada ibu bapa selepas maklumat peribadi dilindungi.",
  "pic_text": "Bendahari + Setiausaha",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Menunggu dokumen",
  "is_public": true,
  "sort": 5
 },
 {
  "id": "2268f336-5e45-40cb-8707-69bd5f133740",
  "module": "pengesahan",
  "project_id": null,
  "title": "Operasi Kedai PIBG",
  "description": "Senarai produk, harga, kos, stok, kaedah penghantaran dan PIC jualan sebelum katalog dibuka.",
  "pic_text": "Pengurus Kedai",
  "due_date": null,
  "status": "belum_mula",
  "status_label": "Belum dimuktamadkan",
  "is_public": true,
  "sort": 6
 }
]$json$::jsonb);
