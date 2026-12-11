'use server'

import { createAdminClient, createClient } from '@/lib/supabase/server'
import { uploadCompanyLogo } from '@/lib/branding-server'

type Result = { success: boolean; message: string; url?: string | null }

async function assertCanManageCompany(): Promise<string | null> {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return 'Tidak diizinkan'
    const { data: allowed } = await supabase.rpc('has_perm', { p_code: 'settings.company.manage' })
    return allowed ? null : 'Anda tidak memiliki izin mengubah profil perusahaan'
}

export async function updateCompanyLogo(formData: FormData): Promise<Result> {
    const denied = await assertCanManageCompany()
    if (denied) return { success: false, message: denied }

    const file = formData.get('logo')
    if (!(file instanceof File) || file.size === 0) return { success: false, message: 'Pilih berkas logo terlebih dahulu.' }

    try {
        const url = await uploadCompanyLogo(await createAdminClient(), file)
        return { success: true, message: 'Logo diperbarui.', url }
    } catch (e: any) {
        return { success: false, message: e.message || 'Gagal mengunggah logo.' }
    }
}

export async function removeCompanyLogo(): Promise<Result> {
    const denied = await assertCanManageCompany()
    if (denied) return { success: false, message: denied }

    const admin = await createAdminClient()
    const { error } = await admin.from('company_settings').update({ logo_url: null }).not('id', 'is', null)
    if (error) return { success: false, message: error.message }
    return { success: true, message: 'Logo dihapus.', url: null }
}
