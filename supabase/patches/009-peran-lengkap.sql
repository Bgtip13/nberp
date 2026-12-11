-- ============================================================================
-- NB Projects ERP - Patch 009: Peran (role) lengkap + izin bawaan
-- Jalankan SETELAH patch 005-008. Aman dijalankan berulang (idempoten).
--
-- Menambah peran siap pakai:
--   MANAGER            Manajer
--   ACCOUNTANT         Akuntan
--   SALES_ADMIN        Admin Penjualan (kantor)
--   SALES_STAFF        Sales Lapangan (aplikasi mobile)
--   CASHIER            Kasir
--   WAREHOUSE_STAFF    Staf Gudang
--   PURCHASE_OFFICER   Staf Pembelian
--   HR_STAFF           Staf SDM
--   FLEET_COORDINATOR  Koordinator Armada
--   FLEET_DRIVER       Driver (nama peran "Driver" -> login diarahkan ke aplikasi mobile)
--   VIEWER             Pengamat (hanya lihat)
-- Yang sudah ada tetap: SUPER_ADMIN, DELIVERY_DRIVER (Pengirim), MECHANIC (Mekanik).
--
-- Cara kerja izin bawaan
--   * Diberikan SEKALI per peran, setelah daftar izin (tabel permissions) lengkap.
--   * Sesudah itu admin bebas mengubahnya di Pengaturan > Peran; perubahan itu
--     TIDAK ditimpa lagi (dicatat di tabel role_defaults_applied).
--   * Tidak ada peran bawaan yang diberi izin tulis "settings" (kelola pengguna/peran/
--     profil perusahaan), karena izin itu memungkinkan mengangkat diri sendiri menjadi
--     Super Admin. Hanya Super Admin yang mengelola pengguna.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Izin baru yang sebelumnya dipakai menu tetapi belum terdaftar
-- ---------------------------------------------------------------------------
INSERT INTO public.permissions (module, resource, action, permission_code, description) VALUES
    ('accounting', 'customer_invoices', 'create', 'accounting.customer_invoices.create', 'Akuntansi - Faktur Pelanggan: Buat'),
    ('accounting', 'customer_invoices', 'read',   'accounting.customer_invoices.read',   'Akuntansi - Faktur Pelanggan: Lihat'),
    ('accounting', 'reports',           'view',   'accounting.reports.view',             'Akuntansi - Laporan: Laporan Pajak'),
    ('fleet', 'vehicles',    'manage', 'fleet.vehicles.manage',    'Armada - Kendaraan: Kelola'),
    ('fleet', 'drivers',     'manage', 'fleet.drivers.manage',     'Armada - Pengemudi: Kelola'),
    ('fleet', 'trips',       'manage', 'fleet.trips.manage',       'Armada - Perjalanan: Kelola'),
    ('fleet', 'maintenance', 'manage', 'fleet.maintenance.manage', 'Armada - Perawatan: Kelola')
ON CONFLICT (permission_code) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Peran
-- ---------------------------------------------------------------------------
INSERT INTO public.roles (role_name, role_code, description, is_system_role) VALUES
    ('Manajer',            'MANAGER',           'Melihat semua operasional dan laporan, menyetujui transaksi. Tidak dapat menghapus data.', true),
    ('Akuntan',            'ACCOUNTANT',        'Jurnal, faktur, kas & bank, utang-piutang, dan laporan keuangan.', true),
    ('Admin Penjualan',    'SALES_ADMIN',       'Penawaran, pesanan, pengiriman, faktur, retur, dan data pelanggan (kantor).', true),
    ('Sales Lapangan',     'SALES_STAFF',       'Pelanggan, penawaran, pesanan, dan penjualan kasir lewat aplikasi mobile.', true),
    ('Kasir',              'CASHIER',           'Transaksi POS dan tutup kasir. Void hanya oleh Manajer.', true),
    ('Staf Gudang',        'WAREHOUSE_STAFF',   'Stok, penyesuaian/opname, penerimaan barang (GRN), dan surat jalan.', true),
    ('Staf Pembelian',     'PURCHASE_OFFICER',  'Pemasok, pesanan pembelian, dan penerimaan barang.', true),
    ('Staf SDM',           'HR_STAFF',          'Karyawan, absensi, cuti, kasbon, dan penggajian.', true),
    ('Koordinator Armada', 'FLEET_COORDINATOR', 'Kendaraan, pengemudi, perjalanan, perawatan, dan penugasan pengiriman.', true),
    ('Driver',             'FLEET_DRIVER',      'Aplikasi mobile: penjualan kasir keliling, perjalanan, dan BBM.', true),
    ('Pengamat',           'VIEWER',            'Hanya melihat data dan laporan (tanpa SDM dan pengaturan).', true)
