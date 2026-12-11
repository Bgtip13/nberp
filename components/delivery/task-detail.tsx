'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, CheckCircle2, MapPin, Phone, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { TaskPhotos } from '@/components/delivery/task-photos'
import {
    usePostDeliveryProof, usePostInstallation, useDeliveryTask, useTaskPhotos,
    MAX_PROOF_PHOTOS, type TaskType,
} from '@/lib/queries/sales-workflow'
import { formatDateTime } from '@/lib/utils'

export function TaskDetail({ type, taskId, backHref }: { type: TaskType; taskId: string; backHref: string }) {
    const router = useRouter()
    const { data: task, isLoading, error } = useDeliveryTask(taskId)
    const { data: photos = [] } = useTaskPhotos(taskId)
    const postPod = usePostDeliveryProof()
    const postInstall = usePostInstallation()
    const [notes, setNotes] = useState('')
    const [receivedBy, setReceivedBy] = useState('')

    const isPod = type === 'DELIVERY'
    const pending = task?.status === 'pending'
    const posting = postPod.isPending || postInstall.isPending

    if (isLoading) return <div className="p-8 text-center text-sm text-muted-foreground">Memuat tugas...</div>
    if (error || !task) return <div className="p-8 text-center text-sm text-red-600">Tugas tidak ditemukan atau Anda tidak berhak melihatnya.</div>

    const dn = task.delivery_notes
    const address = dn?.delivery_address || dn?.sales_orders?.delivery_address || dn?.customers?.address

    const submit = async () => {
        if (!notes.trim()) return toast.error(isPod ? 'Rincian kondisi pengiriman wajib diisi' : 'Rincian hasil pengerjaan wajib diisi')
        if (isPod && !receivedBy.trim()) return toast.error('Nama penerima wajib diisi')
        if (photos.length < 1) return toast.error(`Unggah minimal 1 foto bukti (maksimal ${MAX_PROOF_PHOTOS})`)
        try {
            if (isPod) await postPod.mutateAsync({ taskId, condition: notes, receivedBy })
            else await postInstall.mutateAsync({ taskId, result: notes })
            router.push(backHref)
        } catch { /* pesan ditampilkan oleh mutation */ }
    }

    return (
        <div className="mx-auto max-w-3xl space-y-4 pb-20">
            <div className="flex items-center gap-3">
                <Button asChild variant="outline" size="icon"><Link href={backHref}><ArrowLeft className="h-4 w-4" /></Link></Button>
                <div>
                    <h1 className="text-xl font-bold">{isPod ? 'Proof of Delivery' : 'Pengerjaan Instalasi'} · {dn?.delivery_note_number}</h1>
                    <p className="text-sm text-muted-foreground">Pesanan {dn?.sales_orders?.order_number}</p>
                </div>
            </div>

            <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">Pelanggan & Barang</CardTitle></CardHeader>
                <CardContent className="space-y-2 text-sm">
                    <div className="font-medium">{dn?.customers?.name}</div>
                    {dn?.customers?.phone && <div className="flex items-center gap-1 text-muted-foreground"><Phone className="h-3 w-3" />{dn.customers.phone}</div>}
                    {address && <div className="flex items-start gap-1 text-muted-foreground"><MapPin className="mt-0.5 h-3 w-3" />{address}</div>}
                    <ul className="mt-2 divide-y rounded-md border">
                        {(dn?.delivery_note_items || []).map(i => (
                            <li key={i.id} className="flex justify-between px-3 py-2">
                                <span>{i.products?.name} <span className="text-xs text-muted-foreground">{i.products?.sku}</span></span>
                                <span className="font-medium">×{i.quantity_delivered}</span>
                            </li>
                        ))}
                    </ul>
                    {dn?.notes && <p className="text-xs text-muted-foreground">Catatan DO: {dn.notes}</p>}
                </CardContent>
            </Card>

            {pending ? (
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm">{isPod ? 'Kondisi Pengiriman' : 'Hasil Pengerjaan'}</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        {isPod && (
                            <div className="space-y-2">
                                <Label>Nama penerima *</Label>
                                <Input value={receivedBy} onChange={e => setReceivedBy(e.target.value)} placeholder="Nama orang yang menerima barang" />
                            </div>
                        )}
                        <div className="space-y-2">
                            <Label>{isPod ? 'Rincian kondisi barang saat diterima *' : 'Rincian hasil instalasi *'}</Label>
                            <Textarea rows={4} value={notes} onChange={e => setNotes(e.target.value)}
                                placeholder={isPod ? 'Mis. Barang lengkap, kemasan baik, tidak ada kerusakan' : 'Mis. Unit terpasang, diuji berfungsi normal, pelanggan sudah diberi penjelasan'} />
                        </div>
                        <TaskPhotos taskId={taskId} />
                        <Button className="w-full" size="lg" disabled={posting} onClick={submit}>
                            <Send className="mr-2 h-4 w-4" /> {posting ? 'Memposting...' : isPod ? 'Posting POD' : 'Posting Hasil Pengerjaan'}
                        </Button>
                        <p className="text-xs text-muted-foreground">
                            {isPod ? 'Setelah diposting, tugas otomatis diteruskan ke mekanik.' : 'Setelah diposting, transaksi selesai dan faktur dapat diterbitkan.'} Posting tidak dapat dibatalkan.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <Card>
                    <CardContent className="space-y-3 p-4">
                        <div className="flex items-center gap-2 text-sm font-medium text-green-700">
                            <CheckCircle2 className="h-4 w-4" /> Sudah diposting {formatDateTime(task.posted_at)}
                        </div>
                        {task.received_by && <p className="text-sm">Penerima: {task.received_by}</p>}
                        <p className="text-sm text-muted-foreground">{task.condition_notes}</p>
                        <TaskPhotos taskId={taskId} readOnly />
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
