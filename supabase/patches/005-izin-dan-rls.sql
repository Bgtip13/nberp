-- ============================================================================
-- NB Projects ERP - Patch 005: Perbaikan izin database (GRANT) + kebijakan RLS
-- ----------------------------------------------------------------------------
-- AKAR MASALAH ("permission denied for table ..." saat INSERT master data)
--   1. migrations/nb-projects.sql adalah hasil pg_dump: TIDAK ada satu pun GRANT.
--      Jika skema public dibuat ulang / dipulihkan, hak default Supabase untuk
--      role anon/authenticated/service_role ikut hilang sehingga SEMUA tabel
--      ditolak dengan "permission denied for table" (error level GRANT, bukan RLS).
--   2. ~50 tabel memakai RLS tetapi banyak yang tidak punya policy tulis
--      (mis. units_of_measure hanya SELECT) atau policy-nya "USING (true)" tanpa
--      memeriksa peran sama sekali.
--   3. Tabel transaksi turunan (sales_*_items, delivery_*, journal_*, dst.) tidak
--      memakai RLS sama sekali, jadi keamanannya hanya bergantung pada GRANT.
--
-- SOLUSI (aman dijalankan berulang / idempoten)
--   A. GRANT eksplisit + ALTER DEFAULT PRIVILEGES untuk authenticated & service_role.
--   B. Fungsi bantu SECURITY DEFINER (tanpa rekursi RLS): is_super_admin(),
--      has_any_role(), has_module_access(modul), has_perm(kode).
--   C. RLS DIAKTIFKAN di semua tabel (tidak dimatikan), semua policy lama diganti
--      dengan satu pola yang konsisten:
--        - SELECT : semua pengguna login yang aktif
--        - INSERT/UPDATE/DELETE : pengguna yang memegang izin modul terkait
--          (atau Super Admin). Tabel keamanan (roles, permissions, user_roles, ...)
--          hanya untuk Super Admin / izin settings.
--   D. View memakai security_invoker agar RLS tabel dasar tetap berlaku.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- A. GRANT
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES    IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- anon tidak boleh menyentuh data bisnis sama sekali
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES    TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO authenticated;

-- ---------------------------------------------------------------------------
-- B. Fungsi bantu otorisasi (SECURITY DEFINER agar tidak memicu RLS berulang)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = auth.uid()
          AND r.role_code = 'SUPER_ADMIN'
          AND COALESCE(r.is_active, true)
    )
$$;

CREATE OR REPLACE FUNCTION public.is_active_user() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT auth.uid() IS NOT NULL
       AND COALESCE((SELECT up.is_active FROM public.user_profiles up WHERE up.id = auth.uid()), true)
$$;

-- user punya minimal satu peran aktif
CREATE OR REPLACE FUNCTION public.has_any_role() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT public.is_active_user() AND EXISTS (
        SELECT 1 FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = auth.uid() AND COALESCE(r.is_active, true)
    )
$$;

-- izin tepat; kode boleh memakai ':' atau '.' sebagai pemisah
CREATE OR REPLACE FUNCTION public.has_perm(p_code text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT public.is_super_admin() OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id AND COALESCE(r.is_active, true)
        JOIN public.role_permissions rp ON rp.role_id = ur.role_id
        JOIN public.permissions p ON p.id = rp.permission_id
        WHERE ur.user_id = auth.uid()
          AND replace(p.permission_code, ':', '.') = replace(p_code, ':', '.')
    )
$$;

-- izin menulis di sebuah modul: Super Admin, atau punya izin non-baca (create/update/
-- delete/post/...) pada modul tersebut. Modul dapat diberikan lebih dari satu.
CREATE OR REPLACE FUNCTION public.has_module_write(p_modules text[]) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT public.is_super_admin() OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id AND COALESCE(r.is_active, true)
        JOIN public.role_permissions rp ON rp.role_id = ur.role_id
        JOIN public.permissions p ON p.id = rp.permission_id
        WHERE ur.user_id = auth.uid()
          AND p.module = ANY (p_modules)
          AND p.action NOT IN ('read', 'view')
    )
$$;

