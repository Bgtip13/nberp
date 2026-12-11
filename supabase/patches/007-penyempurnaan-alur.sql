-- ============================================================================
-- NB Projects ERP - Patch 007: Penyempurnaan alur penjualan
-- Jalankan SETELAH 005 dan 006. Idempoten.
--   1. Gudang pesanan = COALESCE(warehouse_id, location_id) (konsisten dgn post_delivery_note)
--   2. Pembatalan DO (stok & jurnal dikembalikan, tugas dibatalkan)
--   3. Ganti pengirim / mekanik pada tugas yang belum diposting
--   4. Migrasi data lama (DO berstatus shipped/delivered, faktur tanpa DO)
--   5. Izin dasar peran Pengirim/Mekanik tidak bergantung pada urutan sinkronisasi
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Kolom bantu
-- ---------------------------------------------------------------------------
ALTER TABLE public.delivery_notes
    ADD COLUMN IF NOT EXISTS is_legacy boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
    ADD COLUMN IF NOT EXISTS cancel_reason text;

-- Pajak per baris pada item pesanan (sebelumnya hanya total pajak yang tersimpan sehingga
-- pajak hilang saat pesanan dibuka kembali untuk diubah)
ALTER TABLE public.sales_order_items ADD COLUMN IF NOT EXISTS tax_percentage numeric(5,2) NOT NULL DEFAULT 0;

