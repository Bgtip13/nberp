'use client'

import { useState } from 'react'
import { format } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { TaskPhotos } from '@/components/delivery/task-photos'
import { usePostTaskManual, type TaskType } from '@/lib/queries/sales-workflow'

type Props = { taskId: string; type: TaskType; external: boolean; courierName?: string | null; trackingNumber?: string | null }

/** Form admin di halaman DO. Terbuka otomatis untuk ekspedisi luar. */
export function ManualEntry({ taskId, type, external, courierName, trackingNumber }: Props) {
    const isPod = type === 'DELIVERY'
    const [open, setOpen] = useState(external)
    const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'))
    const [person, setPerson] = useState('')
    const [notes, setNotes] = useState('')
    const [courier, setCourier] = useState(courierName ?? '')
    const [resi, setResi] = useState(trackingNumber ?? '')
    const post = usePostTaskManual()

    if (!open) {
        return (
            <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
                {isPod ? 'Isi bukti kirim manual' : 'Isi hasil instalasi manual'}
            </Button>
        )
    }

    return (
        <div className="space-y-3 rounded-md border bg-sky-50 p-3">
            <div className="text-sm font-medium">{isPod ? 'Bukti kirim (diisi admin)' : 'Hasil instalasi (diisi admin)'}</div>
            {isPod && external && (
                <>
                    <div className="space-y-1"><Label>Ekspedisi</Label><Input value={courier} onChange={e => setCourier(e.target.value)} /></div>
                    <div className="space-y-1"><Label>No. resi</Label><Input value={resi} onChange={e => setResi(e.target.value)} /></div>
                </>
            )}
            <div className="space-y-1">
                <Label>{isPod ? 'Tanggal diterima *' : 'Tanggal dikerjakan *'}</Label>
                <Input type="date" value={date} max={format(new Date(), 'yyyy-MM-dd')} onChange={e => setDate(e.target.value)} />
            </div>
            <div className="space-y-1">
                <Label>{isPod ? 'Nama penerima *' : 'Nama teknisi (opsional)'}</Label>
                <Input value={person} onChange={e => setPerson(e.target.value)} />
            </div>
            <div className="space-y-1">
                <Label>Keterangan (opsional)</Label>
                <Textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} />
            </div>
            <TaskPhotos taskId={taskId} optional />
            <Button className="w-full" disabled={post.isPending || !date || (isPod && !person.trim())}
                onClick={() => post.mutate({ taskId, date, notes, person, courierName: courier, trackingNumber: resi })}>
                {post.isPending ? 'Menyimpan...' : 'Simpan & posting'}
            </Button>
            <p className="text-xs text-muted-foreground">Setelah diposting tidak dapat dibatalkan.</p>
        </div>
    )
}
