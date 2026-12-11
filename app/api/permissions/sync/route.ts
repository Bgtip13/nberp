import { NextResponse } from 'next/server'
import { createAdminClient, createClient } from '@/lib/supabase/server'
import { syncPermissions } from '@/lib/permissions-sync'

export async function POST() {
    const supabase = await createClient()
    const {
        data: { user },
        error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: roles, error: rolesError } = await supabase.rpc('get_user_roles', {
        p_user_id: user.id,
    })

    if (rolesError) {
        return NextResponse.json({ error: 'Unable to verify role' }, { status: 403 })
    }

    const isSuperAdmin = roles?.some((role: any) => role.role_code === 'SUPER_ADMIN')
    if (!isSuperAdmin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    try {
        const adminSupabase = await createAdminClient()
        const result = await syncPermissions(adminSupabase)
        return NextResponse.json(result)
    } catch (e: any) {
        return NextResponse.json({ error: e.message || 'Failed to sync permissions' }, { status: 500 })
    }
}
