# Perbaikan Izin Database, Dropdown, dan Alur Penjualan

## 1. Akar masalah "permission denied for table"
Ditemukan dan direproduksi di PostgreSQL 16 (pesan persis sama sebelum patch):

1. `migrations/nb-projects.sql` hasil `pg_dump` **tanpa satu pun GRANT**. Bila skema `public` dibuat ulang/dipulihkan, hak default role `anon/authenticated/service_role` hilang, sehingga semua INSERT ditolak di tingkat GRANT (bukan RLS). API server (service role) ikut terkena.
2. ~50 tabel ber-RLS tetapi banyak tanpa policy tulis (mis. `units_of_measure` hanya SELECT) atau policy `USING (true)` yang tidak memeriksa peran.
3. Gudang pada pesanan/faktur punya FK ke `inventory_locations`, sedangkan UI & stok memakai `locations` -> pesanan dengan gudang selalu gagal FK, dan stok tidak pernah berkurang saat DO.
4. Dropdown kosong karena query master data (kategori, satuan, pelanggan) gagal permission, sehingga daftar terbuka tanpa pilihan.

## 2. Urutan menjalankan SQL (Supabase SQL Editor)
1. `supabase/migrations/nb-projects.sql` (hanya untuk database baru)
2. `supabase/seed/seed-indonesia.sql`
3. `supabase/patches/005-izin-dan-rls.sql`  <- GRANT + RLS konsisten (RLS tetap AKTIF)
4. `supabase/patches/006-alur-penjualan.sql` <- alur Penawaran -> Faktur
5. `supabase/patches/007-penyempurnaan-alur.sql` <- pembatalan DO, ganti petugas, migrasi data lama, perbaikan gudang
6. Login sebagai Super Admin, buka **Hak Akses (Peran)** dan tekan sinkronisasi izin; buat pengguna dengan peran **Pengirim** dan **Mekanik**.

Kedua patch idempoten (aman diulang). Tabel baru cukup didaftarkan di `table_write_scope` lalu jalankan `SELECT public.apply_standard_rls();`.

## 3. Model keamanan
- SELECT: pengguna login & aktif.
- INSERT/UPDATE/DELETE: Super Admin atau pemegang izin non-baca pada modul terkait (`has_module_write`). Tabel keamanan (roles, permissions, user_roles, ...) hanya Super Admin / izin settings.
- Pengirim/Mekanik tidak punya hak tulis ke tabel penjualan; mereka hanya bisa memanggil RPC `add_task_photo`, `post_delivery_proof`, `post_installation_result` yang memeriksa kepemilikan tugas.
- Fungsi posting jurnal/stok dijadikan `SECURITY DEFINER` dengan `search_path` terkunci agar kasir/penjualan tidak gagal menulis ke jurnal.

## 4. Alur penjualan (ditegakkan di database)
Penawaran (`QT-xxxx` otomatis) -> `convert_quotation_to_order` -> Pesanan (`SO-xxxx`, juga bisa dibuat langsung) -> DO draf (`DN-xxxx`) -> `confirm_delivery_note` (stok keluar, tugas pengirim) -> `post_delivery_proof` (wajib 1-3 foto, tugas pindah ke mekanik) -> `post_installation_result` (wajib 1-3 foto, DO & pesanan selesai) -> Faktur (trigger menolak bila DO belum `completed`, tanpa DO/pesanan, atau DO sudah difakturkan).

Foto disimpan di bucket privat `delivery-proofs` (maks 5 MB, JPG/PNG/WebP); batas 3 foto ditegakkan trigger.

## 5. Pengujian
`supabase/tests/e2e-alur-penjualan.sql` menguji ujung ke ujung (user tanpa peran ditolak, driver tak bisa menulis pesanan, konversi ganda ditolak, POD tanpa foto ditolak, foto ke-4 ditolak, mekanik tak bisa posting tugas pengirim, faktur sebelum selesai/ganda/tanpa DO ditolak, faktur sah diterima). Jalankan pada database uji yang memiliki skema `auth` Supabase.

## 6. Patch 007 (penyempurnaan)
- **Gudang**: DO memakai `COALESCE(warehouse_id, location_id)` seperti fungsi jurnal, sehingga pesanan lama yang hanya berisi `location_id` tetap bisa dikirim.
- **Batalkan DO** (`cancel_delivery_note`): hanya draf atau terkonfirmasi (POD belum diposting). Stok dikembalikan, jurnal HPP dibalik (`JE-DNX-...`), tugas dibatalkan, pesanan kembali `confirmed`. Setelah POD diposting gunakan Retur Penjualan.
- **Ganti petugas** (`reassign_delivery_task`, `set_delivery_mechanic`) selama tugas belum diposting.
- **Migrasi data lama** (khusus Super Admin), jalankan dry-run dahulu:
  ```sql
  SELECT public.migrate_legacy_deliveries(false);  -- hanya melaporkan jumlah
  SELECT public.migrate_legacy_deliveries(true);   -- menerapkan
  ```
  DO lama `shipped/delivered` ditandai `completed` + `is_legacy`; faktur lama ditautkan ke DO bila pesanannya punya tepat satu DO. Faktur yang tidak bisa ditautkan otomatis dilaporkan untuk ditinjau manual.
- **Izin dasar peran**: `grant_workflow_role_permissions()` dipanggil otomatis oleh tombol sinkronisasi izin, sehingga peran Pengirim/Mekanik selalu menerima izin `delivery.*` dan `dashboard.overview.view` berapa pun urutan sinkronisasinya.
- Halaman **Edit Pesanan** kini menyimpan status `confirmed` (bukan `pending`) dan mewajibkan gudang saat konfirmasi.
- Halaman **System Health** (uji B2B) diperbarui memakai alur resmi DO -> POD -> instalasi -> faktur, termasuk uji penolakan POD tanpa foto dan faktur sebelum instalasi.

## 7. UI/UX bergaya Accurate (tahap 1)
- `components/erp/combobox.tsx`: kotak pilih dengan pencarian & keyboard (tanpa portal), dipakai untuk pelanggan, gudang, dan barang.
- `components/erp/sales-doc-form.tsx`: satu form dokumen untuk **Penawaran** dan **Pesanan** (baru & ubah): judul dokumen + nomor otomatis, header dua kolom, grid barang ala spreadsheet dengan baris tambah, panel total, tab Keterangan/Syarat, bilah aksi bawah (Batal, Simpan & Baru, Simpan Draf, Simpan & Ajukan/Konfirmasi, Ctrl+S).
- Pajak per baris pesanan kini tersimpan (`sales_order_items.tax_percentage`, patch 007).