GRANT EXECUTE ON FUNCTION public.is_super_admin(), public.is_active_user(), public.has_any_role(),
    public.has_perm(text), public.has_module_write(text[]) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- C. RLS: satu pola konsisten untuk semua tabel di skema public
--    Pemetaan tabel -> modul penulis (selain itu: semua pemegang peran)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.table_write_scope (
    table_name text PRIMARY KEY,
    scope      text NOT NULL CHECK (scope IN ('modules', 'admin', 'self_only_select', 'any_role')),
    modules    text[]
);

TRUNCATE public.table_write_scope;

INSERT INTO public.table_write_scope (table_name, scope, modules) VALUES
-- keamanan / pengaturan: hanya Super Admin atau pemegang izin settings
('roles',                'admin', NULL),
('permissions',          'admin', NULL),
('role_permissions',     'admin', NULL),
('user_roles',           'admin', NULL),
('user_allowed_locations','admin', NULL),
('system_settings',      'admin', NULL),
('company_settings',     'modules', ARRAY['settings']),
('schema_version',       'admin', NULL),
('audit_logs',           'any_role', NULL),
('activity_logs',        'any_role', NULL),
-- master data persediaan
('products',             'modules', ARRAY['inventory','sales','procurement']),
('product_categories',   'modules', ARRAY['inventory','sales','procurement']),
('units_of_measure',     'modules', ARRAY['inventory','sales','procurement']),
('product_barcodes',     'modules', ARRAY['inventory','sales','procurement']),
('product_suppliers',    'modules', ARRAY['inventory','procurement']),
('locations',            'modules', ARRAY['inventory','settings']),
('location_types',       'modules', ARRAY['inventory','settings']),
('inventory_locations',  'modules', ARRAY['inventory','settings']),
('inventory_stock',      'any_role', NULL),
('inventory_transactions','any_role', NULL),
('inventory_cost_layers','any_role', NULL),
('transaction_types',    'modules', ARRAY['inventory','settings']),
('stock_adjustments',    'modules', ARRAY['inventory']),
('stock_adjustment_items','modules', ARRAY['inventory']),
('stock_transfers',      'modules', ARRAY['inventory']),
('stock_transfer_items', 'modules', ARRAY['inventory']),
-- penjualan
('customers',            'modules', ARRAY['sales','pos','accounting']),
('customer_payments',    'modules', ARRAY['sales','pos','accounting']),
('sales_quotations',     'modules', ARRAY['sales']),
('sales_quotation_items','modules', ARRAY['sales']),
('sales_orders',         'modules', ARRAY['sales','pos']),
('sales_order_items',    'modules', ARRAY['sales','pos']),
('delivery_notes',       'modules', ARRAY['sales','fleet','inventory']),
('delivery_note_items',  'modules', ARRAY['sales','fleet','inventory']),
('sales_invoices',       'modules', ARRAY['sales','accounting']),
('sales_invoice_items',  'modules', ARRAY['sales','accounting']),
('sales_returns',        'modules', ARRAY['sales']),
('sales_return_items',   'modules', ARRAY['sales']),
('sales_commissions',    'modules', ARRAY['sales','hr']),
('commission_records',   'modules', ARRAY['sales','hr']),
('credit_notes',         'modules', ARRAY['sales','accounting']),
('pos_sales',            'modules', ARRAY['pos','sales']),
('pos_sale_items',       'modules', ARRAY['pos','sales']),
-- pembelian
('vendors',              'modules', ARRAY['procurement','accounting']),
('purchase_orders',      'modules', ARRAY['procurement']),
('purchase_order_items', 'modules', ARRAY['procurement']),
('goods_receipts',       'modules', ARRAY['procurement','inventory']),
('goods_receipt_items',  'modules', ARRAY['procurement','inventory']),
('goods_receipt_notes',  'modules', ARRAY['procurement','inventory']),
('grn_items',            'modules', ARRAY['procurement','inventory']),
('vendor_bills',         'modules', ARRAY['procurement','accounting']),
('vendor_bill_items',    'modules', ARRAY['procurement','accounting']),
('vendor_payments',      'modules', ARRAY['procurement','accounting']),
-- akuntansi
('accounts',             'modules', ARRAY['accounting']),
('account_types',        'modules', ARRAY['accounting']),
('chart_of_accounts',    'modules', ARRAY['accounting']),
('bank_accounts',        'modules', ARRAY['accounting']),
('fiscal_years',         'modules', ARRAY['accounting']),
('journals',             'modules', ARRAY['accounting']),
('journal_entries',      'modules', ARRAY['accounting','sales','procurement','pos']),
('journal_entry_lines',  'modules', ARRAY['accounting','sales','procurement','pos']),
('customer_invoices_accounting','modules', ARRAY['accounting','sales']),
('customer_invoice_items_accounting','modules', ARRAY['accounting','sales']),
('payment_vouchers',     'modules', ARRAY['accounting']),
('payment_allocations',  'modules', ARRAY['accounting']),
('receipt_vouchers',     'modules', ARRAY['accounting']),
('receipt_allocations',  'modules', ARRAY['accounting']),
('tax_rates',            'modules', ARRAY['accounting','settings']),
('approval_requests',    'any_role', NULL),
('approval_workflows',   'admin', NULL),
-- SDM
('departments',          'modules', ARRAY['hr']),
('employees',            'modules', ARRAY['hr']),
('attendance',           'modules', ARRAY['hr']),
('employee_advances',    'modules', ARRAY['hr']),
('advance_deductions',   'modules', ARRAY['hr']),
('employee_salary_components','modules', ARRAY['hr']),
('salary_components',    'modules', ARRAY['hr']),
('leave_types',          'modules', ARRAY['hr']),
('leave_requests',       'any_role', NULL),
('leave_balance',        'modules', ARRAY['hr']),
('overtime_records',     'modules', ARRAY['hr']),
('payroll_periods',      'modules', ARRAY['hr']),
('payslips',             'modules', ARRAY['hr']),
('payslip_details',      'modules', ARRAY['hr']),
-- armada
('fleet_vehicles',       'modules', ARRAY['fleet']),
('fleet_drivers',        'modules', ARRAY['fleet']),
('fleet_trips',          'any_role', NULL),
('fleet_trip_locations', 'any_role', NULL),
('fleet_trip_visits',    'any_role', NULL),
('fleet_fuel_logs',      'any_role', NULL),
('fleet_fuel_allowances','modules', ARRAY['fleet']),
('fleet_maintenance',    'modules', ARRAY['fleet']),
('fleet_cash_deposits',  'any_role', NULL),
('fleet_expense_variances','modules', ARRAY['fleet']),
('fuel_logs',            'any_role', NULL),
('maintenance_logs',     'modules', ARRAY['fleet']),
('vehicles',             'modules', ARRAY['fleet']),
('vehicle_expenses',     'modules', ARRAY['fleet'])
ON CONFLICT (table_name) DO NOTHING;

