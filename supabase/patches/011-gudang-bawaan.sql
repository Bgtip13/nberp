-- ============================================================================
-- NB Projects ERP - Patch 011: Pastikan gudang bawaan ada
-- Patch 008 hanya membuat "Gudang Utama" saat aktivasi (/onboarding), sehingga
-- sistem yang sudah aktif sebelumnya bisa tidak punya gudang sama sekali.
-- Aman dijalankan berulang.
-- ============================================================================
INSERT INTO public.location_types (name, description)
VALUES ('Gudang', 'Gudang penyimpanan barang')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.locations (type_id, code, name, is_active)
SELECT t.id, 'GD-001', 'Gudang Utama', true
FROM public.location_types t
WHERE t.name = 'Gudang'
  AND NOT EXISTS (SELECT 1 FROM public.locations WHERE is_active = true)
ON CONFLICT (code) DO UPDATE SET is_active = true;

INSERT INTO public.user_allowed_locations (user_id, location_id)
SELECT up.id, l.id
FROM public.user_profiles up CROSS JOIN public.locations l
WHERE l.is_active = true
ON CONFLICT (user_id, location_id) DO NOTHING;

SELECT code, name FROM public.locations WHERE is_active = true;
