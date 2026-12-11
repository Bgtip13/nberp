'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type Stage = { key: string; label: string; hint: string; href: string; tone: string; count: number | null }

/** Alur penjualan end-to-end dengan jumlah dokumen yang menunggu di tiap tahap (data nyata dari database). */
export function SalesPipeline() {
    const { data, error } = useQuery({
        queryKey: ['sales-pipeline'],
        refetchInterval: 60_000,
        queryFn: async () => {
            const sb = createClient()
            const n = async (q: PromiseLike<{ count: number | null; error: any }>) => {
                const r = await q
                if (r.error) throw r.error
                return r.count ?? 0
            }
            const head = { count: 'exact' as const, head: true }
            const [qt, so, doDraft, pod, inst, inv] = await Promise.all([
                n(sb.from('sales_quotations').select('id', head).in('status', ['draft', 'pending', 'approved'])),
                n(sb.from('sales_orders').select('id', head).eq('status', 'confirmed')),
                n(sb.from('delivery_notes').select('id', head).eq('status', 'draft')),
                n(sb.from('delivery_tasks').select('id', head).eq('task_type', 'DELIVERY').eq('status', 'pending')),
                n(sb.from('delivery_tasks').select('id', head).eq('task_type', 'INSTALLATION').eq('status', 'pending')),
                n(sb.from('delivery_notes').select('id', head).eq('status', 'completed').eq('invoiced', false)),
            ])
            return { qt, so, doDraft, pod, inst, inv }
        },
    })

    const stages: Stage[] = [
        { key: 'qt', label: 'Penawaran', hint: 'belum jadi pesanan', href: '/dashboard/sales/quotations', tone: 'border-slate-300 bg-slate-50', count: data?.qt ?? null },
        { key: 'so', label: 'Pesanan', hint: 'belum dikirim', href: '/dashboard/sales/orders', tone: 'border-sky-300 bg-sky-50', count: data?.so ?? null },
        { key: 'do', label: 'DO Draf', hint: 'belum dikonfirmasi', href: '/dashboard/sales/deliveries', tone: 'border-amber-300 bg-amber-50', count: data?.doDraft ?? null },
        { key: 'pod', label: 'POD Pengirim', hint: 'menunggu pengiriman', href: '/dashboard/delivery/pod', tone: 'border-orange-300 bg-orange-50', count: data?.pod ?? null },
        { key: 'inst', label: 'Instalasi', hint: 'menunggu mekanik', href: '/dashboard/delivery/installations', tone: 'border-violet-300 bg-violet-50', count: data?.inst ?? null },
        { key: 'inv', label: 'Siap Faktur', hint: 'DO selesai', href: '/dashboard/sales/invoices/new', tone: 'border-emerald-300 bg-emerald-50', count: data?.inv ?? null },
    ]

    return (
        <section>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Alur Penjualan</h2>
            {error ? (
                <Card className="shadow-none"><CardContent className="p-3 text-xs text-red-600">Gagal memuat alur penjualan: {(error as Error).message}</CardContent></Card>
            ) : (
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
                    {stages.map((s, i) => (
                        <Link key={s.key} href={s.href} className={cn('group relative rounded-lg border p-3 transition-shadow hover:shadow-md', s.tone)}>
                            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{i + 1}. {s.label}</div>
                            <div className="mt-1 text-2xl font-bold text-slate-900">{s.count ?? '…'}</div>
                            <div className="text-xs text-slate-500">{s.hint}</div>
                            {i < stages.length - 1 && <ChevronRight className="absolute -right-2 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-slate-400 xl:block" />}
                        </Link>
                    ))}
                </div>
            )}
        </section>
    )
}