-- profil pengguna ditangani khusus di bawah
-- Tabel BARU (mis. dari patch 006) mendaftarkan scope-nya sendiri sebelum
-- fungsi apply di bawah dijalankan ulang.

CREATE OR REPLACE FUNCTION public.apply_standard_rls() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $fn$
DECLARE
    r record;
    pol record;
    v_scope text;
    v_modules text[];
    v_write_check text;
BEGIN
    FOR r IN
        SELECT c.relname AS table_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
          AND c.relname <> 'table_write_scope'
    LOOP
        -- bersihkan semua policy lama
        FOR pol IN SELECT policyname FROM pg_policies
                   WHERE schemaname = 'public' AND tablename = r.table_name
        LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, r.table_name);
        END LOOP;

        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.table_name);

        SELECT scope, modules INTO v_scope, v_modules
        FROM public.table_write_scope WHERE table_name = r.table_name;

        IF r.table_name = 'user_profiles' THEN
            EXECUTE 'CREATE POLICY user_profiles_select ON public.user_profiles FOR SELECT TO authenticated USING (public.is_active_user())';
            EXECUTE 'CREATE POLICY user_profiles_insert ON public.user_profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid() OR public.is_super_admin() OR public.has_perm(''settings.users.create''))';
            EXECUTE 'CREATE POLICY user_profiles_update ON public.user_profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR public.is_super_admin() OR public.has_perm(''settings.users.update'')) WITH CHECK (id = auth.uid() OR public.is_super_admin() OR public.has_perm(''settings.users.update''))';
            EXECUTE 'CREATE POLICY user_profiles_delete ON public.user_profiles FOR DELETE TO authenticated USING (public.is_super_admin())';
            CONTINUE;
        END IF;

        -- SELECT: semua pengguna login aktif
        EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_active_user())',
                       r.table_name || '_select', r.table_name);

        -- Syarat tulis
        IF v_scope = 'admin' THEN
            v_write_check := 'public.is_super_admin() OR public.has_module_write(ARRAY[''settings''])';
        ELSIF v_scope = 'modules' THEN
            v_write_check := format('public.has_module_write(%L::text[])', v_modules);
        ELSE
            -- any_role atau tabel yang belum terdaftar: wajib punya peran aktif
            v_write_check := 'public.has_any_role()';
        END IF;

        EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%s)',
                       r.table_name || '_insert', r.table_name, v_write_check);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)',
                       r.table_name || '_update', r.table_name, v_write_check, v_write_check);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (%s)',
                       r.table_name || '_delete', r.table_name, v_write_check);
    END LOOP;
