-- ============================================================================
-- NB Projects ERP - Patch 013: Ekspedisi luar & pengisian manual oleh admin
-- Jalankan SETELAH patch 012. Idempoten. Bila patch 006/007/012 dijalankan ulang,
-- jalankan lagi patch ini.
-- ============================================================================
ALTER TABLE public.delivery_notes
    ADD COLUMN IF NOT EXISTS delivery_method text NOT NULL DEFAULT 'INTERNAL' CHECK (delivery_method IN ('INTERNAL','EXTERNAL')),
    ADD COLUMN IF NOT EXISTS courier_name text,
    ADD COLUMN IF NOT EXISTS needs_installation boolean NOT NULL DEFAULT true;
ALTER TABLE public.delivery_tasks
    ADD COLUMN IF NOT EXISTS is_manual boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS performed_at date,
    ADD COLUMN IF NOT EXISTS performed_by_name text;

-- "Admin" = boleh mengisi bukti atas nama pengirim/mekanik
CREATE OR REPLACE FUNCTION public.can_manage_delivery() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$ SELECT public.is_super_admin() OR public.has_perm('delivery.tasks.manage') OR public.has_perm('sales.deliveries.update') $$;

CREATE OR REPLACE FUNCTION public.can_act_on_task(p_task public.delivery_tasks) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT public.can_manage_delivery()
        OR (p_task.assignee_id = auth.uid()
            AND public.has_perm(CASE p_task.task_type WHEN 'DELIVERY' THEN 'delivery.tasks.post' ELSE 'delivery.installations.post' END))
$$;


-- Helper internal (tidak boleh dipanggil langsung dari aplikasi)
CREATE OR REPLACE FUNCTION public._complete_delivery(p_dn uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    v_so uuid;
BEGIN
    UPDATE public.delivery_notes SET status = 'completed' WHERE id = p_dn RETURNING sales_order_id INTO v_so;
    UPDATE public.sales_orders SET status = 'shipped' WHERE id = v_so AND status IN ('processing', 'confirmed');
    IF NOT EXISTS (
        SELECT 1 FROM public.sales_order_items soi
        WHERE soi.order_id = v_so AND soi.quantity > COALESCE((
            SELECT sum(dni.quantity_delivered) FROM public.delivery_note_items dni
            JOIN public.delivery_notes d ON d.id = dni.delivery_note_id
            WHERE dni.sales_order_item_id = soi.id AND d.status = 'completed'), 0)
    ) THEN
        UPDATE public.sales_orders SET status = 'completed' WHERE id = v_so;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public._after_pod(p_dn uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    dn record;
    v_id uuid;
BEGIN
    SELECT * INTO dn FROM public.delivery_notes WHERE id = p_dn;
    IF NOT dn.needs_installation THEN
        PERFORM public._complete_delivery(p_dn);
        RETURN NULL;
    END IF;
    UPDATE public.delivery_notes SET status = 'delivered' WHERE id = p_dn;
    UPDATE public.sales_orders SET status = 'shipped' WHERE id = dn.sales_order_id AND status IN ('processing', 'confirmed');
    INSERT INTO public.delivery_tasks (delivery_note_id, task_type, assignee_id)
    VALUES (p_dn, 'INSTALLATION', dn.mechanic_user_id)
    ON CONFLICT (delivery_note_id, task_type) DO NOTHING
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$$;

DROP FUNCTION IF EXISTS public.confirm_delivery_note(uuid, uuid, uuid);
CREATE OR REPLACE FUNCTION public.confirm_delivery_note(
    p_delivery_note_id uuid, p_driver_user_id uuid, p_mechanic_user_id uuid DEFAULT NULL,
    p_method text DEFAULT 'INTERNAL', p_courier_name text DEFAULT NULL,
    p_tracking_number text DEFAULT NULL, p_needs_installation boolean DEFAULT true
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
    IF p_method NOT IN ('INTERNAL', 'EXTERNAL') THEN RAISE EXCEPTION 'Metode pengiriman tidak dikenal'; END IF;
    IF p_method = 'EXTERNAL' THEN
        IF COALESCE(btrim(p_courier_name), '') = '' THEN RAISE EXCEPTION 'Nama ekspedisi wajib diisi'; END IF;
        p_driver_user_id := NULL;
    ELSE
        IF p_driver_user_id IS NULL THEN RAISE EXCEPTION 'Pilih pengirim untuk tugas pengiriman'; END IF;
        IF p_needs_installation AND p_mechanic_user_id IS NULL THEN RAISE EXCEPTION 'Pilih mekanik untuk tugas instalasi'; END IF;
    END IF;
    IF NOT p_needs_installation THEN p_mechanic_user_id := NULL; END IF;

    -- Petugas harus pengguna aktif dengan peran yang sesuai (Pengirim atau Driver; Mekanik)
    IF p_driver_user_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id AND COALESCE(r.is_active, true)
        JOIN public.user_profiles up ON up.id = ur.user_id AND COALESCE(up.is_active, true)
        WHERE ur.user_id = p_driver_user_id AND r.role_code IN ('DELIVERY_DRIVER', 'FLEET_DRIVER')
    ) THEN
        RAISE EXCEPTION 'Pengirim yang dipilih tidak aktif atau tidak berperan Pengirim/Driver';
    END IF;
    IF p_mechanic_user_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id AND COALESCE(r.is_active, true)
        JOIN public.user_profiles up ON up.id = ur.user_id AND COALESCE(up.is_active, true)
        WHERE ur.user_id = p_mechanic_user_id AND r.role_code = 'MECHANIC'
    ) THEN
        RAISE EXCEPTION 'Mekanik yang dipilih tidak aktif atau tidak berperan Mekanik';
    END IF;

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
           delivery_method = p_method, needs_installation = p_needs_installation,
           courier_name = CASE WHEN p_method = 'EXTERNAL' THEN btrim(p_courier_name) END,
           tracking_number = COALESCE(NULLIF(btrim(p_tracking_number), ''), tracking_number),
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
    IF dn.needs_installation AND dn.delivery_method = 'INTERNAL' AND dn.mechanic_user_id IS NULL THEN
        RAISE EXCEPTION 'DO % belum memiliki mekanik. Minta admin menentukan mekanik pada DO ini sebelum POD diposting', dn.delivery_note_number;
    END IF;

    UPDATE public.delivery_tasks
       SET status = 'posted', condition_notes = btrim(p_condition), received_by = btrim(p_received_by),
           posted_at = now(), posted_by = auth.uid()
     WHERE id = t.id;

    RETURN public._after_pod(dn.id);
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

    PERFORM public._complete_delivery(dn.id);
END;
$$;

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
        OR (dn.needs_installation AND NOT EXISTS (SELECT 1 FROM public.delivery_tasks WHERE delivery_note_id = dn.id AND task_type = 'INSTALLATION' AND status = 'posted'))) THEN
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


