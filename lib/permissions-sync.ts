import type { SupabaseClient } from '@supabase/supabase-js'
import { PERMISSION_GROUPS, buildPermissionCode } from '@/lib/types/rbac'

const normalizePermissionCode = (code: string) => code.replace(/:/g, '.')

const buildPermissionPayload = () =>
    PERMISSION_GROUPS.flatMap((group) =>
        group.permissions.flatMap((permission) =>
            permission.actions.map((action) => ({
                module: group.module,
                resource: permission.resource,
                action: action.action,
                permission_code: buildPermissionCode(group.module, permission.resource, action.action),
                description: `${group.label} - ${permission.label}: ${action.label}`,
            }))
        )
    )

/**
 * Mengisi tabel `permissions` dari daftar izin di kode (lib/types/rbac.ts) dan memasang
 * izin dasar untuk peran alur pengiriman. Idempoten. Harus dipanggil dengan klien service_role.
 */
export async function syncPermissions(admin: SupabaseClient): Promise<{ inserted: number; warning?: string }> {
    const { data: existing, error: existingError } = await admin.from('permissions').select('permission_code')
    if (existingError) throw new Error(existingError.message)

    const existingSet = new Set((existing || []).map((p: any) => normalizePermissionCode(p.permission_code)))
    const toInsert = buildPermissionPayload().filter((p) => !existingSet.has(normalizePermissionCode(p.permission_code)))

    if (toInsert.length > 0) {
        const { error } = await admin.from('permissions').insert(toInsert)
        if (error) throw new Error(error.message)
    }

    const { error: grantError } = await admin.rpc('grant_workflow_role_permissions')

    // Izin bawaan peran siap pakai (Manajer, Kasir, dst.). Diberikan sekali per peran;
    // gagal di sini tidak fatal (patch 009 mungkin belum dijalankan).
    const { error: defaultsError } = await admin.rpc('apply_default_role_permissions')

    const warning = [grantError?.message, defaultsError?.message].filter(Boolean).join(' | ') || undefined
    return { inserted: toInsert.length, warning }
}
