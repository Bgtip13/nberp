-- ============================================================================
-- NB Projects ERP - Patch 006: Alur Penjualan terintegrasi
--   Penawaran -> Pesanan -> Perintah Pengiriman (DO) -> POD (Pengirim)
--   -> Instalasi (Mekanik) -> Faktur
-- Jalankan SETELAH patch 005. Aman dijalankan berulang (idempoten).
-- Semua aturan bisnis ditegakkan di database (RPC + trigger), bukan hanya di UI.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Penomoran dokumen otomatis (aman dari balapan data, tidak ada .single() error)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.doc_sequences (
    prefix     text PRIMARY KEY,
    last_value bigint NOT NULL DEFAULT 0
);
ALTER TABLE public.doc_sequences ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.next_doc_number(p_prefix text) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    v bigint;
BEGIN
    INSERT INTO public.doc_sequences AS d (prefix, last_value) VALUES (p_prefix, 1)
    ON CONFLICT (prefix) DO UPDATE SET last_value = d.last_value + 1
    RETURNING last_value INTO v;
    RETURN p_prefix || '-' || lpad(v::text, 4, '0');
END;
$$;

-- Inisialisasi dari nomor yang sudah ada agar tidak bentrok
INSERT INTO public.doc_sequences (prefix, last_value)
SELECT 'QT', COALESCE(MAX(NULLIF(regexp_replace(quotation_number, '\D', '', 'g'), '')::bigint), 0) FROM public.sales_quotations
ON CONFLICT (prefix) DO NOTHING;
INSERT INTO public.doc_sequences (prefix, last_value)
SELECT 'SO', COALESCE(MAX(NULLIF(regexp_replace(order_number, '\D', '', 'g'), '')::bigint), 0) FROM public.sales_orders
ON CONFLICT (prefix) DO NOTHING;
INSERT INTO public.doc_sequences (prefix, last_value)
SELECT 'DN', COALESCE(MAX(NULLIF(regexp_replace(delivery_note_number, '\D', '', 'g'), '')::bigint), 0) FROM public.delivery_notes
ON CONFLICT (prefix) DO NOTHING;
INSERT INTO public.doc_sequences (prefix, last_value)
SELECT 'INV-SALE', COALESCE(MAX(NULLIF(regexp_replace(replace(invoice_number,'INV-SALE-',''), '\D', '', 'g'), '')::bigint), 0) FROM public.sales_invoices
ON CONFLICT (prefix) DO NOTHING;

CREATE OR REPLACE FUNCTION public.trg_set_doc_number() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_prefix text := TG_ARGV[0];
    v_col    text := TG_ARGV[1];
    v_json   jsonb := to_jsonb(NEW);
BEGIN
    IF COALESCE(v_json ->> v_col, '') = '' THEN
        v_json := jsonb_set(v_json, ARRAY[v_col], to_jsonb(public.next_doc_number(v_prefix)));
        NEW := jsonb_populate_record(NEW, v_json);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_quotation_number ON public.sales_quotations;
CREATE TRIGGER trg_quotation_number BEFORE INSERT ON public.sales_quotations
    FOR EACH ROW EXECUTE FUNCTION public.trg_set_doc_number('QT', 'quotation_number');
DROP TRIGGER IF EXISTS trg_order_number ON public.sales_orders;
CREATE TRIGGER trg_order_number BEFORE INSERT ON public.sales_orders
    FOR EACH ROW EXECUTE FUNCTION public.trg_set_doc_number('SO', 'order_number');
DROP TRIGGER IF EXISTS trg_delivery_number ON public.delivery_notes;
CREATE TRIGGER trg_delivery_number BEFORE INSERT ON public.delivery_notes
    FOR EACH ROW EXECUTE FUNCTION public.trg_set_doc_number('DN', 'delivery_note_number');
DROP TRIGGER IF EXISTS trg_sales_invoice_number ON public.sales_invoices;
CREATE TRIGGER trg_sales_invoice_number BEFORE INSERT ON public.sales_invoices
    FOR EACH ROW EXECUTE FUNCTION public.trg_set_doc_number('INV-SALE', 'invoice_number');

