'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { format, addDays } from 'date-fns'
import { Info, Lock, Plus, Save, SaveAll, Send, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Combobox } from '@/components/erp/combobox'
import { useAuth } from '@/components/providers/auth-provider'
import { useCustomers } from '@/lib/queries/customers'
import { useProducts } from '@/lib/queries/products'
import { useLocations } from '@/lib/queries/locations'
import { useOrderableQuotations } from '@/lib/queries/sales-quotations'
import { statusLabel as toStatusLabel } from '@/lib/status-labels'
import { cn, formatCurrency } from '@/lib/utils'

export type DocKind = 'quotation' | 'order'
export type DocStatus = 'draft' | 'pending' | 'confirmed'

export type DocItem = {
    key: string
    product_id: string
    name: string
    sku: string
    uom: string
    isService: boolean
    description: string
    quantity: number
    unit_price: number
    discount_percentage: number
    tax_percentage: number
}

export type DocValues = {
    quotationId: string      // hanya pesanan: penawaran sumber (opsional)
    customerId: string
    date: string
    secondDate: string       // quotation: berlaku s/d, order: tanggal kirim diharapkan
    reference: string
    warehouseId: string
    notes: string
    terms: string
    shipping: number
    discountPercent: number
    items: DocItem[]
}

export type DocTotals = { subtotal: number; discountAmount: number; taxAmount: number; total: number }
export type DocSubmit = { values: DocValues; totals: DocTotals; status: DocStatus; andNew: boolean }

const COPY = {
    quotation: {
        title: 'Penawaran Penjualan', secondLabel: 'Berlaku s/d', primary: 'Simpan & Ajukan', primaryStatus: 'pending' as DocStatus,
        defaultTerms: 'Pembayaran: Net 30 hari\nPengiriman: 7-10 hari kerja\nHarga berlaku 30 hari sejak tanggal penawaran.',
    },
    order: {
        title: 'Pesanan Penjualan', secondLabel: 'Tgl. Kirim Diharapkan', primary: 'Simpan & Konfirmasi', primaryStatus: 'confirmed' as DocStatus,
        defaultTerms: '',
    },
}

const newKey = () => Math.random().toString(36).slice(2, 10)
const num = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(String(v)); return Number.isFinite(n) ? n : 0 }
const lineBase = (i: DocItem) => i.quantity * i.unit_price * (1 - i.discount_percentage / 100)

export function defaultValues(kind: DocKind): DocValues {
    return {
        quotationId: '', customerId: '', date: format(new Date(), 'yyyy-MM-dd'),
        secondDate: kind === 'quotation' ? format(addDays(new Date(), 30), 'yyyy-MM-dd') : '',
        reference: '', warehouseId: '', notes: '', terms: COPY[kind].defaultTerms,
        shipping: 0, discountPercent: 0, items: [],
    }
}

