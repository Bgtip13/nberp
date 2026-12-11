# Panduan Menjual Aplikasi & Mengisi Database

## 1. Model penjualan
- **Satu pelanggan = satu project Supabase + satu deployment** (misalnya satu project Vercel dengan domain sendiri).
  Kode tidak memiliki `tenant_id`, sehingga dua perusahaan tidak boleh berbagi database.
- Siapa yang memegang akun Supabase/Vercel? Dua pilihan umum:
  1. **Milik pelanggan** — Anda dibuatkan akses sementara, lalu diserahkan. Cocok untuk jual putus.
  2. **Milik Anda** — Anda yang menanggung biaya hosting dan menagih langganan/hosting. Cocok untuk layanan bulanan.
- Lisensi repositori ini **MIT**: siapa pun yang memegang kodenya boleh menyalin dan memakainya. Nilai jual Anda
  ada pada layanan: instalasi, hosting, data awal, pelatihan, dan dukungan. Bila ingin kode tertutup,
  ganti `LICENSE` sebelum dibagikan.

## 2. Alur serah-terima per pelanggan (± 30 menit)

| Langkah | Apa yang dilakukan | Di mana |
|---|---|---|
| 1 | Buat project Supabase baru, catat URL + 2 kunci | supabase.com |
| 2 | Jalankan SQL berurutan: `nb-projects.sql` → `seed-indonesia.sql` → patch `005` → `006` → `007` → `008` → `009` → `010` → `011` | Supabase → SQL Editor |
| 3 | Matikan **Allow new users to sign up** | Supabase → Authentication → Sign In / Providers |
| 4 | Deploy ke Vercel dengan 3 variabel environment | Vercel |
| 5 | Buka URL → halaman **/onboarding**: isi nama perusahaan, logo, akun admin | Aplikasi |
| 6 | Login → **Pengaturan → Profil Perusahaan**: data usaha, bank, saldo awal, pajak | Aplikasi |
| 7 | Isi data master dan buat akun pegawai (bagian 4) | Aplikasi |
| 8 | Serahkan: URL, email admin, dan ganti kata sandi admin bersama pelanggan | — |

**Cara kerja pendaftaran sekarang (disederhanakan):**
- Tombol "Daftar" di halaman login **dihapus**. Tidak ada pendaftaran mandiri.
- Admin pertama dibuat **sekali** lewat `/onboarding`. Halaman itu mengunci diri begitu ada Super Admin.
- Pegawai berikutnya dibuat admin di **Pengaturan → Pengguna** (email, kata sandi, peran).
- Peran siap pakai ada 14 (lihat bagian 3b). Peran tambahan dapat dibuat di **Pengaturan → Peran**.

## 3. Apa yang sudah terisi otomatis vs yang harus diisi

**Otomatis (dari SQL seed/patch/aktivasi):**
- Akun perkiraan (CoA) standar Indonesia, tahun buku berjalan, tarif PPN/PPh
- Satuan (Pcs, Kg, Liter, …), kategori barang, departemen, jenis cuti
- Rekening bank default, peran Super Admin/Pengirim/Mekanik
- **Satu gudang bawaan ("Gudang Utama")**, otomatis dipakai semua pengguna — tidak perlu mengatur lokasi
- Daftar izin (permissions) — diisi otomatis saat aktivasi

**Diisi manual oleh pelanggan/Anda:**
profil usaha, rekening bank asli, saldo awal, produk, pelanggan, pemasok, karyawan, akun pengguna, stok awal.

## 3b. Peran (role) akun

Izin bawaan diberikan **sekali** saat aktivasi. Sesudah itu admin bebas menambah/mencabut izin di
**Pengaturan → Peran**; perubahan itu tidak ditimpa lagi.

