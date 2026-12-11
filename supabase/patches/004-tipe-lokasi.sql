-- Patch 004: izinkan user terautentikasi mengelola tipe lokasi (dipakai halaman Pengaturan > Lokasi/Gudang)
-- Aman dijalankan berulang.
DROP POLICY IF EXISTS "Authenticated users can manage location types" ON public.location_types;
CREATE POLICY "Authenticated users can manage location types" ON public.location_types TO authenticated USING (true);

INSERT INTO public.location_types (name, description) VALUES
('Gudang','Gudang penyimpanan barang'),('Toko','Toko / outlet penjualan'),('Kendaraan','Kendaraan penjualan keliling')
ON CONFLICT (name) DO NOTHING;
