# Changelog

All notable changes to the NB Projects ERP will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Ditambahkan — ekspedisi luar & pengisian manual
- DO dapat memakai ekspedisi luar (nama ekspedisi, no. resi) tanpa akun pengirim; instalasi dapat ditiadakan.
- Admin dapat mengisi bukti kirim dan hasil instalasi di halaman DO (foto opsional) sampai siap difakturkan.
- Patch `013`.

### Diperbaiki — alur surat jalan (DO) ke aplikasi mobile
- Login dan halaman utama kini mengarahkan **Pengirim, Mekanik, Driver, dan Sales Lapangan** ke aplikasi mobile (sebelumnya hanya peran bernama "driver" dan Sales; Pengirim & Mekanik jatuh ke dashboard kantor).
- Aplikasi mobile punya menu **Tugas** (`/mobile/tasks`): daftar tugas pengiriman (POD) dan instalasi milik pengguna, detail tugas, unggah foto bukti, dan posting. Beranda menampilkan jumlah tugas yang menunggu.
- Menu bawah mobile mengikuti izin peran; Pengirim/Mekanik tidak lagi dipaksa memilih kendaraan.
- Daftar tugas selalu diambil ulang (saat dibuka, saat fokus, tiap 30 detik) sehingga tugas baru dari kantor langsung muncul.
- Peran **Driver** (`FLEET_DRIVER`) kini dapat dipilih sebagai pengirim dan mendapat izin `delivery.tasks.view/post`.
- Patch `012`: mekanik wajib saat konfirmasi DO, peran petugas diperiksa, POD ditolak bila DO tanpa mekanik, dan data lama diperbaiki (tugas tanpa petugas / hilang).
- Kuantitas pada DO yang dibatalkan tidak lagi dihitung sebagai "sudah terkirim" saat membuat DO baru.
- Header `Permissions-Policy` tidak lagi memblokir kamera dan lokasi untuk aplikasi sendiri (sebelumnya `geolocation=()` mematikan pelacakan perjalanan).

### Diubah
- Aktivasi pelanggan disederhanakan: halaman `/onboarding` (nama perusahaan, logo, akun admin) menggantikan `bootstrap-admin.sql`.
- Tombol "Daftar" di halaman login dihapus; patch `008` menutup celah baca data oleh akun tanpa profil.
- Nama & logo perusahaan (dari `company_settings`) tampil di header, sidebar, login, dan judul tab; logo dapat diunggah di Profil Perusahaan.
- Lokasi disembunyikan: satu gudang bawaan otomatis; menu Lokasi/Gudang dan Pemindahan Barang dihapus dari navigasi.
- Panduan instalasi dilengkapi patch 005–009.
- Patch `009`: 11 peran siap pakai (Manajer, Akuntan, Admin Penjualan, Sales Lapangan, Kasir, Staf Gudang, Staf Pembelian, Staf SDM, Koordinator Armada, Driver, Pengamat) beserta izin bawaan.
- Perbaikan izin: `accounting.customer_invoices.*` dan `accounting.reports.view` kini terdaftar (sebelumnya halaman Faktur Pelanggan & laporan PPN/PPh hanya bisa dibuka Super Admin); izin `fleet.*.manage` ditambahkan agar data armada bisa ditulis selain oleh Super Admin.

## [Unreleased]

### Lokalisasi Indonesia
- Seluruh antarmuka diterjemahkan ke Bahasa Indonesia (±1.900 teks) dengan istilah akuntansi gaya Accurate.
- Mata uang Rupiah, format angka/tanggal Indonesia (WIB), PPN efektif 11% (DPP nilai lain), PPh, NPWP/NIK/PKP, daftar bank Indonesia.
- Penggajian: BPJS porsi karyawan dan estimasi PPh 21 (tarif progresif, PTKP).
- Data awal Indonesia (`supabase/seed/seed-indonesia.sql`) dan patch 001-003 untuk database existing.
- Perbaikan akses lokasi: Super Admin otomatis melihat semua lokasi; halaman Pengaturan → Lokasi/Gudang.
- UI baru ala Accurate: rel ikon, kisi menu berwarna, tab kerja, pencarian menu, dasbor sederhana.

### Changed
- Rebranded the application to **NB Projects** (app name, logo, favicon, PWA icons, manifest, metadata, credits, receipts/PDF headers).
- Added `lib/constants/brand.ts` as the single source of truth for branding.
- Regenerated all PWA icons (72–512 px, plus maskable and Apple touch icon) from the NB Projects logo.
- Renamed `supabase/migrations/business-erp-system.sql` to `nb-projects.sql`.
- Updated README, CONTRIBUTING and `docs/*` to the NB Projects name.

## [2.0.0] - 2026-01-15

### 🎉 Major Release - Production Ready

This release marks the system as production-ready with complete accounting integration, mobile PWA support, and comprehensive B2B sales pipeline.

### Added

#### Accounting Integration
- **Automated GL Posting** for all transactions (sales, purchases, payments, receipts)
- **Real-time Account Balances** with trigger-based updates
- **Trial Balance as of Date** - Historical balance reporting
- **Improved Aging Reports** - Customer and vendor aging with better accuracy
- **Tax Reports** - Sales Tax and WHT returns for tax compliance

#### Sales & Invoicing
- **Unified Invoice System** - POS sales automatically sync to customer invoices
- **Standardized Invoice Prefixes** - SI for sales invoices, PI for purchase invoices
- **Location-based Invoicing** - Track invoice originating location
- **Complete B2B Sales Pipeline** - Quote → Order → Delivery → Invoice → Payment
- **COGS Posting on Delivery** - Accurate cost tracking when goods are delivered

