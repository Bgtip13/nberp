-- ============================================================================
-- NB Projects ERP - DATA AWAL INDONESIA
-- Jalankan SETELAH migrations/nb-projects.sql (dan patch bila ada).
-- Aman dijalankan berulang (tidak menimpa data yang sudah ada).
--
-- Wizard "Profil Perusahaan" (/setup) hanya MEMPERBARUI data berikut, sehingga
-- file ini wajib dijalankan lebih dulu: company_settings, rekening bank default,
-- akun 1010 (Kas), 1020 (Bank), 1200 (Persediaan), 3010 (Modal Pemilik).
-- ============================================================================

-- 1. Tahun buku berjalan (1 Januari - 31 Desember)
INSERT INTO public.fiscal_years (year_name, start_date, end_date)
VALUES (
  extract(year from current_date)::text,
  make_date(extract(year from current_date)::int, 1, 1),
  make_date(extract(year from current_date)::int, 12, 31)
) ON CONFLICT (year_name) DO NOTHING;

-- 2. Pengaturan perusahaan (satu baris)
INSERT INTO public.company_settings (company_name, base_currency, fiscal_year_start_month, gst_rate, wht_goods_rate, wht_services_rate, current_fiscal_year_id)
SELECT 'NB Projects', 'IDR', 1, 11.0, 1.5, 2.0,
       (SELECT id FROM public.fiscal_years WHERE year_name = extract(year from current_date)::text)
WHERE NOT EXISTS (SELECT 1 FROM public.company_settings);

