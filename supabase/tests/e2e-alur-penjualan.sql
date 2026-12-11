\set ON_ERROR_STOP 0
\pset pager off
-- === setup sebagai postgres ===
INSERT INTO auth.users(id,email) VALUES
 ('a0000000-0000-0000-0000-000000000001','admin@x'),('a0000000-0000-0000-0000-000000000002','sales@x'),
 ('a0000000-0000-0000-0000-000000000003','driver@x'),('a0000000-0000-0000-0000-000000000004','mech@x'),
 ('a0000000-0000-0000-0000-000000000005','norole@x');
INSERT INTO public.user_profiles(id,full_name,email) SELECT id,email,email FROM auth.users;
INSERT INTO public.roles(role_name,role_code) VALUES ('Super Admin','SUPER_ADMIN'),('Sales','SALES_STAFF') ON CONFLICT DO NOTHING;
INSERT INTO public.permissions(module,resource,action,permission_code) VALUES ('sales','orders','create','sales.orders.create'),('sales','orders','view','sales.orders.view');
INSERT INTO public.role_permissions SELECT gen_random_uuid(), r.id, p.id, now() FROM public.roles r, public.permissions p WHERE r.role_code='SALES_STAFF' AND p.module='sales';
INSERT INTO public.user_roles(user_id,role_id) SELECT 'a0000000-0000-0000-0000-000000000001', id FROM public.roles WHERE role_code='SUPER_ADMIN';
INSERT INTO public.user_roles(user_id,role_id) SELECT 'a0000000-0000-0000-0000-000000000002', id FROM public.roles WHERE role_code='SALES_STAFF';
INSERT INTO public.user_roles(user_id,role_id) SELECT 'a0000000-0000-0000-0000-000000000003', id FROM public.roles WHERE role_code='DELIVERY_DRIVER';
INSERT INTO public.user_roles(user_id,role_id) SELECT 'a0000000-0000-0000-0000-000000000004', id FROM public.roles WHERE role_code='MECHANIC';
INSERT INTO public.location_types(name) VALUES ('Gudang') ON CONFLICT DO NOTHING;
INSERT INTO public.locations(type_id,code,name) SELECT id,'GD1','Gudang 1' FROM public.location_types WHERE name='Gudang';

