'use client'

import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { BRAND } from '@/lib/constants/brand'
import { cn } from '@/lib/utils'

export interface Branding {
    name: string
    logoUrl: string | null
    ready: boolean
}

/**
 * Nama & logo perusahaan pelanggan (dari company_settings, dibaca lewat fungsi publik
 * get_public_branding sehingga juga berfungsi di halaman login sebelum masuk).
 * Selama memuat, `ready` = false agar nama bawaan tidak sempat berkedip.
 */
export function useBranding(): Branding {
    const { data, isLoading, isError } = useQuery({
        queryKey: ['branding'],
        staleTime: 5 * 60 * 1000,
        queryFn: async () => {
            const supabase = createClient()
            const { data, error } = await supabase.rpc('get_public_branding')
            if (error) throw error
            const row = Array.isArray(data) ? data[0] : data
            return (row ?? null) as { company_name: string | null; logo_url: string | null } | null
        },
    })

    if (isLoading) return { name: '', logoUrl: null, ready: false }
    if (isError || !data?.company_name) return { name: BRAND.name, logoUrl: null, ready: true }
    return { name: data.company_name, logoUrl: data.logo_url || null, ready: true }
}

/** Logo perusahaan; bila belum diunggah tampil huruf pertama nama perusahaan. */
export function BrandLogo({ className, textClassName }: { className?: string; textClassName?: string }) {
    const { name, logoUrl, ready } = useBranding()

    if (!ready) return <div className={cn('shrink-0 animate-pulse rounded-md bg-slate-200', className)} />

    if (logoUrl) {
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={logoUrl} alt={`Logo ${name}`} className={cn('shrink-0 rounded-md bg-white object-contain', className)} />
    }

    return (
        <div
            aria-label={`Logo ${name}`}
            className={cn('flex shrink-0 items-center justify-center rounded-md bg-sky-600 font-bold text-white', className)}
        >
            <span className={textClassName}>{(name || '?').trim().charAt(0).toUpperCase()}</span>
        </div>
    )
}

/** Nama perusahaan sebagai teks. */
export function BrandName({ className }: { className?: string }) {
    const { name, ready } = useBranding()
    if (!ready) return <span className={cn('inline-block h-4 w-28 animate-pulse rounded bg-slate-200', className)} />
    return <span className={className}>{name}</span>
}
