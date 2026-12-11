-- ============================================================
-- NB Projects ERP - Bootstrap Super Admin (CADANGAN)
-- Cara normal sekarang: buka aplikasi -> halaman /onboarding (lihat docs/PANDUAN-INSTALASI.md).
-- Pakai file ini hanya bila halaman /onboarding tidak bisa digunakan.
-- Jalankan SETELAH migrations/nb-projects.sql dan seed/seed-indonesia.sql berhasil.
-- 1) Buat user dulu: Supabase Dashboard > Authentication > Users
--    > Add user > Create new user (centang "Auto Confirm User").
-- 2) Ganti admin@example.com & Nama Admin di bawah, lalu Run.
-- ============================================================

-- Role Super Admin (kode wajib persis SUPER_ADMIN)
INSERT INTO public.roles (role_name, role_code, description, is_system_role)
VALUES ('Super Admin', 'SUPER_ADMIN', 'Full system access', true)
ON CONFLICT (role_code) DO NOTHING;

-- Profil + role untuk user
INSERT INTO public.user_profiles (id, full_name, email)
SELECT id, 'Nama Admin', email FROM auth.users WHERE email = 'admin@example.com'
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role_id)
SELECT u.id, r.id
FROM auth.users u, public.roles r
WHERE u.email = 'admin@example.com' AND r.role_code = 'SUPER_ADMIN'
  AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id AND ur.role_id = r.id);

-- Lokasi awal + akses admin ke lokasi tersebut
INSERT INTO public.location_types (name, description)
VALUES ('Gudang', 'Gudang penyimpanan barang') ON CONFLICT (name) DO NOTHING;

INSERT INTO public.locations (type_id, code, name)
SELECT id, 'GD-001', 'Gudang Utama' FROM public.location_types WHERE name = 'Gudang'
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.user_allowed_locations (user_id, location_id)
SELECT u.id, l.id FROM auth.users u, public.locations l
WHERE u.email = 'admin@example.com' AND l.code = 'GD-001'
ON CONFLICT (user_id, location_id) DO NOTHING;