-- Pengisian manual oleh admin: foto opsional, tanggal kejadian dicatat
CREATE OR REPLACE FUNCTION public.post_task_manual(
    p_task_id uuid, p_date date, p_notes text, p_person text DEFAULT NULL,
    p_courier_name text DEFAULT NULL, p_tracking_number text DEFAULT NULL
) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    t public.delivery_tasks;
    dn record;
    v_pod_date date;
BEGIN
    IF NOT public.can_manage_delivery() THEN RAISE EXCEPTION 'Anda tidak berhak mengisi bukti secara manual'; END IF;
    SELECT * INTO t FROM public.delivery_tasks WHERE id = p_task_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Tugas tidak ditemukan'; END IF;
    IF t.status <> 'pending' THEN RAISE EXCEPTION 'Tugas sudah diposting atau dibatalkan'; END IF;
    SELECT * INTO dn FROM public.delivery_notes WHERE id = t.delivery_note_id FOR UPDATE;
    IF p_date IS NULL OR p_date > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
        RAISE EXCEPTION 'Tanggal wajib diisi dan tidak boleh di masa depan';
    END IF;

    IF t.task_type = 'DELIVERY' THEN
        IF dn.status <> 'confirmed' THEN RAISE EXCEPTION 'DO % berstatus %, bukti kirim tidak dapat diisi', dn.delivery_note_number, dn.status; END IF;
        IF COALESCE(btrim(p_person), '') = '' THEN RAISE EXCEPTION 'Nama penerima wajib diisi'; END IF;
        UPDATE public.delivery_notes
           SET courier_name = COALESCE(NULLIF(btrim(p_courier_name), ''), courier_name),
               tracking_number = COALESCE(NULLIF(btrim(p_tracking_number), ''), tracking_number)
         WHERE id = dn.id;
    ELSE
        IF dn.status <> 'delivered' THEN RAISE EXCEPTION 'Bukti kirim DO % belum diisi', dn.delivery_note_number; END IF;
        SELECT COALESCE(performed_at, (posted_at AT TIME ZONE 'Asia/Jakarta')::date) INTO v_pod_date
          FROM public.delivery_tasks WHERE delivery_note_id = dn.id AND task_type = 'DELIVERY';
        IF p_date < v_pod_date THEN RAISE EXCEPTION 'Tanggal instalasi tidak boleh sebelum tanggal barang diterima'; END IF;
    END IF;

    UPDATE public.delivery_tasks
       SET status = 'posted', is_manual = true, performed_at = p_date,
           condition_notes = COALESCE(NULLIF(btrim(p_notes), ''), 'Diisi manual oleh admin'),
           received_by = CASE WHEN t.task_type = 'DELIVERY' THEN btrim(p_person) END,
           performed_by_name = CASE WHEN t.task_type = 'INSTALLATION' THEN NULLIF(btrim(p_person), '') END,
           posted_at = now(), posted_by = auth.uid()
     WHERE id = t.id;

    IF t.task_type = 'DELIVERY' THEN PERFORM public._after_pod(dn.id);
    ELSE PERFORM public._complete_delivery(dn.id);
    END IF;
END;
$$;

DO $$
BEGIN
    IF to_regclass('storage.objects') IS NOT NULL THEN
        DROP POLICY IF EXISTS delivery_proofs_admin_insert ON storage.objects;
        DROP POLICY IF EXISTS delivery_proofs_admin_delete ON storage.objects;
        CREATE POLICY delivery_proofs_admin_insert ON storage.objects FOR INSERT TO authenticated
            WITH CHECK (bucket_id = 'delivery-proofs' AND public.can_manage_delivery());
        CREATE POLICY delivery_proofs_admin_delete ON storage.objects FOR DELETE TO authenticated
            USING (bucket_id = 'delivery-proofs' AND public.can_manage_delivery());
    END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public._complete_delivery(uuid), public._after_pod(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.can_manage_delivery(), public.post_task_manual(uuid, date, text, text, text, text),
    public.confirm_delivery_note(uuid, uuid, uuid, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_delivery(), public.post_task_manual(uuid, date, text, text, text, text),
    public.confirm_delivery_note(uuid, uuid, uuid, text, text, text, boolean) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';
