# Penilaian Booth oleh Dosen — TMD 2026 TUKS

Fitur tambahan di repo `vote-tenant` (branch `tmd-2026-tuks`). Vote pengunjung (`/vote`) tetap jalan apa adanya.

## Ringkasan

- Penilai: 6 dosen pengampu KWU (data di `apps-script/Seed.gs`, file privat yang tidak di-commit; bisa ditambah lewat sheet). **Setiap dosen wajib menilai semua 52 tenant.**
- Login: **PIN** per dosen (bukan Google). PIN dan nama dosen disimpan di tab Sheet `Dosen` (bukan di repo, karena repo publik).
- Skala: Likert 1–5 untuk 10 aspek berbobot (sumber: `Indikator Penilaian Booth TMD 2026 - 2.xlsx`).
- Skor berbobot satu dosen untuk satu tenant = Σ(bobot × skor), rentang 1.00–5.00.
- Nilai akhir tenant = rata-rata skor berbobot dari dosen yang sudah menilai.
- Hasil hanya di Google Sheet (tidak ditampilkan di web).

## Rubrik (urutan = urutan array `scores`)

| # | id | Aspek | Pertanyaan | Bobot |
|---|----|-------|-----------|-------|
| 1 | kehadiran | Kehadiran dan kelengkapan anggota kelompok | Seberapa lengkap kehadiran anggota kelompok selama pelaksanaan Market Day? | 0.10 |
| 2 | kekompakan | Kekompakan dan kerja sama tim | Seberapa baik kekompakan dan pembagian tugas antaranggota kelompok dalam mengelola booth? | 0.05 |
| 3 | kreativitas_booth | Kreativitas dan daya tarik booth | Seberapa menarik, kreatif, dan representatif tampilan booth kelompok dalam menarik perhatian pengunjung? | 0.15 |
| 4 | inovasi_produk | Inovasi dan keunikan produk | Seberapa inovatif dan unik produk yang ditawarkan dibandingkan dengan produk sejenis? | 0.15 |
| 5 | kualitas_produk | Kualitas dan kesiapan produk | Seberapa baik kualitas dan kesiapan produk yang ditawarkan kepada konsumen? | 0.07 |
| 6 | pemasaran | Strategi pemasaran dan promosi | Seberapa kreatif dan efektif strategi pemasaran yang diterapkan kelompok dalam menarik minat konsumen? | 0.10 |
| 7 | komunikasi | Kemampuan komunikasi dan pelayanan konsumen | Seberapa baik kemampuan anggota kelompok dalam menjelaskan, menawarkan, dan melayani konsumen? | 0.08 |
| 8 | penjualan | Kinerja dan pencapaian penjualan | Seberapa baik pencapaian penjualan kelompok dibandingkan dengan target penjualan yang telah ditetapkan? | 0.15 |
| 9 | kebersihan | Kebersihan dan kerapian booth | Seberapa baik kelompok menjaga kebersihan, kerapian, dan kenyamanan area booth selama kegiatan berlangsung? | 0.10 |
| 10 | keberlanjutan | Kelayakan untuk dilanjutkan | Seberapa potensial produk dan konsep bisnis kelompok untuk dikembangkan menjadi usaha yang berkelanjutan setelah pelaksanaan Market Day? | 0.05 |

Total bobot = 1.00. Label Likert: 1 Sangat Kurang, 2 Kurang, 3 Cukup, 4 Baik, 5 Sangat Baik.

Rubrik hanya didefinisikan di backend (`apps-script/Code.gs`) dan dikirim ke frontend saat login, supaya satu sumber kebenaran.

## API (Apps Script web app, URL `/exec` yang sama dengan vote)

Semua request: `POST`, header `Content-Type: text/plain;charset=utf-8`, body JSON. Body **tanpa** `action` = vote pengunjung lama (tidak berubah).

### `dosenLogin`

Request: `{ "action": "dosenLogin", "pin": "1234" }`

Response sukses:

```json
{
  "success": true,
  "dosen": { "id": "D01", "nama": "Dosen 1" },
  "rubric": [ { "id": "kehadiran", "aspek": "...", "pertanyaan": "...", "bobot": 0.1 } ],
  "likert": [ { "nilai": 1, "label": "Sangat Kurang" } ],
  "penilaian": {
    "T05": { "scores": [4,5,3,4,4,5,3,4,5,4], "skor": 4.02, "catatan": "", "updatedAt": "2026-12-03T09:12:00.000Z" }
  },
  "totalTenant": 52
}
```