CREATE OR REPLACE FUNCTION pg_temp.as_user(u text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM set_config('request.jwt.claim.sub', u, false); END $$;
\echo '--- 1. admin: master data'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
INSERT INTO public.units_of_measure(code,name) VALUES ('TST','Satuan Tes');
INSERT INTO public.product_categories(code,name) VALUES ('TST','Kategori Tes');
INSERT INTO public.customers(customer_code,name,phone) VALUES ('C1','Pelanggan A','08123');
INSERT INTO public.products(sku,name,category_id,uom_id,selling_price,item_type)
  SELECT 'AC-1','AC 1PK',(SELECT id FROM public.product_categories WHERE code='BRG'),(SELECT id FROM public.units_of_measure WHERE code='UNIT'),3000000,'GOOD';
INSERT INTO public.products(sku,name,category_id,uom_id,selling_price,item_type)
  SELECT 'JS-1','Jasa Instalasi AC',(SELECT id FROM public.product_categories WHERE code='JSA'),(SELECT id FROM public.units_of_measure WHERE code='JASA'),250000,'SERVICE';
RESET ROLE;
SELECT 'master OK: ' || (SELECT count(*) FROM public.products) || ' produk';

\echo '--- 2. user tanpa peran: harus DITOLAK'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
INSERT INTO public.customers(customer_code,name,phone) VALUES ('C2','Ilegal','1');
\echo '--- 3. driver tidak boleh menulis pesanan'
SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
INSERT INTO public.sales_orders(customer_id,order_date,status) SELECT id,CURRENT_DATE,'confirmed' FROM public.customers LIMIT 1;
RESET ROLE;

\echo '--- 4. sales: penawaran (nomor otomatis) -> pesanan'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
INSERT INTO public.sales_quotations(customer_id,quotation_date,valid_until,status,subtotal,total_amount)
  SELECT id,CURRENT_DATE,CURRENT_DATE+30,'approved',3250000,3250000 FROM public.customers LIMIT 1;
INSERT INTO public.sales_quotation_items(quotation_id,product_id,quantity,unit_price)
  SELECT (SELECT id FROM public.sales_quotations),id,1,selling_price FROM public.products;
SELECT quotation_number FROM public.sales_quotations;
SELECT public.convert_quotation_to_order((SELECT id FROM public.sales_quotations),(SELECT id FROM public.locations LIMIT 1)) IS NOT NULL AS konversi_ok;
\echo 'konversi ganda (harus gagal):'
SELECT public.convert_quotation_to_order((SELECT id FROM public.sales_quotations));
SELECT order_number,status,quotation_id IS NOT NULL AS dari_penawaran FROM public.sales_orders;
\echo '--- pesanan langsung tanpa penawaran'
INSERT INTO public.sales_orders(customer_id,order_date,status,warehouse_id) SELECT id,CURRENT_DATE,'confirmed',(SELECT id FROM public.locations LIMIT 1) FROM public.customers LIMIT 1;
SELECT order_number,status FROM public.sales_orders ORDER BY created_at;
RESET ROLE;
-- stok awal
INSERT INTO public.inventory_stock(product_id,location_id,quantity_on_hand,quantity_available,total_value) SELECT id,(SELECT id FROM public.locations LIMIT 1),10,10,0 FROM public.products WHERE sku='AC-1';

\echo '--- 5. sales: DO dari pesanan #1 lalu konfirmasi'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
INSERT INTO public.delivery_notes(sales_order_id,customer_id,status) SELECT id,customer_id,'draft' FROM public.sales_orders WHERE quotation_id IS NOT NULL;
INSERT INTO public.delivery_note_items(delivery_note_id,sales_order_item_id,product_id,quantity_delivered)
  SELECT (SELECT id FROM public.delivery_notes),i.id,i.product_id,i.quantity FROM public.sales_order_items i JOIN public.sales_orders o ON o.id=i.order_id WHERE o.quotation_id IS NOT NULL;
\echo 'faktur sebelum selesai (harus gagal):'
INSERT INTO public.sales_invoices(customer_id,sales_order_id,delivery_note_id,invoice_date,due_date,status) SELECT customer_id,sales_order_id,id,CURRENT_DATE,CURRENT_DATE,'posted' FROM public.delivery_notes;
SELECT public.confirm_delivery_note((SELECT id FROM public.delivery_notes),'a0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000004') IS NOT NULL AS do_confirmed;
SELECT delivery_note_number,status FROM public.delivery_notes;
RESET ROLE;
SELECT 'stok AC sisa: '||quantity_on_hand FROM public.inventory_stock;

\echo '--- 6. driver: POD'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
SELECT task_type,status FROM public.delivery_tasks;
\echo 'POD tanpa foto (gagal):'
SELECT public.post_delivery_proof((SELECT id FROM public.delivery_tasks WHERE task_type='DELIVERY'),'Baik','Budi');
SELECT public.add_task_photo(t.id, t.id||'/'||n||'.jpg') FROM public.delivery_tasks t, generate_series(1,3) n WHERE task_type='DELIVERY';
\echo 'foto ke-4 (gagal):'
SELECT public.add_task_photo(t.id, t.id||'/4.jpg') FROM public.delivery_tasks t WHERE task_type='DELIVERY';
\echo 'mekanik tidak boleh posting tugas driver:'
SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
SELECT public.post_delivery_proof((SELECT id FROM public.delivery_tasks WHERE task_type='DELIVERY'),'Baik','Budi');
SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
SELECT public.post_delivery_proof((SELECT id FROM public.delivery_tasks WHERE task_type='DELIVERY'),'Barang diterima baik','Budi') IS NOT NULL AS pod_posted;
RESET ROLE;
SELECT d.status AS do_status, o.status AS so_status FROM public.delivery_notes d JOIN public.sales_orders o ON o.id=d.sales_order_id;

\echo '--- 7. faktur sebelum instalasi (gagal), lalu mekanik'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
INSERT INTO public.sales_invoices(customer_id,sales_order_id,delivery_note_id,invoice_date,due_date,status) SELECT customer_id,sales_order_id,id,CURRENT_DATE,CURRENT_DATE,'posted' FROM public.delivery_notes;
SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
SELECT task_type,status FROM public.delivery_tasks WHERE task_type='INSTALLATION';
SELECT public.post_installation_result((SELECT id FROM public.delivery_tasks WHERE task_type='INSTALLATION'),'Terpasang');
SELECT public.add_task_photo(t.id, t.id||'/1.jpg') FROM public.delivery_tasks t WHERE task_type='INSTALLATION';
SELECT public.post_installation_result((SELECT id FROM public.delivery_tasks WHERE task_type='INSTALLATION'),'AC terpasang dan berfungsi');
RESET ROLE;
SELECT d.status AS do_status, o.status AS so_status FROM public.delivery_notes d JOIN public.sales_orders o ON o.id=d.sales_order_id;

\echo '--- 8. faktur setelah semua selesai'
SET ROLE authenticated; SELECT pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
SELECT * FROM public.v_invoiceable_deliveries;
INSERT INTO public.sales_invoices(customer_id,sales_order_id,delivery_note_id,invoice_date,due_date,status,total_amount) SELECT customer_id,sales_order_id,id,CURRENT_DATE,CURRENT_DATE,'posted',3250000 FROM public.delivery_notes;
SELECT invoice_number,status,delivery_note_id IS NOT NULL AS ada_do FROM public.sales_invoices;
\echo 'faktur ganda untuk DO sama (gagal):'
INSERT INTO public.sales_invoices(customer_id,sales_order_id,delivery_note_id,invoice_date,due_date,status) SELECT customer_id,sales_order_id,id,CURRENT_DATE,CURRENT_DATE,'posted' FROM public.delivery_notes;
\echo 'faktur tanpa DO (gagal):'
INSERT INTO public.sales_invoices(customer_id,invoice_date,due_date,status) SELECT id,CURRENT_DATE,CURRENT_DATE,'draft' FROM public.customers LIMIT 1;