-- ---------------------------------------------------------------------------
-- 2. Master data: jenis item (Barang / Jasa), data acuan yang dibutuhkan alur
-- ---------------------------------------------------------------------------
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS item_type text NOT NULL DEFAULT 'GOOD';
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_item_type_check;
ALTER TABLE public.products ADD CONSTRAINT products_item_type_check CHECK (item_type IN ('GOOD', 'SERVICE'));

-- Jasa pada kategori/satuan 'JASA' otomatis menjadi item jasa (tidak ada stok)
UPDATE public.products p SET item_type = 'SERVICE'
FROM public.product_categories c
WHERE c.id = p.category_id AND c.code = 'JSA' AND p.item_type <> 'SERVICE';

INSERT INTO public.transaction_types (code, name, affects_inventory, direction, description) VALUES
    ('SALE',       'Penjualan / Pengiriman', true, 'OUT', 'Pengurangan stok karena pengiriman'),
    ('POS_SALE',   'Penjualan Kasir',        true, 'OUT', NULL),
    ('PURCHASE',   'Pembelian',              true, 'IN',  NULL),
    ('ADJUSTMENT', 'Penyesuaian Stok',       true, 'IN',  NULL),
    ('TRANSFER',   'Pemindahan Stok',        true, 'IN',  NULL)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.units_of_measure (code, name, description) VALUES
    ('PCS','Pcs','Buah / satuan'),('UNIT','Unit',NULL),('SET','Set',NULL),('JASA','Jasa',NULL)
ON CONFLICT (code) DO NOTHING;
INSERT INTO public.product_categories (code, name, costing_method, description) VALUES
    ('BRG','Barang Dagang','AVCO','Barang untuk dijual kembali'),
    ('JSA','Jasa','AVCO','Tidak memiliki stok')
ON CONFLICT (code) DO NOTHING;

-- Unik agar master data tidak ganda
CREATE UNIQUE INDEX IF NOT EXISTS uq_units_code ON public.units_of_measure (lower(code));
CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_code ON public.product_categories (lower(code));

-- ---------------------------------------------------------------------------
-- 3. Peran & izin baru (Pengirim, Mekanik)
-- ---------------------------------------------------------------------------
INSERT INTO public.roles (role_name, role_code, description, is_system_role) VALUES
    ('Pengirim', 'DELIVERY_DRIVER', 'Mengirim barang dan mengunggah bukti pengiriman (POD)', true),
    ('Mekanik',  'MECHANIC',        'Melakukan instalasi dan mengunggah bukti pengerjaan', true)
ON CONFLICT (role_code) DO NOTHING;

INSERT INTO public.permissions (module, resource, action, permission_code, description) VALUES
    ('delivery','tasks','view','delivery.tasks.view','Pengiriman - Tugas Pengiriman: Lihat'),
    ('delivery','tasks','post','delivery.tasks.post','Pengiriman - Tugas Pengiriman: Posting POD'),
    ('delivery','tasks','manage','delivery.tasks.manage','Pengiriman - Tugas: Kelola semua tugas'),
    ('delivery','installations','view','delivery.installations.view','Pengiriman - Instalasi: Lihat'),
    ('delivery','installations','post','delivery.installations.post','Pengiriman - Instalasi: Posting hasil pengerjaan')
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r JOIN public.permissions p ON p.permission_code IN ('delivery.tasks.view','delivery.tasks.post','dashboard.overview.view')
WHERE r.role_code = 'DELIVERY_DRIVER'
  AND NOT EXISTS (SELECT 1 FROM public.role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id);
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r JOIN public.permissions p ON p.permission_code IN ('delivery.installations.view','delivery.installations.post','dashboard.overview.view')
WHERE r.role_code = 'MECHANIC'
  AND NOT EXISTS (SELECT 1 FROM public.role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id);
