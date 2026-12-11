<p align="center">
  <img src="public/logo.png" alt="NB Projects" width="140" />
</p>

<h1 align="center">NB Projects ERP</h1>
<p align="center"><em>Sistem ERP untuk usaha di Indonesia — penjualan, pembelian, persediaan, akuntansi, SDM, dan armada</em></p>

---

## Fitur Utama
- **Penjualan**: penawaran, pesanan, pengiriman (surat jalan), faktur, penerimaan pembayaran, retur, dan **Kasir (POS)**.
- **Pembelian**: pesanan pembelian, penerimaan barang, faktur pembelian, pembayaran ke pemasok.
- **Persediaan**: barang & jasa, pemindahan antar lokasi, penyesuaian/stok opname, penilaian persediaan (rata-rata/FIFO).
- **Kas & Bank / Buku Besar**: rekening bank Indonesia, akun perkiraan (CoA), jurnal umum, jurnal otomatis.
- **Laporan**: laba rugi, neraca, neraca saldo, umur piutang/utang, register transaksi, rekap **PPN** dan **PPh**.
- **Karyawan**: data karyawan, absensi, cuti, kasbon, penggajian (BPJS & estimasi PPh 21).
- **Armada**: kendaraan, pengemudi, perjalanan, BBM, perawatan, pelacakan GPS, aplikasi mobile (PWA) untuk pengemudi/sales keliling.
- **Satu gudang bawaan** otomatis (pengaturan lokasi disembunyikan agar sederhana).

## Lokalisasi Indonesia
- Bahasa Indonesia; mata uang **Rupiah (Rp)**; zona waktu **WIB**; tanggal `dd/MM/yyyy`; angka `1.250.000`.
- **PPN** efektif 11% (12% × DPP nilai lain 11/12), dapat diatur; **PPh** 21/22/23; **NPWP**, **NIK**, status **PKP**.
- Daftar **bank Indonesia** untuk rekening; **Akun Perkiraan** standar Indonesia; jenis cuti sesuai praktik umum.

## Teknologi
Next.js 16 • React • TypeScript • Tailwind CSS • Supabase (PostgreSQL, Auth) • TanStack Query • PWA (next-pwa)

## Mulai Cepat
Lihat **[docs/PANDUAN-INSTALASI.md](docs/PANDUAN-INSTALASI.md)** untuk langkah lengkap (Supabase, SQL berurutan, akun admin, deploy).

```bash
npm install
cp .env.example .env.local   # lalu isi kunci Supabase
npm run dev
```

## Struktur Folder
```
app/            Halaman (dashboard, mobile, login, setup)
components/     Komponen UI (shell/ = tampilan ala Accurate: rel ikon, tab kerja)
lib/            Query, util (format Rupiah, PPN), konstanta (bank Indonesia), navigasi menu
supabase/       migrations/ (struktur DB), seed/ (data awal Indonesia), patches/, bootstrap-admin.sql

> **Database baru:** jalankan `migrations/nb-projects.sql`, `seed/seed-indonesia.sql`, lalu patch `005` → `006` → `007` → `008` → `009` → `010` → `011`. Aktivasi akun admin lewat halaman `/onboarding`. Lihat `docs/PANDUAN-INSTALASI.md` dan `docs/PANDUAN-PENJUALAN-DAN-DATABASE.md`.
docs/           Dokumentasi tambahan
```

## Catatan Penting
Perhitungan pajak (PPN, PPh 21) dan BPJS di aplikasi ini bersifat **bantuan/estimasi**. Aturan dapat berubah — verifikasi dengan akuntan atau konsultan pajak sebelum pelaporan resmi.

## Lisensi
MIT — lihat berkas [LICENSE](LICENSE).

---
<p align="center"><strong>© 2026 NB Projects</strong></p>
