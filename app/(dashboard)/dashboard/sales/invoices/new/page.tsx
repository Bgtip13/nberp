'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { format, addDays } from 'date-fns'
import { ArrowLeft, CheckCircle2, FileText, Lock, Save, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectEmpty, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PermissionGuard } from '@/components/permission-guard'
import { useCreateSalesInvoice } from '@/lib/queries/sales-invoices'
import { useDeliveryInvoiceLines, useInvoiceableDeliveries } from '@/lib/queries/sales-workflow'
import { PPN_EFFECTIVE_RATE } from '@/lib/constants/tax'
import { formatCurrency, formatDate } from '@/lib/utils'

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

    return (
        <div className="mx-auto max-w-5xl space-y-5 pb-20">
            <div className="flex items-center gap-3">
                <Button asChild variant="outline" size="icon"><Link href="/dashboard/sales/invoices"><ArrowLeft className="h-4 w-4" /></Link></Button>
                <div>
                    <h1 className="text-xl font-bold">Faktur Penjualan Baru</h1>
                    <p className="text-sm text-muted-foreground">Faktur hanya dapat diterbitkan dari DO yang POD dan instalasi mekaniknya sudah diposting.</p>
                </div>
            </div>

            <Card>
                <CardHeader className="pb-3"><CardTitle className="text-sm">Dokumen Sumber</CardTitle></CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2 md:col-span-2">
                        <Label>Perintah Pengiriman (DO) selesai *</Label>
                        <Select value={deliveryId} onValueChange={setDeliveryId}>
                            <SelectTrigger><SelectValue placeholder={loadingDeliveries ? 'Memuat...' : 'Pilih DO yang siap difakturkan'} /></SelectTrigger>
                            <SelectContent>
                                {deliveries?.length ? deliveries.map(d => (
                                    <SelectItem key={d.delivery_note_id} value={d.delivery_note_id}>
                                        {d.delivery_note_number} · {d.order_number} · {d.customer_name}
                                    </SelectItem>
                                )) : <SelectEmpty>Belum ada DO yang selesai (POD + instalasi) dan belum difakturkan</SelectEmpty>}
                            </SelectContent>
                        </Select>
                    </div>
                    {selected && (
                        <div className="grid gap-1 rounded-md border bg-emerald-50 p-3 text-sm md:col-span-2 sm:grid-cols-3">
                            <div><span className="text-muted-foreground">Pelanggan:</span> <b>{selected.customer_name}</b></div>
                            <div><span className="text-muted-foreground">Pesanan:</span> <b>{selected.order_number}</b></div>
                            <div className="flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-4 w-4" /> POD & instalasi selesai</div>
                        </div>
                    )}
                    <div className="space-y-2"><Label>Tanggal Faktur</Label><Input type="date" value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} /></div>
                    <div className="space-y-2"><Label>Jatuh Tempo</Label><Input type="date" value={dueDate} min={invoiceDate} onChange={e => setDueDate(e.target.value)} /></div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="pb-3"><CardTitle className="text-sm">Rincian Barang / Jasa</CardTitle></CardHeader>
                <CardContent>
                    {!deliveryId ? (
                        <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
                            <Lock className="h-6 w-6" /> Pilih DO untuk menampilkan rincian faktur.
                        </div>
                    ) : loadingLines ? (
                        <div className="py-8 text-center text-sm text-muted-foreground">Memuat rincian...</div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Barang / Jasa</TableHead>
                                    <TableHead className="text-right">Kuantitas</TableHead>
                                    <TableHead className="text-right">Harga</TableHead>
                                    <TableHead className="text-right">Diskon %</TableHead>
                                    <TableHead className="text-right">Jumlah</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {lines.map(l => (
                                    <TableRow key={l.sales_order_item_id}>
                                        <TableCell><div className="font-medium">{l.name}</div><div className="text-xs text-muted-foreground">{l.sku}</div></TableCell>
                                        <TableCell className="text-right">{l.qty}</TableCell>
                                        <TableCell className="text-right">{formatCurrency(l.price)}</TableCell>
                                        <TableCell className="text-right">{l.disc}</TableCell>
                                        <TableCell className="text-right font-medium">{formatCurrency(l.base)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>

            <div className="grid gap-5 md:grid-cols-2">
                <Card>
                    <CardContent className="space-y-3 p-5">
                        <div className="flex items-center gap-2">
                            <Checkbox id="ppn" checked={applyPpn} onCheckedChange={v => setApplyPpn(v === true)} />
                            <Label htmlFor="ppn">Kenakan PPN (efektif {(PPN_EFFECTIVE_RATE * 100).toFixed(0)}%)</Label>
                        </div>
                        <Label>Catatan</Label>
                        <Textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Catatan untuk pelanggan (opsional)" />
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="space-y-2 p-5 text-sm">
                        <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
                        <div className="flex justify-between"><span>PPN</span><span>{formatCurrency(taxAmount)}</span></div>
                        <div className="flex justify-between"><span>Ongkos kirim</span><span>{formatCurrency(shipping)}</span></div>
                        <div className="flex justify-between border-t pt-2 text-base font-bold"><span>Total</span><span>{formatCurrency(total)}</span></div>
                        <div className="flex gap-2 pt-3">
                            <Button variant="outline" className="flex-1" disabled={!deliveryId || createInvoice.isPending} onClick={() => submit('draft')}>
                                <Save className="mr-2 h-4 w-4" /> Simpan Draf
                            </Button>
                            <Button className="flex-1" disabled={!deliveryId || createInvoice.isPending} onClick={() => submit('posted')}>
                                <Send className="mr-2 h-4 w-4" /> {createInvoice.isPending ? 'Memproses...' : 'Terbitkan'}
                            </Button>
                        </div>
                        <p className="flex items-center gap-1 pt-1 text-xs text-muted-foreground">
                            <FileText className="h-3 w-3" /> Terhubung ke pesanan{selected ? ` ${selected.order_number}` : ''} dan DO{selected ? ` ${selected.delivery_note_number}` : ''}.
                            {selected?.delivery_date ? ` DO tanggal ${formatDate(selected.delivery_date)}.` : ''}
                        </p>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