-- Manajer boleh melihat & mengelola semua tugas
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r JOIN public.permissions p ON p.module = 'delivery'
WHERE r.role_code = 'MANAGER'
  AND NOT EXISTS (SELECT 1 FROM public.role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id);

-- ---------------------------------------------------------------------------
-- 4. Struktur data alur: DO, tugas, foto
-- ---------------------------------------------------------------------------
ALTER TABLE public.delivery_notes DROP CONSTRAINT IF EXISTS delivery_notes_status_check;
ALTER TABLE public.delivery_notes ADD CONSTRAINT delivery_notes_status_check CHECK (status = ANY (ARRAY[
    'draft','confirmed','delivered','installed','completed','cancelled','shipped'
]));
-- draft -> confirmed (tugas pengirim dibuat) -> delivered (POD diposting, tugas mekanik dibuat)
-- -> completed (instalasi diposting; faktur boleh terbit). 'shipped' = data lama.
ALTER TABLE public.delivery_notes
    ADD COLUMN IF NOT EXISTS confirmed_at timestamptz,
    ADD COLUMN IF NOT EXISTS confirmed_by uuid,
    ADD COLUMN IF NOT EXISTS driver_user_id uuid REFERENCES public.user_profiles(id),
    ADD COLUMN IF NOT EXISTS mechanic_user_id uuid REFERENCES public.user_profiles(id),
    ADD COLUMN IF NOT EXISTS delivery_address text,
    ADD COLUMN IF NOT EXISTS invoiced boolean NOT NULL DEFAULT false;

ALTER TABLE public.sales_invoices
    ADD COLUMN IF NOT EXISTS delivery_note_id uuid REFERENCES public.delivery_notes(id);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_delivery_note ON public.sales_invoices (delivery_note_id);

-- satu pesanan hanya boleh dikonversi dari satu penawaran aktif
CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_orders_quotation
    ON public.sales_orders (quotation_id) WHERE quotation_id IS NOT NULL AND status <> 'cancelled';

CREATE TABLE IF NOT EXISTS public.delivery_tasks (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_note_id uuid NOT NULL REFERENCES public.delivery_notes(id) ON DELETE CASCADE,
    task_type        text NOT NULL CHECK (task_type IN ('DELIVERY', 'INSTALLATION')),
    assignee_id      uuid REFERENCES public.user_profiles(id),
    status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'posted', 'cancelled')),
    condition_notes  text,           -- DELIVERY: kondisi pengiriman; INSTALLATION: hasil pengerjaan
    received_by      text,           -- penerima barang (DELIVERY)
    posted_at        timestamptz,
    posted_by        uuid,
    created_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (delivery_note_id, task_type)
);
CREATE INDEX IF NOT EXISTS idx_delivery_tasks_assignee ON public.delivery_tasks (assignee_id, status);

CREATE TABLE IF NOT EXISTS public.delivery_task_photos (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id      uuid NOT NULL REFERENCES public.delivery_tasks(id) ON DELETE CASCADE,
    storage_path text NOT NULL,
    uploaded_by  uuid,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_delivery_task_photos_task ON public.delivery_task_photos (task_id);

-- Maksimal 3 foto per tugas (ditegakkan di database)
CREATE OR REPLACE FUNCTION public.trg_limit_task_photos() RETURNS trigger
    LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT count(*) FROM public.delivery_task_photos WHERE task_id = NEW.task_id) >= 3 THEN
        RAISE EXCEPTION 'Maksimal 3 foto bukti per tugas';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_limit_task_photos ON public.delivery_task_photos;
CREATE TRIGGER trg_limit_task_photos BEFORE INSERT ON public.delivery_task_photos
    FOR EACH ROW EXECUTE FUNCTION public.trg_limit_task_photos();

INSERT INTO public.table_write_scope (table_name, scope, modules) VALUES
    ('delivery_tasks',       'modules', ARRAY['sales']),
    ('delivery_task_photos', 'admin', NULL),
    ('doc_sequences',        'admin', NULL)
