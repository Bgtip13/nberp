'use server'

import { createAdminClient } from '@/lib/supabase/server'
import { syncPermissions } from '@/lib/permissions-sync'
import { uploadCompanyLogo, validateLogo } from '@/lib/branding-server'

export type OnboardingState = { success: boolean; message: string }

/**
 * Aktivasi pertama kali: membuat akun Super Admin, profil, gudang bawaan, dan nama perusahaan.
 * Hanya berfungsi selama BELUM ada Super Admin; setelah itu otomatis menolak.
 */
export async function runOnboarding(_prev: OnboardingState | null, formData: FormData): Promise<OnboardingState> {
    const companyName = String(formData.get('companyName') || '').trim()
    const fullName = String(formData.get('fullName') || '').trim()
    const email = String(formData.get('email') || '').trim().toLowerCase()
    const password = String(formData.get('password') || '')
    const confirm = String(formData.get('confirmPassword') || '')
    const logo = formData.get('logo')
    const logoFile = logo instanceof File && logo.size > 0 ? logo : null

    if (!companyName || !fullName || !email || !password) {
        return { success: false, message: 'Nama perusahaan, nama admin, email, dan kata sandi wajib diisi.' }
    }
    if (password.length < 8) return { success: false, message: 'Kata sandi minimal 8 karakter.' }
    if (password !== confirm) return { success: false, message: 'Konfirmasi kata sandi tidak sama.' }
    if (logoFile) {
        const invalid = validateLogo(logoFile)
        if (invalid) return { success: false, message: invalid }
    }

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
        return { success: false, message: 'SUPABASE_SERVICE_ROLE_KEY belum diisi di file .env.local / environment hosting.' }
    }

    const admin = await createAdminClient()

    // 1. Pastikan database siap dan belum diaktifkan
    const { data: needs, error: needsError } = await admin.rpc('needs_onboarding')
    if (needsError) {
        return {
            success: false,
            message: 'Database belum siap. Jalankan migrasi + seed + patch 005–009 terlebih dahulu. (' + needsError.message + ')',
        }
    }
    if (!needs) return { success: false, message: 'Sistem sudah diaktifkan. Silakan masuk.' }

    // 2. Buat user Auth
    const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
    })
    if (createError || !created.user) {
        const msg = createError?.message || 'Gagal membuat akun.'
        return { success: false, message: /already|registered|exists/i.test(msg) ? 'Email ini sudah terdaftar.' : msg }
    }
    const userId = created.user.id

    // 3. Profil + peran Super Admin + gudang bawaan + nama perusahaan (satu transaksi di database)
    const { error: rpcError } = await admin.rpc('complete_onboarding', {
        p_user_id: userId,
        p_full_name: fullName,
        p_email: email,
        p_company_name: companyName,
    })
    if (rpcError) {
        await admin.auth.admin.deleteUser(userId) // batalkan agar bisa diulang
        return { success: false, message: 'Gagal mengaktifkan sistem: ' + rpcError.message }
    }

    // 4. Isi daftar izin (tidak fatal bila gagal; bisa disinkronkan ulang dari menu Peran)
    try {
        await syncPermissions(admin)
    } catch (e) {
        console.error('Sinkronisasi izin gagal:', e)
    }

    // 5. Logo (opsional, tidak fatal)
    let logoWarning = ''
    if (logoFile) {
        try {
            await uploadCompanyLogo(admin, logoFile)
        } catch (e: any) {
            logoWarning = ' Logo belum tersimpan, silakan unggah ulang di Pengaturan → Profil Perusahaan.'
            console.error('Unggah logo gagal:', e)
        }
    }

    return { success: true, message: 'Aktivasi berhasil.' + logoWarning }
}