-- 3. Akun Perkiraan (CoA) standar Indonesia.
--    KODE AKUN dipertahankan karena dipakai fungsi jurnal otomatis & laporan:
--    1010 Kas | 1100 Piutang | 1200 Persediaan | 1415 Uang Muka BBM | 1420 PPN Masukan
--    2010 Utang Usaha | 2100 PPN Keluaran | 2110 Utang PPh | 3010 Modal | 3100 Laba Ditahan
--    4010 Penjualan | 4100 Jasa | 4200 Retur Penjualan | 5010 HPP | 5020 Pembelian | 5100 Retur Pembelian
--    5210 Perawatan Kendaraan | 5220 BBM | 5900 Beban Lain/Selisih Kas | 6610/6620 Beban Keuangan
INSERT INTO public.chart_of_accounts (account_code, account_name, account_type, is_system_account, description) VALUES
-- ASET LANCAR
('1010','Kas','ASSET',true,'Kas di tangan'),
('1020','Bank','ASSET',true,'Rekening bank utama'),
('1030','Kas Kecil','ASSET',false,'Dana kas kecil / petty cash'),
('1100','Piutang Usaha','ASSET',true,'Piutang dari pelanggan'),
('1110','Piutang Karyawan (Kasbon)','ASSET',false,'Kasbon dan pinjaman karyawan'),
('1120','Cadangan Kerugian Piutang','ASSET',false,'Akun pengurang piutang'),
('1200','Persediaan Barang Dagang','ASSET',true,'Persediaan barang dagang'),
('1410','Uang Muka Pembelian','ASSET',false,'Uang muka kepada pemasok'),
('1415','Uang Muka BBM Pengemudi','ASSET',true,'Uang saku BBM yang diberikan ke pengemudi'),
('1420','PPN Masukan','ASSET',true,'PPN atas pembelian yang dapat dikreditkan'),
('1430','Biaya Dibayar di Muka','ASSET',false,'Sewa, asuransi, dan biaya lain dibayar di muka'),
('1440','PPh Dibayar di Muka (Kredit Pajak)','ASSET',false,'PPh Pasal 22, 23, dan 25 yang dapat dikreditkan'),
-- ASET TETAP
('1500','Tanah','ASSET',false,NULL),
('1510','Bangunan','ASSET',false,NULL),
('1520','Kendaraan','ASSET',false,NULL),
('1530','Peralatan Kantor','ASSET',false,NULL),
('1540','Mesin dan Peralatan','ASSET',false,NULL),
('1590','Akumulasi Penyusutan Aset Tetap','ASSET',false,'Akun pengurang aset tetap'),
-- LIABILITAS JANGKA PENDEK
('2010','Utang Usaha','LIABILITY',true,'Utang kepada pemasok'),
('2020','Utang Gaji','LIABILITY',false,NULL),
('2030','Utang BPJS','LIABILITY',false,'BPJS Kesehatan & Ketenagakerjaan yang belum disetor'),
('2040','Utang Lain-lain','LIABILITY',false,NULL),
('2100','PPN Keluaran','LIABILITY',true,'PPN atas penjualan yang harus disetor'),
('2110','Utang PPh Pasal 22/23/4(2)','LIABILITY',true,'PPh yang dipotong dari pemasok dan belum disetor'),
('2120','Utang PPh Pasal 21','LIABILITY',false,'PPh karyawan yang dipotong dan belum disetor'),
('2130','Utang PPh Pasal 25/29','LIABILITY',false,'Angsuran dan kurang bayar PPh badan'),
('2200','Uang Muka Pelanggan','LIABILITY',false,NULL),
('2210','Pendapatan Diterima di Muka','LIABILITY',false,NULL),
('2300','Utang Bank Jangka Pendek','LIABILITY',false,NULL),
-- LIABILITAS JANGKA PANJANG
('2500','Utang Bank Jangka Panjang','LIABILITY',false,NULL),
('2510','Utang Pembiayaan Kendaraan','LIABILITY',false,NULL),
-- EKUITAS
('3010','Modal Pemilik','EQUITY',true,'Modal disetor pemilik'),
('3100','Laba Ditahan','EQUITY',true,'Akumulasi laba tahun-tahun lalu'),
('3200','Prive / Penarikan Pemilik','EQUITY',false,NULL),
-- PENDAPATAN
('4010','Penjualan Barang','REVENUE',true,'Pendapatan penjualan barang'),
('4020','Penjualan Eceran (Kasir/POS)','REVENUE',false,NULL),
('4100','Pendapatan Jasa','REVENUE',true,'Pendapatan jasa'),
('4200','Retur Penjualan','REVENUE',true,'Akun pengurang pendapatan'),
('4210','Potongan Penjualan','REVENUE',false,'Akun pengurang pendapatan'),
('4900','Pendapatan Lain-lain','REVENUE',false,'Termasuk kelebihan kas'),
('4910','Pendapatan Bunga','REVENUE',false,NULL),
-- HARGA POKOK PENJUALAN
('5010','Harga Pokok Penjualan (HPP)','COGS',true,'Beban pokok barang terjual'),
('5020','Pembelian Barang','COGS',true,NULL),
('5030','Biaya Angkut Pembelian','COGS',false,NULL),
('5100','Retur Pembelian','COGS',true,'Akun pengurang pembelian'),
-- BEBAN LANGSUNG (5200-5999)
('5210','Beban Perawatan Kendaraan','EXPENSE',true,'Servis dan perawatan armada'),
('5220','Beban BBM','EXPENSE',true,'Bahan bakar armada'),
('5230','Beban Pengiriman / Angkut Penjualan','EXPENSE',false,NULL),
('5240','Beban Upah Langsung','EXPENSE',false,NULL),
('5900','Beban Lain-lain / Selisih Kas','EXPENSE',true,'Termasuk kekurangan kas'),
-- BEBAN PENJUALAN (6000-6499)
('6010','Beban Gaji Bagian Penjualan','EXPENSE',false,NULL),
('6020','Beban Komisi Penjualan','EXPENSE',false,NULL),
('6030','Beban Iklan dan Promosi','EXPENSE',false,NULL),
('6040','Beban Pemasaran Lainnya','EXPENSE',false,NULL),
-- BEBAN UMUM & ADMINISTRASI (6500-6699)
('6510','Beban Gaji dan Tunjangan','EXPENSE',false,NULL),
('6515','Beban BPJS (Porsi Perusahaan)','EXPENSE',false,NULL),
('6520','Beban Sewa','EXPENSE',false,NULL),
('6530','Beban Listrik, Air, dan Telepon','EXPENSE',false,NULL),
('6540','Beban Perlengkapan Kantor','EXPENSE',false,NULL),
('6550','Beban Penyusutan','EXPENSE',false,NULL),
('6560','Beban Perizinan dan Legalitas','EXPENSE',false,NULL),
('6570','Beban Jasa Profesional','EXPENSE',false,'Konsultan, akuntan, notaris'),
('6580','Beban Perawatan Kantor','EXPENSE',false,NULL),
('6590','Beban Pajak dan Denda','EXPENSE',false,NULL),
('6610','Beban Bunga','EXPENSE',true,NULL),
('6620','Beban Administrasi Bank','EXPENSE',true,NULL),
('6690','Beban Umum Lainnya','EXPENSE',false,NULL),
('6700','Beban Pajak Penghasilan','EXPENSE',false,'PPh Badan')
ON CONFLICT (account_code) DO NOTHING;