ON CONFLICT (table_name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4b. PERBAIKAN AKAR MASALAH: gudang pada dokumen penjualan harus merujuk ke
--     tabel `locations` (sama dengan inventory_stock & dropdown di UI). Skema lama
--     menunjuk ke `inventory_locations` sehingga pesanan dengan gudang selalu
--     gagal (FK violation) dan stok tidak pernah berkurang saat DO.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['sales_orders', 'sales_invoices', 'customer_invoices_accounting'] LOOP
        EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', t, t || '_warehouse_id_fkey');
        -- nilai lama yang tidak ada di locations tidak valid -> kosongkan
        EXECUTE format('UPDATE public.%I SET warehouse_id = NULL WHERE warehouse_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.locations l WHERE l.id = warehouse_id)', t);
        EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (warehouse_id) REFERENCES public.locations(id)', t, t || '_warehouse_id_fkey');
    END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 5. Penawaran -> Pesanan
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.convert_quotation_to_order(p_quotation_id uuid, p_warehouse_id uuid DEFAULT NULL)
RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    q record;
    v_order_id uuid;
BEGIN
    IF NOT public.has_module_write(ARRAY['sales']) THEN
        RAISE EXCEPTION 'Anda tidak berhak membuat pesanan penjualan';
    END IF;

    SELECT * INTO q FROM public.sales_quotations WHERE id = p_quotation_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Penawaran tidak ditemukan'; END IF;
    IF q.status IN ('converted') THEN RAISE EXCEPTION 'Penawaran % sudah dijadikan pesanan', q.quotation_number; END IF;
    IF q.status IN ('rejected', 'expired') THEN RAISE EXCEPTION 'Penawaran % berstatus % dan tidak dapat dilanjutkan', q.quotation_number, q.status; END IF;
    IF q.customer_id IS NULL THEN RAISE EXCEPTION 'Penawaran belum memiliki pelanggan'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.sales_quotation_items WHERE quotation_id = q.id) THEN
        RAISE EXCEPTION 'Penawaran belum memiliki barang/jasa';
    END IF;

    INSERT INTO public.sales_orders (
        customer_id, quotation_id, order_date, status, payment_status, subtotal, tax_amount,
        discount_amount, shipping_charges, total_amount, amount_paid, notes, term_and_conditions,
        warehouse_id, order_type
    ) VALUES (
        q.customer_id, q.id, CURRENT_DATE, 'confirmed', 'UNPAID', q.subtotal, q.tax_amount,
        q.discount_amount, q.shipping_charges, q.total_amount, 0, q.notes, q.term_and_conditions,
        p_warehouse_id, 'B2B'
    ) RETURNING id INTO v_order_id;

    INSERT INTO public.sales_order_items (order_id, product_id, quantity, unit_price, discount_percentage)
    SELECT v_order_id, i.product_id, i.quantity, i.unit_price, COALESCE(i.discount_percentage, 0)
    FROM public.sales_quotation_items i
    WHERE i.quotation_id = q.id AND i.product_id IS NOT NULL;

    UPDATE public.sales_quotations SET status = 'converted' WHERE id = q.id;
    RETURN v_order_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Konfirmasi DO -> stok keluar + tugas pengirim
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_delivery_note(
    p_delivery_note_id uuid, p_driver_user_id uuid, p_mechanic_user_id uuid DEFAULT NULL
) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
    AS $$
DECLARE
    dn record;
    so record;
    it record;
    v_txn_type uuid;
    v_task_id uuid;
    v_remaining numeric;
    v_is_service boolean;
