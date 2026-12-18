'use client'

import { AccDocFrame, RelatedLinks } from '@/components/erp/accurate-ui'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Printer, Download, Truck, FileText, Pencil } from 'lucide-react'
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
import { useSalesOrder } from '@/lib/queries/sales-orders'
import { createSalesOrderPDF } from '@/lib/utils/export'
import { useDeliveryNotes } from '@/lib/queries/delivery-notes'
import { useSalesInvoices } from '@/lib/queries/sales-invoices'
import { getCompanyInfo } from '@/lib/company-info'
import { statusLabel } from '@/lib/status-labels'

export default function SalesOrderDetailsPage() {
    return (
        <AccDocFrame listHref="/dashboard/sales/orders" title="Rincian">
        <PermissionGuard permission="sales.orders.read">
            <SalesOrderDetailsContent />
        </PermissionGuard>
        </AccDocFrame>
    )
}

function SalesOrderDetailsContent() {
    const params = useParams<{ id: string | string[] }>()
    const rawId = params?.id
    const orderId = Array.isArray(rawId) ? rawId[0] : rawId || ''
    const { data: order, isLoading } = useSalesOrder(orderId)
    const { data: deliveryNotes } = useDeliveryNotes()
    const { data: invoices } = useSalesInvoices()
    const hasDelivery = (deliveryNotes || []).some(note => note.sales_order_id === orderId)
    const hasInvoice = (invoices || []).some(invoice => (invoice as any).sales_order_id === orderId)

    if (isLoading) {
        return <div className="p-8 text-center">Memuat pesanan...</div>
    }

    if (!order) {
        return <div className="p-8 text-center text-muted-foreground">Pesanan tidak ditemukan.</div>
    }

    const handleDownload = () => {
        const doc = createSalesOrderPDF({
            order_number: order.order_number,
            order_date: formatDate(order.order_date),
            expected_delivery_date: order.expected_delivery_date ? formatDate(order.expected_delivery_date) : null,
            status: order.status,
            payment_status: order.payment_status,
            customer_name: order.customers?.name || 'Customer',
            customer_code: order.customers?.customer_code || '',
            items: (order.sales_order_items || []).map(item => ({
                description: item.products?.name || item.description || 'Item',
                quantity: item.quantity,
                unit_price: item.unit_price,
                line_total: item.line_total,
            })),
            subtotal: order.subtotal,
            tax_amount: order.tax_amount,
            discount_amount: order.discount_amount,
            shipping_charges: order.shipping_charges,
            total_amount: order.total_amount,
            notes: order.notes,
        }, getCompanyInfo())
        doc.save(`SalesOrder_${order.order_number}.pdf`)
    }

    const handlePrint = () => {
        const doc = createSalesOrderPDF({
            order_number: order.order_number,
            order_date: formatDate(order.order_date),
            expected_delivery_date: order.expected_delivery_date ? formatDate(order.expected_delivery_date) : null,
            status: order.status,
            payment_status: order.payment_status,
            customer_name: order.customers?.name || 'Customer',
            customer_code: order.customers?.customer_code || '',
            items: (order.sales_order_items || []).map(item => ({
                description: item.products?.name || item.description || 'Item',
                quantity: item.quantity,
                unit_price: item.unit_price,
                line_total: item.line_total,
            })),
            subtotal: order.subtotal,
            tax_amount: order.tax_amount,
            discount_amount: order.discount_amount,
            shipping_charges: order.shipping_charges,
            total_amount: order.total_amount,
            notes: order.notes,
        }, getCompanyInfo())
        doc.autoPrint()
        const url = doc.output('bloburl')
        window.open(url, '_blank', 'noopener,noreferrer')
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                    <Link href="/dashboard/sales/orders">
                        <Button variant="ghost" size="sm">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Kembali
                        </Button>
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">{order.order_number}</h1>
                        <p className="text-muted-foreground">Rincian pesanan penjualan</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 print:hidden">
                    <Badge variant="outline">{statusLabel(order.status)}</Badge>
                    <Button variant="outline" size="sm" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" />
                        Cetak
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleDownload}>
                        <Download className="mr-2 h-4 w-4" />
                        Unduh PDF
                    </Button>
                    {hasDelivery || hasInvoice ? (
                        <Button
                            variant="outline"
                            size="sm"
                            disabled
                            title="Tidak dapat diubah setelah pengiriman atau faktur dibuat"
                        >
                            <Pencil className="mr-2 h-4 w-4" />
                            Ubah
                        </Button>
                    ) : (
                        <Button asChild variant="outline" size="sm">
                            <Link href={`/dashboard/sales/orders/${order.id}/edit`}>
                                <Pencil className="mr-2 h-4 w-4" />
                                Ubah
                            </Link>
                        </Button>
                    )}
                    {['confirmed', 'processing', 'shipped'].includes(order.status) ? (
                        <Button asChild size="sm">
                            <Link href={`/dashboard/sales/deliveries/new?order_id=${order.id}`}>
                                <Truck className="mr-2 h-4 w-4" />
                                Buat Perintah Pengiriman (DO)
                            </Link>
                        </Button>
                    ) : (
                        <Button size="sm" disabled title="Pesanan harus berstatus dikonfirmasi">
                            <Truck className="mr-2 h-4 w-4" />
                            Buat Perintah Pengiriman (DO)
                        </Button>
                    )}
                    <Button asChild variant="outline" size="sm" title="Faktur dibuat dari DO yang sudah selesai">
                        <Link href="/dashboard/sales/invoices/new">
                            <FileText className="mr-2 h-4 w-4" />
                            Buat Faktur
                        </Link>
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle>Barang Pesanan</CardTitle>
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
                                {order.sales_order_items?.length ? (
                                    order.sales_order_items.map((item) => (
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
                    <RelatedLinks
                        items={[
                            { label: 'Profil & buku besar pelanggan', hint: order.customers?.name, href: `/dashboard/sales/customers/${order.customer_id}`, hidden: !order.customer_id },
                            { label: 'Surat jalan (DO) pesanan ini', hint: order.order_number, href: `/dashboard/sales/deliveries?q=${encodeURIComponent(order.order_number)}` },
                            { label: 'Faktur penjualan pesanan ini', hint: order.order_number, href: `/dashboard/sales/invoices?q=${encodeURIComponent(order.order_number)}` },
                            { label: 'Retur dari pelanggan ini', href: `/dashboard/sales/returns?q=${encodeURIComponent(order.customers?.name || '')}`, hidden: !order.customers?.name },
                        ]}
                    />

                    <Card>
                        <CardHeader>
                            <CardTitle>Pelanggan</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <div className="text-sm text-muted-foreground">Nama</div>
                            <div className="font-medium">{order.customers?.name || '—'}</div>
                            <div className="text-sm text-muted-foreground">Kode Pelanggan</div>
                            <div className="font-medium">{order.customers?.customer_code || '—'}</div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Tanggal</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <div className="text-sm text-muted-foreground">Tanggal Pesanan</div>
                            <div className="font-medium">{formatDate(order.order_date)}</div>
                            <div className="text-sm text-muted-foreground">Perkiraan Tiba</div>
                            <div className="font-medium">{order.expected_delivery_date ? formatDate(order.expected_delivery_date) : '—'}</div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Total</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <div className="flex items-center justify-between text-sm">
                                <span>Subtotal</span>
                                <span>{order.subtotal.toLocaleString('id-ID')}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                                <span>Diskon</span>
                                <span>{order.discount_amount.toLocaleString('id-ID')}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                                <span>Pajak</span>
                                <span>{order.tax_amount.toLocaleString('id-ID')}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                                <span>Pengiriman</span>
                                <span>{order.shipping_charges.toLocaleString('id-ID')}</span>
                            </div>
                            <div className="flex items-center justify-between text-lg font-semibold border-t pt-2">
                                <span>Total</span>
                                <span>{order.total_amount.toLocaleString('id-ID')}</span>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}
