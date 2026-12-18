'use client'

import { AccDocFrame, RelatedLinks } from '@/components/erp/accurate-ui'
import { formatCurrency } from '@/lib/utils'
import { useParams } from 'next/navigation'
import { usePurchaseOrder, useUpdatePOStatus } from '@/lib/queries/purchase-orders'
import { createPurchaseOrderPDF } from '@/lib/utils/export'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { toast } from 'sonner'
import { ArrowLeft, Check, X, Send, Printer, Download } from 'lucide-react'
import Link from 'next/link'
import { format } from 'date-fns'
import { getCompanyInfo } from '@/lib/company-info'
import { id as idLocale } from 'date-fns/locale'
import { statusLabel } from '@/lib/status-labels'

export default function PurchaseOrderDetailPage() {
    const params = useParams()
    const id = params.id as string
    const { data: order, isLoading } = usePurchaseOrder(id)
    const updateStatus = useUpdatePOStatus()

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'DRAFT':
                return <Badge variant="secondary">Draf</Badge>
            case 'PENDING_APPROVAL':
                return <Badge className="bg-yellow-500 hover:bg-yellow-600">Menunggu</Badge>
            case 'APPROVED':
                return <Badge className="bg-primary/50 hover:bg-primary">Disetujui</Badge>
            case 'SENT_TO_VENDOR':
                return <Badge className="bg-primary/50 hover:bg-primary">Terkirim</Badge>
            case 'PARTIALLY_RECEIVED':
                return <Badge className="bg-primary/50 hover:bg-primary">Sebagian</Badge>
            case 'RECEIVED':
                return <Badge className="bg-green-500 hover:bg-green-600">Diterima</Badge>
            case 'CANCELLED':
                return <Badge variant="destructive">Dibatalkan</Badge>
            default:
                return <Badge variant="outline">{statusLabel(status)}</Badge>
        }
    }

    const handleStatusChange = async (newStatus: string) => {
        try {
            await updateStatus.mutateAsync({ id, status: newStatus })
            toast.success('Berhasil', {
                description: `Purchase order ${newStatus.toLowerCase()}`,
            })
        } catch (error: any) {
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    const buildPDF = () => {
        return createPurchaseOrderPDF({
            po_number: order.po_number,
            po_date: format(new Date(order.po_date), 'dd MMM yyyy', { locale: idLocale }),
            expected_delivery_date: order.expected_delivery_date ? format(new Date(order.expected_delivery_date), 'dd MMM yyyy', { locale: idLocale }) : null,
            status: order.status,
            vendor_name: order.vendors?.name || 'Vendor',
            vendor_code: order.vendors?.vendor_code || null,
            location_name: order.locations ? `${order.locations.name} (${order.locations.code})` : null,
            items: (order.purchase_order_items || []).map((item: any) => ({
                description: item.products?.name || 'Item',
                quantity: item.quantity,
                unit_price: item.unit_price,
                line_total: item.line_total || item.quantity * item.unit_price,
            })),
            subtotal: order.subtotal || 0,
            tax_amount: order.tax_amount || 0,
            discount_amount: order.discount_amount || 0,
            total_amount: order.total_amount || 0,
            notes: order.notes || undefined,
        }, getCompanyInfo())
    }

    const handlePrint = () => {
        const doc = buildPDF()
        doc.autoPrint()
        const url = doc.output('bloburl')
        window.open(url, '_blank', 'noopener,noreferrer')
    }

    const handleDownload = () => {
        const doc = buildPDF()
        doc.save(`PurchaseOrder_${order.po_number}.pdf`)
    }

    if (isLoading) {
        return <div className="flex items-center justify-center h-64">Memuat...</div>
    }

    if (!order) {
        return <div className="flex items-center justify-center h-64">Pesanan tidak ditemukan</div>
    }

    return (
        <AccDocFrame listHref="/dashboard/purchases/orders" title="Rincian">
        <div className="px-4 sm:px-0">
            <div className="flex items-center justify-between mb-6 no-print">
                <div className="flex items-center">
                    <Link href="/dashboard/purchases/orders">
                        <Button variant="ghost" size="sm">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Kembali
                        </Button>
                    </Link>
                    <h2 className="text-xl font-semibold text-slate-800 ml-4">
                        {order.po_number}
                    </h2>
                    <span className="ml-4">{getStatusBadge(order.status)}</span>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" />
                        Cetak
                    </Button>
                    <Button variant="outline" onClick={handleDownload}>
                        <Download className="mr-2 h-4 w-4" />
                        PDF
                    </Button>

                    {order.status === 'DRAFT' && (
                        <Button onClick={() => handleStatusChange('PENDING_APPROVAL')}>
                            Ajukan Persetujuan
                        </Button>
                    )}

                    {order.status === 'PENDING_APPROVAL' && (
                        <>
                            <Button variant="destructive" onClick={() => handleStatusChange('CANCELLED')}>
                                <X className="mr-2 h-4 w-4" />
                                Tolak
                            </Button>
                            <Button onClick={() => handleStatusChange('APPROVED')}>
                                <Check className="mr-2 h-4 w-4" />
                                Setujui
                            </Button>
                        </>
                    )}

                    {order.status === 'APPROVED' && (
                        <>
                            <Button onClick={() => handleStatusChange('SENT_TO_VENDOR')}>
                                <Send className="mr-2 h-4 w-4" />
                                Tandai Terkirim
                            </Button>
                            <Link href={`/dashboard/purchases/grn/new?po=${order.id}`}>
                                <Button variant="secondary">
                                    Terima Barang
                                </Button>
                            </Link>
                        </>
                    )}

                    {['SENT_TO_VENDOR', 'PARTIALLY_RECEIVED'].includes(order.status) && (
                        <Link href={`/dashboard/purchases/grn/new?po=${order.id}`}>
                            <Button variant="secondary">
                                Terima Barang
                            </Button>
                        </Link>
                    )}
                </div>
            </div>

            <div className="grid gap-6">
                <RelatedLinks
                    items={[
                        { label: 'Profil pemasok', hint: order.vendors?.name, href: `/dashboard/vendors/${order.vendor_id}`, hidden: !order.vendor_id },
                        { label: 'Penerimaan barang (GRN) PO ini', hint: order.po_number, href: `/dashboard/purchases/grn?q=${encodeURIComponent(order.po_number)}` },
                        { label: 'Faktur pembelian pemasok ini', hint: order.vendors?.name, href: `/dashboard/accounting/vendor-bills?q=${encodeURIComponent(order.vendors?.name || '')}`, hidden: !order.vendors?.name },
                        { label: 'Pembayaran ke pemasok ini', href: `/dashboard/accounting/payment-vouchers?q=${encodeURIComponent(order.vendors?.name || '')}`, hidden: !order.vendors?.name },
                    ]}
                />
                {/* Header Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Rincian Pemasok</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-lg font-semibold">{order.vendors?.name || '-'}</div>
                            <div className="text-gray-500">{order.vendors?.address || '-'}</div>
                            <div className="text-gray-500">{order.vendors?.phone || '-'}</div>
                            <div className="text-gray-500">{order.vendors?.email || '-'}</div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Rincian Pesanan</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex justify-between py-1">
                                <span className="text-gray-500">Tgl. PO:</span>
                                <span className="font-medium">{format(new Date(order.po_date), 'dd MMM yyyy', { locale: idLocale })}</span>
                            </div>
                            <div className="flex justify-between py-1">
                                <span className="text-gray-500">Perkiraan Tiba:</span>
                                <span className="font-medium">
                                    {order.expected_delivery_date ? format(new Date(order.expected_delivery_date), 'dd MMM yyyy', { locale: idLocale }) : '-'}
                                </span>
                            </div>
                            <div className="flex justify-between py-1">
                                <span className="text-gray-500">Lokasi:</span>
                                <span className="font-medium">{order.locations ? `${order.locations.name} (${order.locations.code})` : '-'}</span>
                            </div>
                            <div className="flex justify-between py-1">
                                <span className="text-gray-500">Diminta Oleh:</span>
                                <span className="font-medium">{order.requested_by_user?.full_name || '-'}</span>
                            </div>
                            <div className="flex justify-between py-1">
                                <span className="text-gray-500">Disetujui Oleh:</span>
                                <span className="font-medium">{order.approved_by_user?.full_name || '-'}</span>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Items Table */}
                <Card>
                    <CardHeader>
                        <CardTitle>Barang</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Produk</TableHead>
                                    <TableHead>Kode Barang</TableHead>
                                    <TableHead className="text-right">Kuantitas</TableHead>
                                    <TableHead className="text-right">Diterima</TableHead>
                                    <TableHead className="text-right">Harga Satuan</TableHead>
                                    <TableHead className="text-right">Total</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                            {(order.purchase_order_items || []).length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                                        Tidak ada barang pada pesanan pembelian ini.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                (order.purchase_order_items || []).map((item: any) => (
                                    <TableRow key={item.id}>
                                        <TableCell className="font-medium">{item.products?.name || 'Barang'}</TableCell>
                                        <TableCell>{item.products?.sku || '-'}</TableCell>
                                        <TableCell className="text-right">{item.quantity}</TableCell>
                                        <TableCell className="text-right">
                                            <span className={item.quantity_received < item.quantity ? 'text-orange-500' : 'text-green-600'}>
                                                {item.quantity_received}
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right">{formatCurrency(item.unit_price)}</TableCell>
                                        <TableCell className="text-right">{formatCurrency(item.line_total)}</TableCell>
                                    </TableRow>
                                ))
                            )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                {/* Totals */}
                <div className="flex justify-end">
                    <Card className="w-full md:w-1/3">
                        <CardContent className="pt-6">
                            <div className="space-y-2">
                                <div className="flex justify-between">
                                    <span className="text-gray-500">Subtotal:</span>
                                    <span>{formatCurrency(order.subtotal)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-gray-500">Pajak:</span>
                                    <span>{formatCurrency(order.tax_amount)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-gray-500">Diskon:</span>
                                    <span>{formatCurrency(order.discount_amount)}</span>
                                </div>
                                <Separator />
                                <div className="flex justify-between font-bold text-lg">
                                    <span>Total:</span>
                                    <span>{formatCurrency(order.total_amount)}</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Notes */}
                {(order.notes || order.terms_and_conditions) && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Informasi Tambahan</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {order.notes && (
                                <div>
                                    <h4 className="font-semibold mb-1">Catatan</h4>
                                    <p className="text-gray-600">{order.notes}</p>
                                </div>
                            )}
                            {order.terms_and_conditions && (
                                <div>
                                    <h4 className="font-semibold mb-1">Syarat & Ketentuan</h4>
                                    <p className="text-gray-600">{order.terms_and_conditions}</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>
        </div>
        </AccDocFrame>
    )
}
