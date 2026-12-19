'use client'

import { CurrencyInput } from '@/components/ui/currency-input'
import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { FileText, NotebookPen, PackageOpen, Trash2 } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { DocTabs, SideTabs, SplitSave, TotalBox, accOutlineBtn } from '@/components/erp/accurate-ui'
import { Combobox } from '@/components/erp/combobox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useCreateSalesReturn } from '@/lib/queries/sales-returns'
import { useCustomers } from '@/lib/queries/customers'
import { useProducts } from '@/lib/queries/products'
import { useSalesInvoices, useSalesInvoice } from '@/lib/queries/sales-invoices'
import { formatNumber, formatCurrency } from '@/lib/utils'

type ReturnItem = {
    id: string
    product_id: string
    product_name: string
    product_sku?: string
    quantity: number
    max_quantity?: number
    condition: 'good' | 'damaged' | 'defective'
    action: 'restock' | 'discard' | 'repair'
}

export default function NewSalesReturnPage() {
    const router = useRouter()
    const createReturn = useCreateSalesReturn()
    const { data: customers } = useCustomers()
    const { data: products } = useProducts()
    const { data: invoices } = useSalesInvoices()
    const presetInvoice = useSearchParams().get('invoice') || ''

    const [customerId, setCustomerId] = useState('')
    const [invoiceId, setInvoiceId] = useState('')
    const [returnDate, setReturnDate] = useState(format(new Date(), 'yyyy-MM-dd'))
    const [reason, setReason] = useState('')
    const [refundAmount, setRefundAmount] = useState(0)
    const [items, setItems] = useState<ReturnItem[]>([])
    const [section, setSection] = useState<'rincian' | 'catatan'>('rincian')
    const { data: invoiceDetail } = useSalesInvoice(invoiceId)

    // Dibuka dari Faktur Penjualan (?invoice=ID): faktur dan pelanggan terisi otomatis
    useEffect(() => {
        if (!presetInvoice || invoiceId || !invoices) return
        const inv = invoices.find(i => i.id === presetInvoice)
        if (inv) {
            setInvoiceId(inv.id)
            if (inv.customer_id) setCustomerId(inv.customer_id)
        }
    }, [presetInvoice, invoices, invoiceId])

    const newId = () => Math.random().toString(36).slice(2, 11)

    // Muat semua barang dari faktur terpilih (kuantitas awal = kuantitas faktur)
    const loadFromInvoice = () => {
        const lines = invoiceDetail?.sales_invoice_items || []
        if (!lines.length) {
            toast.error('Faktur ini tidak memiliki barang')
            return
        }
        setItems(lines.filter(l => !!l.product_id).map(l => ({
            id: newId(),
            product_id: l.product_id as string,
            product_name: l.products?.name || 'Barang',
            product_sku: l.products?.sku,
            quantity: Number(l.quantity),
            max_quantity: Number(l.quantity),
            condition: 'good' as const,
            action: 'restock' as const,
        })))
        if (!refundAmount) setRefundAmount(Number(invoiceDetail?.total_amount || 0))
    }

    // Saat dibuka dari faktur, barang langsung terisi sekali
    useEffect(() => {
        if (presetInvoice && invoiceDetail?.id === presetInvoice && items.length === 0) loadFromInvoice()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [presetInvoice, invoiceDetail?.id])

    const addProduct = (productId: string) => {
        const product = products?.find(p => p.id === productId)
        if (!product) return
        setItems(prev => prev.some(i => i.product_id === productId) ? prev : [...prev, {
            id: newId(), product_id: product.id, product_name: product.name, product_sku: product.sku,
            quantity: 1, condition: 'good', action: 'restock',
        }])
    }

    const updateItem = (id: string, field: keyof ReturnItem, value: any) => {
        setItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item))
    }

    const removeItem = (id: string) => setItems(prev => prev.filter(item => item.id !== id))

    const handleSubmit = async (status: 'draft' | 'approved') => {
        if (items.length === 0) {
            toast.error('Silakan tambahkan barang retur')
            return
        }
        const bad = items.find(i => !(i.quantity > 0) || (i.max_quantity != null && i.quantity > i.max_quantity))
        if (bad) {
            toast.error(!(bad.quantity > 0) ? `Kuantitas ${bad.product_name} harus lebih dari 0` : `${bad.product_name}: melebihi kuantitas pada faktur (${bad.max_quantity})`)
            return
        }

        try {
            await createReturn.mutateAsync({
                customer_id: customerId || undefined,
                sales_invoice_id: invoiceId || undefined,
                return_date: returnDate,
                reason,
                status,
                refund_amount: Number.isFinite(refundAmount) ? refundAmount : 0,
                items: items.map(i => ({
                    product_id: i.product_id,
                    quantity_returned: i.quantity,
                    condition: i.condition,
                    action: i.action,
                })),
            })
            router.push('/dashboard/sales/returns')
        } catch {
            // pesan galat sudah ditampilkan oleh hook
        }
    }

    const customerOptions = useMemo(() => (customers || []).map(c => ({
        value: c.id, label: c.name, right: c.customer_code, keywords: `${c.name} ${c.customer_code || ''}`,
    })), [customers])
    const invoiceOptions = useMemo(() => (invoices || [])
        .filter(inv => !customerId || inv.customer_id === customerId)
        .filter(inv => inv.status !== 'draft' && inv.status !== 'void')
        .map(inv => ({
            value: inv.id, label: inv.invoice_number, right: inv.customers?.name,
            keywords: `${inv.invoice_number} ${inv.customers?.name || ''}`,
        })), [invoices, customerId])
    const productOptions = useMemo(() => (products || []).map(p => ({
        value: p.id, label: p.name, right: p.sku, keywords: `${p.name} ${p.sku || ''}`,
    })), [products])

    const lbl = 'text-[15px] text-slate-700'
    const inputCls = 'h-10 rounded border-slate-300 bg-white text-[15px] shadow-none'
    const listHref = '/dashboard/sales/returns'
    const canSave = items.length > 0 && !createReturn.isPending
    const totalQty = items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0)

    return (
        <div className="-m-3 flex min-h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <DocTabs listHref={listHref} closeHref={listHref} title="Data Baru" />

            <div className="grid shrink-0 items-start gap-x-8 gap-y-3 border-b border-slate-200 px-4 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
                <div className="space-y-3">
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Pelanggan</span>
                        <Combobox options={customerOptions} value={customerId} onChange={id => { setCustomerId(id); setInvoiceId('') }} placeholder="Cari/Pilih Pelanggan (opsional)..." className="[&>div:first-child]:h-10" inputClassName="text-[15px]" />
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Faktur Asli</span>
                        <Combobox options={invoiceOptions} value={invoiceId} onChange={id => {
                            setInvoiceId(id)
                            const inv = invoices?.find(i => i.id === id)
                            if (inv?.customer_id) setCustomerId(inv.customer_id)
                        }} placeholder="Cari/Pilih Faktur (opsional)..." className="[&>div:first-child]:h-10" inputClassName="text-[15px]" />
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>No Retur #</span>
                        <Input className={inputCls + ' bg-slate-100 font-mono'} readOnly tabIndex={-1} value="(Otomatis)" />
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Tanggal<span className="ml-1 text-red-500">*</span></span>
                        <Input className={inputCls + ' max-w-[14rem]'} type="date" value={returnDate} onChange={e => setReturnDate(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Pengembalian</span>
                        <div className="max-w-[14rem]"><CurrencyInput className="h-10" value={refundAmount} onValueChange={setRefundAmount} /></div>
                    </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                    <SplitSave
                        title="Setujui retur"
                        saving={createReturn.isPending}
                        disabled={!canSave}
                        onSave={() => handleSubmit('approved')}
                        items={[
                            { label: 'Setujui Retur', onClick: () => handleSubmit('approved'), disabled: !canSave },
                            { label: 'Simpan sebagai Draf', onClick: () => handleSubmit('draft'), disabled: !canSave },
                        ]}
                    />
                </div>
            </div>

            <div className="flex min-h-0 flex-1 bg-slate-50 px-3 pt-3">
                <SideTabs
                    value={section}
                    onChange={setSection}
                    items={[
                        { id: 'rincian', title: 'Barang Diretur', icon: <FileText className="h-5 w-5" /> },
                        { id: 'catatan', title: 'Alasan Retur', icon: <NotebookPen className="h-5 w-5" /> },
                    ]}
                />
                <div className="flex min-w-0 flex-1 flex-col rounded border border-slate-300 bg-white">
                    {section === 'rincian' && (
                        <>
                            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2">
                                <button type="button" className={accOutlineBtn} onClick={loadFromInvoice} disabled={!invoiceId || !invoiceDetail}>
                                    <PackageOpen className="h-4 w-4" /> Muat barang dari faktur
                                </button>
                                <h2 className="text-xl text-slate-800">Barang Diretur<span className="ml-1 text-red-500">*</span></h2>
                            </div>
                            <div className="acc-scroll min-h-0 flex-1 overflow-auto">
                                <table className="w-full min-w-[820px] border-collapse text-[15px]">
                                    <thead>
                                        <tr className="bg-[var(--acc-head)] text-[13px] text-white">
                                            <th className="w-10 px-2 py-2.5" />
                                            <th className="px-3 py-2.5 text-left font-semibold">Nama Barang &amp; Jasa</th>
                                            <th className="w-32 px-3 py-2.5 text-left font-semibold">Kode #</th>
                                            <th className="w-32 px-3 py-2.5 text-right font-semibold">Kuantitas</th>
                                            <th className="w-40 px-3 py-2.5 text-left font-semibold">Kondisi</th>
                                            <th className="w-56 px-3 py-2.5 text-left font-semibold">Tindak Lanjut</th>
                                            <th className="w-12 px-2 py-2.5" />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.length === 0 && (
                                            <tr><td colSpan={7} className="h-24 text-center text-slate-500">Belum ada data. Pilih faktur lalu muat barangnya, atau pilih barang di bawah.</td></tr>
                                        )}
                                        {items.map((item, i) => (
                                            <tr key={item.id} className="border-b border-slate-200 hover:bg-[var(--acc-row-hover)]">
                                                <td className="px-2 py-2 text-center text-xs text-slate-400">{i + 1}</td>
                                                <td className="px-3 py-2">{item.product_name}</td>
                                                <td className="px-3 py-2 text-slate-600">{item.product_sku}</td>
                                                <td className="px-3 py-1.5">
                                                    <Input type="number" step="0.001" min={0} max={item.max_quantity} className={`h-8 text-right ${item.max_quantity != null && item.quantity > item.max_quantity ? 'border-red-500 text-red-600' : ''}`} value={item.quantity} onChange={e => updateItem(item.id, 'quantity', parseFloat(e.target.value) || 0)} />
                                                    {item.max_quantity != null && <div className="mt-0.5 text-right text-[11px] text-slate-400">maks {formatNumber(item.max_quantity)}</div>}
                                                </td>
                                                <td className="px-3 py-1.5">
                                                    <Select value={item.condition} onValueChange={v => updateItem(item.id, 'condition', v)}>
                                                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="good">Baik</SelectItem>
                                                            <SelectItem value="damaged">Rusak</SelectItem>
                                                            <SelectItem value="defective">Cacat</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </td>
                                                <td className="px-3 py-1.5">
                                                    <Select value={item.action} onValueChange={v => updateItem(item.id, 'action', v)}>
                                                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="restock">Masukkan Kembali ke Stok</SelectItem>
                                                            <SelectItem value="discard">Buang</SelectItem>
                                                            <SelectItem value="repair">Perbaikan</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </td>
                                                <td className="px-2 py-2 text-center">
                                                    <button type="button" aria-label="Hapus baris" onClick={() => removeItem(item.id)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                                                </td>
                                            </tr>
                                        ))}
                                        <tr className="bg-slate-50">
                                            <td className="px-2 py-2" />
                                            <td className="px-3 py-2" colSpan={6}>
                                                <Combobox options={productOptions} onChange={id => addProduct(id)} clearOnSelect className="[&>div:first-child]:h-9" placeholder="Cari/Pilih Barang & Jasa untuk menambah baris..." />
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                    {section === 'catatan' && (
                        <div className="space-y-2 p-5">
                            <h2 className="text-xl text-slate-800">Alasan Retur</h2>
                            <Textarea rows={6} value={reason} onChange={e => setReason(e.target.value)} placeholder="Penjelasan..." className="text-[15px]" />
                        </div>
                    )}
                </div>
            </div>

            <div className="flex shrink-0 justify-end bg-slate-50 px-3 py-3">
                <div className="flex w-full max-w-xl flex-wrap rounded border border-slate-300 bg-white">
                    <TotalBox label="Total Kuantitas">{formatNumber(totalQty)}</TotalBox>
                    <TotalBox label="Jumlah Pengembalian" strong>{formatCurrency(refundAmount || 0)}</TotalBox>
                </div>
            </div>
        </div>
    )
}
