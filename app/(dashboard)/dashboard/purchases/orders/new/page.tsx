'use client'

import { CurrencyInput } from '@/components/ui/currency-input'
import { useState, useEffect, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { FileText, Info, NotebookPen, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { DocTabs, SideTabs, SplitSave, TotalBox } from '@/components/erp/accurate-ui'
import { Combobox } from '@/components/erp/combobox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLocation } from '@/components/providers/location-provider'
import { useVendors } from '@/lib/queries/vendors'
import { useProducts } from '@/lib/queries/products'
import { useLocations } from '@/lib/queries/locations'
import { useCreatePurchaseOrder } from '@/lib/queries/purchase-orders'
import { formatCurrency } from '@/lib/utils'

type POItem = {
    id: string
    product_id: string
    product_name: string
    product_sku: string
    quantity: number
    unit_price: number
    discount_percentage: number
    tax_percentage: number
    line_total: number
}

export default function NewPurchaseOrderPage() {
    const router = useRouter()
    const queryClient = useQueryClient()

    const [vendorId, setVendorId] = useState(useSearchParams().get('vendor') || '')
    const [locationId, setLocationId] = useState('')

    // Satu gudang bawaan: lokasi diisi otomatis dan pilihannya disembunyikan
    const { currentLocationId: defaultLocationId } = useLocation()
    useEffect(() => {
        if (defaultLocationId) setLocationId(prev => prev || defaultLocationId)
    }, [defaultLocationId])
    const [poDate, setPoDate] = useState(new Date().toISOString().split('T')[0])
    const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('')
    const [notes, setNotes] = useState('')
    const [termsAndConditions, setTermsAndConditions] = useState('')
    const [items, setItems] = useState<POItem[]>([])

    const [section, setSection] = useState<'rincian' | 'info' | 'catatan'>('rincian')

    const { data: vendors } = useVendors()
    const { data: products } = useProducts()
    const { data: locations } = useLocations()
    const createPO = useCreatePurchaseOrder()

    const addProduct = (productId: string) => {
        const product: any = products?.find(p => p.id === productId)
        if (!product) return
        const unitPrice = Number(product.cost_price ?? 0)
        setItems(prev => [...prev, {
            id: Math.random().toString(),
            product_id: productId,
            product_name: product.name,
            product_sku: product.sku,
            quantity: 1,
            unit_price: unitPrice,
            discount_percentage: 0,
            tax_percentage: 0,
            line_total: unitPrice,
        }])
    }

    const updateItem = (id: string, patch: Partial<Pick<POItem, 'quantity' | 'unit_price'>>) => {
        setItems(prev => prev.map(it => {
            if (it.id !== id) return it
            const next = { ...it, ...patch }
            return { ...next, line_total: next.quantity * next.unit_price }
        }))
    }

    const handleRemoveItem = (id: string) => {
        setItems(items.filter(item => item.id !== id))
    }

    const handleSubmit = async () => {

        if (!vendorId || !locationId) {
            toast.error('Kesalahan', {
                description: 'Silakan pilih pemasok dan lokasi',
            })
            return
        }

        if (items.length === 0) {
            toast.error('Kesalahan', {
                description: 'Tambahkan minimal satu barang',
            })
            return
        }
        if (items.some(it => !(it.quantity > 0))) {
            toast.error('Kesalahan', { description: 'Kuantitas harus lebih dari 0' })
            return
        }

        try {
            await createPO.mutateAsync({
                vendorId,
                locationId,
                poDate,
                expectedDeliveryDate,
                items: items.map(item => ({
                    product_id: item.product_id,
                    quantity: item.quantity,
                    unit_price: item.unit_price,
                    discount_percentage: item.discount_percentage,
                    tax_percentage: item.tax_percentage,
                })),
                notes,
                termsAndConditions,
            })

            toast.success('Berhasil', {
                description: 'Pesanan pembelian berhasil dibuat!',
            })

            await queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
            await queryClient.refetchQueries({ queryKey: ['purchase-orders'] })

            router.push('/dashboard/purchases/orders')
            router.refresh()
        } catch (error: any) {
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    const subtotal = items.reduce((sum, item) => sum + item.line_total, 0)

    const vendorOptions = useMemo(() => (vendors || []).map((v: any) => ({
        value: v.id, label: v.name, right: v.vendor_code || v.code, keywords: `${v.name} ${v.vendor_code || ''} ${v.code || ''}`,
    })), [vendors])
    const productOptions = useMemo(() => (products || []).map((p: any) => ({
        value: p.id, label: p.name, right: p.sku, keywords: `${p.name} ${p.sku || ''} ${p.code || ''}`,
    })), [products])

    const lbl = 'text-[15px] text-slate-700'
    const req = <span className="ml-1 text-red-500">*</span>
    const inputCls = 'h-10 rounded border-slate-300 bg-white text-[15px] shadow-none'
    const listHref = '/dashboard/purchases/orders'
    const canSave = !!vendorId && !!locationId && items.length > 0 && !createPO.isPending

    return (
        <div className="-m-3 flex min-h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <DocTabs listHref={listHref} closeHref={listHref} title="Data Baru" />

            <div className="grid shrink-0 items-start gap-x-8 gap-y-3 border-b border-slate-200 px-4 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
                <div className="space-y-3">
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>Pemasok{req}</span>
                        <Combobox options={vendorOptions} value={vendorId} onChange={id => setVendorId(id)} placeholder="Cari/Pilih Pemasok..." className="[&>div:first-child]:h-10" inputClassName="text-[15px]" />
                    </div>
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>Tanggal{req}</span>
                        <Input className={inputCls + ' max-w-[14rem]'} type="date" value={poDate} onChange={e => setPoDate(e.target.value)} />
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>No PO #{req}</span>
                        <Input className={inputCls + ' bg-slate-100 font-mono'} readOnly tabIndex={-1} value="(Otomatis)" />
                    </div>
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>Perkiraan Tiba</span>
                        <Input className={inputCls + ' max-w-[14rem]'} type="date" value={expectedDeliveryDate} min={poDate} onChange={e => setExpectedDeliveryDate(e.target.value)} />
                    </div>
                    {!defaultLocationId && (
                        <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                            <span className={lbl}>Lokasi{req}</span>
                            <div>
                                <Select value={locationId} onValueChange={setLocationId}>
                                    <SelectTrigger className="h-10"><SelectValue placeholder="Pilih lokasi" /></SelectTrigger>
                                    <SelectContent>
                                        {locations?.map(l => <SelectItem key={l.id} value={l.id}>{l.name} ({l.code})</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                {!locations?.length && <p className="mt-1 text-xs text-red-600">Belum ada gudang aktif. Jalankan patch 011 di Supabase.</p>}
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex flex-col items-end gap-2">
                    <SplitSave
                        title="Simpan pesanan pembelian (draf)"
                        saving={createPO.isPending}
                        disabled={!canSave}
                        onSave={handleSubmit}
                        items={[{ label: 'Simpan Pesanan Pembelian', onClick: handleSubmit, disabled: !canSave }]}
                    />
                </div>
            </div>

            <div className="flex min-h-0 flex-1 bg-slate-50 px-3 pt-3">
                <SideTabs
                    value={section}
                    onChange={setSection}
                    items={[
                        { id: 'rincian', title: 'Rincian Barang', icon: <FileText className="h-5 w-5" /> },
                        { id: 'info', title: 'Syarat & Ketentuan', icon: <Info className="h-5 w-5" /> },
                        { id: 'catatan', title: 'Catatan Internal', icon: <NotebookPen className="h-5 w-5" /> },
                    ]}
                />
                <div className="flex min-w-0 flex-1 flex-col rounded border border-slate-300 bg-white">
                    {section === 'rincian' && (
                        <>
                            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
                                <span className="text-[13px] text-slate-500">{items.length ? `${items.length} baris` : ''}</span>
                                <h2 className="text-xl text-slate-800">Rincian Barang{req}</h2>
                            </div>
                            <div className="acc-scroll min-h-0 flex-1 overflow-auto">
                                <table className="w-full min-w-[760px] border-collapse text-[15px]">
                                    <thead>
                                        <tr className="bg-[var(--acc-head)] text-[13px] text-white">
                                            <th className="w-10 px-2 py-2.5" />
                                            <th className="px-3 py-2.5 text-left font-semibold">Nama Barang &amp; Jasa</th>
                                            <th className="w-36 px-3 py-2.5 text-left font-semibold">Kode #</th>
                                            <th className="w-32 px-3 py-2.5 text-right font-semibold">Kuantitas</th>
                                            <th className="w-40 px-3 py-2.5 text-right font-semibold">@Harga</th>
                                            <th className="w-40 px-3 py-2.5 text-right font-semibold">Total Harga</th>
                                            <th className="w-12 px-2 py-2.5" />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.length === 0 && (
                                            <tr><td colSpan={7} className="h-24 text-center text-slate-500">Belum ada data. Pilih barang pada baris di bawah.</td></tr>
                                        )}
                                        {items.map((it, i) => (
                                            <tr key={it.id} className="border-b border-slate-200 hover:bg-[var(--acc-row-hover)]">
                                                <td className="px-2 py-2 text-center text-xs text-slate-400">{i + 1}</td>
                                                <td className="px-3 py-2">{it.product_name}</td>
                                                <td className="px-3 py-2 text-slate-600">{it.product_sku}</td>
                                                <td className="px-3 py-1.5">
                                                    <Input className="h-8 text-right" type="number" step="0.001" min={0} value={it.quantity} onChange={e => updateItem(it.id, { quantity: Number(e.target.value) })} />
                                                </td>
                                                <td className="px-3 py-1.5">
                                                    <CurrencyInput className="h-8" value={it.unit_price} onValueChange={v => updateItem(it.id, { unit_price: v })} />
                                                </td>
                                                <td className="px-3 py-2 text-right font-medium tabular-nums">{formatCurrency(it.line_total)}</td>
                                                <td className="px-2 py-2 text-center">
                                                    <button type="button" aria-label="Hapus baris" onClick={() => handleRemoveItem(it.id)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600">
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                        <tr className="bg-slate-50">
                                            <td className="px-2 py-2" />
                                            <td className="px-3 py-2" colSpan={6}>
                                                <Combobox options={productOptions} onChange={id => addProduct(id)} clearOnSelect placeholder="Cari/Pilih Barang & Jasa untuk menambah baris..." className="[&>div:first-child]:h-9" />
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                    {section === 'info' && (
                        <div className="space-y-2 p-5">
                            <h2 className="text-xl text-slate-800">Syarat &amp; Ketentuan</h2>
                            <Textarea rows={6} value={termsAndConditions} onChange={e => setTermsAndConditions(e.target.value)} placeholder="Termin pembayaran, syarat pengiriman, dll..." className="text-[15px]" />
                        </div>
                    )}
                    {section === 'catatan' && (
                        <div className="space-y-2 p-5">
                            <h2 className="text-xl text-slate-800">Catatan Internal</h2>
                            <Textarea rows={6} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Catatan internal (tidak terlihat oleh pemasok)..." className="text-[15px]" />
                        </div>
                    )}
                </div>
            </div>

            <div className="flex shrink-0 justify-end bg-slate-50 px-3 py-3">
                <div className="flex w-full max-w-md flex-wrap rounded border border-slate-300 bg-white">
                    <TotalBox label="Sub Total">{formatCurrency(subtotal)}</TotalBox>
                    <TotalBox label="Total" strong>{formatCurrency(subtotal)}</TotalBox>
                </div>
            </div>
        </div>
    )
}
