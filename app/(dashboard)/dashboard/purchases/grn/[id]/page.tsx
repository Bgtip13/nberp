'use client'

import { AccDocFrame, RelatedLinks } from '@/components/erp/accurate-ui'
import { formatCurrency } from '@/lib/utils'
import React, { use } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { format } from 'date-fns'
import { PermissionGuard } from '@/components/permission-guard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { useGoodsReceipt } from '@/lib/queries/goods-receipts'
import { id as idLocale } from 'date-fns/locale'
import { statusLabel } from '@/lib/status-labels'

function GoodsReceiptDetailContent({ id }: { id: string }) {
    const { data: grn, isLoading } = useGoodsReceipt(id)

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'DRAFT':
                return <Badge variant="secondary">Draf</Badge>
            case 'PENDING':
                return <Badge className="bg-yellow-500 hover:bg-yellow-600">Menunggu</Badge>
            case 'RECEIVED':
                return <Badge className="bg-green-500 hover:bg-green-600">Diterima</Badge>
            case 'CANCELLED':
                return <Badge variant="destructive">Dibatalkan</Badge>
            default:
                return <Badge variant="outline">{statusLabel(status)}</Badge>
        }
    }

    if (isLoading) return <div className="p-8 text-center text-muted-foreground">Memuat rincian...</div>
    if (!grn) return <div className="p-8 text-center text-red-500">Penerimaan barang tidak ditemukan</div>

    const items = grn.goods_receipt_items || []

    return (
        <div className="max-w-5xl mx-auto space-y-6 pb-20">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-4">
                    <Link href="/dashboard/purchases/grn">
                        <Button variant="outline" size="icon">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold flex items-center gap-3">
                            {grn.grn_number}
                            {getStatusBadge(grn.status)}
                        </h1>
                        <p className="text-muted-foreground">
                            Pemasok: <span className="font-medium text-foreground">{grn.vendors?.name}</span>
                        </p>
                    </div>
                </div>
            </div>

            <RelatedLinks
                items={[
                    { label: 'Pesanan pembelian', hint: (grn as any).purchase_orders?.po_number, href: `/dashboard/purchases/orders/${grn.po_id}`, hidden: !grn.po_id },
                    { label: 'Faktur pembelian dari GRN ini', hint: grn.grn_number, href: `/dashboard/accounting/vendor-bills?q=${encodeURIComponent(grn.grn_number)}` },
                    { label: 'Profil pemasok', hint: grn.vendors?.name, href: `/dashboard/vendors/${(grn as any).vendor_id}`, hidden: !(grn as any).vendor_id },
                ]}
            />

            <Card>
                <CardHeader>
                    <CardTitle>Ringkasan Penerimaan</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div>
                            <div className="text-muted-foreground">Tanggal Penerimaan</div>
                            <div className="font-medium">{format(new Date(grn.receipt_date), 'dd MMM yyyy', { locale: idLocale })}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Lokasi</div>
                            <div className="font-medium">{grn.locations?.name || '-'}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">No. PO</div>
                            {grn.purchase_orders?.po_number ? (
                                <Link
                                    href={`/dashboard/purchases/orders/${grn.po_id}`}
                                    className="font-medium text-primary hover:underline"
                                >
                                    {grn.purchase_orders.po_number}
                                </Link>
                            ) : (
                                <div className="font-medium">-</div>
                            )}
                        </div>
                    </div>

                    <Separator />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div>
                            <div className="text-muted-foreground">Subtotal</div>
                            <div className="font-semibold">{formatCurrency(Number(grn.subtotal || 0))}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Total Jumlah</div>
                            <div className="font-semibold">{formatCurrency(Number(grn.total_amount || 0))}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Diterima Oleh</div>
                            <div className="font-semibold">{(grn as any).received_by_user?.full_name || '-'}</div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Rincian Barang</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Deskripsi</TableHead>
                                <TableHead className="text-right">Kuantitas</TableHead>
                                <TableHead className="text-right">Harga Pokok</TableHead>
                                <TableHead className="text-right">Total Baris</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {items.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                                        Tidak ada data
                                    </TableCell>
                                </TableRow>
                            ) : (
                                items.map((item: any) => (
                                    <TableRow key={item.id}>
                                        <TableCell>
                                            {item.products?.name || 'Barang'}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {Number(item.quantity_received).toLocaleString('id-ID')}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {formatCurrency(Number(item.unit_cost))}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {formatCurrency(Number(item.quantity_received * item.unit_cost))}
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    )
}

export default function GoodsReceiptDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params)
    return (
        <AccDocFrame listHref="/dashboard/purchases/grn" title="Rincian">
        <PermissionGuard permission="procurement.grn.read">
            <GoodsReceiptDetailContent id={id} />
        </PermissionGuard>
        </AccDocFrame>
    )
}