#### Mobile & Offline
- **PWA Support** - Install as mobile app on iOS/Android
- **Offline Queue** - Transaction queuing when offline
- **Background Sync** - Automatic sync when connection restored
- **Mobile-optimized UI** - Touch-friendly interfaces for mobile devices
- **GPS Integration** - Real-time vehicle tracking for fleet management

#### Export & Reporting
- **Universal Excel Export** - All reports exportable to Excel with formatting
- **Professional PDF Generation** - Invoices, POs, payslips with branding
- **Print-optimized Layouts** - All documents print-ready
- **Tax Reports** - Compliant with tax requirements

#### Fleet Management
- **Complete Fleet Module** - Vehicles, drivers, trips, fuel, maintenance
- **Variance Dashboard** - Automated variance detection and alerts
- **GPS Tracking** - Real-time vehicle location tracking
- **Cash Deposit Reconciliation** - Expected vs actual cash tracking
- **Fuel Allowance Management** - Daily fuel budget with variance alerts
- **Accounting Integration** - Fleet expenses automatically post to GL

### Changed
- **Improved Database Schema** - Optimized for performance with 100+ indexes
- **Enhanced Security** - Multi-layer security with RLS, RBAC, and LBAC
- **Better Error Handling** - Comprehensive error messages and validation
- **UI/UX Improvements** - Consistent design across all modules
- **Performance Optimization** - Faster page loads and query execution

### Fixed
- **Stock Transfer GL Posting** - Fixed duplicate GL entries
- **Customer Balance Updates** - Real-time balance updates on payments
- **Invoice Numbering** - Consistent numbering across all invoice types
- **Mobile Sync Issues** - Improved offline sync reliability
- **Report Accuracy** - Fixed calculation errors in various reports

---

## [1.5.0] - 2025-12-20

### Added
- Tax reports (Sales Tax, WHT)
- UI/UX polish across all modules
- Professional document templates
- Email templates (planned)

### Changed
- Improved navigation and user flows
- Enhanced mobile responsiveness
- Better error messages

---

## [1.4.0] - 2025-11-15

### Added
- Complete Fleet Management module
- GPS tracking for vehicles
- Fuel logging and efficiency tracking
- Maintenance scheduling
- Cash deposit reconciliation
- Variance dashboard

### Changed
- Database schema updates for fleet
- New query hooks for fleet operations

---

## [1.3.0] - 2025-10-01

### Added
- UI/UX standardization across modules
- Consistent component library
- Dark mode support
- Responsive design improvements

### Changed
- Migrated to Shadcn/ui components
- Updated Tailwind CSS configuration
- Improved accessibility

---

## [1.2.0] - 2025-08-15

### Added
- Complete Accounting module
- Chart of Accounts
- Journal Entries
- Financial Reports (Trial Balance, P&L, Balance Sheet)
- Human Resources module
- Employee management
- Attendance tracking
- Leave management
- Payroll processing

### Changed
- Database schema for accounting and HR
- New query hooks for accounting and HR

---

## [1.1.0] - 2025-06-01

### Added
- Complete Inventory Management module
- Multi-location stock tracking
- Stock transfers and adjustments
- FIFO cost layers
- Inventory valuation reports
- Point of Sale (POS) module
- Fast checkout interface
- Multiple payment methods
- Daily cash closing

### Changed
- Database schema for inventory
- New query hooks for inventory and POS

---

## [1.0.0] - 2025-04-01

### 🎉 Initial Release

### Added
- **Core Modules**:
  - Dashboard with analytics
  - Product Management
  - Customer Management
  - Vendor Management
  - Sales Quotations and Orders
  - Purchase Orders
  - Basic Reporting

- **Authentication & Security**:
  - Supabase Auth integration
  - Role-based access control (RBAC)
  - Row-level security (RLS)

- **Database**:
  - PostgreSQL schema with 30+ tables
  - Stored procedures for business logic
  - Triggers for automated workflows

- **Frontend**:
  - Next.js 16 with App Router
  - TypeScript for type safety
  - Tailwind CSS for styling
  - React Query for state management

---

## Upcoming Features

See [Future Roadmap](#future-roadmap) for planned features.

### v2.1.0 (Planned - Q1 2026)
- Multi-currency support
- Advanced analytics dashboard
- Email automation
- SMS notifications
- API for third-party integrations

### v2.2.0 (Planned - Q2 2026)
- Native mobile apps (iOS/Android)
- Advanced inventory features (serial numbers, batch tracking)
- Manufacturing module
- CRM integration

### v3.0.0 (Planned - Q3 2026)
- E-commerce integration
- Multi-company support
- Advanced reporting and BI
- Workflow automation engine

---

## Migration Guides

### Migrating from v1.x to v2.0

#### Database Changes
1. Run new migrations in `supabase/migrations/`
2. Update environment variables (no changes required)
3. Verify all stored procedures are updated

#### Code Changes
1. Update dependencies: `npm install`
2. No breaking changes in API
3. New features are opt-in

#### Data Migration
1. No data migration required
2. Existing data is compatible
3. New tables are created automatically

---

## Support

For questions or issues:
- **Documentation**: See [README.md](README.md)
- **Issues**: Open an issue on GitHub
- **Discussions**: Join GitHub Discussions

---

## Contributors

Thank you to all contributors who have helped make this project better!

<!-- Add contributor names here -->

---

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