export function SalesDocForm({
    kind, mode, backHref, docNumber, statusLabel, initial, lockedReason, saving, onSubmit,
}: {
    kind: DocKind
    mode: 'create' | 'edit'
    backHref: string
    docNumber?: string
    statusLabel?: string
    initial?: Partial<DocValues>
    lockedReason?: string
    saving: boolean
    onSubmit: (payload: DocSubmit) => Promise<void>
}) {
    const copy = COPY[kind]
    const { allowedLocations } = useAuth()
    const { data: customers } = useCustomers()
    const { data: products } = useProducts()
    const { data: locations } = useLocations()

    const [v, setV] = useState<DocValues>(() => ({ ...defaultValues(kind), ...initial }))
    const [tab, setTab] = useState<'notes' | 'terms'>('notes')
    const set = useCallback(<K extends keyof DocValues>(k: K, val: DocValues[K]) => setV(p => ({ ...p, [k]: val })), [])
    const locked = !!lockedReason
    const disabled = locked || saving

    // Data awal (mode ubah) tiba setelah render pertama. Diterapkan SEKALI agar refetch latar
    // belakang tidak menimpa isian yang sedang diketik pengguna.
    const applied = useRef(!!initial)
    useEffect(() => {
        if (initial && !applied.current) { applied.current = true; setV(p => ({ ...p, ...initial })) }
    }, [initial])

    const showQuotationPicker = kind === 'order' && mode === 'create'
    const { data: quotations, isLoading: loadingQuotations } = useOrderableQuotations(showQuotationPicker)
    const quotationOptions = useMemo(() => {
        const rows = (quotations || []).map(q => ({
            value: q.id,
            label: `${q.quotation_number} — ${q.customers?.name || 'Tanpa pelanggan'}`,
            sub: [
                formatCurrency(q.total_amount || 0), toStatusLabel(q.status),
                q.valid_until && q.valid_until < format(new Date(), 'yyyy-MM-dd') ? 'Lewat masa berlaku' : '',
            ].filter(Boolean).join(' · '),
        }))
        return v.quotationId ? [{ value: '', label: 'Tanpa penawaran', sub: 'Lepas tautan, isian tetap' }, ...rows] : rows
    }, [quotations, v.quotationId])

    // Menyalin isi penawaran ke formulir; semua isian tetap bisa diubah sebelum disimpan
    const applyQuotation = (id: string) => {
        if (!id) return set('quotationId', '')
        if (id === v.quotationId) return
        const q = quotations?.find(x => x.id === id)
        if (!q) return
        if (v.items.length > 0 && !window.confirm('Isian barang saat ini akan diganti dengan data penawaran. Lanjutkan?')) return
        const subtotal = num(q.subtotal)
        setV(p => ({
            ...p,
            quotationId: q.id,
            customerId: q.customer_id || '',
            notes: q.notes || '',
            terms: q.term_and_conditions || '',
            shipping: num(q.shipping_charges),
            discountPercent: subtotal > 0 ? Number(((num(q.discount_amount) / subtotal) * 100).toFixed(4)) : 0,
            items: (q.sales_quotation_items || []).filter(i => i.product_id).map(i => ({
                key: newKey(), product_id: i.product_id, name: i.products?.name || 'Item', sku: i.products?.sku || '',
                uom: '', isService: i.products?.item_type === 'SERVICE', description: i.description || '',
                quantity: num(i.quantity), unit_price: num(i.unit_price),
                discount_percentage: num(i.discount_percentage), tax_percentage: num(i.tax_percentage),
            })),
        }))
    }

    const customer = customers?.find(c => c.id === v.customerId)
    const customerOptions = useMemo(() => (customers || []).map(c => ({
        value: c.id, label: c.name, sub: [c.customer_code, c.phone].filter(Boolean).join(' · '), keywords: c.customer_code,
    })), [customers])

    const productOptions = useMemo(() => (products || []).filter((p: any) => p.is_active !== false).map((p: any) => ({
        value: p.id, label: `${p.sku} — ${p.name}`,
        sub: `${formatCurrency(p.selling_price || 0)}${p.item_type === 'SERVICE' ? ' · Jasa' : ` · Stok ${p.total_stock ?? 0}`}`,
        keywords: p.sku,
    })), [products])

    const allowedIds = allowedLocations?.map(l => l.location_id) || []
    const warehouseOptions = useMemo(() => (locations || [])
        .filter(l => allowedIds.length === 0 || allowedIds.includes(l.id))
        .map(l => ({ value: l.id, label: l.name })), [locations, allowedIds.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

    const productMap = useMemo(() => new Map((products || []).map((p: any) => [p.id, p])), [products])

    const addProduct = (id: string) => {
        const p: any = products?.find(x => x.id === id)
        if (!p) return
        setV(prev => {
            const existing = prev.items.find(i => i.product_id === id)
            if (existing) {
                return { ...prev, items: prev.items.map(i => i.key === existing.key ? { ...i, quantity: i.quantity + 1 } : i) }
            }
            const item: DocItem = {
                key: newKey(), product_id: p.id, name: p.name, sku: p.sku,
                uom: p.units_of_measure?.code || '', isService: p.item_type === 'SERVICE',
                description: '', quantity: 1, unit_price: num(p.selling_price), discount_percentage: 0, tax_percentage: 0,
            }
            return { ...prev, items: [...prev.items, item] }
        })
    }
    const patchItem = (key: string, patch: Partial<DocItem>) =>
        setV(p => ({ ...p, items: p.items.map(i => i.key === key ? { ...i, ...patch } : i) }))
    const removeItem = (key: string) => setV(p => ({ ...p, items: p.items.filter(i => i.key !== key) }))

    const totals: DocTotals = useMemo(() => {
        const subtotal = v.items.reduce((s, i) => s + lineBase(i), 0)
        const discountAmount = subtotal * (v.discountPercent / 100)
        const taxAmount = v.items.reduce((s, i) => s + lineBase(i) * (1 - v.discountPercent / 100) * (i.tax_percentage / 100), 0)
        return { subtotal, discountAmount, taxAmount, total: subtotal - discountAmount + taxAmount + v.shipping }
    }, [v.items, v.discountPercent, v.shipping])

    const validate = (status: DocStatus): string | null => {
        if (!v.customerId) return 'Pilih pelanggan terlebih dahulu'
        if (!v.date) return 'Tanggal wajib diisi'
        if (kind === 'quotation' && v.secondDate && v.secondDate < v.date) return 'Tanggal berlaku tidak boleh sebelum tanggal penawaran'
        if (v.items.length === 0) return 'Tambahkan minimal satu barang atau jasa'
        const bad = v.items.find(i => !(i.quantity > 0))
        if (bad) return `Kuantitas "${bad.name}" harus lebih dari 0`
        if (v.items.some(i => i.unit_price < 0)) return 'Harga tidak boleh negatif'
        if (v.items.some(i => i.discount_percentage < 0 || i.discount_percentage > 100)) return 'Diskon harus antara 0 dan 100%'
        if (kind === 'order' && status === 'confirmed' && !v.warehouseId && v.items.some(i => !(i.isService || (productMap.get(i.product_id) as any)?.item_type === 'SERVICE'))) {
            return 'Pilih gudang pemenuhan sebelum mengonfirmasi pesanan'
        }
        return null
    }

    const submit = async (status: DocStatus, andNew = false) => {
        if (locked) return toast.error(lockedReason!)
        const err = validate(status)
        if (err) return toast.error(err)
        try {
            await onSubmit({ values: v, totals, status, andNew })
            if (andNew) setV(defaultValues(kind))
        } catch { /* pesan galat ditampilkan oleh mutation */ }
    }

    // Ctrl+S = simpan draf
    useEffect(() => {
        const h = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!disabled) void submit('draft') }
        }
        window.addEventListener('keydown', h)
        return () => window.removeEventListener('keydown', h)
    }) // eslint-disable-line react-hooks/exhaustive-deps

    const field = 'grid grid-cols-[8.5rem_1fr] items-center gap-2'
    const lbl = 'text-xs font-medium text-slate-600'
    const cell = 'h-8 w-full rounded-none border-0 bg-transparent px-1.5 text-right text-sm shadow-none focus-visible:ring-1 focus-visible:ring-sky-500'

    return (
        <div className="-m-1 flex min-h-[calc(100vh-7rem)] flex-col pb-16">
            {/* Judul dokumen */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 bg-slate-100 px-3 py-2">
                <div className="flex items-center gap-3">
                    <h1 className="text-base font-bold text-slate-800">{copy.title}</h1>
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-xs text-slate-600 ring-1 ring-slate-300">
                        {docNumber || '(Otomatis)'}
                    </span>
                    {statusLabel && <span className="rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">{statusLabel}</span>}
                </div>
                <Button asChild variant="ghost" size="sm" className="h-7 text-slate-600">
                    <Link href={backHref}><X className="mr-1 h-4 w-4" />Tutup</Link>
                </Button>
            </div>

            {locked && (
                <div className="flex items-center gap-2 border-b border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    <Lock className="h-4 w-4" /> {lockedReason}
                </div>
            )}

            {/* Header dokumen */}
            <div className="grid gap-x-8 gap-y-2 border-b border-slate-300 bg-sky-50/60 p-3 md:grid-cols-2">
                <div className="space-y-2">
                    {showQuotationPicker && (
                        <div className={field}>
                            <span className={lbl}>Dari Penawaran</span>
                            <Combobox options={quotationOptions} value={v.quotationId} onChange={applyQuotation} disabled={disabled}
                                placeholder={loadingQuotations ? 'Memuat penawaran...' : 'Opsional: pilih nomor penawaran'}
                                emptyText="Tidak ada penawaran yang bisa dijadikan pesanan" />
                        </div>
                    )}
                    <div className={field}>
                        <span className={lbl}>Pelanggan *</span>
                        <Combobox options={customerOptions} value={v.customerId} onChange={id => {
                            const source = quotations?.find(q => q.id === v.quotationId)
                            if (source && source.customer_id !== id) {
                                set('quotationId', '')
                                toast.info(`Pelanggan diganti, tautan ke ${source.quotation_number} dilepas`)
                            }
                            set('customerId', id)
                        }} placeholder="Cari nama / kode pelanggan" emptyText="Belum ada pelanggan. Tambahkan di menu Pelanggan." disabled={disabled} />
                    </div>
                    <div className={field}>
                        <span className={lbl}>Alamat</span>
                        <div className="min-h-8 rounded border border-dashed border-slate-300 bg-white/70 px-2 py-1.5 text-xs text-slate-600">
                            {customer ? ([(customer as any).address, (customer as any).city, customer.phone].filter(Boolean).join(', ') || '—') : 'Pilih pelanggan untuk melihat alamat'}
                        </div>
                    </div>
                    {kind === 'quotation' && (
                        <div className={field}>
                            <span className={lbl}>No. Referensi</span>
                            <Input className="h-8" value={v.reference} onChange={e => set('reference', e.target.value)} disabled={disabled} placeholder="Opsional (mis. nomor permintaan pelanggan)" />
                        </div>
                    )}
                    {kind === 'order' && (
                        <div className={field}>
                            <span className={lbl}>Gudang *</span>
                            <Combobox options={warehouseOptions} value={v.warehouseId} onChange={id => set('warehouseId', id)}
                                placeholder="Pilih gudang pemenuhan" emptyText="Belum ada gudang yang diizinkan untuk akun Anda" disabled={disabled} />
                        </div>
                    )}
                </div>
                <div className="space-y-2">
                    <div className={field}><span className={lbl}>No. {kind === 'quotation' ? 'Penawaran' : 'Pesanan'}</span>
                        <Input className="h-8 bg-slate-100 font-mono" value={docNumber || '(Otomatis)'} readOnly tabIndex={-1} /></div>
                    <div className={field}><span className={lbl}>Tanggal *</span>
                        <Input className="h-8" type="date" value={v.date} onChange={e => set('date', e.target.value)} disabled={disabled} /></div>
                    <div className={field}><span className={lbl}>{copy.secondLabel}</span>
                        <Input className="h-8" type="date" value={v.secondDate} min={v.date} onChange={e => set('secondDate', e.target.value)} disabled={disabled} /></div>
                </div>
            </div>

            {/* Grid barang */}
            <div className="flex-1 overflow-x-auto border-b border-slate-300 bg-white">
                <table className="w-full min-w-[860px] border-collapse text-sm">
                    <thead>
                        <tr className="bg-slate-200 text-xs text-slate-700">
                            <th className="w-9 border border-slate-300 px-1 py-1.5">#</th>
                            <th className="border border-slate-300 px-2 py-1.5 text-left">Kode / Nama Barang &amp; Jasa</th>
                            <th className="w-[18%] border border-slate-300 px-2 py-1.5 text-left">Deskripsi</th>
                            <th className="w-24 border border-slate-300 px-2 py-1.5 text-right">Kuantitas</th>
                            <th className="w-16 border border-slate-300 px-2 py-1.5 text-left">Satuan</th>
                            <th className="w-32 border border-slate-300 px-2 py-1.5 text-right">@Harga</th>
                            <th className="w-20 border border-slate-300 px-2 py-1.5 text-right">Diskon %</th>
                            <th className="w-20 border border-slate-300 px-2 py-1.5 text-right">Pajak %</th>
                            <th className="w-32 border border-slate-300 px-2 py-1.5 text-right">Jumlah</th>
                            <th className="w-9 border border-slate-300" />
                        </tr>
                    </thead>
                    <tbody>
                        {v.items.map((i, idx) => (
                            <tr key={i.key} className="hover:bg-sky-50">
                                <td className="border border-slate-200 text-center text-xs text-slate-500">{idx + 1}</td>
                                <td className="border border-slate-200 px-2 py-1">
                                    <div className="font-medium">{i.name}</div>
                                    <div className="text-xs text-slate-500">{i.sku}{i.isService ? ' · Jasa' : ''}</div>
                                </td>
                                <td className="border border-slate-200"><Input className={cn(cell, 'text-left')} value={i.description} disabled={disabled}
                                    onChange={e => patchItem(i.key, { description: e.target.value })} placeholder="Opsional" /></td>
                                <td className="border border-slate-200"><Input className={cell} type="number" min={0} step="any" value={i.quantity} disabled={disabled}
                                    onChange={e => patchItem(i.key, { quantity: num(e.target.value) })} /></td>
                                <td className="border border-slate-200 px-2 text-xs text-slate-600">{i.uom || (productMap.get(i.product_id) as any)?.units_of_measure?.code || '—'}</td>
                                <td className="border border-slate-200"><Input className={cell} type="number" min={0} step="any" value={i.unit_price} disabled={disabled}
                                    onChange={e => patchItem(i.key, { unit_price: num(e.target.value) })} /></td>
                                <td className="border border-slate-200"><Input className={cell} type="number" min={0} max={100} step="any" value={i.discount_percentage} disabled={disabled}
                                    onChange={e => patchItem(i.key, { discount_percentage: num(e.target.value) })} /></td>
                                <td className="border border-slate-200"><Input className={cell} type="number" min={0} max={100} step="any" value={i.tax_percentage} disabled={disabled}
                                    onChange={e => patchItem(i.key, { tax_percentage: num(e.target.value) })} /></td>
                                <td className="border border-slate-200 px-2 text-right font-medium">{formatCurrency(lineBase(i))}</td>
                                <td className="border border-slate-200 text-center">
                                    <button type="button" aria-label="Hapus baris" disabled={disabled} onClick={() => removeItem(i.key)}
                                        className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-40"><Trash2 className="h-4 w-4" /></button>
                                </td>
                            </tr>
                        ))}
                        {/* Baris tambah (seperti baris kosong pada grid Accurate) */}
                        <tr className="bg-slate-50">
                            <td className="border border-slate-200 text-center text-slate-400"><Plus className="mx-auto h-3.5 w-3.5" /></td>
                            <td className="border border-slate-200 p-1" colSpan={8}>
                                <Combobox options={productOptions} onChange={id => addProduct(id)} clearOnSelect disabled={disabled}
                                    placeholder="Ketik kode / nama barang lalu tekan Enter untuk menambah baris"
                                    emptyText="Barang tidak ditemukan. Tambahkan di menu Barang & Jasa." />
                            </td>
                            <td className="border border-slate-200" />
                        </tr>
                    </tbody>
                </table>
            </div>

            {/* Keterangan + total */}
            <div className="grid gap-4 border-b border-slate-300 bg-slate-50 p-3 md:grid-cols-[1fr_22rem]">
                <div>
                    <div className="flex gap-1 border-b border-slate-300 text-xs">
                        {(['notes', 'terms'] as const).map(t => (
                            <button key={t} type="button" onClick={() => setTab(t)}
                                className={cn('-mb-px rounded-t border px-3 py-1.5', tab === t ? 'border-slate-300 border-b-white bg-white font-semibold' : 'border-transparent text-slate-500')}>
                                {t === 'notes' ? 'Keterangan' : 'Syarat & Ketentuan'}
                            </button>
                        ))}
                    </div>
                    {tab === 'notes'
                        ? <Textarea rows={4} className="rounded-t-none bg-white" value={v.notes} onChange={e => set('notes', e.target.value)} disabled={disabled} placeholder="Catatan untuk dokumen ini" />
                        : <Textarea rows={4} className="rounded-t-none bg-white" value={v.terms} onChange={e => set('terms', e.target.value)} disabled={disabled} />}
                    {kind === 'order' && (
                        <p className="mt-2 flex items-start gap-1 text-xs text-slate-500"><Info className="mt-0.5 h-3 w-3" />
                            Pesanan berstatus <b>Dikonfirmasi</b> dapat langsung diproses menjadi Perintah Pengiriman (DO).</p>
                    )}
                </div>
                <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between"><span className="text-slate-600">Sub total</span><span>{formatCurrency(totals.subtotal)}</span></div>
                    <div className="flex items-center justify-between gap-2"><span className="text-slate-600">Diskon</span>
                        <span className="flex items-center gap-1">
                            <Input className="h-7 w-16 text-right" type="number" min={0} max={100} step="any" value={v.discountPercent} disabled={disabled}
                                onChange={e => set('discountPercent', Math.min(100, Math.max(0, num(e.target.value))))} />%
                            <span className="w-28 text-right">{formatCurrency(totals.discountAmount)}</span>
                        </span></div>
                    <div className="flex justify-between"><span className="text-slate-600">Pajak</span><span>{formatCurrency(totals.taxAmount)}</span></div>
                    <div className="flex items-center justify-between gap-2"><span className="text-slate-600">Biaya kirim</span>
                        <Input className="h-7 w-32 text-right" type="number" min={0} step="any" value={v.shipping} disabled={disabled}
                            onChange={e => set('shipping', Math.max(0, num(e.target.value)))} /></div>
                    <div className="flex justify-between border-t-2 border-slate-400 pt-2 text-base font-bold text-slate-900">
                        <span>Total</span><span>{formatCurrency(totals.total)}</span>
                    </div>
                </div>
            </div>

            {/* Bilah aksi bawah */}
            <div className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 bg-slate-100 px-4 py-2 md:left-14">
                <span className="hidden text-xs text-slate-500 sm:inline">Ctrl+S: simpan draf</span>
                <div className="ml-auto flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm"><Link href={backHref}>Batal</Link></Button>
                    {mode === 'create' && (
                        <Button variant="outline" size="sm" disabled={disabled} onClick={() => submit('draft', true)}>
                            <SaveAll className="mr-1.5 h-4 w-4" />Simpan &amp; Baru
                        </Button>
                    )}
                    <Button variant="outline" size="sm" disabled={disabled} onClick={() => submit('draft')}>
                        <Save className="mr-1.5 h-4 w-4" />Simpan Draf
                    </Button>
                    <Button size="sm" disabled={disabled} onClick={() => submit(copy.primaryStatus)}>
                        <Send className="mr-1.5 h-4 w-4" />{saving ? 'Menyimpan...' : copy.primary}
                    </Button>
                </div>
            </div>
        </div>
    )
}
