'use client'

import { AccDocFrame } from '@/components/erp/accurate-ui'
import { formatCurrency } from '@/lib/utils'
import React, { use } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, BookOpen, ClipboardList, History, Package, Pencil, Trash2, XCircle } from 'lucide-react'
import { format } from 'date-fns'
import { PermissionGuard } from '@/components/permission-guard'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { useCancelVendorBill, useDeleteVendorBill, useVendorBill } from '@/lib/queries/vendor-bills'
import { id as idLocale } from 'date-fns/locale'
import { statusLabel } from '@/lib/status-labels'

function VendorBillDetailContent({ id }: { id: string }) {
    const { data: bill, isLoading } = useVendorBill(id)
    const router = useRouter()
    const deleteBill = useDeleteVendorBill()
    const cancelBill = useCancelVendorBill()

    const getStatusBadge = (status: string) => {
        const colors: Record<string, string> = {
            draft: 'bg-yellow-100 text-yellow-800',
            approved: 'bg-primary/10 text-primary',
            posted: 'bg-primary/10 text-primary',
            goods_received: 'bg-green-100 text-green-800',
            cancelled: 'bg-red-100 text-red-800',
        }
        return colors[status] || 'bg-gray-100 text-gray-800'
    }

    const getStatusLabel = (status: string) => {
        const labels: Record<string, string> = {
            draft: 'Draft',
            approved: 'Approved',
            posted: 'Posted',
            goods_received: 'Goods Received',
            cancelled: 'Cancelled',
        }
        return labels[status] || status
    }

    const getPaymentStatusBadge = (status: string) => {
        const colors: Record<string, string> = {
            unpaid: 'bg-red-100 text-red-800',
            partial: 'bg-yellow-100 text-yellow-800',
            paid: 'bg-green-100 text-green-800',
            overdue: 'bg-red-100 text-red-800',
        }
        return colors[status] || 'bg-gray-100 text-gray-800'
    }

    if (isLoading) return <div className="p-8 text-center text-muted-foreground">Memuat rincian...</div>
    if (!bill) return <div className="p-8 text-center text-red-500">Faktur pembelian tidak ditemukan</div>

    const items = (bill as any).vendor_bill_items || []
    const grn = (bill as any).goods_receipts
    const journalEntryId = (bill as any).journal_entry_id
    const canEdit = bill.status === 'draft'
    const canDelete = bill.status === 'draft'
    const canCancel = bill.status !== 'draft' && bill.status !== 'cancelled'

    const handleDelete = async () => {
        try {
            await deleteBill.mutateAsync(bill.id)
            router.push('/dashboard/accounting/vendor-bills')
        } catch (error) {
            // Error handled by mutation
        }
    }

    const handleCancel = async () => {
        try {
            await cancelBill.mutateAsync(bill.id)
        } catch (error) {
            // Error handled by mutation
        }
    }

    return (
        <div className="max-w-5xl mx-auto space-y-6 pb-20">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-4">
                    <Link href="/dashboard/accounting/vendor-bills">
                        <Button variant="outline" size="icon">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold flex items-center gap-3">
                            {bill.bill_number}
                            <Badge className={getStatusBadge(bill.status)} variant="outline">
                                {getStatusLabel(bill.status)}
                            </Badge>
                        </h1>
                        <p className="text-muted-foreground">
                            Pemasok: <span className="font-medium text-foreground">{(bill as any).vendors?.name}</span>
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Badge className={getPaymentStatusBadge(bill.payment_status)} variant="outline">
                        {statusLabel(bill.payment_status)}
                    </Badge>
                    {canEdit && (
                        <Button asChild size="sm" variant="outline">
                            <Link href={`/dashboard/accounting/vendor-bills/${bill.id}/edit`}>
                                <Pencil className="mr-2 h-4 w-4" />
                                Ubah
                            </Link>
                        </Button>
                    )}
                    {canDelete && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button size="sm" variant="destructive">
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Hapus
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Hapus Faktur Pembelian?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        Tindakan ini tidak dapat dibatalkan. Ini akan menghapus permanen tagihan <strong>{bill.bill_number}</strong>.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Batal</AlertDialogCancel>
                                    <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
                                        Hapus
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                    {canCancel && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button size="sm" variant="destructive">
                                    <XCircle className="mr-2 h-4 w-4" />
                                    Batalkan Tagihan
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Batalkan Faktur Pembelian?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        Ini akan membatalkan tagihan <strong>{bill.bill_number}</strong> dan membuat jurnal pembalik. Tindakan ini tidak dapat dibatalkan.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Pertahankan Tagihan</AlertDialogCancel>
                                    <AlertDialogAction onClick={handleCancel} className="bg-red-600 hover:bg-red-700">
                                        Batalkan Tagihan
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Ringkasan Tagihan</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div>
                            <div className="text-muted-foreground">Tanggal Tagihan</div>
                            <div className="font-medium">{format(new Date(bill.bill_date), 'dd MMM yyyy', { locale: idLocale })}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Jatuh Tempo</div>
                            <div className="font-medium">{format(new Date(bill.due_date), 'dd MMM yyyy', { locale: idLocale })}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Referensi</div>
                            <div className="font-medium">{bill.reference_number || '-'}</div>
                        </div>
                    </div>

                    <Separator />

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
                        <div>
                            <div className="text-muted-foreground">Subtotal</div>
                            <div className="font-semibold">{formatCurrency(bill.subtotal)}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Pajak</div>
                            <div className="font-semibold">{formatCurrency(bill.tax_amount)}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">PPh</div>
                            <div className="font-semibold">{formatCurrency(bill.wht_amount)}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Total</div>
                            <div className="font-semibold">{formatCurrency(bill.total_amount)}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Jumlah Dibayar</div>
                            <div className="font-semibold">{formatCurrency(bill.amount_paid)}</div>
                        </div>
                        <div>
                            <div className="text-muted-foreground">Sisa Tagihan</div>
                            <div className="font-semibold">{formatCurrency(bill.amount_due)}</div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Tautan Terkait</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                        <Link href={`/dashboard/accounting/payment-vouchers?vendor_bill_id=${bill.id}&view=history`}>
                            <History className="mr-2 h-4 w-4" />
                            Riwayat Pembayaran
                        </Link>
                    </Button>
                    {journalEntryId && (
                        <Button asChild size="sm" variant="outline">
                            <Link href={`/dashboard/accounting/journal-entries/${journalEntryId}`}>
                                <BookOpen className="mr-2 h-4 w-4" />
                                Jurnal
                            </Link>
                        </Button>
                    )}
                    {grn?.id && (
                        <Button asChild size="sm" variant="outline">
                            <Link href={`/dashboard/purchases/grn/${grn.id}`}>
                                <Package className="mr-2 h-4 w-4" />
                                Lihat Penerimaan Barang
                            </Link>
                        </Button>
                    )}
                    {grn?.po_id && (
                        <Button asChild size="sm" variant="outline">
                            <Link href={`/dashboard/purchases/orders/${grn.po_id}`}>
                                <ClipboardList className="mr-2 h-4 w-4" />
                                Lihat Pesanan Pembelian
                            </Link>
                        </Button>
                    )}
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
                                <TableHead className="text-right">Harga Satuan</TableHead>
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
                                            {item.products?.name || item.description || 'Barang'}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {Number(item.quantity).toLocaleString('id-ID')}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {formatCurrency(Number(item.unit_price))}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {formatCurrency(Number(item.line_total))}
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

export default function VendorBillDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params)
    return (
        <AccDocFrame listHref="/dashboard/accounting/vendor-bills" title="Rincian">
        <PermissionGuard permission="accounting.vendor_bills.read">
            <VendorBillDetailContent id={id} />
        </PermissionGuard>
        </AccDocFrame>
    )
}
