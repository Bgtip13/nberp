'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, FileText, NotebookPen, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { DocTabs, SideTabs, SplitSave, TotalBox } from '@/components/erp/accurate-ui'
import { Combobox } from '@/components/erp/combobox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLocation } from '@/components/providers/location-provider'
import { useLocations } from '@/lib/queries/locations'
import { useLocationStock } from '@/lib/queries/inventory'
import { useCreateAdjustment } from '@/lib/queries/stock-adjustments'
import { formatCurrency, formatNumber } from '@/lib/utils'

type AdjustmentItem = {
    id: string
    product_id: string
    product_name: string
    product_sku: string
    system_quantity: number
    physical_quantity: number
    difference: number
    unit_cost: number
    notes?: string
}

export default function NewStockAdjustmentPage() {
    const router = useRouter()

    const [locationId, setLocationId] = useState('')

    // Satu gudang bawaan: lokasi diisi otomatis dan pilihannya disembunyikan
    const { currentLocationId: defaultLocationId } = useLocation()
    useEffect(() => {
        if (defaultLocationId) setLocationId(prev => prev || defaultLocationId)
    }, [defaultLocationId])
    const [adjustmentType, setAdjustmentType] = useState('')
    const [adjustmentDate, setAdjustmentDate] = useState(new Date().toISOString().split('T')[0])
    const [reason, setReason] = useState('')
    const [items, setItems] = useState<AdjustmentItem[]>([])

    const [section, setSection] = useState<'rincian' | 'catatan'>('rincian')

    const { data: locations } = useLocations()
    const { data: locationStock } = useLocationStock(locationId)
    const createAdjustment = useCreateAdjustment()

    const availableProducts = locationStock?.filter(stock =>
        !items.some(item => item.product_id === stock.product_id)
    )

    // Barang ditambah dengan hitung fisik = stok sistem (selisih 0); ubah angka fisik langsung di tabel
    const addProduct = (productId: string) => {
        const stock = locationStock?.find(x => x.product_id === productId)
        if (!stock) return
        setItems(prev => prev.some(i => i.product_id === productId) ? prev : [...prev, {
            id: Math.random().toString(),
            product_id: productId,
            product_name: stock.products.name,
            product_sku: stock.products.sku,
            system_quantity: stock.quantity_on_hand,
            physical_quantity: stock.quantity_on_hand,
            difference: 0,
            unit_cost: stock.average_cost,
            notes: '',
        }])
    }

    const updateItem = (id: string, patch: { physical_quantity?: number; notes?: string }) => {
        setItems(prev => prev.map(it => {
            if (it.id !== id) return it
            const next = { ...it, ...patch }
            return { ...next, difference: next.physical_quantity - next.system_quantity }
        }))
    }

    const handleRemoveItem = (id: string) => {
        setItems(items.filter(item => item.id !== id))
    }

    const handleSubmit = async () => {

        if (!locationId || !adjustmentType || !reason) {
            toast.error('Kesalahan', {
                description: 'Lengkapi semua kolom yang wajib diisi',
            })
            return
        }

        if (items.length === 0) {
            toast.error('Kesalahan', {
                description: 'Tambahkan minimal satu barang',
            })
            return
        }
        if (items.some(it => !(it.physical_quantity >= 0))) {
            toast.error('Kesalahan', { description: 'Hitung fisik tidak boleh negatif' })
            return
        }

        try {
            await createAdjustment.mutateAsync({
                location_id: locationId,
                adjustment_type: adjustmentType,
                adjustment_date: adjustmentDate,
                reason,
                items: items.map(item => ({
                    product_id: item.product_id,
                    system_quantity: item.system_quantity,
                    physical_quantity: item.physical_quantity,
                    unit_cost: item.unit_cost,
                    notes: item.notes,
                })),
            })

            toast.success('Berhasil', {
                description: 'Penyesuaian stok berhasil dibuat!',
            })

            router.push('/dashboard/inventory/adjustments')
        } catch (error: any) {
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    const totalDifference = items.reduce((sum, item) => sum + item.difference, 0)
    const totalValueDifference = items.reduce((sum, item) => sum + (item.difference * item.unit_cost), 0)

    const productOptions = useMemo(() => (availableProducts || []).map(st => ({
        value: st.product_id,
        label: st.products.name,
        right: st.products.sku,
        sub: `Stok sistem: ${formatNumber(st.quantity_on_hand)}`,
        keywords: `${st.products.name} ${st.products.sku}`,
    })), [availableProducts])

    const lbl = 'text-[15px] text-slate-700'
    const req = <span className="ml-1 text-red-500">*</span>
    const inputCls = 'h-10 rounded border-slate-300 bg-white text-[15px] shadow-none'
    const listHref = '/dashboard/inventory/adjustments'
    const canSave = !!locationId && !!adjustmentType && !!reason && items.length > 0 && !createAdjustment.isPending

    return (
        <div className="-m-3 flex min-h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <DocTabs listHref={listHref} closeHref={listHref} title="Data Baru" />

            <div className="grid shrink-0 items-start gap-x-8 gap-y-3 border-b border-slate-200 px-4 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
                <div className="space-y-3">
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Jenis{req}</span>
                        <Select value={adjustmentType} onValueChange={setAdjustmentType}>
                            <SelectTrigger className="h-10"><SelectValue placeholder="Kategori alasan" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="CYCLE_COUNT">Stok Opname</SelectItem>
                                <SelectItem value="DAMAGE">Rusak (Stok Keluar)</SelectItem>
                                <SelectItem value="EXPIRY">Kedaluwarsa (Pemusnahan)</SelectItem>
                                <SelectItem value="LOSS">Hilang/Dicuri</SelectItem>
                                <SelectItem value="FOUND">Stok Ditemukan (Stok Masuk)</SelectItem>
                                <SelectItem value="OTHER">Penyesuaian Lainnya</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Tanggal Efektif{req}</span>
                        <Input className={inputCls + ' max-w-[14rem]'} type="date" value={adjustmentDate} onChange={e => setAdjustmentDate(e.target.value)} required />
                    </div>
                    {!defaultLocationId && (
                        <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                            <span className={lbl}>Lokasi{req}</span>
                            <div>
                                <Select value={locationId} onValueChange={v => { setLocationId(v); setItems([]) }}>
                                    <SelectTrigger className="h-10"><SelectValue placeholder="Pilih lokasi yang disesuaikan" /></SelectTrigger>
                                    <SelectContent>
                                        {locations?.map(l => <SelectItem key={l.id} value={l.id}>{l.name} ({l.code})</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                {!locations?.length && <p className="mt-1 text-xs text-red-600">Belum ada gudang aktif. Jalankan patch 011 di Supabase.</p>}
                            </div>
                        </div>
                    )}
                </div>

                <div className="space-y-3">
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>No #{req}</span>
                        <Input className={inputCls + ' bg-slate-100 font-mono'} readOnly tabIndex={-1} value="(Otomatis)" />
                    </div>
                    <div className="grid grid-cols-[7rem_1fr] items-start gap-2">
                        <span className={lbl + ' pt-2'}>Alasan{req}</span>
                        <Textarea rows={2} value={reason} onChange={e => setReason(e.target.value)} placeholder="Jelaskan penyebab penyesuaian ini untuk keperluan audit..." className="text-[15px]" />
                    </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                    <SplitSave
                        title="Kirim ke antrean persetujuan"
                        saving={createAdjustment.isPending}
                        disabled={!canSave}
                        onSave={handleSubmit}
                        items={[{ label: 'Kirim ke Antrean Persetujuan', onClick: handleSubmit, disabled: !canSave }]}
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
                                <table className="w-full min-w-[860px] border-collapse text-[15px]">
                                    <thead>
                                        <tr className="bg-[var(--acc-head)] text-[13px] text-white">
                                            <th className="w-10 px-2 py-2.5" />
                                            <th className="px-3 py-2.5 text-left font-semibold">Nama Barang &amp; Jasa</th>
                                            <th className="w-32 px-3 py-2.5 text-left font-semibold">Kode #</th>
                                            <th className="w-28 px-3 py-2.5 text-right font-semibold">Sistem</th>
                                            <th className="w-32 px-3 py-2.5 text-right font-semibold">Hitung Fisik</th>
                                            <th className="w-28 px-3 py-2.5 text-right font-semibold">Selisih</th>
                                            <th className="w-36 px-3 py-2.5 text-right font-semibold">Dampak Nilai</th>
                                            <th className="w-48 px-3 py-2.5 text-left font-semibold">Catatan</th>
                                            <th className="w-12 px-2 py-2.5" />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.length === 0 && (
                                            <tr><td colSpan={9} className="h-24 text-center text-slate-500">
                                                {!locationId ? 'Pilih lokasi terlebih dahulu.' : locationStock?.length === 0 ? 'Tidak ada data persediaan untuk lokasi ini.' : 'Belum ada data. Pilih barang pada baris di bawah.'}
                                            </td></tr>
                                        )}
                                        {items.map((it, i) => (
                                            <tr key={it.id} className="border-b border-slate-200 hover:bg-[var(--acc-row-hover)]">
                                                <td className="px-2 py-2 text-center text-xs text-slate-400">{i + 1}</td>
                                                <td className="px-3 py-2">{it.product_name}</td>
                                                <td className="px-3 py-2 text-slate-600">{it.product_sku}</td>
                                                <td className="px-3 py-2 text-right tabular-nums text-slate-500">{formatNumber(it.system_quantity)}</td>
                                                <td className="px-3 py-1.5"><Input type="number" step="0.001" min={0} className="h-8 text-right" value={it.physical_quantity} onChange={e => updateItem(it.id, { physical_quantity: Number(e.target.value) })} /></td>
                                                <td className={`px-3 py-2 text-right font-semibold tabular-nums ${it.difference > 0 ? 'text-emerald-700' : it.difference < 0 ? 'text-red-600' : 'text-slate-500'}`}>
                                                    {it.difference > 0 && '+'}{formatNumber(it.difference)}
                                                </td>
                                                <td className={`px-3 py-2 text-right tabular-nums ${it.difference > 0 ? 'text-emerald-700' : it.difference < 0 ? 'text-red-600' : 'text-slate-500'}`}>
                                                    {it.difference > 0 && '+'}{formatNumber(it.difference * it.unit_cost, 0)}
                                                </td>
                                                <td className="px-3 py-1.5"><Input className="h-8" value={it.notes || ''} onChange={e => updateItem(it.id, { notes: e.target.value })} placeholder="Opsional" /></td>
                                                <td className="px-2 py-2 text-center">
                                                    <button type="button" aria-label="Hapus baris" onClick={() => handleRemoveItem(it.id)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                                                </td>
                                            </tr>
                                        ))}
                                        {locationId && (
                                            <tr className="bg-slate-50">
                                                <td className="px-2 py-2" />
                                                <td className="px-3 py-2" colSpan={8}>
                                                    <Combobox options={productOptions} onChange={id => addProduct(id)} clearOnSelect className="[&>div:first-child]:h-9"
                                                        placeholder="Cari/Pilih Barang & Jasa untuk menambah baris..."
                                                        emptyText={locationStock?.length === 0 ? 'Tidak ada data persediaan untuk lokasi ini' : 'Semua produk sudah ditambahkan'} />
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                    {section === 'catatan' && (
                        <div className="space-y-2 p-5 text-[15px] text-slate-600">
                            <h2 className="text-xl text-slate-800">Catatan</h2>
                            <p>Catatan per barang diisi pada kolom Catatan di tabel rincian. Alasan penyesuaian diisi pada kolom Alasan di bagian atas form.</p>
                        </div>
                    )}
                </div>
            </div>

            {Math.abs(totalValueDifference) > 10000 && (
                <div className="flex shrink-0 items-center gap-2 border-t border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700">
                    <AlertCircle className="h-4 w-4" />
                    Penyesuaian bernilai besar terdeteksi (Dampak: {formatCurrency(Math.abs(totalValueDifference))}). Catatan ini memerlukan persetujuan administrator sebelum stok diperbarui.
                </div>
            )}

            <div className="flex shrink-0 justify-end bg-slate-50 px-3 py-3">
                <div className="flex w-full max-w-xl flex-wrap rounded border border-slate-300 bg-white">
                    <TotalBox label="Total Selisih">
                        <span className={totalDifference > 0 ? 'text-emerald-700' : totalDifference < 0 ? 'text-red-600' : undefined}>{totalDifference > 0 && '+'}{formatNumber(totalDifference)}</span>
                    </TotalBox>
                    <TotalBox label="Dampak Nilai Persediaan" strong>
                        <span className={totalValueDifference > 0 ? 'text-emerald-700' : totalValueDifference < 0 ? 'text-red-600' : undefined}>{totalValueDifference > 0 && '+'}{formatNumber(totalValueDifference, 0)}</span>
                    </TotalBox>
                </div>
            </div>
        </div>
    )
}
