\set ON_ERROR_STOP 0
\pset pager off
-- Setup (postgres)
INSERT INTO auth.users(id,email) VALUES
 ('a0000000-0000-0000-0000-000000000001','admin@x'),('a0000000-0000-0000-0000-000000000002','sales@x'),
 ('a0000000-0000-0000-0000-000000000003','driver@x'),('a0000000-0000-0000-0000-000000000004','mech@x'),
 ('a0000000-0000-0000-0000-000000000006','driver2@x');
INSERT INTO public.user_profiles(id,full_name,email) SELECT id,email,email FROM auth.users;
INSERT INTO public.roles(role_name,role_code) VALUES ('Super Admin','SUPER_ADMIN'),('Sales','SALES_STAFF') ON CONFLICT DO NOTHING;
INSERT INTO public.permissions(module,resource,action,permission_code) VALUES ('sales','orders','create','sales.orders.create');
INSERT INTO public.role_permissions(role_id,permission_id) SELECT r.id,p.id FROM public.roles r, public.permissions p WHERE r.role_code='SALES_STAFF' AND p.permission_code='sales.orders.create';
INSERT INTO public.user_roles(user_id,role_id) SELECT 'a0000000-0000-0000-0000-000000000001', id FROM public.roles WHERE role_code='SUPER_ADMIN';
INSERT INTO public.user_roles(user_id,role_id) SELECT 'a0000000-0000-0000-0000-000000000002', id FROM public.roles WHERE role_code='SALES_STAFF';
INSERT INTO public.user_roles(user_id,role_id) SELECT 'a0000000-0000-0000-0000-000000000003', id FROM public.roles WHERE role_code='DELIVERY_DRIVER';
INSERT INTO public.user_roles(user_id,role_id) SELECT 'a0000000-0000-0000-0000-000000000006', id FROM public.roles WHERE role_code='DELIVERY_DRIVER';
INSERT INTO public.user_roles(user_id,role_id) SELECT 'a0000000-0000-0000-0000-000000000004', id FROM public.roles WHERE role_code='MECHANIC';
INSERT INTO public.location_types(name) VALUES ('Gudang') ON CONFLICT DO NOTHING;
INSERT INTO public.locations(type_id,code,name) SELECT id,'GD1','Gudang 1' FROM public.location_types WHERE name='Gudang';
INSERT INTO public.customers(customer_code,name,phone) VALUES ('C1','Pelanggan A','0811');
INSERT INTO public.products(sku,name,category_id,uom_id,selling_price,item_type)
  SELECT 'AC-1','AC',(SELECT id FROM public.product_categories WHERE code='BRG'),(SELECT id FROM public.units_of_measure WHERE code='UNIT'),3000000,'GOOD';
INSERT INTO public.inventory_stock(product_id,location_id,quantity_on_hand,quantity_available,total_value)
  SELECT id,(SELECT id FROM public.locations WHERE code='GD1'),10,10,0 FROM public.products;
-- order dgn location_id SAJA (tanpa warehouse_id), seperti halaman system-health
INSERT INTO public.sales_orders(customer_id,order_date,status,location_id)
  SELECT id,CURRENT_DATE,'confirmed',(SELECT id FROM public.locations WHERE code='GD1') FROM public.customers;
INSERT INTO public.sales_order_items(order_id,product_id,quantity,unit_price) SELECT (SELECT id FROM public.sales_orders),id,4,100 FROM public.products;
INSERT INTO public.delivery_notes(sales_order_id,customer_id,status) SELECT id,customer_id,'draft' FROM public.sales_orders;
INSERT INTO public.delivery_note_items(delivery_note_id,sales_order_item_id,product_id,quantity_delivered)
  SELECT (SELECT id FROM public.delivery_notes),i.id,i.product_id,3 FROM public.sales_order_items i;