BEGIN
    IF NOT public.has_module_write(ARRAY['sales']) THEN
        RAISE EXCEPTION 'Anda tidak berhak mengonfirmasi perintah pengiriman';
    END IF;
    IF p_driver_user_id IS NULL THEN RAISE EXCEPTION 'Pilih pengirim untuk tugas pengiriman'; END IF;

    SELECT * INTO dn FROM public.delivery_notes WHERE id = p_delivery_note_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Perintah pengiriman tidak ditemukan'; END IF;
    IF dn.status <> 'draft' THEN RAISE EXCEPTION 'DO % berstatus %, hanya DO draft yang dapat dikonfirmasi', dn.delivery_note_number, dn.status; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.delivery_note_items WHERE delivery_note_id = dn.id) THEN
        RAISE EXCEPTION 'DO belum memiliki barang';
    END IF;

    SELECT * INTO so FROM public.sales_orders WHERE id = dn.sales_order_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'DO harus berdasarkan pesanan penjualan'; END IF;
    IF so.status IN ('draft', 'cancelled', 'completed') THEN
        RAISE EXCEPTION 'Pesanan % berstatus % dan tidak dapat dikirim', so.order_number, so.status;
    END IF;

    -- barang fisik wajib punya gudang pemenuhan, kalau tidak stok tidak akan berkurang
    IF so.warehouse_id IS NULL AND EXISTS (
        SELECT 1 FROM public.delivery_note_items dni JOIN public.products pr ON pr.id = dni.product_id
        WHERE dni.delivery_note_id = dn.id AND pr.item_type <> 'SERVICE') THEN
        RAISE EXCEPTION 'Pesanan % belum memiliki gudang pemenuhan. Ubah pesanan dan pilih gudang terlebih dahulu', so.order_number;
    END IF;

    SELECT id INTO v_txn_type FROM public.transaction_types WHERE code = 'SALE';

    FOR it IN SELECT * FROM public.delivery_note_items WHERE delivery_note_id = dn.id LOOP
        -- jumlah kirim tidak boleh melebihi sisa pesanan (DO terkonfirmasi lain dihitung)
        SELECT soi.quantity - COALESCE((
            SELECT sum(dni.quantity_delivered)
            FROM public.delivery_note_items dni
            JOIN public.delivery_notes d2 ON d2.id = dni.delivery_note_id
            WHERE dni.sales_order_item_id = soi.id AND d2.id <> dn.id AND d2.status NOT IN ('draft', 'cancelled')
        ), 0)
        INTO v_remaining
        FROM public.sales_order_items soi WHERE soi.id = it.sales_order_item_id;

        IF v_remaining IS NULL OR it.quantity_delivered > v_remaining THEN
            RAISE EXCEPTION 'Jumlah kirim melebihi sisa pesanan (sisa: %)', COALESCE(v_remaining, 0);
        END IF;

        SELECT (item_type = 'SERVICE') INTO v_is_service FROM public.products WHERE id = it.product_id;
        IF NOT COALESCE(v_is_service, false) THEN
            PERFORM public.adjust_inventory_stock(it.product_id, so.warehouse_id, -it.quantity_delivered);
            IF v_txn_type IS NOT NULL THEN
                INSERT INTO public.inventory_transactions (
                    transaction_type_id, transaction_number, product_id, from_location_id, quantity,
                    unit_cost, reference_type, reference_id, reference_number, created_by
                ) VALUES (
                    v_txn_type, dn.delivery_note_number, it.product_id, so.warehouse_id, it.quantity_delivered,
                    0, 'DELIVERY', dn.id, dn.delivery_note_number, auth.uid()
                );
            END IF;
        END IF;
    END LOOP;

    UPDATE public.delivery_notes
       SET status = 'confirmed', confirmed_at = now(), confirmed_by = auth.uid(),
           driver_user_id = p_driver_user_id, mechanic_user_id = p_mechanic_user_id,
           delivery_address = COALESCE(delivery_address, so.delivery_address)
     WHERE id = dn.id;

    INSERT INTO public.delivery_tasks (delivery_note_id, task_type, assignee_id)
    VALUES (dn.id, 'DELIVERY', p_driver_user_id)
    RETURNING id INTO v_task_id;

    UPDATE public.sales_orders SET status = 'processing' WHERE id = so.id AND status IN ('confirmed', 'pending', 'processing');

    -- Jurnal HPP/persediaan: gagal posting tidak boleh menggagalkan DO (akun belum disiapkan)
    BEGIN
        PERFORM public.post_delivery_note(dn.id);
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Posting jurnal DO % dilewati: %', dn.delivery_note_number, SQLERRM;
    END;

    RETURN v_task_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Foto bukti + posting POD + posting instalasi
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_act_on_task(p_task public.delivery_tasks) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT public.is_super_admin()
        OR public.has_perm('delivery.tasks.manage')
        OR (p_task.assignee_id = auth.uid()
            AND public.has_perm(CASE p_task.task_type WHEN 'DELIVERY' THEN 'delivery.tasks.post' ELSE 'delivery.installations.post' END))