END
$fn$;

-- table_write_scope sendiri: baca semua, tulis hanya Super Admin
ALTER TABLE public.table_write_scope ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS table_write_scope_select ON public.table_write_scope;
DROP POLICY IF EXISTS table_write_scope_admin ON public.table_write_scope;
CREATE POLICY table_write_scope_select ON public.table_write_scope FOR SELECT TO authenticated USING (public.is_active_user());
CREATE POLICY table_write_scope_admin ON public.table_write_scope FOR ALL TO authenticated
    USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

SELECT public.apply_standard_rls();

-- ---------------------------------------------------------------------------
-- D. View memakai hak pemanggil (bukan pemilik) agar RLS tetap berlaku
-- ---------------------------------------------------------------------------
ALTER VIEW public.customer_invoices SET (security_invoker = true);
ALTER VIEW public.customer_invoice_items SET (security_invoker = true);
GRANT SELECT ON public.customer_invoices, public.customer_invoice_items TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- E. Fungsi bisnis yang menulis ke banyak tabel (posting jurnal, stok, dst.)
--    dijalankan sebagai pemanggil. Jika pemanggil tidak berhak menulis tabel
--    tujuan (mis. kasir -> jurnal), RLS menolak. Tandai fungsi posting sebagai
--    SECURITY DEFINER dengan search_path terkunci, tetapi hanya setelah
--    memastikan pemanggil login (auth.uid() tidak null).
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    f record;
BEGIN
    FOR f IN
        SELECT p.oid::regprocedure AS sig
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname IN (
            'adjust_inventory_stock','post_delivery_note','post_sales_invoice','post_customer_invoice',
            'post_payment_voucher','post_receipt_voucher','post_vendor_bill','post_pos_sale',
            'process_grn_with_inventory','process_sale_transaction','handle_adjustment_approval',
            'handle_transfer_completion','create_cost_layer','consume_cost_layers_fifo',
            'create_customer_invoice_from_pos_sale','create_customer_invoice_from_sales_invoice',
            'update_account_balances','trigger_update_account_balances','update_customer_balance',
            'update_customer_balance_on_invoice','update_customer_balance_on_payment',
            'update_vendor_balance','auto_create_vendor_bill_from_grn','trigger_vendor_bill_on_items',
            'sync_sales_invoices_to_accounting','post_fleet_fuel_expense','post_fleet_maintenance_expense',
            'process_fleet_cash_deposit','issue_fuel_allowance','return_fuel_allowance_cash'
          )
    LOOP
        EXECUTE format('ALTER FUNCTION %s SECURITY DEFINER', f.sig);
        EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions', f.sig);
    END LOOP;
END $$;

-- Fungsi tidak boleh dipanggil anon (PUBLIC default perlu dicabut juga)
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT  EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;
