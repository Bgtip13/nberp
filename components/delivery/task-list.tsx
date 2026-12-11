'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronRight, ClipboardList, MapPin } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/components/providers/auth-provider'
import { useDeliveryTasks, type TaskType } from '@/lib/queries/sales-workflow'
import { formatDate } from '@/lib/utils'

const COPY: Record<TaskType, { title: string; subtitle: string; base: string; empty: string; manage: string }> = {
    DELIVERY: {
        title: 'Tugas Pengiriman (POD)',
        subtitle: 'Pilih nomor DO yang menjadi tugas Anda, isi kondisi pengiriman, unggah foto bukti, lalu posting.',
        base: '/dashboard/delivery/pod', empty: 'Belum ada tugas pengiriman untuk Anda.', manage: 'delivery.tasks.manage',
    },
    INSTALLATION: {
        title: 'Tugas Instalasi Mekanik',
        subtitle: 'Tugas muncul otomatis setelah pengirim memposting POD. Isi hasil pengerjaan dan unggah foto bukti.',
        base: '/dashboard/delivery/installations', empty: 'Belum ada tugas instalasi untuk Anda.', manage: 'delivery.tasks.manage',
    },
}

export function TaskList({ type, basePath }: { type: TaskType; basePath?: string }) {
    const { hasPermission, isAdmin } = useAuth()
    const canSeeAll = isAdmin() || hasPermission(COPY[type].manage)
    const [showAll, setShowAll] = useState(false)
    const [onlyPending, setOnlyPending] = useState(true)
    const { data: tasks = [], isLoading, error } = useDeliveryTasks(type, canSeeAll && showAll ? 'all' : 'mine')
    const copy = COPY[type]
    const base = basePath ?? copy.base
    const rows = tasks.filter(t => (onlyPending ? t.status === 'pending' : true))

    return (
        <div className="mx-auto max-w-4xl space-y-4">
            <div>
                <h1 className="text-xl font-bold">{copy.title}</h1>
                <p className="text-sm text-muted-foreground">{copy.subtitle}</p>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button size="sm" variant={onlyPending ? 'default' : 'outline'} onClick={() => setOnlyPending(true)}>Perlu dikerjakan</Button>
                <Button size="sm" variant={!onlyPending ? 'default' : 'outline'} onClick={() => setOnlyPending(false)}>Semua status</Button>
                {canSeeAll && (
                    <Button size="sm" variant={showAll ? 'default' : 'outline'} onClick={() => setShowAll(v => !v)}>
                        {showAll ? 'Menampilkan: semua petugas' : 'Tampilkan semua petugas'}
                    </Button>
                )}
            </div>

            {error && <Card><CardContent className="p-4 text-sm text-red-600">Gagal memuat tugas: {(error as Error).message}</CardContent></Card>}
            {isLoading && <div className="py-10 text-center text-sm text-muted-foreground">Memuat tugas...</div>}
            {!isLoading && !error && rows.length === 0 && (
                <Card><CardContent className="flex flex-col items-center gap-2 py-12 text-sm text-muted-foreground">
                    <ClipboardList className="h-8 w-8" /> {copy.empty}
                </CardContent></Card>
            )}

            <div className="space-y-2">
                {rows.map(t => {
                    const dn = t.delivery_notes
                    const address = dn?.delivery_address || dn?.sales_orders?.delivery_address || dn?.customers?.address
                    return (
                        <Link key={t.id} href={`${base}/${t.id}`}>
                            <Card className="transition-colors hover:bg-slate-50">
                                <CardContent className="flex items-center gap-3 p-4">
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-semibold">{dn?.delivery_note_number}</span>
                                            <Badge variant={t.status === 'posted' ? 'default' : 'secondary'}
                                                className={t.status === 'posted' ? 'bg-green-600' : t.status === 'cancelled' ? 'bg-slate-200 text-slate-600' : 'bg-amber-100 text-amber-800'}>
                                                {t.status === 'posted' ? 'Sudah diposting' : t.status === 'cancelled' ? 'Dibatalkan' : 'Menunggu'}
                                            </Badge>
                                            {canSeeAll && showAll && <span className="text-xs text-muted-foreground">{t.assignee?.full_name ?? 'Belum ditugaskan'}</span>}
                                        </div>
                                        <div className="text-sm">{dn?.customers?.name} · {dn?.sales_orders?.order_number}</div>
                                        {address && <div className="flex items-start gap-1 text-xs text-muted-foreground"><MapPin className="mt-0.5 h-3 w-3 shrink-0" />{address}</div>}
                                        <div className="text-xs text-muted-foreground">
                                            {(dn?.delivery_note_items || []).map(i => `${i.products?.name} ×${i.quantity_delivered}`).join(', ')} · {formatDate(t.created_at)}
                                        </div>
                                    </div>
                                    <ChevronRight className="h-5 w-5 text-slate-400" />
                                </CardContent>
                            </Card>
                        </Link>
                    )
                })}
            </div>
        </div>
    )
}