$$;

CREATE OR REPLACE FUNCTION public.add_task_photo(p_task_id uuid, p_storage_path text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    t public.delivery_tasks;
    v_id uuid;
BEGIN
    SELECT * INTO t FROM public.delivery_tasks WHERE id = p_task_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Tugas tidak ditemukan'; END IF;
    IF NOT public.can_act_on_task(t) THEN RAISE EXCEPTION 'Tugas ini bukan milik Anda'; END IF;
    IF t.status <> 'pending' THEN RAISE EXCEPTION 'Tugas sudah diposting, foto tidak dapat diubah'; END IF;
    IF p_storage_path IS NULL OR p_storage_path NOT LIKE p_task_id::text || '/%' THEN
        RAISE EXCEPTION 'Lokasi berkas foto tidak valid';
    END IF;
    INSERT INTO public.delivery_task_photos (task_id, storage_path, uploaded_by)
    VALUES (p_task_id, p_storage_path, auth.uid()) RETURNING id INTO v_id;
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_task_photo(p_photo_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    t public.delivery_tasks;
BEGIN
    SELECT dt.* INTO t FROM public.delivery_tasks dt
    JOIN public.delivery_task_photos p ON p.task_id = dt.id WHERE p.id = p_photo_id;
    IF NOT FOUND THEN RETURN; END IF;
    IF NOT public.can_act_on_task(t) OR t.status <> 'pending' THEN
        RAISE EXCEPTION 'Foto tidak dapat dihapus';
    END IF;
    DELETE FROM public.delivery_task_photos WHERE id = p_photo_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.post_delivery_proof(p_task_id uuid, p_condition text, p_received_by text)
RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    t public.delivery_tasks;
    dn record;
    v_photos int;
    v_install_id uuid;
BEGIN
    SELECT * INTO t FROM public.delivery_tasks WHERE id = p_task_id FOR UPDATE;
    IF NOT FOUND OR t.task_type <> 'DELIVERY' THEN RAISE EXCEPTION 'Tugas pengiriman tidak ditemukan'; END IF;
    IF NOT public.can_act_on_task(t) THEN RAISE EXCEPTION 'Tugas ini bukan milik Anda'; END IF;
    IF t.status <> 'pending' THEN RAISE EXCEPTION 'POD sudah diposting'; END IF;
    IF COALESCE(btrim(p_condition), '') = '' THEN RAISE EXCEPTION 'Rincian kondisi pengiriman wajib diisi'; END IF;
    IF COALESCE(btrim(p_received_by), '') = '' THEN RAISE EXCEPTION 'Nama penerima wajib diisi'; END IF;

    SELECT count(*) INTO v_photos FROM public.delivery_task_photos WHERE task_id = t.id;
    IF v_photos < 1 THEN RAISE EXCEPTION 'Unggah minimal 1 foto bukti barang terkirim (maksimal 3)'; END IF;
    IF v_photos > 3 THEN RAISE EXCEPTION 'Maksimal 3 foto bukti'; END IF;

    SELECT * INTO dn FROM public.delivery_notes WHERE id = t.delivery_note_id FOR UPDATE;
    IF dn.status <> 'confirmed' THEN RAISE EXCEPTION 'DO % berstatus %, POD tidak dapat diposting', dn.delivery_note_number, dn.status; END IF;

    UPDATE public.delivery_tasks
       SET status = 'posted', condition_notes = btrim(p_condition), received_by = btrim(p_received_by),
           posted_at = now(), posted_by = auth.uid()
     WHERE id = t.id;

    UPDATE public.delivery_notes SET status = 'delivered' WHERE id = dn.id;
    UPDATE public.sales_orders SET status = 'shipped' WHERE id = dn.sales_order_id AND status IN ('processing', 'confirmed', 'shipped');

    -- tugas berpindah otomatis ke mekanik
    INSERT INTO public.delivery_tasks (delivery_note_id, task_type, assignee_id)
    VALUES (dn.id, 'INSTALLATION', dn.mechanic_user_id)
    ON CONFLICT (delivery_note_id, task_type) DO NOTHING
    RETURNING id INTO v_install_id;

    RETURN v_install_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.post_installation_result(p_task_id uuid, p_result text)
RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    t public.delivery_tasks;
    dn record;
    v_photos int;
    v_open int;
BEGIN
    SELECT * INTO t FROM public.delivery_tasks WHERE id = p_task_id FOR UPDATE;
    IF NOT FOUND OR t.task_type <> 'INSTALLATION' THEN RAISE EXCEPTION 'Tugas instalasi tidak ditemukan'; END IF;
    IF NOT public.can_act_on_task(t) THEN RAISE EXCEPTION 'Tugas ini bukan milik Anda'; END IF;
    IF t.status <> 'pending' THEN RAISE EXCEPTION 'Hasil pengerjaan sudah diposting'; END IF;
    IF COALESCE(btrim(p_result), '') = '' THEN RAISE EXCEPTION 'Rincian hasil pengerjaan wajib diisi'; END IF;

    SELECT count(*) INTO v_photos FROM public.delivery_task_photos WHERE task_id = t.id;
    IF v_photos < 1 THEN RAISE EXCEPTION 'Unggah minimal 1 foto bukti pengerjaan (maksimal 3)'; END IF;
    IF v_photos > 3 THEN RAISE EXCEPTION 'Maksimal 3 foto bukti'; END IF;

    SELECT * INTO dn FROM public.delivery_notes WHERE id = t.delivery_note_id FOR UPDATE;
    IF dn.status <> 'delivered' THEN RAISE EXCEPTION 'DO % belum berstatus terkirim (POD belum diposting)', dn.delivery_note_number; END IF;

    UPDATE public.delivery_tasks
       SET status = 'posted', condition_notes = btrim(p_result), posted_at = now(), posted_by = auth.uid()
     WHERE id = t.id;

    UPDATE public.delivery_notes SET status = 'completed' WHERE id = dn.id;

    -- pesanan selesai bila semua kuantitas sudah dikirim dan seluruh DO-nya selesai
    SELECT count(*) INTO v_open FROM public.sales_order_items soi
    WHERE soi.order_id = dn.sales_order_id
      AND soi.quantity > COALESCE((
            SELECT sum(dni.quantity_delivered) FROM public.delivery_note_items dni
            JOIN public.delivery_notes d ON d.id = dni.delivery_note_id
            WHERE dni.sales_order_item_id = soi.id AND d.status = 'completed'), 0);
    IF v_open = 0 THEN
        UPDATE public.sales_orders SET status = 'completed' WHERE id = dn.sales_order_id;
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Penjaga faktur: hanya setelah POD & instalasi diposting
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_guard_sales_invoice() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    dn record;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.status = 'void' THEN
        -- faktur dibatalkan: DO dapat difakturkan ulang
        UPDATE public.delivery_notes SET invoiced = false WHERE id = OLD.delivery_note_id;
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF NEW.delivery_note_id IS DISTINCT FROM OLD.delivery_note_id
           OR NEW.sales_order_id IS DISTINCT FROM OLD.sales_order_id THEN
            RAISE EXCEPTION 'Tautan faktur ke pesanan/DO tidak boleh diubah';
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.sales_order_id IS NULL OR NEW.delivery_note_id IS NULL THEN
        RAISE EXCEPTION 'Faktur harus terhubung dengan pesanan penjualan dan DO';
    END IF;

    SELECT * INTO dn FROM public.delivery_notes WHERE id = NEW.delivery_note_id FOR UPDATE;
    IF NOT FOUND OR dn.sales_order_id IS DISTINCT FROM NEW.sales_order_id THEN
        RAISE EXCEPTION 'DO tidak sesuai dengan pesanan penjualan faktur';
    END IF;
    IF dn.status <> 'completed' THEN
        RAISE EXCEPTION 'Faktur belum dapat diterbitkan: DO % berstatus % (POD dan instalasi mekanik harus sudah diposting)',
            dn.delivery_note_number, dn.status;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.delivery_tasks WHERE delivery_note_id = dn.id AND task_type = 'DELIVERY' AND status = 'posted')
       OR NOT EXISTS (SELECT 1 FROM public.delivery_tasks WHERE delivery_note_id = dn.id AND task_type = 'INSTALLATION' AND status = 'posted') THEN
        RAISE EXCEPTION 'POD dan instalasi mekanik harus sudah diposting sebelum faktur';
    END IF;
    IF dn.invoiced THEN
        RAISE EXCEPTION 'DO % sudah memiliki faktur', dn.delivery_note_number;
    END IF;
    IF NEW.customer_id IS DISTINCT FROM dn.customer_id THEN
        RAISE EXCEPTION 'Pelanggan faktur harus sama dengan pelanggan DO';
    END IF;

    UPDATE public.delivery_notes SET invoiced = true WHERE id = dn.id;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_sales_invoice ON public.sales_invoices;
CREATE TRIGGER trg_guard_sales_invoice BEFORE INSERT OR UPDATE ON public.sales_invoices
    FOR EACH ROW EXECUTE FUNCTION public.trg_guard_sales_invoice();

-- Daftar DO yang siap difakturkan
CREATE OR REPLACE VIEW public.v_invoiceable_deliveries WITH (security_invoker = true) AS
SELECT d.id AS delivery_note_id, d.delivery_note_number, d.sales_order_id, so.order_number,
       d.customer_id, c.name AS customer_name, d.delivery_date
FROM public.delivery_notes d
JOIN public.sales_orders so ON so.id = d.sales_order_id
LEFT JOIN public.customers c ON c.id = d.customer_id
WHERE d.status = 'completed' AND NOT d.invoiced;

-- ---------------------------------------------------------------------------
-- 9. Penyimpanan foto bukti (Supabase Storage) - hanya jika skema storage ada
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('storage.buckets') IS NOT NULL THEN
        INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES ('delivery-proofs', 'delivery-proofs', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
        ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 5242880,
            allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

        DROP POLICY IF EXISTS delivery_proofs_select ON storage.objects;
        DROP POLICY IF EXISTS delivery_proofs_insert ON storage.objects;
        DROP POLICY IF EXISTS delivery_proofs_delete ON storage.objects;
        CREATE POLICY delivery_proofs_select ON storage.objects FOR SELECT TO authenticated
            USING (bucket_id = 'delivery-proofs' AND public.is_active_user());
        CREATE POLICY delivery_proofs_insert ON storage.objects FOR INSERT TO authenticated
            WITH CHECK (bucket_id = 'delivery-proofs' AND (
                public.is_super_admin() OR public.has_module_write(ARRAY['delivery'])));
        CREATE POLICY delivery_proofs_delete ON storage.objects FOR DELETE TO authenticated
            USING (bucket_id = 'delivery-proofs' AND (
                public.is_super_admin() OR public.has_module_write(ARRAY['delivery'])));
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 10. Terapkan ulang RLS standar (mencakup tabel baru) + GRANT
-- ---------------------------------------------------------------------------
SELECT public.apply_standard_rls();
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT ON public.v_invoiceable_deliveries TO authenticated, service_role;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT  EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;