| Peran | Untuk siapa | Bisa | Tidak bisa |
|---|---|---|---|
| **Super Admin** | Pemilik/IT | Semuanya, termasuk kelola pengguna & peran | — |
| **Manajer** | Pimpinan operasional | Lihat semua modul & laporan, buat transaksi, **menyetujui** (PO, faktur, cuti, kasbon, penyesuaian stok) | Menghapus data, void kasir tidak, SDM-gaji, pengaturan |
| **Akuntan** | Keuangan | Jurnal, faktur pelanggan, tagihan & pembayaran pemasok, kas/bank, semua laporan keuangan & pajak, lihat gaji | Membuat penjualan/pembelian, SDM, pengaturan |
| **Admin Penjualan** | Staf kantor | Pelanggan, penawaran, pesanan, pengiriman, faktur, retur | Menyetujui, menghapus, akuntansi |
| **Sales Lapangan** | Sales keliling (HP) | Pelanggan, penawaran, pesanan, kasir keliling | Faktur, retur, laporan |
| **Kasir** | Toko | POS, tutup kasir, riwayat, pelanggan baru | Void transaksi (khusus Manajer), laporan |
| **Staf Gudang** | Gudang | Produk, stok, penyesuaian/opname, penerimaan barang (GRN), surat jalan | Menyetujui penyesuaian, pembelian/penjualan lain |
| **Staf Pembelian** | Purchasing | Pemasok, pesanan pembelian, GRN, lihat tagihan | Menyetujui PO, pembayaran |
| **Staf SDM** | HRD | Karyawan, absensi, cuti, kasbon, penggajian | Menghapus karyawan, modul lain |
| **Koordinator Armada** | Logistik | Kendaraan, pengemudi, perjalanan, perawatan, penugasan pengiriman | Keuangan, penjualan |
| **Driver** | Pengemudi/sales mobile | Aplikasi mobile: kasir keliling, perjalanan, BBM | Dashboard kantor |
| **Pengirim** | Kurir | Tugas pengiriman + unggah bukti (POD) | — |
| **Mekanik** | Teknisi | Tugas instalasi + unggah bukti | — |
| **Pengamat** | Auditor/pemilik pasif | Lihat semua data & laporan kecuali SDM dan pengaturan | Mengubah apa pun |

Catatan penting:
- **Tidak ada peran bawaan yang bisa mengelola pengguna/peran.** Izin "settings" tulis memungkinkan pemegangnya
  mengangkat dirinya jadi Super Admin, jadi hanya Super Admin yang membuat akun dan memilih peran.
- Login peran **Driver** dan **Sales Lapangan** otomatis diarahkan ke aplikasi mobile `/mobile`.
- Keamanan di database berbasis **modul**: siapa pun yang punya izin tulis (buat/ubah/setujui) di sebuah modul bisa menulis
  tabel modul itu. Menu/tombol dibatasi lebih rinci di tampilan, tetapi batas keras di database adalah per modul.
- Satu orang dapat memegang lebih dari satu peran (izin digabung).

## 4. Urutan pengisian data (disarankan)
1. **Profil Perusahaan** (`/setup`): logo, nama, NPWP/PKP, alamat, tahun buku, rekening bank, saldo awal kas/bank/persediaan, tarif pajak.
2. **Master data**: Kategori Barang & Satuan (sudah ada, tambah bila perlu) → **Produk** → **Pelanggan** → **Pemasok**.
3. **Karyawan** (menu SDM) → bila perlu buatkan login dari data karyawan.
4. **Pengguna & peran**: Pengaturan → Pengguna → tambah pegawai dan pilih perannya.
5. **Stok awal**: lewat **Pesanan Pembelian → Penerimaan Barang (GRN)** sehingga stok, harga pokok, dan jurnal tercatat.
6. **Uji alur**: buat Penawaran → Pesanan → Pengiriman → Faktur satu transaksi contoh, lalu cek Laporan (Neraca Saldo, Laba Rugi).

