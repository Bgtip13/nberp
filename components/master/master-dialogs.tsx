'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { useSaveCategory, useSaveUnit } from '@/lib/queries/master-data'

type Cat = { id?: string; code?: string; name?: string; costing_method?: 'AVCO' | 'FIFO'; description?: string | null }
type Unit = { id?: string; code?: string; name?: string; description?: string | null }

export function CategoryDialog({ open, onOpenChange, initial, onSaved }: {
    open: boolean; onOpenChange: (o: boolean) => void; initial?: Cat | null; onSaved?: (row: any) => void
}) {
    const save = useSaveCategory()
    const [code, setCode] = useState(''); const [name, setName] = useState('')
    const [method, setMethod] = useState<'AVCO' | 'FIFO'>('AVCO'); const [desc, setDesc] = useState('')
    useEffect(() => {
        if (open) { setCode(initial?.code || ''); setName(initial?.name || ''); setMethod(initial?.costing_method || 'AVCO'); setDesc(initial?.description || '') }
    }, [open, initial])

    const submit = async () => {
        if (!code.trim() || !name.trim()) return toast.error('Kode dan nama kategori wajib diisi')
        const row = await save.mutateAsync({ id: initial?.id, code, name, costing_method: method, description: desc || null }).catch(() => null)
        if (row) { onSaved?.(row); onOpenChange(false) }
    }
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>{initial?.id ? 'Ubah' : 'Tambah'} Kategori Barang</DialogTitle>
                    <DialogDescription>Kategori dipakai untuk mengelompokkan barang dan jasa.</DialogDescription></DialogHeader>
                <div className="space-y-3">
                    <div className="space-y-1"><Label>Kode *</Label><Input value={code} onChange={e => setCode(e.target.value)} placeholder="mis. AC" maxLength={20} /></div>
                    <div className="space-y-1"><Label>Nama *</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="mis. Pendingin Ruangan" /></div>
                    <div className="space-y-1"><Label>Metode Biaya Persediaan</Label>
                        <Select value={method} onValueChange={v => setMethod(v as 'AVCO' | 'FIFO')}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="AVCO">Rata-rata bergerak (AVCO)</SelectItem>
                                <SelectItem value="FIFO">Masuk pertama keluar pertama (FIFO)</SelectItem>
                            </SelectContent>
                        </Select></div>
                    <div className="space-y-1"><Label>Keterangan</Label><Input value={desc} onChange={e => setDesc(e.target.value)} /></div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
                    <Button onClick={submit} disabled={save.isPending}>{save.isPending ? 'Menyimpan...' : 'Simpan'}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export function UnitDialog({ open, onOpenChange, initial, onSaved }: {
    open: boolean; onOpenChange: (o: boolean) => void; initial?: Unit | null; onSaved?: (row: any) => void
}) {
    const save = useSaveUnit()
    const [code, setCode] = useState(''); const [name, setName] = useState(''); const [desc, setDesc] = useState('')
    useEffect(() => { if (open) { setCode(initial?.code || ''); setName(initial?.name || ''); setDesc(initial?.description || '') } }, [open, initial])

    const submit = async () => {
        if (!code.trim() || !name.trim()) return toast.error('Kode dan nama satuan wajib diisi')
        const row = await save.mutateAsync({ id: initial?.id, code, name, description: desc || null }).catch(() => null)
        if (row) { onSaved?.(row); onOpenChange(false) }
    }
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>{initial?.id ? 'Ubah' : 'Tambah'} Satuan</DialogTitle>
                    <DialogDescription>Satuan ukuran barang, mis. Pcs, Unit, Meter.</DialogDescription></DialogHeader>
                <div className="space-y-3">
                    <div className="space-y-1"><Label>Kode *</Label><Input value={code} onChange={e => setCode(e.target.value)} placeholder="mis. UNIT" maxLength={10} /></div>
                    <div className="space-y-1"><Label>Nama *</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="mis. Unit" /></div>
                    <div className="space-y-1"><Label>Keterangan</Label><Input value={desc} onChange={e => setDesc(e.target.value)} /></div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
                    <Button onClick={submit} disabled={save.isPending}>{save.isPending ? 'Menyimpan...' : 'Simpan'}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