ON CONFLICT (role_code) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. Pencatat: peran mana yang sudah diberi izin bawaan
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_defaults_applied (
    role_code  text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.role_defaults_applied ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 4. Pemberian izin bawaan
--    include/exclude memakai pola LIKE ('%' = sembarang). Pola dievaluasi terhadap
--    tabel permissions, jadi izin yang baru ditambahkan ikut terambil.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_default_role_permissions() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    -- Daftar izin dianggap lengkap bila semua penanda ini ada (artinya sinkronisasi izin sudah jalan)
    v_sentinels text[] := ARRAY[
        'inventory.stock.view', 'pos.sales.create', 'sales.invoices.read', 'procurement.grn.read',
        'accounting.journal_entries.read', 'hr.payroll.view', 'fleet.vehicles.view', 'settings.users.read'
    ];
    d         record;
    v_role_id uuid;
    v_added   integer;
    v_total   integer := 0;
BEGIN
    IF (SELECT count(*) FROM public.permissions WHERE permission_code = ANY (v_sentinels)) < array_length(v_sentinels, 1) THEN
        RETURN 0;  -- daftar izin belum lengkap; akan dicoba lagi setelah sinkronisasi
    END IF;

    FOR d IN
        SELECT * FROM (VALUES
            ('MANAGER',
                ARRAY['dashboard.%', 'inventory.%', 'pos.%', 'sales.%', 'procurement.%', 'reports.%', 'fleet.%', 'delivery.%',
                      'accounting.%.read', 'accounting.%.approve', 'accounting.reports.%',
                      'hr.employees.read', 'hr.attendance.view', 'hr.leaves.%', 'hr.advances.%',
                      'system.audit_logs.view'],
                ARRAY['%.delete', 'inventory.locations.%', 'inventory.stock.transfer', 'inventory.stock.approve_transfer']),

            ('ACCOUNTANT',
                ARRAY['dashboard.overview.view', 'accounting.%', 'reports.%', 'hr.payroll.view',
                      'sales.invoices.read', 'sales.customers.read', 'sales.orders.read', 'sales.deliveries.read', 'sales.returns.read',
                      'procurement.vendors.read', 'procurement.purchase_orders.read', 'procurement.grn.read',
                      'inventory.products.read', 'inventory.stock.view', 'inventory.reports.view'],
                ARRAY['accounting.journal_entries.delete']),

            ('SALES_ADMIN',
                ARRAY['dashboard.overview.view', 'sales.%', 'pos.sales.view',
                      'inventory.products.read', 'inventory.stock.view',
                      'accounting.customer_invoices.read', 'delivery.tasks.view', 'delivery.installations.view'],
                ARRAY['%.delete', '%.approve']),

            ('SALES_STAFF',
                ARRAY['dashboard.overview.view',
                      'sales.customers.create', 'sales.customers.read', 'sales.customers.update',
                      'sales.quotations.create', 'sales.quotations.read', 'sales.quotations.update',
                      'sales.orders.create', 'sales.orders.read',
                      'pos.sales.create', 'pos.sales.view', 'pos.closing.perform', 'pos.closing.view',
                      'inventory.products.read', 'inventory.stock.view'],
                ARRAY[]::text[]),

            ('CASHIER',
                ARRAY['dashboard.overview.view', 'pos.%',
                      'sales.customers.create', 'sales.customers.read',
                      'inventory.products.read', 'inventory.stock.view'],
                ARRAY['pos.sales.void']),

            ('WAREHOUSE_STAFF',
                ARRAY['dashboard.overview.view',
                      'inventory.products.create', 'inventory.products.read', 'inventory.products.update',
                      'inventory.stock.view', 'inventory.stock.adjust', 'inventory.reports.view',
                      'procurement.grn.create', 'procurement.grn.read', 'procurement.purchase_orders.read', 'procurement.vendors.read',
                      'sales.deliveries.create', 'sales.deliveries.read', 'sales.deliveries.update', 'sales.orders.read',
                      'delivery.tasks.view', 'delivery.installations.view'],
                ARRAY[]::text[]),

            ('PURCHASE_OFFICER',
                ARRAY['dashboard.overview.view',
                      'procurement.vendors.create', 'procurement.vendors.read', 'procurement.vendors.update',
                      'procurement.purchase_orders.create', 'procurement.purchase_orders.read',
                      'procurement.purchase_orders.update', 'procurement.purchase_orders.send',
                      'procurement.grn.create', 'procurement.grn.read',
                      'accounting.vendor_bills.read', 'inventory.products.read', 'inventory.stock.view'],
                ARRAY[]::text[]),

            ('HR_STAFF',
                ARRAY['dashboard.overview.view', 'hr.%'],
                ARRAY['hr.employees.delete']),

            ('FLEET_COORDINATOR',
                ARRAY['dashboard.overview.view', 'fleet.%',
                      'delivery.tasks.view', 'delivery.tasks.manage', 'delivery.installations.view',
                      'sales.deliveries.read'],
                ARRAY[]::text[]),

            ('FLEET_DRIVER',
                ARRAY['dashboard.overview.view',
                      'pos.sales.create', 'pos.sales.view', 'pos.closing.perform', 'pos.closing.view',
                      'sales.customers.create', 'sales.customers.read',
                      'inventory.products.read', 'inventory.stock.view'],
                ARRAY[]::text[]),

            ('VIEWER',
                ARRAY['dashboard.overview.view', '%.read', '%.view'],
                ARRAY['hr.%', 'settings.%', 'system.%', 'inventory.locations.%'])
        ) AS t(role_code, include_patterns, exclude_patterns)
    LOOP
        CONTINUE WHEN EXISTS (SELECT 1 FROM public.role_defaults_applied WHERE role_code = d.role_code);

        SELECT id INTO v_role_id FROM public.roles WHERE role_code = d.role_code;
        CONTINUE WHEN v_role_id IS NULL;

        INSERT INTO public.role_permissions (role_id, permission_id)
        SELECT v_role_id, p.id
        FROM public.permissions p
        WHERE p.permission_code LIKE ANY (d.include_patterns)
          AND NOT (p.permission_code LIKE ANY (d.exclude_patterns))
          AND NOT EXISTS (
              SELECT 1 FROM public.role_permissions x WHERE x.role_id = v_role_id AND x.permission_id = p.id
          );
        GET DIAGNOSTICS v_added = ROW_COUNT;
        v_total := v_total + v_added;

        INSERT INTO public.role_defaults_applied (role_code) VALUES (d.role_code) ON CONFLICT DO NOTHING;
    END LOOP;

    RETURN v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_default_role_permissions() FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.apply_default_role_permissions() TO service_role;

-- Jalankan sekarang (bila daftar izin sudah lengkap). Pada database baru, fungsi ini
-- dipanggil otomatis saat aktivasi (/onboarding) dan tombol sinkronisasi izin.
SELECT public.apply_default_role_permissions();
