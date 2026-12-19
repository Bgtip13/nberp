'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { format, addDays } from 'date-fns'
import { FileText, Info, Lock, NotebookPen } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Combobox } from '@/components/erp/combobox'
import { DocTabs, MenuAction, SideTabs, SplitSave, ToolbarMenu, TotalBox } from '@/components/erp/accurate-ui'
import { PermissionGuard } from '@/components/permission-guard'
import { useCreateSalesInvoice } from '@/lib/queries/sales-invoices'
import { useDeliveryInvoiceLines, useInvoiceableDeliveries } from '@/lib/queries/sales-workflow'
import { PPN_EFFECTIVE_RATE } from '@/lib/constants/tax'
import { cn, formatNumber, formatDate, formatCurrency } from '@/lib/utils'

export default function NewSalesInvoicePage() {
    return (
        <PermissionGuard permission="sales.invoices.create">
            <NewInvoiceForm />
        </PermissionGuard>
    )
}

function NewInvoiceForm() {
    const router = useRouter()
    const params = useSearchParams()
    const createInvoice = useCreateSalesInvoice()
    const { data: deliveries, isLoading: loadingDeliveries } = useInvoiceableDeliveries()

    const [deliveryId, setDeliveryId] = useState(params.get('delivery_note_id') || '')
    const [invoiceDate, setInvoiceDate] = useState(format(new Date(), 'yyyy-MM-dd'))
    const [dueDate, setDueDate] = useState(format(addDays(new Date(), 30), 'yyyy-MM-dd'))
    const [applyPpn, setApplyPpn] = useState(true)
    const [notes, setNotes] = useState('')
    const [section, setSection] = useState<'rincian' | 'info' | 'catatan'>('rincian')

    const { data: dn, isLoading: loadingLines } = useDeliveryInvoiceLines(deliveryId)
    const selected = deliveries?.find(d => d.delivery_note_id === deliveryId)

    useEffect(() => { setNotes('') }, [deliveryId])

    const lines = useMemo(() => {
        const items: any[] = dn?.delivery_note_items || []
        return items.map(it => {
            const soi = Array.isArray(it.sales_order_items) ? it.sales_order_items[0] : it.sales_order_items
            const qty = Number(it.quantity_delivered || 0)
            const price = Number(soi?.unit_price || 0)
            const disc = Number(soi?.discount_percentage || 0)
            const base = qty * price * (1 - disc / 100)
            const tax = applyPpn ? Math.round(base * PPN_EFFECTIVE_RATE) : 0
            return {
                product_id: it.product_id as string,
                sales_order_item_id: it.sales_order_item_id as string,
                name: it.products?.name as string,
                sku: it.products?.sku as string,
                uom: (Array.isArray(it.products?.units_of_measure) ? it.products?.units_of_measure[0]?.code : it.products?.units_of_measure?.code) as string | undefined,
                qty, price, disc, base, tax,
            }
        })
    }, [dn, applyPpn])

    const subtotal = lines.reduce((s, l) => s + l.base, 0)
    const taxAmount = lines.reduce((s, l) => s + l.tax, 0)
    const shipping = Number(Array.isArray(dn?.sales_orders) ? dn?.sales_orders[0]?.shipping_charges : dn?.sales_orders?.shipping_charges) || 0
    const total = subtotal + taxAmount + shipping

    const submit = async (status: 'draft' | 'posted') => {
        if (!selected || !dn) return toast.error('Pilih DO yang sudah selesai terlebih dahulu')
        if (!lines.length) return toast.error('DO tidak memiliki barang')
        if (dueDate < invoiceDate) return toast.error('Jatuh tempo tidak boleh sebelum tanggal faktur')
        const so = Array.isArray(dn.sales_orders) ? dn.sales_orders[0] : dn.sales_orders
        try {
            await createInvoice.mutateAsync({
                customer_id: selected.customer_id,
                sales_order_id: selected.sales_order_id,
                delivery_note_id: selected.delivery_note_id,
                warehouse_id: so?.warehouse_id || null,
                location_id: so?.location_id || null,
                invoice_date: invoiceDate,
                due_date: dueDate,
                status,
                subtotal,
                discount_amount: 0,
                tax_amount: taxAmount,
                shipping_charges: shipping,
                total_amount: total,
                amount_paid: 0,
                notes,
                items: lines.map(l => ({
                    product_id: l.product_id,
                    sales_order_item_id: l.sales_order_item_id,
                    quantity: l.qty,
                    unit_price: l.price,
                    discount_percentage: l.disc,
                    tax_percentage: applyPpn ? Number((PPN_EFFECTIVE_RATE * 100).toFixed(2)) : 0,
                    line_total: l.base + l.tax,
                })),
            })
            router.push('/dashboard/sales/invoices')
        } catch {
            /* pesan kesalahan ditampilkan oleh mutation */
        }
    }

    const deliveryOptions = useMemo(() => (deliveries || []).map(d => ({
        value: d.delivery_note_id,
        label: d.customer_name || 'Tanpa nama pelanggan',
        right: d.delivery_note_number,
        sub: [`Pesanan ${d.order_number}`, d.delivery_date ? `DO ${formatDate(d.delivery_date)}` : ''].filter(Boolean).join(' · '),
        keywords: `${d.delivery_note_number} ${d.order_number}`,
    })), [deliveries])

    const busy = createInvoice.isPending
    const canSave = !!deliveryId && !busy && !loadingLines

    // Ctrl+S = simpan draf
    useEffect(() => {
        const h = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (canSave) void submit('draft') }
        }
        window.addEventListener('keydown', h)
        return () => window.removeEventListener('keydown', h)
    })

    const focusPicker = () => document.getElementById('invoice-do-picker')?.querySelector('input')?.focus()

    const lbl = 'text-[15px] text-slate-700'
    const req = <span className="ml-1 text-red-500">*</span>
    const inputCls = 'h-10 rounded border-slate-300 bg-white text-[15px] shadow-none'

    return (
        <div className="-m-3 flex min-h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <DocTabs listHref="/dashboard/sales/invoices" closeHref="/dashboard/sales/invoices" title="Data Baru" />

            {/* Kepala dokumen */}
            <div className="grid shrink-0 items-start gap-x-8 gap-y-3 border-b border-slate-200 px-4 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
                <div className="space-y-3">
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>Pelanggan{req}</span>
                        <div id="invoice-do-picker">
                            <Combobox
                                options={deliveryOptions}
                                value={deliveryId}
                                onChange={id => setDeliveryId(id)}
                                placeholder={loadingDeliveries ? 'Memuat...' : 'Cari/Pilih Pelanggan...'}
                                emptyText="Belum ada DO yang selesai dan belum difakturkan"
                                inputClassName="text-[15px]"
                                className="[&>div:first-child]:h-10"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>Tanggal{req}</span>
                        <Input className={cn(inputCls, 'max-w-[14rem]')} type="date" value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} />
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>No Faktur #{req}</span>
                        <Input className={cn(inputCls, 'bg-slate-100 font-mono')} readOnly tabIndex={-1} value="(Otomatis)" />
                    </div>
                    <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
                        <span className={lbl}>Jatuh Tempo</span>
                        <Input className={cn(inputCls, 'max-w-[14rem]')} type="date" value={dueDate} min={invoiceDate} onChange={e => setDueDate(e.target.value)} />
                    </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                    <SplitSave
                        title="Simpan sebagai draf (Ctrl+S)"
                        saving={busy}
                        disabled={!canSave}
                        onSave={() => submit('draft')}
                        items={[
                            { label: 'Simpan Draf', onClick: () => submit('draft') },
                            { label: 'Simpan & Terbitkan', onClick: () => submit('posted') },
                        ]}
                    />
                    <div className="flex gap-2">
                        <ToolbarMenu icon={<span className="text-[13px]">Ambil</span>} title="Ambil dari dokumen" >
                            {close => (
                                <MenuAction onClick={() => { close(); focusPicker() }}><FileText className="h-4 w-4 text-sky-700" /> Dari DO selesai</MenuAction>
                            )}
                        </ToolbarMenu>
                        <ToolbarMenu icon={<span className="text-[13px]">Proses</span>} title="Proses">
                            {close => (
                                <>
                                    <MenuAction checked={applyPpn} onClick={() => setApplyPpn(v => !v)}>Kenakan PPN ({(PPN_EFFECTIVE_RATE * 100).toFixed(0)}%)</MenuAction>
                                    <MenuAction disabled={!deliveryId} onClick={() => { setDeliveryId(''); close() }}>Kosongkan pilihan DO</MenuAction>
                                </>
                            )}
                        </ToolbarMenu>
                    </div>
                </div>
            </div>

            {/* Rincian */}
            <div className="flex min-h-0 flex-1 gap-0 bg-slate-50 px-3 pt-3">
                <SideTabs
                    value={section}
                    onChange={setSection}
                    items={[
                        { id: 'rincian', title: 'Rincian Barang', icon: <FileText className="h-5 w-5" /> },
                        { id: 'info', title: 'Info Dokumen Sumber', icon: <Info className="h-5 w-5" /> },
                        { id: 'catatan', title: 'Catatan', icon: <NotebookPen className="h-5 w-5" /> },
                    ]}
                />
                <div className="flex min-w-0 flex-1 flex-col rounded border border-slate-300 bg-white">
                    {section === 'rincian' && (
                        <>
                            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
                                <span className="text-[13px] text-slate-500">{lines.length ? `${lines.length} baris dari DO ${selected?.delivery_note_number ?? ''}` : ''}</span>
                                <h2 className="text-xl text-slate-800">Rincian Barang{req}</h2>
                            </div>
                            <div className="acc-scroll min-h-0 flex-1 overflow-auto">
                                <table className="w-full min-w-[760px] border-collapse text-[15px]">
                                    <thead>
                                        <tr className="bg-[var(--acc-head)] text-[13px] text-white">
                                            <th className="w-10 px-2 py-2.5" />
                                            <th className="px-3 py-2.5 text-left font-semibold">Nama Barang &amp; Jasa</th>
                                            <th className="w-36 px-3 py-2.5 text-left font-semibold">Kode #</th>
                                            <th className="w-28 px-3 py-2.5 text-right font-semibold">Kuantitas</th>
                                            <th className="w-24 px-3 py-2.5 text-left font-semibold">Satuan</th>
                                            <th className="w-32 px-3 py-2.5 text-right font-semibold">@Harga</th>
                                            <th className="w-24 px-3 py-2.5 text-right font-semibold">Diskon</th>
                                            <th className="w-36 px-3 py-2.5 text-right font-semibold">Total Harga</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {!deliveryId ? (
                                            <tr><td colSpan={8} className="h-32 text-center text-slate-500">
                                                <span className="inline-flex items-center gap-2"><Lock className="h-4 w-4" /> Belum ada data. Pilih pelanggan / DO untuk menampilkan rincian.</span>
                                            </td></tr>
                                        ) : loadingLines ? (
                                            <tr><td colSpan={8} className="h-32 text-center text-slate-500">Memuat rincian...</td></tr>
                                        ) : lines.length === 0 ? (
                                            <tr><td colSpan={8} className="h-32 text-center text-slate-500">Belum ada data</td></tr>
                                        ) : lines.map((l, i) => (
                                            <tr key={l.sales_order_item_id} className="border-b border-slate-200 hover:bg-[var(--acc-row-hover)]">
                                                <td className="px-2 py-2.5 text-center text-xs text-slate-400">{i + 1}</td>
                                                <td className="px-3 py-2.5">{l.name}</td>
                                                <td className="px-3 py-2.5 text-slate-600">{l.sku}</td>
                                                <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(l.qty)}</td>
                                                <td className="px-3 py-2.5 text-slate-600">{l.uom || ''}</td>
                                                <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(l.price)}</td>
                                                <td className="px-3 py-2.5 text-right tabular-nums">{l.disc ? `${formatNumber(l.disc)}%` : ''}</td>
                                                <td className="px-3 py-2.5 text-right font-medium tabular-nums">{formatCurrency(l.base)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}

                    {section === 'info' && (
                        <div className="space-y-3 p-5 text-[15px]">
                            <h2 className="text-xl text-slate-800">Dokumen Sumber</h2>
                            {selected ? (
                                <dl className="grid max-w-xl grid-cols-[9rem_1fr] gap-y-2">
                                    <dt className="text-slate-500">Pelanggan</dt><dd className="font-medium">{selected.customer_name}</dd>
                                    <dt className="text-slate-500">Pesanan</dt><dd>{selected.order_number}</dd>
                                    <dt className="text-slate-500">DO</dt><dd>{selected.delivery_note_number}</dd>
                                    <dt className="text-slate-500">Tgl. DO</dt><dd>{selected.delivery_date ? formatDate(selected.delivery_date) : '-'}</dd>
                                    <dt className="text-slate-500">Status</dt><dd className="text-emerald-700">Pengiriman selesai</dd>
                                </dl>
                            ) : (
                                <p className="text-slate-500">Faktur hanya dapat diterbitkan dari DO yang sudah selesai (bukti kirim, dan instalasi bila diperlukan). Pilih pelanggan / DO terlebih dahulu.</p>
                            )}
                            <label className="flex items-center gap-2 pt-2">
                                <input type="checkbox" checked={applyPpn} onChange={e => setApplyPpn(e.target.checked)} className="h-4 w-4" />
                                Kenakan PPN (efektif {(PPN_EFFECTIVE_RATE * 100).toFixed(0)}%)
                            </label>
                        </div>
                    )}

                    {section === 'catatan' && (
                        <div className="space-y-2 p-5">
                            <h2 className="text-xl text-slate-800">Catatan</h2>
                            <Textarea rows={6} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Catatan untuk pelanggan (opsional)" className="text-[15px]" />
                        </div>
                    )}
                </div>
            </div>

            {/* Ringkasan total */}
            <div className="flex shrink-0 justify-end bg-slate-50 px-3 py-3">
                <div className="flex w-full max-w-3xl flex-wrap rounded border border-slate-300 bg-white">
                    <TotalBox label="Sub Total">{formatCurrency(subtotal)}</TotalBox>
                    <TotalBox label={`PPN${applyPpn ? '' : ' (tidak)'}`}>{formatCurrency(taxAmount)}</TotalBox>
                    <TotalBox label="Ongkos Kirim">{formatCurrency(shipping)}</TotalBox>
                    <TotalBox label="Total" strong>{formatCurrency(total)}</TotalBox>
                </div>
            </div>
        </div>
    )
}
