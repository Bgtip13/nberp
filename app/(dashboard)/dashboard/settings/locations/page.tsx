'use client'

import { AccurateList, StatusText, type AccAction } from '@/components/erp/accurate-list'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { PermissionGuard } from '@/components/permission-guard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Pencil, Power } from 'lucide-react'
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
        <>
            <AccurateList<LocationRow>
                title="Lokasi / Gudang"
                rows={rows}
                loading={loading}
                onNew={openNew}
                newLabel="Tambah lokasi"
                onRefresh={load}
                exportName="Lokasi"
                emptyText="Belum ada lokasi. Klik tombol + untuk membuat gudang pertama."
                search={r => `${r.code} ${r.name} ${r.address || ''} ${r.contact_person || ''}`}
                defaultSort={{ key: 'name', order: 'asc' }}
                filters={[
                    {
                        key: 'type', label: 'Tipe',
                        options: [{ value: 'all', label: 'Semua' }, ...types.map(t => ({ value: t.id, label: t.name }))],
                        test: (r, v) => r.type_id === v,
                    },
                    {
                        key: 'status', label: 'Status',
                        options: [{ value: 'all', label: 'Semua' }, { value: 'active', label: 'Aktif' }, { value: 'inactive', label: 'Nonaktif' }],
                        test: (r, v) => (v === 'active' ? r.is_active : !r.is_active),
                    },
                ]}
                columns={[
                    { key: 'code', label: 'Kode', width: 'w-36', render: r => <span className="font-mono">{r.code}</span>, sort: r => r.code || '', csv: r => r.code },
                    { key: 'name', label: 'Nama', render: r => r.name, sort: r => (r.name || '').toLowerCase() },
                    { key: 'type', label: 'Tipe', width: 'w-40', render: r => r.location_types?.name, sort: r => r.location_types?.name || '' },
                    { key: 'address', label: 'Alamat', optional: true, render: r => r.address, sort: r => r.address || '' },
                    { key: 'contact', label: 'Penanggung Jawab', width: 'w-52', optional: true, render: r => [r.contact_person, r.contact_phone].filter(Boolean).join(' / '), sort: r => r.contact_person || '' },
                    { key: 'status', label: 'Status', width: 'w-36', render: r => <StatusText tone={r.is_active ? 'good' : 'muted'}>{r.is_active ? 'Aktif' : 'Nonaktif'}</StatusText>, sort: r => (r.is_active ? 1 : 0), csv: r => (r.is_active ? 'Aktif' : 'Nonaktif') },
                ]}
                rowActions={r => [
                    { label: 'Ubah', icon: <Pencil className="h-4 w-4" />, onClick: () => openEdit(r) },
                    { label: r.is_active ? 'Nonaktifkan' : 'Aktifkan', icon: <Power className="h-4 w-4" />, danger: r.is_active, onClick: () => toggleActive(r) },
                ] as AccAction[]}
            />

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
        </>
    )
}