-- 4. Rekening bank default (dipakai wizard setup; ubah nama bank & nomor di wizard)
INSERT INTO public.bank_accounts (account_name, bank_name, account_number, account_type, is_default, gl_account_id)
SELECT 'Rekening Utama', 'Bank Central Asia (BCA)', '0000000000', 'current', true,
       (SELECT id FROM public.chart_of_accounts WHERE account_code = '1020')
WHERE NOT EXISTS (SELECT 1 FROM public.bank_accounts WHERE is_default = true);

-- 5. Tarif pajak Indonesia
--    PPN efektif 11% = 12% x DPP nilai lain 11/12 (barang/jasa non-mewah); 12% penuh untuk barang mewah.
--    Tarif PPh di bawah adalah contoh umum; sesuaikan dengan ketentuan yang berlaku.
INSERT INTO public.tax_rates (tax_name, tax_code, tax_type, rate_percentage, description) VALUES
('PPN 11% (efektif, DPP nilai lain)','PPN-11','SALES_TAX',11,'12% x 11/12 untuk barang/jasa kena pajak umum'),
('PPN 12% (barang mewah)','PPN-12','SALES_TAX',12,'DPP penuh untuk barang kena PPnBM'),
('PPN 0% / Dibebaskan','PPN-0','SALES_TAX',0,'Ekspor / dibebaskan'),
('PPh 22 - Pembelian Barang','PPH22','WHT',1.5,'Contoh tarif umum, sesuaikan dengan ketentuan'),
('PPh 23 - Jasa','PPH23','WHT',2,'Jasa tertentu'),
('PPh 23 - Royalti, Bunga, Dividen','PPH23-15','WHT',15,'Contoh tarif umum'),
('PPh 21 - Lapisan Terendah','PPH21-5','INCOME_TAX',5,'Tarif progresif PPh 21 lapisan pertama')
ON CONFLICT (tax_code) DO NOTHING;

-- 6. Satuan barang
INSERT INTO public.units_of_measure (code, name, description) VALUES
('PCS','Pcs','Buah / satuan'),('UNIT','Unit',NULL),('BOX','Dus / Box',NULL),('PAK','Pak',NULL),('LSN','Lusin','12 pcs'),
('KG','Kilogram',NULL),('GR','Gram',NULL),('LTR','Liter',NULL),('ML','Mililiter',NULL),('M','Meter',NULL),
('ROLL','Roll',NULL),('SET','Set',NULL),('BTL','Botol',NULL),('SAK','Sak',NULL),('KRG','Karung',NULL),('JASA','Jasa',NULL)
ON CONFLICT (code) DO NOTHING;

-- 7. Kategori barang
INSERT INTO public.product_categories (code, name, costing_method, description) VALUES
('BRG','Barang Dagang','AVCO','Barang untuk dijual kembali'),
('BHN','Bahan Baku','AVCO',NULL),
('SPR','Suku Cadang','AVCO',NULL),
('JSA','Jasa','AVCO','Tidak memiliki stok')
ON CONFLICT (code) DO NOTHING;

-- 8. Departemen
INSERT INTO public.departments (code, name) VALUES
('PJL','Penjualan'),('PBL','Pembelian'),('GDG','Gudang'),('KEU','Keuangan & Akuntansi'),
('SDM','SDM & Umum'),('OPS','Operasional & Armada'),('DIR','Direksi')
ON CONFLICT (code) DO NOTHING;

-- 9. Jenis cuti (acuan umum UU Ketenagakerjaan; sesuaikan dengan peraturan perusahaan)
INSERT INTO public.leave_types (leave_type_code, leave_type_name, days_allowed_per_year, days_per_year, carry_forward, paid, description) VALUES
('ANNUAL','Cuti Tahunan',12,12,false,true,'Hak cuti tahunan setelah 12 bulan bekerja'),
('SICK','Cuti Sakit',12,12,false,true,'Dengan surat keterangan dokter'),
('MATERNITY','Cuti Melahirkan',90,90,false,true,'Sekitar 3 bulan'),
('MARRIAGE','Cuti Menikah',3,3,false,true,NULL),
('BEREAVEMENT','Cuti Duka',2,2,false,true,'Keluarga inti meninggal dunia'),
('UNPAID','Cuti di Luar Tanggungan',30,30,false,false,'Tidak dibayar')
ON CONFLICT (leave_type_code) DO NOTHING;

-- 10. Tipe lokasi (dipakai halaman Pengaturan > Lokasi/Gudang)
INSERT INTO public.location_types (name, description) VALUES
('Gudang','Gudang penyimpanan barang'),
('Toko','Toko / outlet penjualan'),
('Kendaraan','Kendaraan penjualan keliling')
ON CONFLICT (name) DO NOTHING;
