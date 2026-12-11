import type { SupabaseClient } from '@supabase/supabase-js'

export const LOGO_BUCKET = 'company-assets'
export const LOGO_MAX_BYTES = 1024 * 1024 // 1 MB
const ALLOWED: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
}

/** Validasi berkas logo. Mengembalikan pesan galat, atau null bila valid. */
export function validateLogo(file: File): string | null {
    if (!ALLOWED[file.type]) return 'Logo harus berformat PNG, JPG, atau WEBP.'
    if (file.size > LOGO_MAX_BYTES) return 'Ukuran logo maksimal 1 MB.'
    return null
}

/**
 * Mengunggah logo ke bucket publik dan menyimpan URL-nya di company_settings.logo_url.
 * Nama berkas memakai cap waktu agar cache browser/PWA tidak menampilkan logo lama.
 * Harus dipanggil dengan klien service_role.
 */
export async function uploadCompanyLogo(admin: SupabaseClient, file: File): Promise<string> {
    const invalid = validateLogo(file)
    if (invalid) throw new Error(invalid)

    const path = `logo-${Date.now()}.${ALLOWED[file.type]}`
    const { error: uploadError } = await admin.storage
        .from(LOGO_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: false })
    if (uploadError) throw new Error('Gagal mengunggah logo: ' + uploadError.message)

    const { data } = admin.storage.from(LOGO_BUCKET).getPublicUrl(path)
    const url = data.publicUrl

    const { error: updateError } = await admin.from('company_settings').update({ logo_url: url }).not('id', 'is', null)
    if (updateError) throw new Error('Logo terunggah tetapi gagal disimpan: ' + updateError.message)

    return url
}