-- ---------------------------------------------------------------------------
-- 1. Konversi penawaran: isi warehouse_id DAN location_id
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
        warehouse_id, location_id, order_type
    ) VALUES (
        q.customer_id, q.id, CURRENT_DATE, 'confirmed', 'UNPAID', q.subtotal, q.tax_amount,
        q.discount_amount, q.shipping_charges, q.total_amount, 0, q.notes, q.term_and_conditions,
        p_warehouse_id, p_warehouse_id, 'B2B'
    ) RETURNING id INTO v_order_id;

    INSERT INTO public.sales_order_items (order_id, product_id, quantity, unit_price, discount_percentage, tax_percentage)
    SELECT v_order_id, i.product_id, i.quantity, i.unit_price, COALESCE(i.discount_percentage, 0), COALESCE(i.tax_percentage, 0)
    FROM public.sales_quotation_items i
    WHERE i.quotation_id = q.id AND i.product_id IS NOT NULL;

    UPDATE public.sales_quotations SET status = 'converted' WHERE id = q.id;
    RETURN v_order_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1b. confirm_delivery_note: gudang = COALESCE(warehouse_id, location_id)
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
    v_wh uuid;
    v_txn_type uuid;
    v_task_id uuid;
    v_remaining numeric;
    v_is_service boolean;
    v_post json;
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

    v_wh := COALESCE(so.warehouse_id, so.location_id);
    IF v_wh IS NULL AND EXISTS (
        SELECT 1 FROM public.delivery_note_items dni JOIN public.products pr ON pr.id = dni.product_id
        WHERE dni.delivery_note_id = dn.id AND pr.item_type <> 'SERVICE') THEN
        RAISE EXCEPTION 'Pesanan % belum memiliki gudang pemenuhan. Ubah pesanan dan pilih gudang terlebih dahulu', so.order_number;
    END IF;

    SELECT id INTO v_txn_type FROM public.transaction_types WHERE code = 'SALE';

    FOR it IN SELECT * FROM public.delivery_note_items WHERE delivery_note_id = dn.id LOOP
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
            PERFORM public.adjust_inventory_stock(it.product_id, v_wh, -it.quantity_delivered);
            IF v_txn_type IS NOT NULL THEN
                INSERT INTO public.inventory_transactions (
                    transaction_type_id, transaction_number, product_id, from_location_id, quantity,
                    unit_cost, reference_type, reference_id, reference_number, created_by
                ) VALUES (
                    v_txn_type, dn.delivery_note_number, it.product_id, v_wh, it.quantity_delivered,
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

    -- post_delivery_note tidak melempar error, ia mengembalikan {success:false}. Jurnal yang gagal
    -- (mis. akun HPP belum ada) tidak boleh menggagalkan DO, tetapi harus terlihat.
    v_post := public.post_delivery_note(dn.id);
    IF COALESCE((v_post ->> 'success')::boolean, false) IS NOT TRUE THEN
        RAISE WARNING 'Jurnal DO % tidak terbentuk: %', dn.delivery_note_number, v_post ->> 'error';
    END IF;

    RETURN v_task_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Pembatalan DO
--    Boleh: draft, atau confirmed selama POD belum diposting.
--    Setelah POD diposting barang sudah di tangan pelanggan -> gunakan Retur Penjualan.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_delivery_note(p_delivery_note_id uuid, p_reason text)
RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
    AS $$
DECLARE
    dn record;
    so record;
    it record;
    v_wh uuid;
    v_txn_type uuid;
    v_je record;
    v_new_je uuid;
BEGIN
    IF NOT public.has_module_write(ARRAY['sales']) THEN
        RAISE EXCEPTION 'Anda tidak berhak membatalkan perintah pengiriman';
    END IF;
    IF COALESCE(btrim(p_reason), '') = '' THEN RAISE EXCEPTION 'Alasan pembatalan wajib diisi'; END IF;

    SELECT * INTO dn FROM public.delivery_notes WHERE id = p_delivery_note_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'DO tidak ditemukan'; END IF;
    IF dn.status NOT IN ('draft', 'confirmed') THEN
        RAISE EXCEPTION 'DO % berstatus %. DO yang barangnya sudah terkirim tidak dapat dibatalkan, gunakan Retur Penjualan', dn.delivery_note_number, dn.status;
    END IF;
    IF dn.invoiced THEN RAISE EXCEPTION 'DO sudah memiliki faktur'; END IF;

    IF dn.status = 'confirmed' THEN
        SELECT * INTO so FROM public.sales_orders WHERE id = dn.sales_order_id FOR UPDATE;
        v_wh := COALESCE(so.warehouse_id, so.location_id);
        SELECT id INTO v_txn_type FROM public.transaction_types WHERE code = 'SALE';

        -- kembalikan stok barang fisik
        FOR it IN
            SELECT dni.product_id, dni.quantity_delivered
            FROM public.delivery_note_items dni JOIN public.products p ON p.id = dni.product_id
            WHERE dni.delivery_note_id = dn.id AND p.item_type <> 'SERVICE'
        LOOP
            PERFORM public.adjust_inventory_stock(it.product_id, v_wh, it.quantity_delivered);
            IF v_txn_type IS NOT NULL THEN
                INSERT INTO public.inventory_transactions (
                    transaction_type_id, transaction_number, product_id, to_location_id, quantity,
                    unit_cost, reference_type, reference_id, reference_number, notes, created_by
                ) VALUES (
                    v_txn_type, 'BATAL-' || dn.delivery_note_number, it.product_id, v_wh, it.quantity_delivered,
                    0, 'DELIVERY_CANCEL', dn.id, dn.delivery_note_number, 'Pembatalan DO: ' || btrim(p_reason), auth.uid()
                );
            END IF;
        END LOOP;

        -- jurnal pembalik (debit/kredit ditukar) bila jurnal DO pernah terbentuk
        SELECT * INTO v_je FROM public.journal_entries
         WHERE reference_type = 'DELIVERY_NOTE' AND reference_id = dn.id AND status = 'posted' LIMIT 1;
        IF FOUND THEN
            INSERT INTO public.journal_entries (
                journal_number, journal_type, journal_date, fiscal_year_id, reference_type, reference_id,
                reference_number, narration, total_debit, total_credit, status, posted_at, posted_by
            ) VALUES (
                'JE-DNX-' || dn.delivery_note_number, 'AUTO', CURRENT_DATE, v_je.fiscal_year_id,
                'DELIVERY_NOTE_CANCEL', dn.id, 'JE-DNX-' || dn.delivery_note_number,
                'Pembalik jurnal DO ' || dn.delivery_note_number, v_je.total_credit, v_je.total_debit,
                'posted', now(), auth.uid()
            ) RETURNING id INTO v_new_je;
            INSERT INTO public.journal_entry_lines (journal_entry_id, account_id, debit_amount, credit_amount, description)
            SELECT v_new_je, account_id, credit_amount, debit_amount, 'Pembalik: ' || COALESCE(description, '')
            FROM public.journal_entry_lines WHERE journal_entry_id = v_je.id;
        END IF;

        UPDATE public.delivery_tasks SET status = 'cancelled' WHERE delivery_note_id = dn.id AND status = 'pending';
    END IF;

    UPDATE public.delivery_notes
       SET status = 'cancelled', cancelled_at = now(), cancel_reason = btrim(p_reason)
     WHERE id = dn.id;

    -- pesanan kembali dapat dikirim bila tidak ada DO aktif lain
    UPDATE public.sales_orders so2 SET status = 'confirmed'
     WHERE so2.id = dn.sales_order_id AND so2.status IN ('processing', 'shipped')
       AND NOT EXISTS (SELECT 1 FROM public.delivery_notes d
                       WHERE d.sales_order_id = so2.id AND d.id <> dn.id AND d.status NOT IN ('cancelled'));
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Ganti pengirim / mekanik (tugas yang belum diposting)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reassign_delivery_task(p_task_id uuid, p_new_assignee uuid)
RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    t public.delivery_tasks;
BEGIN
    IF NOT (public.is_super_admin() OR public.has_perm('delivery.tasks.manage') OR public.has_module_write(ARRAY['sales'])) THEN
        RAISE EXCEPTION 'Anda tidak berhak mengganti petugas';
    END IF;
    IF p_new_assignee IS NULL THEN RAISE EXCEPTION 'Pilih petugas pengganti'; END IF;
    SELECT * INTO t FROM public.delivery_tasks WHERE id = p_task_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Tugas tidak ditemukan'; END IF;
    IF t.status <> 'pending' THEN RAISE EXCEPTION 'Tugas sudah %; petugas tidak dapat diganti', t.status; END IF;

    UPDATE public.delivery_tasks SET assignee_id = p_new_assignee WHERE id = t.id;
    IF t.task_type = 'DELIVERY' THEN
        UPDATE public.delivery_notes SET driver_user_id = p_new_assignee WHERE id = t.delivery_note_id;
    ELSE
        UPDATE public.delivery_notes SET mechanic_user_id = p_new_assignee WHERE id = t.delivery_note_id;
    END IF;
END;
$$;

-- Mekanik dapat diganti juga sebelum tugas instalasinya dibuat (saat POD belum diposting)
CREATE OR REPLACE FUNCTION public.set_delivery_mechanic(p_delivery_note_id uuid, p_mechanic uuid)
RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
BEGIN
    IF NOT (public.is_super_admin() OR public.has_perm('delivery.tasks.manage') OR public.has_module_write(ARRAY['sales'])) THEN
        RAISE EXCEPTION 'Anda tidak berhak mengganti petugas';
    END IF;
    UPDATE public.delivery_notes SET mechanic_user_id = p_mechanic
     WHERE id = p_delivery_note_id AND status IN ('draft', 'confirmed');
    UPDATE public.delivery_tasks SET assignee_id = p_mechanic
     WHERE delivery_note_id = p_delivery_note_id AND task_type = 'INSTALLATION' AND status = 'pending';
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Penjaga faktur: dukung DO lama (is_legacy) dan penautan ulang terkendali
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_guard_sales_invoice() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    dn record;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.status = 'void' THEN
        UPDATE public.delivery_notes SET invoiced = false WHERE id = OLD.delivery_note_id;
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF (NEW.delivery_note_id IS DISTINCT FROM OLD.delivery_note_id
            OR NEW.sales_order_id IS DISTINCT FROM OLD.sales_order_id)
           AND COALESCE(current_setting('app.allow_relink', true), '') <> 'on' THEN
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
    IF NOT dn.is_legacy AND (
        NOT EXISTS (SELECT 1 FROM public.delivery_tasks WHERE delivery_note_id = dn.id AND task_type = 'DELIVERY' AND status = 'posted')
        OR NOT EXISTS (SELECT 1 FROM public.delivery_tasks WHERE delivery_note_id = dn.id AND task_type = 'INSTALLATION' AND status = 'posted')) THEN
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

-- Migrasi data lama. p_apply=false hanya melaporkan jumlah (dry-run).
--  a. DO berstatus shipped/delivered tanpa tugas -> is_legacy, status completed
--  b. Faktur lama yang pesanannya punya TEPAT satu DO aktif -> ditautkan ke DO itu, DO ditandai invoiced
CREATE OR REPLACE FUNCTION public.migrate_legacy_deliveries(p_apply boolean DEFAULT false)
RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    v_dn int; v_inv int; v_unlinked int;
BEGIN
    IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Hanya Super Admin yang dapat menjalankan migrasi'; END IF;

    SELECT count(*) INTO v_dn FROM public.delivery_notes d
     WHERE d.status IN ('shipped', 'delivered')
       AND NOT EXISTS (SELECT 1 FROM public.delivery_tasks t WHERE t.delivery_note_id = d.id);

    SELECT count(*) INTO v_inv FROM public.sales_invoices i
     WHERE i.delivery_note_id IS NULL AND i.sales_order_id IS NOT NULL
       AND (SELECT count(*) FROM public.delivery_notes d WHERE d.sales_order_id = i.sales_order_id AND d.status <> 'cancelled') = 1;

    SELECT count(*) INTO v_unlinked FROM public.sales_invoices i
     WHERE i.delivery_note_id IS NULL
       AND (i.sales_order_id IS NULL
            OR (SELECT count(*) FROM public.delivery_notes d WHERE d.sales_order_id = i.sales_order_id AND d.status <> 'cancelled') <> 1);

    IF p_apply THEN
        UPDATE public.delivery_notes d SET status = 'completed', is_legacy = true
         WHERE d.status IN ('shipped', 'delivered')
           AND NOT EXISTS (SELECT 1 FROM public.delivery_tasks t WHERE t.delivery_note_id = d.id);

        PERFORM set_config('app.allow_relink', 'on', true);
        UPDATE public.sales_invoices i
           SET delivery_note_id = d.id
          FROM public.delivery_notes d
         WHERE i.delivery_note_id IS NULL AND i.sales_order_id = d.sales_order_id AND d.status <> 'cancelled'
           AND (SELECT count(*) FROM public.delivery_notes d2 WHERE d2.sales_order_id = i.sales_order_id AND d2.status <> 'cancelled') = 1;
        UPDATE public.delivery_notes d SET invoiced = true
         WHERE EXISTS (SELECT 1 FROM public.sales_invoices i WHERE i.delivery_note_id = d.id AND COALESCE(i.status, '') <> 'void');
    END IF;

    RETURN jsonb_build_object(
        'applied', p_apply,
        'delivery_notes_to_mark_legacy', v_dn,
        'invoices_linkable_to_single_do', v_inv,
        'invoices_left_unlinked_manual_review', v_unlinked
    );
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Izin dasar peran: dibuat langsung (tidak menunggu sinkronisasi dari aplikasi)
-- ---------------------------------------------------------------------------
INSERT INTO public.permissions (module, resource, action, permission_code, description) VALUES
    ('dashboard', 'overview', 'view', 'dashboard.overview.view', 'Dashboard - Ringkasan: Lihat')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.grant_workflow_role_permissions() RETURNS void
    LANGUAGE sql SECURITY DEFINER SET search_path = public
    AS $$
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT r.id, p.id
    FROM public.roles r
    JOIN public.permissions p ON p.permission_code = ANY (
        CASE r.role_code
            WHEN 'DELIVERY_DRIVER' THEN ARRAY['delivery.tasks.view', 'delivery.tasks.post', 'dashboard.overview.view']
            WHEN 'MECHANIC'        THEN ARRAY['delivery.installations.view', 'delivery.installations.post', 'dashboard.overview.view']
            WHEN 'MANAGER'         THEN ARRAY['delivery.tasks.view', 'delivery.tasks.post', 'delivery.tasks.manage', 'delivery.installations.view', 'delivery.installations.post']
            ELSE ARRAY[]::text[]
        END)
    WHERE NOT EXISTS (SELECT 1 FROM public.role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id);
$$;
SELECT public.grant_workflow_role_permissions();

GRANT EXECUTE ON FUNCTION public.cancel_delivery_note(uuid, text), public.reassign_delivery_task(uuid, uuid),
    public.set_delivery_mechanic(uuid, uuid), public.migrate_legacy_deliveries(boolean),
    public.grant_workflow_role_permissions() TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.cancel_delivery_note(uuid, text), public.reassign_delivery_task(uuid, uuid),
    public.set_delivery_mechanic(uuid, uuid), public.migrate_legacy_deliveries(boolean),
    public.grant_workflow_role_permissions() FROM PUBLIC, anon;
