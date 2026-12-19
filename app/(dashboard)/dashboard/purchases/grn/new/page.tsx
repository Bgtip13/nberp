'use client'

import { CurrencyInput } from '@/components/ui/currency-input'
import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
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
import { usePurchaseOrder } from '@/lib/queries/purchase-orders'
import { useCreateGoodsReceipt } from '@/lib/queries/goods-receipts'
import { formatCurrency } from '@/lib/utils'

type GRNItem = {
    id: string
    po_item_id?: string
    product_id: string
    product_name: string
    product_sku: string
    quantity_received: number
    unit_cost: number
    batch_number?: string
    expiry_date?: string
    line_total: number
}

export default function NewGoodsReceiptPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const poId = searchParams.get('po') || searchParams.get('po_id')

    // Queries
    const { data: po, isLoading: poLoading } = usePurchaseOrder(poId || '')
    const { data: vendors } = useVendors()
    const { data: products } = useProducts()
    const { data: locations } = useLocations()
    const createGRN = useCreateGoodsReceipt()
    const { allowedLocationIds } = useLocation()

    // Filter locations by LBAC
    const allowedLocations = locations?.filter(loc => allowedLocationIds.includes(loc.id))
    const poLocation = po?.locations || locations?.find(loc => loc.id === po?.location_id)
    const locationOptions = poLocation && !allowedLocations?.some(loc => loc.id === poLocation.id)
        ? [...(allowedLocations || []), poLocation]
        : allowedLocations
    const poVendor = vendors?.find(v => v.id === po?.vendor_id) || po?.vendors
    const vendorOptions = poVendor && !vendors?.some(v => v.id === poVendor.id)
        ? [...(vendors || []), poVendor]
        : vendors

    // State
    const [vendorId, setVendorId] = useState('')
    const [locationId, setLocationId] = useState('')

    // Satu gudang bawaan: lokasi diisi otomatis dan pilihannya disembunyikan
    const { currentLocationId: defaultLocationId } = useLocation()
    useEffect(() => {
        if (defaultLocationId) setLocationId(prev => prev || defaultLocationId)
    }, [defaultLocationId])
    const [receiptDate, setReceiptDate] = useState(new Date().toISOString().split('T')[0])
    const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState('')
    const [vendorInvoiceDate, setVendorInvoiceDate] = useState('')
    const [notes, setNotes] = useState('')
    const [section, setSection] = useState<'rincian' | 'info' | 'catatan'>('rincian')
    const [items, setItems] = useState<GRNItem[]>([])

    // Load PO data if available
    useEffect(() => {
        if (po) {
            setVendorId(prev => prev || po.vendor_id || po.vendors?.id || '')
            setLocationId(prev => prev || po.location_id || '')
            if (!receiptDate) {
                setReceiptDate(new Date().toISOString().split('T')[0])
            }

            const newItems = (po.purchase_order_items || []).map((item: any) => {
                const orderedQty = Number(item.quantity || 0)
                const receivedQty = Number(item.quantity_received || 0)
                const remainingQty = Math.max(0, orderedQty - receivedQty)
                return {
                    id: Math.random().toString(),
                    po_item_id: item.id,
                    product_id: item.product_id,
                    product_name: item.products?.name || 'Item',
                    product_sku: item.products?.sku || '-',
                    quantity_received: remainingQty,
                    unit_cost: Number(item.unit_price || 0),
                    line_total: remainingQty * Number(item.unit_price || 0)
                }
            }).filter((item: GRNItem) => item.quantity_received > 0)

            setItems(newItems)
        }
    }, [po])

    // Helpers
    // Tanpa PO, barang dipilih manual (jasa tidak punya stok sehingga tidak ditampilkan)
    const productOptions = (products || [])
        .filter((p: any) => p.is_active !== false && p.item_type !== 'SERVICE')
        .map((p: any) => ({ value: p.id, label: `${p.sku} — ${p.name}`, keywords: p.sku }))

    const handleAddProduct = (productId: string) => {
        const p: any = products?.find(x => x.id === productId)
        if (!p) return
        const cost = Number(p.cost_price || 0)
        setItems(prev => prev.some(i => i.product_id === productId)
            ? prev.map(i => i.product_id === productId
                ? { ...i, quantity_received: i.quantity_received + 1, line_total: (i.quantity_received + 1) * i.unit_cost }
                : i)
            : [...prev, {
                id: Math.random().toString(), product_id: p.id, product_name: p.name, product_sku: p.sku,
                quantity_received: 1, unit_cost: cost, line_total: cost,
            }])
    }

    const handleQuantityChange = (id: string, qty: number) => {
        setItems(items.map(item => {
            if (item.id === id) {
                return {
                    ...item,
                    quantity_received: qty,
                    line_total: qty * item.unit_cost
                }
            }
            return item
        }))
    }

    const handleCostChange = (id: string, cost: number) => {
        setItems(items.map(item => {
            if (item.id === id) {
                return {
                    ...item,
                    unit_cost: cost,
                    line_total: item.quantity_received * cost
                }
            }
            return item
        }))
    }

    const handleBatchChange = (id: string, batch: string) => {
        setItems(items.map(item => item.id === id ? { ...item, batch_number: batch } : item))
    }

    const handleExpiryChange = (id: string, date: string) => {
        setItems(items.map(item => item.id === id ? { ...item, expiry_date: date } : item))
    }

    const handleRemoveItem = (id: string) => {
        setItems(items.filter(item => item.id !== id))
    }

    // Submit
    const handleSubmit = async () => {

        const effectiveVendorId = vendorId || po?.vendor_id || po?.vendors?.id || ''
        const effectiveLocationId = locationId || po?.location_id || ''

        if (!effectiveVendorId || !effectiveLocationId) {
            toast.error('Kesalahan', { description: 'Silakan pilih pemasok dan lokasi' })
            return
        }

        if (!poId && items.some(item => !(item.quantity_received > 0))) {
            toast.error('Kesalahan', { description: 'Kuantitas diterima harus lebih dari 0' })
            return
        }

        if (items.length === 0) {
            toast.error('Kesalahan', { description: 'Tidak ada barang untuk diterima' })
            return
        }

        try {
            await createGRN.mutateAsync({
                poId: poId || undefined,
                vendorId: effectiveVendorId,
                locationId: effectiveLocationId,
                receiptDate,
                vendorInvoiceNumber,
                vendorInvoiceDate: vendorInvoiceDate || undefined,
                items: items.map(item => ({
                    po_item_id: item.po_item_id,
                    product_id: item.product_id,
                    quantity_received: item.quantity_received,
                    unit_cost: item.unit_cost,
                    batch_number: item.batch_number,
                    expiry_date: item.expiry_date || undefined,
                })),
                notes,
            })

            toast.success('Berhasil', { description: 'Barang berhasil diterima!' })
            router.push('/dashboard/purchases/grn')
        } catch (error: any) {
            toast.error('Kesalahan', { description: error.message })
        }
    }

    const totalAmount = items.reduce((sum, item) => sum + item.line_total, 0)

    if (poId && poLoading) {
        return <div className="flex items-center justify-center h-64">Memuat pesanan pembelian...</div>
    }

    const vendorComboOptions = (vendorOptions || []).map((v: any) => ({
        value: v.id, label: v.name, right: v.vendor_code || v.code, keywords: `${v.name} ${v.vendor_code || ''} ${v.code || ''}`,
    }))

    const lbl = 'text-[15px] text-slate-700'
    const inputCls = 'h-10 rounded border-slate-300 bg-white text-[15px] shadow-none'
    const listHref = '/dashboard/purchases/grn'
    const effectiveVendor = vendorId || po?.vendor_id || po?.vendors?.id || ''
    const effectiveLocation = locationId || po?.location_id || ''
    const canSave = !!effectiveVendor && !!effectiveLocation && items.length > 0 && !createGRN.isPending
    const colCount = poId ? 7 : 8

    return (
        <div className="-m-3 flex min-h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <DocTabs listHref={listHref} closeHref={listHref} title={poId ? `Dari PO ${po?.po_number ?? ''}` : 'Data Baru'} />

            <div className="grid shrink-0 items-start gap-x-8 gap-y-3 border-b border-slate-200 px-4 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
                <div className="space-y-3">
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>Pemasok<span className="ml-1 text-red-500">*</span></span>
                        {poId ? (
                            <Input className={inputCls + ' bg-slate-100'} value={poVendor?.name || (po?.vendor_id ? `Vendor ${po.vendor_id}` : '-')} disabled />
                        ) : (
                            <Combobox options={vendorComboOptions} value={vendorId} onChange={id => setVendorId(id)} placeholder="Cari/Pilih Pemasok..." className="[&>div:first-child]:h-10" inputClassName="text-[15px]" />
                        )}
                    </div>
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>Tanggal<span className="ml-1 text-red-500">*</span></span>
                        <Input className={inputCls + ' max-w-[14rem]'} type="date" value={receiptDate} onChange={e => setReceiptDate(e.target.value)} required />
                    </div>
                    {!defaultLocationId && (
                        <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                            <span className={lbl}>Lokasi<span className="ml-1 text-red-500">*</span></span>
                            {poId ? (
                                <Input className={inputCls + ' bg-slate-100'} value={poLocation ? poLocation.name : (po?.location_id ? `Lokasi ${po.location_id}` : '-')} disabled />
                            ) : (
                                <div>
                                    <Select value={locationId} onValueChange={setLocationId}>
                                        <SelectTrigger className="h-10"><SelectValue placeholder="Pilih lokasi" /></SelectTrigger>
                                        <SelectContent>
                                            {locationOptions?.map(l => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                    {!locations?.length && <p className="mt-1 text-xs text-red-600">Belum ada gudang aktif. Jalankan patch 011 di Supabase.</p>}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="space-y-3">
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>No GRN #</span>
                        <Input className={inputCls + ' bg-slate-100 font-mono'} readOnly tabIndex={-1} value="(Otomatis)" />
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>No. Faktur Pemasok</span>
                        <Input className={inputCls} value={vendorInvoiceNumber} onChange={e => setVendorInvoiceNumber(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Tgl. Faktur</span>
                        <Input className={inputCls + ' max-w-[14rem]'} type="date" value={vendorInvoiceDate} onChange={e => setVendorInvoiceDate(e.target.value)} />
                    </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                    <SplitSave
                        title="Terima barang"
                        saving={createGRN.isPending}
                        disabled={!canSave}
                        onSave={handleSubmit}
                        items={[{ label: 'Terima Barang', onClick: handleSubmit, disabled: !canSave }]}
                    />
                </div>
            </div>

            <div className="flex min-h-0 flex-1 bg-slate-50 px-3 pt-3">
                <SideTabs
                    value={section}
                    onChange={setSection}
                    items={[
                        { id: 'rincian', title: 'Barang yang Diterima', icon: <FileText className="h-5 w-5" /> },
                        { id: 'info', title: 'Dokumen Sumber', icon: <Info className="h-5 w-5" /> },
                        { id: 'catatan', title: 'Catatan', icon: <NotebookPen className="h-5 w-5" /> },
                    ]}
                />
                <div className="flex min-w-0 flex-1 flex-col rounded border border-slate-300 bg-white">
                    {section === 'rincian' && (
                        <>
                            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
                                <span className="text-[13px] text-slate-500">{items.length ? `${items.length} baris` : ''}</span>
                                <h2 className="text-xl text-slate-800">Barang yang Diterima<span className="ml-1 text-red-500">*</span></h2>
                            </div>
                            <div className="acc-scroll min-h-0 flex-1 overflow-auto">
                                <table className="w-full min-w-[900px] border-collapse text-[15px]">
                                    <thead>
                                        <tr className="bg-[var(--acc-head)] text-[13px] text-white">
                                            <th className="w-10 px-2 py-2.5" />
                                            <th className="px-3 py-2.5 text-left font-semibold">Nama Barang &amp; Jasa</th>
                                            <th className="w-32 px-3 py-2.5 text-left font-semibold">Kode #</th>
                                            <th className="w-32 px-3 py-2.5 text-right font-semibold">Kuantitas</th>
                                            <th className="w-36 px-3 py-2.5 text-right font-semibold">@Harga Pokok</th>
                                            <th className="w-36 px-3 py-2.5 text-left font-semibold">No. Batch</th>
                                            <th className="w-40 px-3 py-2.5 text-left font-semibold">Kedaluwarsa</th>
                                            <th className="w-36 px-3 py-2.5 text-right font-semibold">Total Harga</th>
                                            {!poId && <th className="w-12 px-2 py-2.5" />}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.length === 0 && (
                                            <tr><td colSpan={colCount + 1} className="h-24 text-center text-slate-500">
                                                {poId ? 'Semua barang pada PO ini sudah diterima.' : 'Belum ada data. Pilih barang pada baris di bawah.'}
                                            </td></tr>
                                        )}
                                        {items.map((item, i) => (
                                            <tr key={item.id} className="border-b border-slate-200 hover:bg-[var(--acc-row-hover)]">
                                                <td className="px-2 py-2 text-center text-xs text-slate-400">{i + 1}</td>
                                                <td className="px-3 py-2">{item.product_name}</td>
                                                <td className="px-3 py-2 text-slate-600">{item.product_sku}</td>
                                                <td className="px-3 py-1.5"><Input type="number" min="0" step="0.001" className="h-8 text-right" value={item.quantity_received} onChange={e => handleQuantityChange(item.id, parseFloat(e.target.value) || 0)} /></td>
                                                <td className="px-3 py-1.5"><CurrencyInput className="h-8" value={item.unit_cost} onValueChange={v => handleCostChange(item.id, v)} /></td>
                                                <td className="px-3 py-1.5"><Input className="h-8" value={item.batch_number || ''} onChange={e => handleBatchChange(item.id, e.target.value)} placeholder="Opsional" /></td>
                                                <td className="px-3 py-1.5"><Input type="date" className="h-8" value={item.expiry_date || ''} onChange={e => handleExpiryChange(item.id, e.target.value)} /></td>
                                                <td className="px-3 py-2 text-right font-medium tabular-nums">{formatCurrency(item.line_total)}</td>
                                                {!poId && (
                                                    <td className="px-2 py-2 text-center">
                                                        <button type="button" aria-label="Hapus baris" onClick={() => handleRemoveItem(item.id)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                        {!poId && (
                                            <tr className="bg-slate-50">
                                                <td className="px-2 py-2" />
                                                <td className="px-3 py-2" colSpan={colCount}>
                                                    <Combobox options={productOptions} onChange={handleAddProduct} clearOnSelect className="[&>div:first-child]:h-9"
                                                        placeholder="Cari/Pilih Barang & Jasa untuk menambah baris..."
                                                        emptyText="Barang tidak ditemukan. Tambahkan di menu Barang & Jasa." />
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                    {section === 'info' && (
                        <div className="space-y-3 p-5 text-[15px]">
                            <h2 className="text-xl text-slate-800">Dokumen Sumber</h2>
                            {poId ? (
                                <dl className="grid max-w-xl grid-cols-[9rem_1fr] gap-y-2">
                                    <dt className="text-slate-500">Pesanan Pembelian</dt><dd className="font-medium">{po?.po_number}</dd>
                                    <dt className="text-slate-500">Pemasok</dt><dd>{poVendor?.name || '-'}</dd>
                                    <dt className="text-slate-500">Lokasi</dt><dd>{poLocation?.name || '-'}</dd>
                                </dl>
                            ) : (
                                <p className="text-slate-500">Penerimaan ini dibuat tanpa PO. Untuk menerima dari PO, gunakan menu "Terima barang (GRN)" di daftar Pesanan Pembelian.</p>
                            )}
                        </div>
                    )}
                    {section === 'catatan' && (
                        <div className="space-y-2 p-5">
                            <h2 className="text-xl text-slate-800">Catatan</h2>
                            <Textarea rows={6} value={notes} onChange={e => setNotes(e.target.value)} className="text-[15px]" />
                        </div>
                    )}
                </div>
            </div>

            <div className="flex shrink-0 justify-end bg-slate-50 px-3 py-3">
                <div className="flex w-full max-w-md flex-wrap rounded border border-slate-300 bg-white">
                    <TotalBox label="Total Nilai Penerimaan" strong>{formatCurrency(totalAmount)}</TotalBox>
                </div>
            </div>
        </div>
    )
}