CREATE OR REPLACE FUNCTION pg_temp.as_user(u text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM set_config('request.jwt.claim.sub', u, false); END $$;

\echo '--- A. konfirmasi DO (gudang dari location_id) -> stok 10 jadi 7'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
SELECT public.confirm_delivery_note((SELECT id FROM public.delivery_notes),'a0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000004') IS NOT NULL AS confirmed;
RESET ROLE;
SELECT 'stok setelah konfirmasi: '||quantity_on_hand FROM public.inventory_stock;

\echo '--- B. ganti pengirim (sales) lalu driver lama tidak bisa posting'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
SELECT public.reassign_delivery_task((SELECT id FROM public.delivery_tasks WHERE task_type='DELIVERY'),'a0000000-0000-0000-0000-000000000006');
SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
SELECT public.add_task_photo(id, id||'/1.jpg') FROM public.delivery_tasks WHERE task_type='DELIVERY';
\echo '(harus ERROR: bukan milik Anda)'
SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
\echo 'mekanik ganti petugas (harus ERROR: tidak berhak)'
SELECT public.reassign_delivery_task((SELECT id FROM public.delivery_tasks WHERE task_type='DELIVERY'),'a0000000-0000-0000-0000-000000000004');
RESET ROLE;

\echo '--- C. batalkan DO confirmed: stok kembali 10, tugas cancelled'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
\echo 'tanpa alasan (harus ERROR):'
SELECT public.cancel_delivery_note((SELECT id FROM public.delivery_notes),'');
SELECT public.cancel_delivery_note((SELECT id FROM public.delivery_notes),'Salah input jumlah');
RESET ROLE;
SELECT 'stok setelah batal: '||quantity_on_hand FROM public.inventory_stock;
SELECT d.status AS do_status, o.status AS so_status, (SELECT string_agg(status,',') FROM public.delivery_tasks) AS tugas FROM public.delivery_notes d JOIN public.sales_orders o ON o.id=d.sales_order_id;
SELECT count(*) AS trx_stok_batal FROM public.inventory_transactions WHERE reference_type='DELIVERY_CANCEL';
\echo 'batal ulang (harus ERROR):'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
SELECT public.cancel_delivery_note((SELECT id FROM public.delivery_notes),'Lagi');
RESET ROLE;

\echo '--- D. DO baru -> POD diposting -> tidak boleh dibatalkan'
INSERT INTO public.delivery_notes(sales_order_id,customer_id,status) SELECT id,customer_id,'draft' FROM public.sales_orders;
INSERT INTO public.delivery_note_items(delivery_note_id,sales_order_item_id,product_id,quantity_delivered)
  SELECT (SELECT id FROM public.delivery_notes WHERE status='draft'),i.id,i.product_id,4 FROM public.sales_order_items i;
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
SELECT public.confirm_delivery_note((SELECT id FROM public.delivery_notes WHERE status='draft'),'a0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000004') IS NOT NULL AS confirmed2;
SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
SELECT public.add_task_photo(id, id||'/1.jpg') FROM public.delivery_tasks WHERE task_type='DELIVERY' AND status='pending';
SELECT public.post_delivery_proof((SELECT id FROM public.delivery_tasks WHERE task_type='DELIVERY' AND status='pending'),'Baik','Budi') IS NOT NULL AS pod_ok;
SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
\echo 'batal setelah POD (harus ERROR):'
SELECT public.cancel_delivery_note((SELECT id FROM public.delivery_notes WHERE status='delivered'),'Coba');
RESET ROLE;

\echo '--- E. migrasi data lama'
INSERT INTO public.sales_orders(customer_id,order_date,status) SELECT id,CURRENT_DATE,'completed' FROM public.customers;
INSERT INTO public.delivery_notes(sales_order_id,customer_id,status,delivery_note_number) SELECT id,customer_id,'shipped','DN-LAMA-1' FROM public.sales_orders WHERE status='completed';
ALTER TABLE public.sales_invoices DISABLE TRIGGER trg_guard_sales_invoice;
INSERT INTO public.sales_invoices(customer_id,sales_order_id,invoice_date,due_date,status,invoice_number) SELECT customer_id,id,CURRENT_DATE,CURRENT_DATE,'posted','INV-LAMA-1' FROM public.sales_orders WHERE status='completed';
INSERT INTO public.sales_invoices(customer_id,invoice_date,due_date,status,invoice_number) SELECT id,CURRENT_DATE,CURRENT_DATE,'posted','INV-LAMA-2' FROM public.customers;
ALTER TABLE public.sales_invoices ENABLE TRIGGER trg_guard_sales_invoice;
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
\echo 'sales tidak boleh migrasi (ERROR):'
SELECT public.migrate_legacy_deliveries(false);
SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
SELECT public.migrate_legacy_deliveries(false) AS dry_run;
SELECT public.migrate_legacy_deliveries(true) AS applied;
RESET ROLE;
SELECT delivery_note_number,status,is_legacy,invoiced FROM public.delivery_notes WHERE delivery_note_number='DN-LAMA-1';
SELECT invoice_number, delivery_note_id IS NOT NULL AS tertaut FROM public.sales_invoices ORDER BY invoice_number;

\echo '--- F. izin dasar peran'
SELECT r.role_code, count(*) AS jumlah_izin FROM public.role_permissions rp JOIN public.roles r ON r.id=rp.role_id WHERE r.role_code IN ('DELIVERY_DRIVER','MECHANIC') GROUP BY 1 ORDER BY 1;
