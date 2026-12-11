import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { homePathForRoles } from '@/lib/utils/role-routing'

// Pintu masuk: petugas lapangan (Pengirim, Mekanik, Driver, Sales Lapangan) ke aplikasi mobile,
// selainnya ke dashboard.
export const dynamic = 'force-dynamic'

export default async function RootPage() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')

    const { data: roles } = await supabase.rpc('get_user_roles', { p_user_id: user.id })
    redirect(homePathForRoles(roles))
}
