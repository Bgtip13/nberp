# Panduan Instalasi (per pelanggan)

Satu pelanggan = **satu project Supabase** + **satu deployment**. Aplikasi ini dirancang
untuk satu perusahaan per database (tidak ada pemisahan tenant), jadi jangan memasukkan dua
perusahaan ke database yang sama.

Urutan di bawah **tidak boleh dibalik**.

## 1. Siapkan Supabase
1. Buat project di [supabase.com](https://supabase.com).
2. Ambil kunci di **Project Settings → API**: Project URL, anon/publishable key, service_role/secret key.
3. Buat `.env.local` (lihat `.env.example`):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...   # rahasia, jangan di-commit
   ```

## 2. Isi database (Supabase → SQL Editor, jalankan berurutan)

| # | File | Fungsi |
|---|---|---|
| 1 | `supabase/migrations/nb-projects.sql` | Struktur tabel & fungsi |
| 2 | `supabase/seed/seed-indonesia.sql` | Data awal: akun perkiraan (CoA), tahun buku, tarif pajak, satuan, kategori, departemen, jenis cuti, rekening default |
| 3 | `supabase/patches/005-izin-dan-rls.sql` | **Wajib.** Hak akses (GRANT) + keamanan baris (RLS). Tanpa ini muncul "permission denied for table …" |
| 4 | `supabase/patches/006-alur-penjualan.sql` | **Wajib.** Alur Penawaran → Pesanan → Pengiriman → Instalasi → Faktur, peran Pengirim & Mekanik |
| 5 | `supabase/patches/007-penyempurnaan-alur.sql` | **Wajib.** Pembatalan DO, ganti pengirim, perbaikan gudang pesanan |
| 6 | `supabase/patches/008-onboarding-sederhana.sql` | **Wajib.** Aktivasi 1 halaman, gudang otomatis, branding (nama & logo), bucket logo, penutupan celah pendaftaran |
| 7 | `supabase/patches/009-peran-lengkap.sql` | **Wajib.** 11 peran siap pakai (Manajer, Akuntan, Kasir, dst.) + izin bawaannya |
| 8 | `supabase/patches/012-tugas-mobile.sql` | **Wajib.** Tugas surat jalan sampai ke aplikasi mobile: izin Driver, mekanik wajib, perbaikan data tugas lama |
| 9 | `supabase/patches/013-ekspedisi-luar.sql` | **Wajib.** Ekspedisi luar dan pengisian bukti kirim/instalasi manual oleh admin |

Patch `001`–`004` hanya untuk database **lama** (dibuat sebelum lokalisasi Indonesia). Database baru tidak memerlukannya.

> `supabase/bootstrap-admin.sql` kini hanya **cadangan** bila halaman aktivasi tidak bisa dipakai.

## 3. Kunci pendaftaran publik (penting)
Supabase → **Authentication → Sign In / Providers** → matikan **"Allow new users to sign up"**.
Akun pegawai dibuat oleh admin lewat menu Pengaturan → Pengguna, bukan mendaftar sendiri.

## 4. Jalankan / deploy
```bash
npm install
npm run dev          # lokal
```
Untuk Vercel: tambahkan tiga variabel environment di atas, lalu deploy.

## 5. Aktivasi (sekali saja)
Buka alamat aplikasi. Karena belum ada admin, Anda otomatis dibawa ke **`/onboarding`**:
isi **nama perusahaan**, (opsional) **logo**, dan **akun administrator** (nama, email, kata sandi).
Setelah berhasil, halaman ini terkunci dan mengarahkan ke `/login`.

> Lakukan aktivasi segera setelah deploy, sebelum URL dibagikan ke siapa pun — siapa yang membuka `/onboarding` lebih dulu menjadi admin.

## 6. Lanjutkan di aplikasi
Login → **Pengaturan → Profil Perusahaan** (`/setup`): logo, NPWP, alamat, rekening bank, saldo awal, pajak.
Lanjutan pengisian data ada di [PANDUAN-PENJUALAN-DAN-DATABASE.md](PANDUAN-PENJUALAN-DAN-DATABASE.md).

---

## Catatan Pajak & Penggajian (wajib dibaca)
- **PPN**: default 11% efektif (tarif 12% × DPP nilai lain 11/12); barang mewah 12% penuh. Diatur di `company_settings.gst_rate` dan `lib/constants/tax.ts`.
- **PPh 21**: estimasi bulanan dengan tarif progresif Pasal 17, PTKP, biaya jabatan, JHT/JP. Bukan metode TER dan belum ada rekonsiliasi Desember — verifikasi dengan konsultan pajak.
- **BPJS**: Kesehatan 1% (batas upah Rp12 juta), JHT 2%, JP 1% (batas Rp10.547.400). Batas upah berubah berkala; perbarui di `company_settings`.
- **Faktur pajak resmi** dibuat lewat Coretax DJP; aplikasi hanya menyiapkan rekap.
- Aplikasi ini bukan pengganti akuntan atau konsultan pajak.
