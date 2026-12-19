'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, NotebookPen, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { DocTabs, SideTabs, SplitSave, TotalBox } from '@/components/erp/accurate-ui'
import { Combobox } from '@/components/erp/combobox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLocations } from '@/lib/queries/locations'
import { useLocationStock } from '@/lib/queries/inventory'
import { useCreateTransfer } from '@/lib/queries/stock-transfers'
import { useAuth } from '@/components/providers/auth-provider'
import { formatNumber, formatCurrency } from '@/lib/utils'

type TransferItem = {
    id: string
    product_id: string
    product_name: string
    product_sku: string
    quantity_requested: number
    available_quantity: number
    unit_cost: number
}

export default function NewStockTransferPage() {
    const router = useRouter()

    const [fromLocationId, setFromLocationId] = useState('')
    const [toLocationId, setToLocationId] = useState('')
    const [transferDate, setTransferDate] = useState(new Date().toISOString().split('T')[0])
    const [notes, setNotes] = useState('')
    const [items, setItems] = useState<TransferItem[]>([])

    const [section, setSection] = useState<'rincian' | 'catatan'>('rincian')

    const { data: locations } = useLocations()
    const { data: fromStock } = useLocationStock(fromLocationId)
    const createTransfer = useCreateTransfer()
    const { hasLocationAccess } = useAuth()

    const userAllowedLocations = locations?.filter(loc => hasLocationAccess(loc.id))

    const availableProducts = fromStock?.filter(stock =>
        stock.quantity_available > 0 &&
        !items.some(item => item.product_id === stock.product_id)
    )

    const addProduct = (productId: string) => {
        const stock = fromStock?.find(x => x.product_id === productId)
        if (!stock) return
        setItems(prev => prev.some(i => i.product_id === productId) ? prev : [...prev, {
            id: Math.random().toString(),
            product_id: productId,
            product_name: stock.products.name,
            product_sku: stock.products.sku,
            quantity_requested: Math.min(1, stock.quantity_available),
            available_quantity: stock.quantity_available,
            unit_cost: stock.average_cost,
        }])
    }

    const updateQty = (id: string, qty: number) => {
        setItems(prev => prev.map(it => it.id === id ? { ...it, quantity_requested: qty } : it))
    }

    const handleRemoveItem = (id: string) => {
        setItems(items.filter(item => item.id !== id))
    }

    const handleSubmit = async () => {

        if (!fromLocationId || !toLocationId) {
            toast.error('Kesalahan', {
                description: 'Pilih kedua lokasi',
            })
            return
        }

        if (fromLocationId === toLocationId) {
            toast.error('Kesalahan', {
                description: 'Lokasi asal dan tujuan harus berbeda',
            })
            return
        }

        if (items.length === 0) {
            toast.error('Kesalahan', {
                description: 'Tambahkan minimal satu barang',
            })
            return
        }
        const bad = items.find(it => !(it.quantity_requested > 0) || it.quantity_requested > it.available_quantity)
        if (bad) {
            toast.error('Kesalahan', {
                description: !(bad.quantity_requested > 0) ? `Kuantitas ${bad.product_name} harus lebih dari 0` : `${bad.product_name}: hanya tersedia ${bad.available_quantity} unit`,
            })
            return
        }

        try {
            await createTransfer.mutateAsync({
                from_location_id: fromLocationId,
                to_location_id: toLocationId,
                transfer_date: transferDate,
                notes,
                items: items.map(item => ({
                    product_id: item.product_id,
                    quantity_requested: item.quantity_requested,
                    unit_cost: item.unit_cost,
                })),
            })

            toast.success('Berhasil', {
                description: 'Pemindahan stok berhasil dibuat!',
            })

            router.push('/dashboard/inventory/transfers')
        } catch (error: any) {
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    const totalItems = items.length
    const totalQuantity = items.reduce((sum, item) => sum + item.quantity_requested, 0)
    const totalValue = items.reduce((sum, item) => sum + (item.quantity_requested * item.unit_cost), 0)

    const productOptions = useMemo(() => (availableProducts || []).map(st => ({
        value: st.product_id,
        label: st.products.name,
        right: st.products.sku,
        sub: `Tersedia: ${formatNumber(st.quantity_available)}`,
        keywords: `${st.products.name} ${st.products.sku}`,
    })), [availableProducts])

    const lbl = 'text-[15px] text-slate-700'
    const req = <span className="ml-1 text-red-500">*</span>
    const inputCls = 'h-10 rounded border-slate-300 bg-white text-[15px] shadow-none'
    const listHref = '/dashboard/inventory/transfers'
    const canSave = !!fromLocationId && !!toLocationId && items.length > 0 && !createTransfer.isPending

    return (
        <div className="-m-3 flex min-h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <DocTabs listHref={listHref} closeHref={listHref} title="Data Baru" />

            <div className="grid shrink-0 items-start gap-x-8 gap-y-3 border-b border-slate-200 px-4 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
                <div className="space-y-3">
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Lokasi Asal{req}</span>
                        <Select value={fromLocationId} onValueChange={v => { setFromLocationId(v); setItems([]); if (v === toLocationId) setToLocationId('') }}>
                            <SelectTrigger className="h-10"><SelectValue placeholder="Pilih asal" /></SelectTrigger>
                            <SelectContent>
                                {userAllowedLocations?.map(l => <SelectItem key={l.id} value={l.id}>{l.name} ({l.code})</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Lokasi Tujuan{req}</span>
                        <Select value={toLocationId} onValueChange={setToLocationId} disabled={!fromLocationId}>
                            <SelectTrigger className="h-10"><SelectValue placeholder="Pilih tujuan" /></SelectTrigger>
                            <SelectContent>
                                {locations?.filter(l => l.id !== fromLocationId).map(l => <SelectItem key={l.id} value={l.id}>{l.name} ({l.code})</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>No #{req}</span>
                        <Input className={inputCls + ' bg-slate-100 font-mono'} readOnly tabIndex={-1} value="(Otomatis)" />
                    </div>
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>Tanggal{req}</span>
                        <Input className={inputCls + ' max-w-[14rem]'} type="date" value={transferDate} onChange={e => setTransferDate(e.target.value)} required />
                    </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                    <SplitSave
                        title="Simpan pemindahan stok"
                        saving={createTransfer.isPending}
                        disabled={!canSave}
                        onSave={handleSubmit}
                        items={[{ label: 'Simpan Pemindahan', onClick: handleSubmit, disabled: !canSave }]}
                    />
                </div>
            </div>

            <div className="flex min-h-0 flex-1 bg-slate-50 px-3 pt-3">
                <SideTabs
                    value={section}
                    onChange={setSection}
                    items={[
                        { id: 'rincian', title: 'Rincian Barang', icon: <FileText className="h-5 w-5" /> },
                        { id: 'catatan', title: 'Catatan', icon: <NotebookPen className="h-5 w-5" /> },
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
                                            <th className="w-32 px-3 py-2.5 text-left font-semibold">Kode #</th>
                                            <th className="w-28 px-3 py-2.5 text-right font-semibold">Tersedia</th>
                                            <th className="w-32 px-3 py-2.5 text-right font-semibold">Kuantitas</th>
                                            <th className="w-36 px-3 py-2.5 text-right font-semibold">@Biaya</th>
                                            <th className="w-36 px-3 py-2.5 text-right font-semibold">Nilai</th>
                                            <th className="w-12 px-2 py-2.5" />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.length === 0 && (
                                            <tr><td colSpan={8} className="h-24 text-center text-slate-500">
                                                {!fromLocationId ? 'Pilih lokasi asal terlebih dahulu.' : 'Belum ada data. Pilih barang pada baris di bawah.'}
                                            </td></tr>
                                        )}
                                        {items.map((it, i) => {
                                            const over = it.quantity_requested > it.available_quantity
                                            return (
                                                <tr key={it.id} className="border-b border-slate-200 hover:bg-[var(--acc-row-hover)]">
                                                    <td className="px-2 py-2 text-center text-xs text-slate-400">{i + 1}</td>
                                                    <td className="px-3 py-2">{it.product_name}</td>
                                                    <td className="px-3 py-2 text-slate-600">{it.product_sku}</td>
                                                    <td className="px-3 py-2 text-right tabular-nums text-slate-500">{formatNumber(it.available_quantity)}</td>
                                                    <td className="px-3 py-1.5">
                                                        <Input type="number" step="0.001" min={0} max={it.available_quantity} className={`h-8 text-right ${over ? 'border-red-500 text-red-600' : ''}`} value={it.quantity_requested} onChange={e => updateQty(it.id, Number(e.target.value))} />
                                                    </td>
                                                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(it.unit_cost)}</td>
                                                    <td className="px-3 py-2 text-right font-medium tabular-nums">{formatCurrency(it.quantity_requested * it.unit_cost)}</td>
                                                    <td className="px-2 py-2 text-center">
                                                        <button type="button" aria-label="Hapus baris" onClick={() => handleRemoveItem(it.id)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                        {fromLocationId && (
                                            <tr className="bg-slate-50">
                                                <td className="px-2 py-2" />
                                                <td className="px-3 py-2" colSpan={7}>
                                                    <Combobox options={productOptions} onChange={id => addProduct(id)} clearOnSelect className="[&>div:first-child]:h-9"
                                                        placeholder="Cari/Pilih Barang & Jasa untuk menambah baris..."
                                                        emptyText="Tidak ada barang tersedia di lokasi asal" />
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                    {section === 'catatan' && (
                        <div className="space-y-2 p-5">
                            <h2 className="text-xl text-slate-800">Catatan</h2>
                            <Textarea rows={6} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Alasan pemindahan, instruksi khusus..." className="text-[15px]" />
                        </div>
                    )}
                </div>
            </div>

            <div className="flex shrink-0 justify-end bg-slate-50 px-3 py-3">
                <div className="flex w-full max-w-2xl flex-wrap rounded border border-slate-300 bg-white">
                    <TotalBox label="Jumlah Barang">{formatNumber(totalItems, 0)}</TotalBox>
                    <TotalBox label="Total Kuantitas">{formatNumber(totalQuantity)}</TotalBox>
                    <TotalBox label="Total Nilai" strong>{formatCurrency(totalValue)}</TotalBox>
                </div>
            </div>
        </div>
    )
}
