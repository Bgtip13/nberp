'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { PermissionGuard } from '@/components/permission-guard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, Pencil, MapPin } from 'lucide-react'
import { toast } from 'sonner'

const DEFAULT_TYPES = [
    { name: 'Gudang', description: 'Gudang penyimpanan barang' },
    { name: 'Toko', description: 'Toko / outlet penjualan' },
    { name: 'Kendaraan', description: 'Kendaraan penjualan keliling' },
]

type LocationRow = {
    id: string
    code: string
    name: string
    address: string | null
    contact_person: string | null
    contact_phone: string | null
    is_active: boolean
    type_id: string
    location_types?: { name: string } | null
}

export default function LocationsPage() {
    return (
        <PermissionGuard permission="settings.roles.manage">
            <LocationsContent />
        </PermissionGuard>
    )
}

function LocationsContent() {
    const supabase = createClient()
    const [rows, setRows] = useState<LocationRow[]>([])
    const [types, setTypes] = useState<{ id: string; name: string }[]>([])
    const [loading, setLoading] = useState(true)
    const [open, setOpen] = useState(false)
    const [saving, setSaving] = useState(false)
    const [editing, setEditing] = useState<LocationRow | null>(null)
    const [form, setForm] = useState({ code: '', name: '', type_id: '', address: '', contact_person: '', contact_phone: '' })

    const load = useCallback(async () => {
        setLoading(true)
        let { data: t } = await supabase.from('location_types').select('id, name').order('name')
        if (!t || t.length === 0) {
            await supabase.from('location_types').upsert(DEFAULT_TYPES, { onConflict: 'name' })
            const res = await supabase.from('location_types').select('id, name').order('name')
            t = res.data
        }
        setTypes(t || [])
        const { data, error } = await supabase
            .from('locations')
            .select('id, code, name, address, contact_person, contact_phone, is_active, type_id, location_types(name)')
            .order('name')
        if (error) toast.error('Gagal memuat lokasi: ' + error.message)
        setRows((data as any) || [])
        setLoading(false)
    }, [supabase])

    useEffect(() => { load() }, [load])

    const openNew = () => {
        setEditing(null)
        setForm({ code: '', name: '', type_id: types[0]?.id || '', address: '', contact_person: '', contact_phone: '' })
        setOpen(true)
    }

    const openEdit = (r: LocationRow) => {
        setEditing(r)
        setForm({
            code: r.code, name: r.name, type_id: r.type_id,
            address: r.address || '', contact_person: r.contact_person || '', contact_phone: r.contact_phone || '',
        })
        setOpen(true)
    }

    const save = async () => {
        if (!form.code.trim() || !form.name.trim() || !form.type_id) {
            toast.error('Kode, nama, dan tipe wajib diisi')
            return
        }
        setSaving(true)
        const payload = {
            code: form.code.trim().toUpperCase(),
            name: form.name.trim(),
            type_id: form.type_id,
            address: form.address || null,
            contact_person: form.contact_person || null,
            contact_phone: form.contact_phone || null,
        }
        const { error } = editing
            ? await supabase.from('locations').update(payload).eq('id', editing.id)
            : await supabase.from('locations').insert(payload)
        setSaving(false)
        if (error) {
            toast.error(error.message.includes('locations_code_key') ? 'Kode lokasi sudah dipakai' : 'Gagal menyimpan: ' + error.message)
            return
        }
        toast.success(editing ? 'Lokasi diperbarui' : 'Lokasi ditambahkan')
        setOpen(false)
        await load()
        // Super Admin otomatis melihat semua lokasi; muat ulang agar pemilih lokasi ikut terbarui
        window.location.reload()
    }

    const toggleActive = async (r: LocationRow) => {
        const { error } = await supabase.from('locations').update({ is_active: !r.is_active }).eq('id', r.id)
        if (error) return toast.error('Gagal mengubah status: ' + error.message)
        toast.success(r.is_active ? 'Lokasi dinonaktifkan' : 'Lokasi diaktifkan')
        load()
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Lokasi / Gudang</h1>
                    <p className="text-sm text-muted-foreground">
                        Kelola gudang, toko, dan kendaraan. Super Admin otomatis dapat mengakses semua lokasi.
                    </p>
                </div>
                <Button onClick={openNew}><Plus className="mr-2 h-4 w-4" />Tambah Lokasi</Button>
            </div>

            <Card>
                <CardHeader><CardTitle className="flex items-center gap-2 text-base"><MapPin className="h-4 w-4" />Daftar Lokasi</CardTitle></CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Kode</TableHead>
                                <TableHead>Nama</TableHead>
                                <TableHead>Tipe</TableHead>
                                <TableHead>Alamat</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-24" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Memuat...</TableCell></TableRow>
                            ) : rows.length === 0 ? (
                                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Belum ada lokasi. Klik tombol Tambah Lokasi untuk membuat gudang pertama.</TableCell></TableRow>
                            ) : rows.map(r => (
                                <TableRow key={r.id}>
                                    <TableCell className="font-mono">{r.code}</TableCell>
                                    <TableCell className="font-medium">{r.name}</TableCell>
                                    <TableCell>{r.location_types?.name}</TableCell>
                                    <TableCell className="max-w-[260px] truncate">{r.address}</TableCell>
                                    <TableCell>
                                        <button onClick={() => toggleActive(r)}>
                                            <Badge variant={r.is_active ? 'default' : 'secondary'}>{r.is_active ? 'Aktif' : 'Nonaktif'}</Badge>
                                        </button>
                                    </TableCell>
                                    <TableCell><Button variant="ghost" size="icon" onClick={() => openEdit(r)}><Pencil className="h-4 w-4" /></Button></TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader><DialogTitle>{editing ? 'Ubah Lokasi' : 'Tambah Lokasi'}</DialogTitle></DialogHeader>
                    <div className="grid gap-4 py-2">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>Kode *</Label>
                                <Input value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} placeholder="GD-001" />
                            </div>
                            <div className="space-y-2">
                                <Label>Tipe *</Label>
                                <Select value={form.type_id} onValueChange={v => setForm({ ...form, type_id: v })}>
                                    <SelectTrigger><SelectValue placeholder="Pilih tipe" /></SelectTrigger>
                                    <SelectContent>{types.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>Nama *</Label>
                            <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Gudang Utama" />
                        </div>
                        <div className="space-y-2">
                            <Label>Alamat</Label>
                            <Input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Jl. ..., Kota, Provinsi" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>Penanggung Jawab</Label>
                                <Input value={form.contact_person} onChange={e => setForm({ ...form, contact_person: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>No. Telepon</Label>
                                <Input value={form.contact_phone} onChange={e => setForm({ ...form, contact_phone: e.target.value })} placeholder="08xx / +62..." />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setOpen(false)}>Batal</Button>
                        <Button onClick={save} disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
