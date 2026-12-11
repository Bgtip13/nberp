'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Loader2 } from 'lucide-react'
import { needsVehicle } from '@/lib/utils/role-routing'

export function MobileAuthGuard({ children }: { children: React.ReactNode }) {
    const [loading, setLoading] = useState(true)
    const router = useRouter()
    const pathname = usePathname()
    const supabase = createClient()

    useEffect(() => {
        let cancelled = false
        const check = async () => {
            const { data: { session } } = await supabase.auth.getSession()
            if (cancelled) return
            if (!session) {
                router.replace('/login')
                return
            }

            // Halaman pilih kendaraan mengatur logikanya sendiri
            if (pathname === '/mobile/select-vehicle') {
                setLoading(false)
                return
            }

            // Pilih kendaraan hanya wajib bagi peran yang memakai perjalanan/BBM/penjualan keliling.
            // Pengirim dan Mekanik cukup mengerjakan tugas, jadi tidak boleh tertahan di sini.
            const { data: roles } = await supabase.rpc('get_user_roles', { p_user_id: session.user.id })
            if (cancelled) return

            if (needsVehicle(roles)) {
                const match = document.cookie.match(/driver_vehicle_id=([^;]+)/)
                if (!match) {
                    const local = localStorage.getItem('driver_vehicle_id')
                    if (!local) {
                        router.replace('/mobile/select-vehicle')
                        return
                    }
                    document.cookie = `driver_vehicle_id=${local}; path=/; max-age=31536000; SameSite=Lax`
                }
            }

            setLoading(false)
        }
        check()
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pathname, router])

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
            </div>
        )
    }

    return <>{children}</>
}
