'use client'

import { AccDocFrame, RelatedLinks } from '@/components/erp/accurate-ui'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Printer, Download, CheckCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { formatDate } from '@/lib/utils'
import { PermissionGuard } from '@/components/permission-guard'
import { useSalesInvoice, useUpdateInvoiceStatus } from '@/lib/queries/sales-invoices'
import { generateInvoicePDF } from '@/lib/utils/export'
import { getCompanyInfo } from '@/lib/company-info'
import { statusLabel } from '@/lib/status-labels'

export default function SalesInvoiceDetailsPage() {
    return (
        <AccDocFrame listHref="/dashboard/sales/invoices" title="Rincian">
        <PermissionGuard permission="sales.invoices.read">
            <SalesInvoiceDetailsContent />
        </PermissionGuard>
        </AccDocFrame>
    )
}

function SalesInvoiceDetailsContent() {
    const params = useParams<{ id: string }>()
    const invoiceId = params?.id || ''
    const { data: invoice, isLoading } = useSalesInvoice(invoiceId)
    const updateStatus = useUpdateInvoiceStatus()

    if (isLoading) {
        return <div className="p-8 text-center">Memuat faktur...</div>
    }

    if (!invoice) {
        return <div className="p-8 text-center text-muted-foreground">Faktur tidak ditemukan.</div>
    }

    const handleDownload = () => {
        generateInvoicePDF({
            invoice_number: invoice.invoice_number,
            invoice_date: formatDate(invoice.invoice_date),
            due_date: formatDate(invoice.due_date),
            customer_name: invoice.customers?.name || 'Customer',
            items: (invoice.sales_invoice_items || []).map(item => ({
                description: item.products?.name || 'Item',
                quantity: item.quantity,
                unit_price: item.unit_price,
                amount: item.line_total,
            })),
            subtotal: invoice.subtotal,
            tax_amount: invoice.tax_amount,
            total_amount: invoice.total_amount,
            notes: invoice.notes || undefined,
        }, getCompanyInfo(), {
            filename: `Invoice_${invoice.invoice_number}.pdf`,
        })
    }

    const handlePrint = () => {
        const doc = generateInvoicePDF({
            invoice_number: invoice.invoice_number,
            invoice_date: formatDate(invoice.invoice_date),
            due_date: formatDate(invoice.due_date),
            customer_name: invoice.customers?.name || 'Customer',
            items: (invoice.sales_invoice_items || []).map(item => ({
                description: item.products?.name || 'Item',
                quantity: item.quantity,
                unit_price: item.unit_price,
                amount: item.line_total,
            })),
            subtotal: invoice.subtotal,
            tax_amount: invoice.tax_amount,
            total_amount: invoice.total_amount,
            notes: invoice.notes || undefined,
        }, getCompanyInfo())
        doc.autoPrint()
        const url = doc.output('bloburl')
        window.open(url, '_blank', 'noopener,noreferrer')
    }

    const orderNumber = (invoice as any).sales_orders?.order_number as string | undefined
    const deliveryNoteId = (invoice as any).delivery_note_id as string | undefined

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                    <Link href="/dashboard/sales/invoices">
                        <Button variant="ghost" size="sm">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Kembali
                        </Button>
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">{invoice.invoice_number}</h1>
                        <p className="text-muted-foreground">Rincian faktur penjualan</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 print:hidden">
                    <Badge variant="outline">{statusLabel(invoice.status)}</Badge>
                    <Button variant="outline" size="sm" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" />
                        Cetak
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleDownload}>
                        <Download className="mr-2 h-4 w-4" />
                        Unduh PDF
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={invoice.status !== 'draft' || updateStatus.isPending}
                        onClick={() => updateStatus.mutate({ id: invoice.id, status: 'posted' })}
                    >
                        <CheckCircle className="mr-2 h-4 w-4" />
                        Posting Faktur
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle>Rincian Faktur</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Barang</TableHead>
                                    <TableHead className="text-right">Kuantitas</TableHead>
                                    <TableHead className="text-right">Harga Satuan</TableHead>
                                    <TableHead className="text-right">Total Baris</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {invoice.sales_invoice_items?.length ? (
                                    invoice.sales_invoice_items.map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell className="font-medium">
                                                {item.products?.name || 'Barang'}
                                                {item.products?.sku && (
                                                    <div className="text-xs text-muted-foreground">{item.products.sku}</div>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right">{item.quantity}</TableCell>
                                            <TableCell className="text-right">{item.unit_price.toLocaleString('id-ID')}</TableCell>
                                            <TableCell className="text-right">{item.line_total.toLocaleString('id-ID')}</TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={4} className="text-center text-muted-foreground">
                                            Tidak ada data
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Pelanggan</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <div className="text-sm text-muted-foreground">Nama</div>
                            <div className="font-medium">{invoice.customers?.name || '—'}</div>
                            <div className="text-sm text-muted-foreground">Kode Pelanggan</div>
                            <div className="font-medium">{invoice.customers?.customer_code || '—'}</div>
                        </CardContent>
                    </Card>

                    <RelatedLinks
                        items={[
                            { label: 'Profil & buku besar pelanggan', hint: invoice.customers?.name, href: `/dashboard/sales/customers/${invoice.customer_id}`, hidden: !invoice.customer_id },
                            { label: 'Pesanan penjualan', hint: orderNumber, href: `/dashboard/sales/orders/${invoice.sales_order_id}`, hidden: !invoice.sales_order_id },
                            { label: 'Surat jalan (DO)', href: deliveryNoteId ? `/dashboard/sales/deliveries/${deliveryNoteId}` : `/dashboard/sales/deliveries?q=${encodeURIComponent(orderNumber || '')}`, hidden: !deliveryNoteId && !orderNumber },
                            { label: 'Piutang di akuntansi', hint: invoice.invoice_number, href: `/dashboard/accounting/customer-invoices?q=${encodeURIComponent(invoice.invoice_number)}`, hidden: invoice.status === 'draft' },
                            { label: 'Catat penerimaan pembayaran', href: `/dashboard/accounting/receipt-vouchers?new=1&customer=${invoice.customer_id}`, hidden: invoice.status === 'draft' || invoice.status === 'void' || !invoice.customer_id },
                            { label: 'Buat retur penjualan', href: `/dashboard/sales/returns/new?invoice=${invoice.id}`, hidden: invoice.status === 'draft' || invoice.status === 'void' },
                        ]}
                    />

                    <Card>
                        <CardHeader>
                            <CardTitle>Tanggal</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <div className="text-sm text-muted-foreground">Tanggal Faktur</div>
                            <div className="font-medium">{formatDate(invoice.invoice_date)}</div>
                            <div className="text-sm text-muted-foreground">Jatuh Tempo</div>
                            <div className="font-medium">{formatDate(invoice.due_date)}</div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Total</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <div className="flex items-center justify-between text-sm">
                                <span>Subtotal</span>
                                <span>{invoice.subtotal.toLocaleString('id-ID')}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                                <span>Diskon</span>
                                <span>{invoice.discount_amount.toLocaleString('id-ID')}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                                <span>Pajak</span>
                                <span>{invoice.tax_amount.toLocaleString('id-ID')}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                                <span>Pengiriman</span>
                                <span>{invoice.shipping_charges.toLocaleString('id-ID')}</span>
                            </div>
                            <div className="flex items-center justify-between text-lg font-semibold border-t pt-2">
                                <span>Total</span>
                                <span>{invoice.total_amount.toLocaleString('id-ID')}</span>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}
