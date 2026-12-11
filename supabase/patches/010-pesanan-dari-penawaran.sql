-- ============================================================================
-- NB Projects ERP - Patch 010: Pesanan Penjualan dibuat dari Penawaran
-- Jalankan SETELAH 009. Idempoten.
--   1. Deskripsi per baris pada item pesanan (ikut tersalin dari penawaran)
--   2. Status penawaran mengikuti pesanan yang menautnya
-- ============================================================================

ALTER TABLE public.sales_order_items ADD COLUMN IF NOT EXISTS description text;

CREATE OR REPLACE FUNCTION public.trg_sync_quotation_status() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    v_old uuid;
    v_new uuid;
    q record;
BEGIN
    -- pesanan yang dibatalkan dianggap tidak menaut penawaran
    IF TG_OP <> 'INSERT' THEN
        IF OLD.status <> 'cancelled' THEN v_old := OLD.quotation_id; END IF;
    END IF;
    IF TG_OP <> 'DELETE' THEN
        IF NEW.status <> 'cancelled' THEN v_new := NEW.quotation_id; END IF;
    END IF;
    IF v_old IS NOT DISTINCT FROM v_new THEN RETURN NULL; END IF;

    IF v_new IS NOT NULL THEN
        SELECT * INTO q FROM public.sales_quotations WHERE id = v_new FOR UPDATE;
        IF q.status IN ('converted', 'rejected', 'expired') THEN
            RAISE EXCEPTION 'Penawaran % berstatus % dan tidak dapat dijadikan pesanan', q.quotation_number, q.status;
        END IF;
        UPDATE public.sales_quotations SET status = 'converted' WHERE id = v_new;
    END IF;

    -- pesanan dibatalkan/dihapus: penawaran dapat dipakai lagi
    IF v_old IS NOT NULL THEN
        UPDATE public.sales_quotations SET status = 'pending'
         WHERE id = v_old AND status = 'converted'
           AND NOT EXISTS (SELECT 1 FROM public.sales_orders o WHERE o.quotation_id = v_old AND o.status <> 'cancelled');
    END IF;
    RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.trg_sync_quotation_status() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS trg_sync_quotation_status ON public.sales_orders;
CREATE TRIGGER trg_sync_quotation_status AFTER INSERT OR UPDATE OR DELETE ON public.sales_orders
    FOR EACH ROW EXECUTE FUNCTION public.trg_sync_quotation_status();

-- Konversi langsung (tombol "Jadikan Pesanan") juga menyalin deskripsi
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

    INSERT INTO public.sales_order_items (order_id, product_id, description, quantity, unit_price, discount_percentage, tax_percentage)
    SELECT v_order_id, i.product_id, i.description, i.quantity, i.unit_price, COALESCE(i.discount_percentage, 0), COALESCE(i.tax_percentage, 0)
    FROM public.sales_quotation_items i
    WHERE i.quotation_id = q.id AND i.product_id IS NOT NULL;

    UPDATE public.sales_quotations SET status = 'converted' WHERE id = q.id;
    RETURN v_order_id;
END;
$$;
