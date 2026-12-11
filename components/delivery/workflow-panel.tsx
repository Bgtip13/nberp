'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Ban, CheckCircle2, Circle, FileText, Send, UserCog } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectEmpty, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/components/providers/auth-provider'
import { TaskPhotos } from '@/components/delivery/task-photos'
import { ManualEntry } from '@/components/delivery/manual-entry'
import { MethodFields } from '@/components/delivery/method-fields'
import {
    useCancelDeliveryNote, useConfirmDeliveryNote, useDeliveryNoteTasks, useReassignTask, useSetDeliveryMechanic, useUsersByRole,
    DRIVER_ROLE_CODES, MECHANIC_ROLE_CODES, type DeliveryMethod,
} from '@/lib/queries/sales-workflow'
import { formatDate, formatDateTime } from '@/lib/utils'

type Props = {
    noteId: string; status: string; invoiced?: boolean
    method?: DeliveryMethod; courierName?: string | null; trackingNumber?: string | null; needsInstallation?: boolean
}

/** Panel progres alur: Konfirmasi DO → POD Pengirim → Instalasi Mekanik → Faktur. */
export function DeliveryWorkflowPanel({ noteId, status, invoiced, method = 'INTERNAL', courierName, trackingNumber, needsInstallation = true }: Props) {
    const { hasPermission } = useAuth()
    const { data: tasks = [] } = useDeliveryNoteTasks(noteId)
    const { data: drivers } = useUsersByRole(DRIVER_ROLE_CODES)
    const { data: mechanics } = useUsersByRole(MECHANIC_ROLE_CODES)
    const confirm = useConfirmDeliveryNote()
    const [driverId, setDriverId] = useState('')
    const [mechanicId, setMechanicId] = useState('')
    const [ship, setShip] = useState({ method, courierName: courierName ?? '', needsInstallation })
    const external = ship.method === 'EXTERNAL'
    const ready = external ? !!ship.courierName.trim() : !!driverId && (!ship.needsInstallation || !!mechanicId)

    const pod = tasks.find(t => t.task_type === 'DELIVERY')
    const install = tasks.find(t => t.task_type === 'INSTALLATION')
    const cancel = useCancelDeliveryNote()
    const reassign = useReassignTask()
    const setMechanic = useSetDeliveryMechanic()
    const [cancelOpen, setCancelOpen] = useState(false)
    const [reason, setReason] = useState('')
    const [newAssignee, setNewAssignee] = useState('')
    const canManage = hasPermission('sales.deliveries.update') || hasPermission('delivery.tasks.manage')
    const pendingTask = [pod, install].find(t => t?.status === 'pending')
    const canCancel = canManage && (status === 'draft' || status === 'confirmed')
    const poolFor = pendingTask?.task_type === 'DELIVERY' ? drivers : mechanics
    const confirmed = status !== 'draft' && status !== 'cancelled'

    const steps = [
        { label: 'DO dikonfirmasi', done: confirmed, info: confirmed ? 'Tugas pengiriman dibuat' : 'Menunggu konfirmasi' },
        { label: method === 'EXTERNAL' ? `Bukti kirim (${courierName})` : 'POD pengirim', done: pod?.status === 'posted', info: pod ? `${pod.assignee?.full_name ?? 'Belum ditugaskan'}${pod.posted_at ? ` · ${formatDateTime(pod.posted_at)}` : ''}` : '-' },
        ...(needsInstallation ? [{ label: 'Instalasi mekanik', done: install?.status === 'posted', info: install ? `${install.assignee?.full_name ?? 'Belum ditugaskan'}${install.posted_at ? ` · ${formatDateTime(install.posted_at)}` : ''}` : 'Menunggu POD' }] : []),
        { label: 'Faktur', done: !!invoiced, info: invoiced ? 'Sudah difakturkan' : status === 'completed' ? 'Siap difakturkan' : 'Menunggu pengiriman/instalasi' },
    ]

    return (
        <Card className="print:hidden">
            <CardHeader><CardTitle className="text-base">Alur Pengiriman & Instalasi</CardTitle></CardHeader>
            <CardContent className="space-y-4">
                <ol className="space-y-3">
                    {steps.map(s => (
                        <li key={s.label} className="flex items-start gap-2 text-sm">
                            {s.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-green-600" /> : <Circle className="mt-0.5 h-4 w-4 text-slate-300" />}
                            <div>
                                <div className={s.done ? 'font-medium' : 'text-muted-foreground'}>{s.label}</div>
                                <div className="text-xs text-muted-foreground">{s.info}</div>
                            </div>
                        </li>
                    ))}
                </ol>

                {status === 'draft' && hasPermission('sales.deliveries.update') && (
                    <div className="space-y-3 rounded-md border bg-amber-50 p-3">
                        <p className="text-xs text-amber-800">DO masih draf. Konfirmasi untuk mengurangi stok dan membuat tugas bagi pengirim.</p>
                        <MethodFields value={ship} onChange={setShip} />
                        {!external && <div className="space-y-1">
                            <Label>Pengirim *</Label>
                            <Select value={driverId} onValueChange={setDriverId}>
                                <SelectTrigger><SelectValue placeholder="Pilih pengirim" /></SelectTrigger>
                                <SelectContent>
                                    {drivers?.length ? drivers.map(u => <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>)
                                        : <SelectEmpty>Belum ada pengguna berperan Pengirim</SelectEmpty>}
                                </SelectContent>
                            </Select>
                        </div>}
                        {ship.needsInstallation && <div className="space-y-1">
                            <Label>Mekanik {external ? '(opsional)' : '*'}</Label>
                            <Select value={mechanicId} onValueChange={setMechanicId}>
                                <SelectTrigger><SelectValue placeholder="Pilih mekanik" /></SelectTrigger>
                                <SelectContent>
                                    {mechanics?.length ? mechanics.map(u => <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>)
                                        : <SelectEmpty>Belum ada pengguna berperan Mekanik</SelectEmpty>}
                                </SelectContent>
                            </Select>
                        </div>}
                        <Button className="w-full" disabled={!ready || confirm.isPending}
                            onClick={() => confirm.mutate({ deliveryNoteId: noteId, driverId, mechanicId, trackingNumber: trackingNumber ?? '', ...ship })}>
                            <Send className="mr-2 h-4 w-4" /> {confirm.isPending ? 'Memproses...' : 'Konfirmasi DO'}
                        </Button>
                    </div>
                )}

                {canManage && pendingTask && (
                    <ManualEntry key={pendingTask.id} taskId={pendingTask.id} type={pendingTask.task_type}
                        external={method === 'EXTERNAL'} courierName={courierName} trackingNumber={trackingNumber} />
                )}

                {canManage && pendingTask && !(method === 'EXTERNAL' && pendingTask.task_type === 'DELIVERY') && (
                    <div className="space-y-2 border-t pt-3">
                        <Label className="flex items-center gap-1 text-xs"><UserCog className="h-3 w-3" /> Ganti {pendingTask.task_type === 'DELIVERY' ? 'pengirim' : 'mekanik'}</Label>
                        <div className="flex gap-2">
                            <Select value={newAssignee} onValueChange={setNewAssignee}>
                                <SelectTrigger><SelectValue placeholder="Pilih petugas pengganti" /></SelectTrigger>
                                <SelectContent>
                                    {poolFor?.length ? poolFor.map(u => <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>)
                                        : <SelectEmpty>Tidak ada petugas dengan peran ini</SelectEmpty>}
                                </SelectContent>
                            </Select>
                            <Button variant="outline" disabled={!newAssignee || reassign.isPending}
                                onClick={() => reassign.mutate({ taskId: pendingTask.id, assigneeId: newAssignee }, { onSuccess: () => setNewAssignee('') })}>
                                Ganti
                            </Button>
                        </div>
                    </div>
                )}
                {canManage && status === 'confirmed' && needsInstallation && !install && (
                    <div className="space-y-2 border-t pt-3">
                        <Label className="text-xs">Ganti mekanik (instalasi)</Label>
                        <Select value="" onValueChange={v => setMechanic.mutate({ deliveryNoteId: noteId, mechanicId: v })}>
                            <SelectTrigger><SelectValue placeholder="Pilih mekanik pengganti" /></SelectTrigger>
                            <SelectContent>
                                {mechanics?.length ? mechanics.map(u => <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>)
                                    : <SelectEmpty>Belum ada pengguna berperan Mekanik</SelectEmpty>}
                            </SelectContent>
                        </Select>
                    </div>
                )}
                {canCancel && (
                    <Button variant="outline" className="w-full text-red-600 hover:text-red-700" onClick={() => setCancelOpen(true)}>
                        <Ban className="mr-2 h-4 w-4" /> Batalkan DO
                    </Button>
                )}
                <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Batalkan Perintah Pengiriman</DialogTitle>
                            <DialogDescription>
                                {status === 'confirmed'
                                    ? 'Stok akan dikembalikan, jurnal dibalik, dan tugas pengirim dibatalkan.'
                                    : 'DO draf akan dibatalkan.'} Setelah barang terkirim (POD diposting), DO tidak dapat dibatalkan; gunakan Retur Penjualan.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-1">
                            <Label>Alasan pembatalan *</Label>
                            <Textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="Mis. Salah input jumlah / pelanggan menunda" />
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setCancelOpen(false)}>Kembali</Button>
                            <Button variant="destructive" disabled={!reason.trim() || cancel.isPending}
                                onClick={() => cancel.mutate({ deliveryNoteId: noteId, reason }, { onSuccess: () => { setCancelOpen(false); setReason('') } })}>
                                {cancel.isPending ? 'Memproses...' : 'Batalkan DO'}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {pod?.status === 'posted' && (
                    <div className="space-y-2 border-t pt-3">
                        <div className="text-sm font-medium">Bukti Pengiriman</div>
                        <p className="text-xs text-muted-foreground">Penerima: {pod.received_by} — {pod.condition_notes}{pod.is_manual && ` (manual admin, diterima ${formatDate(pod.performed_at)})`}</p>
                        <TaskPhotos taskId={pod.id} readOnly />
                    </div>
                )}
                {install?.status === 'posted' && (
                    <div className="space-y-2 border-t pt-3">
                        <div className="text-sm font-medium">Bukti Pengerjaan</div>
                        <p className="text-xs text-muted-foreground">{install.performed_by_name && `${install.performed_by_name} — `}{install.condition_notes}{install.is_manual && ` (manual admin, dikerjakan ${formatDate(install.performed_at)})`}</p>
                        <TaskPhotos taskId={install.id} readOnly />
                    </div>
                )}

                {status === 'completed' && !invoiced && hasPermission('sales.invoices.create') && (
                    <Button asChild className="w-full">
                        <Link href={`/dashboard/sales/invoices/new?delivery_note_id=${noteId}`}>
                            <FileText className="mr-2 h-4 w-4" /> Buat Faktur dari DO ini
                        </Link>
                    </Button>
                )}
            </CardContent>
        </Card>
    )
}