> Catatan stok awal: halaman *Penyesuaian Persediaan* hanya menampilkan produk yang **sudah punya baris stok**, sehingga
> tidak bisa dipakai untuk produk yang benar-benar baru. Komponen "Inisialisasi Stok" ada di kode
> (`components/inventory/stock-initialize-dialog.tsx`) tetapi belum dipasang di halaman mana pun.

## 5. Nama & logo perusahaan
- Diambil dari tabel `company_settings` (kolom `company_name` dan `logo_url`).
- Diisi saat aktivasi, dan dapat diganti kapan saja di **Pengaturan → Profil Perusahaan → Langkah 1** (unggah/hapus logo).
- Tampil di: header, sidebar, halaman login, judul tab browser, dan kop PDF (nama/alamat/telepon).
- Bila logo belum diunggah, tampil huruf pertama nama perusahaan sebagai pengganti.
- Format logo: PNG/JPG/WEBP, maksimal 1 MB. Disimpan di bucket publik `company-assets`.

**Yang masih bawaan "NB Projects" dan perlu diganti manual bila ingin white-label penuh:**
- Ikon aplikasi mobile/PWA dan favicon: berkas di `public/icons/` dan `public/favicon.ico`
- `public/manifest.json` (nama aplikasi pengemudi)
- Teks hak cipta di bawah sidebar (`lib/constants/brand.ts`)
- Logo pada cetak PDF belum ada; yang tampil di kop PDF hanya nama, alamat, telepon, email, NPWP

## 6. Lokasi / gudang (disederhanakan)
- Menu **Lokasi / Gudang** dan **Pemindahan Barang**, pemilih lokasi di header, serta pengaturan lokasi per pengguna **disembunyikan/dihapus**.
- Form yang butuh lokasi (pesanan pembelian, penerimaan barang, penyesuaian stok, kasir) otomatis memakai Gudang Utama.
- Di database kolom `location_id` tetap ada dan terisi gudang bawaan itu; ini disengaja agar stok, kasir, dan jurnal tidak perlu ditulis ulang.
- Tabel lokasi di database tetap ada, tetapi halaman pengelolaannya sudah dihapus. Bila suatu hari pelanggan butuh banyak gudang, halaman itu perlu dibuat ulang (tersedia di versi asli repositori).

## 6b. Aplikasi lapangan (mobile)
- Alamat: **`https://domain-anda/mobile`** (bagian dari aplikasi yang sama, bukan aplikasi terpisah). Pengemudi/sales membuka alamat itu di
  browser HP lalu pilih **"Tambahkan ke Layar Utama"** (PWA); ada juga petunjuk pasang otomatis.
- Menu: Beranda (mulai perjalanan + pelacakan GPS), Penjualan Baru (kasir keliling), Lihat Stok, Catat BBM, Profil. Bisa offline.
- Akun peran **Driver** dan **Sales Lapangan** otomatis dibuka di `/mobile` saat login.
- PWA hanya aktif pada versi produksi (`npm run build` + `npm start` / deploy); mode `npm run dev` menonaktifkannya.
- Stok & penjualan lapangan memakai "Gudang Utama". Bila pelanggan ingin **stok per mobil**, tambahkan lokasi bertipe Kendaraan dengan
  nomor polisi lewat SQL (`insert into locations (type_id, code, name, vehicle_number) ...`); halaman "Pilih Kendaraan" akan muncul otomatis.

## 7. Keamanan — wajib dicek tiap pelanggan
- Matikan pendaftaran publik di Supabase (langkah 3). Patch 008 juga menutup celah: akun tanpa profil tidak lagi bisa membaca data.
- Jangan pernah membagikan `SUPABASE_SERVICE_ROLE_KEY`; hanya di environment server (Vercel).
- Endpoint `app/api/system-cleanup` menghapus data uji dengan akses penuh. Hapus berkas itu dari deployment produksi bila tidak dipakai.
- Aktifkan backup di Supabase (paket berbayar) untuk pelanggan produksi.
