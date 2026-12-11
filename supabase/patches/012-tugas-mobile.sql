-- ============================================================================
-- NB Projects ERP - Patch 012: Tugas pengiriman/instalasi sampai ke aplikasi mobile
-- Jalankan SETELAH patch 005-011. Idempoten.
--
-- Masalah yang diperbaiki
--   1. Peran "Driver" (FLEET_DRIVER) tidak punya izin delivery.tasks.* dan tidak bisa dipilih
--      sebagai pengirim, sehingga surat jalan tidak pernah sampai ke akun Driver.
--   2. confirm_delivery_note menerima mekanik kosong -> tugas instalasi dibuat tanpa petugas
--      dan tidak muncul di akun mana pun (alur macet sebelum faktur).
--   3. Petugas yang dipilih tidak diperiksa perannya/status aktifnya.
--   4. Data lama: tugas instalasi tanpa petugas padahal DO sudah punya mekanik, dan tugas yang
--      hilang pada DO terkonfirmasi/terkirim.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Izin tugas untuk peran Driver (dan konsistensi bila sinkronisasi izin dijalankan ulang)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.grant_workflow_role_permissions() RETURNS void
    LANGUAGE sql SECURITY DEFINER SET search_path = public
    AS $$
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT r.id, p.id
    FROM public.roles r
    JOIN public.permissions p ON p.permission_code = ANY (
        CASE r.role_code
            WHEN 'DELIVERY_DRIVER' THEN ARRAY['delivery.tasks.view', 'delivery.tasks.post', 'dashboard.overview.view']
            WHEN 'FLEET_DRIVER'    THEN ARRAY['delivery.tasks.view', 'delivery.tasks.post']
            WHEN 'MECHANIC'        THEN ARRAY['delivery.installations.view', 'delivery.installations.post', 'dashboard.overview.view']
            WHEN 'MANAGER'         THEN ARRAY['delivery.tasks.view', 'delivery.tasks.post', 'delivery.tasks.manage', 'delivery.installations.view', 'delivery.installations.post']
            ELSE ARRAY[]::text[]
        END)
    WHERE NOT EXISTS (SELECT 1 FROM public.role_permissions x WHERE x.role_id = r.id AND x.permission_id = p.id);
$$;
SELECT public.grant_workflow_role_permissions();

-- ---------------------------------------------------------------------------
-- 2. Konfirmasi DO: mekanik wajib, petugas diperiksa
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
    -- Mekanik wajib: tanpa mekanik, tugas instalasi akan dibuat tanpa petugas sehingga tidak
    -- muncul di aplikasi siapa pun dan faktur tidak pernah bisa diterbitkan.
    IF p_mechanic_user_id IS NULL THEN RAISE EXCEPTION 'Pilih mekanik untuk tugas instalasi'; END IF;

    -- Petugas harus pengguna aktif dengan peran yang sesuai (Pengirim atau Driver; Mekanik)
    IF NOT EXISTS (
        SELECT 1 FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id AND COALESCE(r.is_active, true)
        JOIN public.user_profiles up ON up.id = ur.user_id AND COALESCE(up.is_active, true)
        WHERE ur.user_id = p_driver_user_id AND r.role_code IN ('DELIVERY_DRIVER', 'FLEET_DRIVER')
    ) THEN
        RAISE EXCEPTION 'Pengirim yang dipilih tidak aktif atau tidak berperan Pengirim/Driver';
    END IF;
    IF NOT EXISTS (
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
-- 3. Posting POD: DO tanpa mekanik tidak boleh lolos diam-diam
-- ---------------------------------------------------------------------------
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
    IF dn.mechanic_user_id IS NULL THEN
        RAISE EXCEPTION 'DO % belum memiliki mekanik. Minta admin menentukan mekanik pada DO ini sebelum POD diposting', dn.delivery_note_number;
    END IF;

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

-- ---------------------------------------------------------------------------
-- 4. Perbaikan data lama
-- ---------------------------------------------------------------------------
-- a. Tugas instalasi tanpa petugas padahal DO sudah punya mekanik
UPDATE public.delivery_tasks t
   SET assignee_id = d.mechanic_user_id
  FROM public.delivery_notes d
 WHERE t.delivery_note_id = d.id AND t.task_type = 'INSTALLATION'
   AND t.status = 'pending' AND t.assignee_id IS NULL AND d.mechanic_user_id IS NOT NULL;

-- b. DO terkonfirmasi yang tugas pengirimannya hilang
INSERT INTO public.delivery_tasks (delivery_note_id, task_type, assignee_id)
SELECT d.id, 'DELIVERY', d.driver_user_id
  FROM public.delivery_notes d
 WHERE d.status = 'confirmed' AND d.driver_user_id IS NOT NULL AND NOT d.is_legacy
   AND NOT EXISTS (SELECT 1 FROM public.delivery_tasks t WHERE t.delivery_note_id = d.id AND t.task_type = 'DELIVERY')
ON CONFLICT (delivery_note_id, task_type) DO NOTHING;

-- c. DO terkirim (POD sudah diposting) yang tugas instalasinya hilang
INSERT INTO public.delivery_tasks (delivery_note_id, task_type, assignee_id)
SELECT d.id, 'INSTALLATION', d.mechanic_user_id
  FROM public.delivery_notes d
 WHERE d.status = 'delivered' AND d.mechanic_user_id IS NOT NULL AND NOT d.is_legacy
   AND NOT EXISTS (SELECT 1 FROM public.delivery_tasks t WHERE t.delivery_note_id = d.id AND t.task_type = 'INSTALLATION')
ON CONFLICT (delivery_note_id, task_type) DO NOTHING;

GRANT EXECUTE ON FUNCTION public.confirm_delivery_note(uuid, uuid, uuid), public.post_delivery_proof(uuid, text, text),
    public.grant_workflow_role_permissions() TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.confirm_delivery_note(uuid, uuid, uuid), public.post_delivery_proof(uuid, text, text),
    public.grant_workflow_role_permissions() FROM PUBLIC, anon;
