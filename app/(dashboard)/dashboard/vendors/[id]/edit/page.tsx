'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { AccDocFrame } from '@/components/erp/accurate-ui'
import { PermissionGuard } from '@/components/permission-guard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useUpdateVendor, useVendor } from '@/lib/queries/vendors'

type Form = {
    name: string
    contact_person: string
    phone: string
    email: string
    address: string
    city: string
    npwp: string
    payment_terms_days: number
    vendor_category: string
    notes: string
    is_active: boolean
}

const EMPTY: Form = {
    name: '', contact_person: '', phone: '', email: '', address: '', city: '', npwp: '',
    payment_terms_days: 30, vendor_category: '', notes: '', is_active: true,
}

export default function EditVendorPage() {
    return (
        <PermissionGuard permission="procurement.vendors.update">
            <EditVendorContent />
        </PermissionGuard>
    )
}

function EditVendorContent() {
    const { id } = useParams<{ id: string }>()
    const router = useRouter()
    const { data: vendor, isLoading } = useVendor(id)
    const updateVendor = useUpdateVendor()
    const [form, setForm] = useState<Form>(EMPTY)
    const [loaded, setLoaded] = useState(false)

    useEffect(() => {
        if (!vendor || loaded) return
        const v: any = vendor
        setForm({
            name: v.name || '', contact_person: v.contact_person || '', phone: v.phone || '', email: v.email || '',
            address: v.address || '', city: v.city || '', npwp: v.npwp || '',
            payment_terms_days: Number(v.payment_terms_days ?? 30), vendor_category: v.vendor_category || '',
            notes: v.notes || '', is_active: v.is_active !== false,
        })
        setLoaded(true)
    }, [vendor, loaded])

    const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm(f => ({ ...f, [key]: value }))

    const save = async () => {
        if (!form.name.trim()) return toast.error('Nama pemasok wajib diisi')
        if (!form.phone.trim()) return toast.error('Telepon wajib diisi')
        try {
            await updateVendor.mutateAsync({ id, ...form, payment_terms_days: Number(form.payment_terms_days) || 0 } as any)
            toast.success('Pemasok berhasil diperbarui')
            router.push(`/dashboard/vendors/${id}`)
        } catch (error: any) {
            toast.error('Gagal menyimpan', { description: error.message })
        }
    }

    const field = 'space-y-1.5'
    return (
        <AccDocFrame listHref="/dashboard/vendors" title="Ubah Data">
            {isLoading ? (
                <Skeleton className="h-64 w-full" />
            ) : !vendor ? (
                <div className="p-8 text-center text-slate-500">Pemasok tidak ditemukan.</div>
            ) : (
                <div className="mx-auto max-w-4xl rounded border border-slate-300 bg-white">
                    <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-lg font-semibold text-slate-800">Ubah Pemasok</div>
                    <div className="grid gap-4 p-4 md:grid-cols-2">
                        <div className={field}><Label>Nama Pemasok *</Label><Input value={form.name} onChange={e => set('name', e.target.value)} /></div>
                        <div className={field}><Label>Narahubung</Label><Input value={form.contact_person} onChange={e => set('contact_person', e.target.value)} /></div>
                        <div className={field}><Label>Telepon *</Label><Input value={form.phone} onChange={e => set('phone', e.target.value)} /></div>
                        <div className={field}><Label>Email</Label><Input type="email" value={form.email} onChange={e => set('email', e.target.value)} /></div>
                        <div className={field}><Label>Alamat</Label><Input value={form.address} onChange={e => set('address', e.target.value)} /></div>
                        <div className={field}><Label>Kota</Label><Input value={form.city} onChange={e => set('city', e.target.value)} /></div>
                        <div className={field}><Label>NPWP</Label><Input value={form.npwp} onChange={e => set('npwp', e.target.value)} /></div>
                        <div className={field}>
                            <Label>Kategori</Label>
                            <Select value={form.vendor_category} onValueChange={v => set('vendor_category', v)}>
                                <SelectTrigger><SelectValue placeholder="Pilih kategori" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="OIL_SUPPLIER">Pemasok Oli</SelectItem>
                                    <SelectItem value="PARTS_SUPPLIER">Pemasok Suku Cadang</SelectItem>
                                    <SelectItem value="SERVICES">Jasa</SelectItem>
                                    <SelectItem value="OTHER">Lainnya</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className={field}><Label>Termin Pembayaran (Hari)</Label><Input type="number" min={0} value={form.payment_terms_days} onChange={e => set('payment_terms_days', Number(e.target.value))} /></div>
                        <div className={field}>
                            <Label>Status</Label>
                            <Select value={form.is_active ? 'active' : 'inactive'} onValueChange={v => set('is_active', v === 'active')}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="active">Aktif</SelectItem>
                                    <SelectItem value="inactive">Nonaktif</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className={field + ' md:col-span-2'}><Label>Catatan</Label><Textarea rows={3} value={form.notes} onChange={e => set('notes', e.target.value)} /></div>
                    </div>
                    <div className="flex gap-3 border-t border-slate-200 px-4 py-3">
                        <Button onClick={save} disabled={updateVendor.isPending}>{updateVendor.isPending ? 'Menyimpan...' : 'Simpan Perubahan'}</Button>
                        <Button variant="outline" onClick={() => router.push(`/dashboard/vendors/${id}`)}>Batal</Button>
                    </div>
                </div>
            )}
        </AccDocFrame>
    )
}
