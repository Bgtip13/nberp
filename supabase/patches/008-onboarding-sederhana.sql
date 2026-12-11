-- ============================================================================
-- NB Projects ERP - Patch 008: Onboarding sederhana + gudang otomatis + branding
-- Jalankan SETELAH patch 005, 006, 007. Aman dijalankan berulang (idempoten).
--
-- Tujuan
--   1. Aktivasi pelanggan cukup 1 halaman (/onboarding): nama perusahaan + akun
--      admin. Tidak perlu lagi mengedit bootstrap-admin.sql dan membuat user
--      manual di dashboard Supabase.
--   2. "Lokasi" disembunyikan dari pengguna. Sistem membuat SATU gudang bawaan
--      ("Gudang Utama") dan otomatis memberi akses ke semua pengguna, sehingga
--      kolom location_id di stok/POS/dsb. tetap terisi tanpa kerja manual.
--   3. Nama & logo perusahaan dapat dibaca halaman login (sebelum login) lewat
--      fungsi publik yang hanya membuka nama + logo.
--   4. Bucket penyimpanan publik "company-assets" untuk logo perusahaan.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Apakah sistem masih perlu diaktifkan? (belum ada Super Admin)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.needs_onboarding() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT NOT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE r.role_code = 'SUPER_ADMIN'
    )
$$;

-- ---------------------------------------------------------------------------
-- 2. Branding publik (nama + logo saja) untuk halaman login
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_branding()
RETURNS TABLE (company_name text, logo_url text)
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT cs.company_name, cs.logo_url
    FROM public.company_settings cs
    ORDER BY cs.created_at
    LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.needs_onboarding()    TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_branding() TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Satu gudang bawaan (dibuat bila belum ada lokasi aktif)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ensure_default_location() RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    v_id   uuid;
    v_type uuid;
BEGIN
    SELECT id INTO v_id FROM public.locations WHERE is_active = true ORDER BY created_at LIMIT 1;
    IF v_id IS NOT NULL THEN
        RETURN v_id;
    END IF;

    INSERT INTO public.location_types (name, description)
    VALUES ('Gudang', 'Gudang penyimpanan barang')
    ON CONFLICT (name) DO NOTHING;

    SELECT id INTO v_type FROM public.location_types WHERE name = 'Gudang';

    INSERT INTO public.locations (type_id, code, name)
    VALUES (v_type, 'GD-001', 'Gudang Utama')
    ON CONFLICT (code) DO UPDATE SET is_active = true
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Semua pengguna otomatis berhak atas semua lokasi aktif
--    (laporan database memeriksa user_allowed_locations, jadi baris ini wajib ada)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_grant_locations_to_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
BEGIN
    INSERT INTO public.user_allowed_locations (user_id, location_id)
    SELECT NEW.id, l.id FROM public.locations l WHERE l.is_active = true
    ON CONFLICT (user_id, location_id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS grant_locations_to_new_user ON public.user_profiles;
CREATE TRIGGER grant_locations_to_new_user
    AFTER INSERT ON public.user_profiles
    FOR EACH ROW EXECUTE FUNCTION public.trg_grant_locations_to_new_user();

CREATE OR REPLACE FUNCTION public.trg_grant_new_location_to_users() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
BEGIN
    INSERT INTO public.user_allowed_locations (user_id, location_id)
    SELECT up.id, NEW.id FROM public.user_profiles up
    ON CONFLICT (user_id, location_id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS grant_new_location_to_users ON public.locations;
CREATE TRIGGER grant_new_location_to_users
    AFTER INSERT ON public.locations
    FOR EACH ROW EXECUTE FUNCTION public.trg_grant_new_location_to_users();

-- Isi ulang untuk data yang sudah ada
INSERT INTO public.user_allowed_locations (user_id, location_id)
SELECT up.id, l.id
FROM public.user_profiles up
CROSS JOIN public.locations l
WHERE l.is_active = true
ON CONFLICT (user_id, location_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 5. Aktivasi: buat Super Admin + profil + gudang + nama perusahaan
--    Dipanggil HANYA oleh server (service_role) dari halaman /onboarding,
--    setelah user Auth dibuat. Menolak jika Super Admin sudah ada.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_onboarding(
    p_user_id      uuid,
    p_full_name    text,
    p_email        text,
    p_company_name text
) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
    AS $$
DECLARE
    v_role_id uuid;
BEGIN
    IF NOT public.needs_onboarding() THEN
        RAISE EXCEPTION 'Sistem sudah diaktifkan. Silakan masuk.';
    END IF;

    IF coalesce(trim(p_company_name), '') = '' THEN
        RAISE EXCEPTION 'Nama perusahaan wajib diisi.';
    END IF;

    -- Peran Super Admin (kode wajib persis SUPER_ADMIN)
    INSERT INTO public.roles (role_name, role_code, description, is_system_role)
    VALUES ('Super Admin', 'SUPER_ADMIN', 'Full system access', true)
    ON CONFLICT (role_code) DO NOTHING;

    SELECT id INTO v_role_id FROM public.roles WHERE role_code = 'SUPER_ADMIN';

    -- Gudang bawaan harus ada SEBELUM profil dibuat agar trigger memberi akses
    PERFORM public.ensure_default_location();

    INSERT INTO public.user_profiles (id, full_name, email)
    VALUES (p_user_id, trim(p_full_name), lower(trim(p_email)))
    ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, email = EXCLUDED.email;

    INSERT INTO public.user_roles (user_id, role_id, assigned_by)
    SELECT p_user_id, v_role_id, p_user_id
    WHERE NOT EXISTS (
        SELECT 1 FROM public.user_roles WHERE user_id = p_user_id AND role_id = v_role_id
    );

    -- Akses gudang (jaga-jaga bila profil sudah ada sebelumnya)
    INSERT INTO public.user_allowed_locations (user_id, location_id)
    SELECT p_user_id, l.id FROM public.locations l WHERE l.is_active = true
    ON CONFLICT (user_id, location_id) DO NOTHING;

    -- Nama perusahaan: perbarui baris dari seed, atau buat bila belum ada
    UPDATE public.company_settings SET company_name = trim(p_company_name);
    IF NOT FOUND THEN
        INSERT INTO public.company_settings (company_name, base_currency)
        VALUES (trim(p_company_name), 'IDR');
    END IF;

    RETURN json_build_object('success', true);
END;
$$;

-- Fungsi internal: TIDAK boleh dipanggil dari browser
REVOKE ALL ON FUNCTION public.complete_onboarding(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ensure_default_location()                   FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.complete_onboarding(uuid, text, text, text) TO service_role;
GRANT  EXECUTE ON FUNCTION public.ensure_default_location()                   TO service_role;

-- ---------------------------------------------------------------------------
-- 6. Bucket publik untuk logo perusahaan (unggah dilakukan server dengan service_role)
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('company-assets', 'company-assets', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- ---------------------------------------------------------------------------
-- 7. TUTUP CELAH: pendaftar asing tidak boleh membaca data
--    Sebelumnya is_active_user() bernilai TRUE untuk akun yang login tetapi belum punya
--    profil. Siapa pun yang memanggil auth.signUp (kunci anon ada di browser) lalu bisa
--    membaca semua tabel bisnis. Sekarang wajib punya profil aktif di user_profiles.
--    (Akun dari onboarding, halaman Pengguna, dan bootstrap-admin.sql selalu punya profil.)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_user() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
    SELECT auth.uid() IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM public.user_profiles up
           WHERE up.id = auth.uid() AND COALESCE(up.is_active, true)
       )
$$;