Response gagal: `{ "success": false, "message": "PIN salah." }`. Kalau terlalu banyak PIN salah: `{ "success": false, "message": "Terlalu banyak percobaan PIN salah. Coba lagi beberapa menit lagi." }`.

### `dosenSubmit`

Request:

```json
{ "action": "dosenSubmit", "pin": "1234", "tenantId": "T05", "scores": [4,5,3,4,4,5,3,4,5,4], "catatan": "opsional, maks 500 karakter" }
```

- `scores`: tepat 10 bilangan bulat 1–5, urutan sesuai rubrik.
- Upsert: kalau dosen itu sudah pernah menilai tenant tersebut, baris lamanya **ditimpa** (bukan baris baru).

Response sukses:

```json
{ "success": true, "message": "Penilaian Sleepy Ruben tersimpan.", "tenantId": "T05", "skor": 4.02, "updated": false, "updatedAt": "..." }
```

`updated: true` kalau menimpa penilaian lama.

## Google Sheet

- `Dosen` — kolom `dosen_id | nama | nip | prodi | pin`. Dibuat otomatis dari `DOSEN_SEED` di `Seed.gs` (tanpa seed: 5 placeholder "Dosen 1".."Dosen 5"), `dosen_id` D01.., PIN acak 4 digit unik (maksimal 4 digit; karakter setelahnya diabaikan). Ganti nama/PIN langsung di sheet; tidak perlu redeploy.
- `Penilaian` — data mentah, satu baris per (dosen, tenant): `updated_at | dosen_id | nama_dosen | tenant_id | nama_tenant | s1..s10 | skor_berbobot | catatan`.
- `Rekap Dosen` — satu baris per tenant: skor berbobot tiap dosen (kosong kalau belum), jumlah dosen yang sudah menilai, rata-rata, peringkat.
- `Progress Dosen` — ringkasan per dosen (sudah / belum / persen / daftar tenant yang belum dinilai) + matriks tenant × dosen (✓ hijau / kosong merah).
- `Grafik Dosen` — Top 10 tenant menurut dosen + progres tiap dosen. `Grafik Favorit` — Top 10 vote pengunjung. Keduanya update otomatis; menu **TMD → Bangun ulang grafik** kalau chart terhapus.
- Menu Sheet **TMD → Bangun ulang rekap dosen** setelah menambah/menghapus baris dosen.
- Locale Sheet = Indonesia: rumus di `Code.gs` wajib pakai `;`, bukan `,` atau `{}`.

## Halaman web `/dosen`

- Mobile-first (dosen menilai sambil keliling booth pakai HP). Gaya visual mengikuti `VotePage.vue` (teal/mustard/cream/merah).
- Layar PIN → setelah login, simpan PIN di `localStorage` (`dosenPin`) supaya refresh tidak logout; ada tombol keluar.
- Header: nama dosen + progress "x / 52 tenant dinilai" + progress bar.
- Daftar tenant (dari `dataset-tenant.csv`) dengan badge Sudah/Belum + skor, filter Semua/Belum/Sudah, pencarian nama/ID/booth.
- `/dosen?tenant=T05` langsung membuka form tenant itu.
- **Scan QR booth** (QR yang sama dengan pengunjung, `/vote?tenant=T05`):
  - HP belum login dosen → halaman vote biasa + kartu teal "Khusus dosen penilai KWU · Nilai booth <nama>" tepat di bawah kartu tenant, ke `/dosen?tenant=T05` (layar PIN menampilkan booth yang akan dinilai, setelah login form tenant itu langsung terbuka).
  - HP sudah login dosen (`dosenPin` di localStorage) → router `beforeEnter` pada `/vote` langsung mengalihkan ke `/dosen?tenant=T05`. Tombol Keluar menghapus PIN, jadi QR kembali ke halaman vote.
- Form: 10 aspek, masing-masing pertanyaan + bobot + 5 tombol Likert. Semua wajib. Catatan opsional. Skor berbobot dihitung live. Tenant yang sudah dinilai → form terisi, tombol "Perbarui Penilaian".
- Setelah simpan sukses: update status lokal, tawarkan lanjut ke tenant berikutnya yang belum dinilai.
