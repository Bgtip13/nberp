'use client'

import { AccDocFrame } from '@/components/erp/accurate-ui'
import { formatCurrency } from '@/lib/utils'
import { useParams, useRouter } from 'next/navigation'
import { useStockTransfer } from '@/lib/queries/stock-transfers'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { ArrowLeft, ArrowRight, Package, Calendar, StickyNote } from 'lucide-react'
import { format } from 'date-fns'

export default function TransferDetailsPage() {
    const params = useParams()
    const router = useRouter()
    const id = params.id as string

    const { data: transfer, isLoading, error } = useStockTransfer(id)

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 space-y-4">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900"></div>
                <p className="text-slate-500 font-medium">Memuat rincian pemindahan...</p>
            </div>
        )
    }

    if (error || !transfer) {
        return (
            <div className="text-center py-12">
                <p className="text-red-500 font-medium">Pemindahan tidak ditemukan atau akses ditolak.</p>
                <Button variant="link" onClick={() => router.back()}>Kembali</Button>
            </div>
        )
    }

    const getStatusColor = (status: string) => {
        const colors = {
            DRAFT: 'secondary' as const,
            PENDING_APPROVAL: 'default' as const,
            APPROVED: 'default' as const,
            IN_TRANSIT: 'default' as const,
            COMPLETED: 'default' as const,
            CANCELLED: 'destructive' as const,
        }
        return colors[status as keyof typeof colors] || 'secondary'
    }

    const formatDate = (value: string | null | undefined, pattern: string) => {
        if (!value) return '-'
        const date = new Date(value)
        if (Number.isNaN(date.getTime())) return '-'
        return format(date, pattern)
    }

    const totalQuantity = transfer.stock_transfer_items?.reduce((sum: number, item: any) => {
        return sum + Number(item.quantity_requested || 0)
    }, 0) || 0
    const totalValue = transfer.stock_transfer_items?.reduce((sum: number, item: any) => {
        return sum + (Number(item.quantity_requested || 0) * Number(item.unit_cost || 0))
    }, 0) || 0

    return (
        <AccDocFrame listHref="/dashboard/inventory/transfers" title="Rincian">
        <div className="space-y-6">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => router.back()}>
                    <ArrowLeft className="h-5 w-5" />
                </Button>
                <div>
                    <div className="flex items-center gap-3">
                        <h2 className="text-xl font-semibold text-slate-800">{transfer.transfer_number}</h2>
                        <Badge variant={getStatusColor(transfer.status)} className="rounded-full px-3 py-1">
                            {transfer.status.replace('_', ' ')}
                        </Badge>
                    </div>
                    <p className="text-slate-500 text-sm">Dibuat pada {formatDate(transfer.created_at, 'MMMM dd, yyyy')}</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider flex items-center gap-2">
                            <Package className="h-4 w-4" /> Logistik
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center justify-between">
                            <div className="text-center flex-1">
                                <p className="text-xs text-slate-400 mb-1">Dari</p>
                                <p className="font-bold text-slate-900">{transfer.from_location?.name || 'Tidak diketahui'}</p>
                                <p className="text-xs text-slate-500">{transfer.from_location?.code || '-'}</p>
                            </div>
                            <div className="px-4 text-slate-300">
                                <ArrowRight className="h-6 w-6" />
                            </div>
                            <div className="text-center flex-1">
                                <p className="text-xs text-slate-400 mb-1">Ke</p>
                                <p className="font-bold text-slate-900">{transfer.to_location?.name || 'Tidak diketahui'}</p>
                                <p className="text-xs text-slate-500">{transfer.to_location?.code || '-'}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider flex items-center gap-2">
                            <Calendar className="h-4 w-4" /> Linimasa
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex justify-between">
                            <span className="text-slate-500">Tanggal Pemindahan:</span>
                            <span className="font-medium">{formatDate(transfer.transfer_date, 'dd MMM yyyy')}</span>
                        </div>
                        <div className="flex justify-between border-t pt-2">
                            <span className="text-slate-500">Terakhir Diperbarui:</span>
                            <span className="font-medium">{formatDate(transfer.updated_at, 'MMM dd, yyyy HH:mm')}</span>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider flex items-center gap-2">
                            <StickyNote className="h-4 w-4" /> Ringkasan
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex justify-between">
                            <span className="text-slate-500">Total Barang:</span>
                            <span className="font-bold">{transfer.stock_transfer_items?.length || 0}</span>
                        </div>
                        <div className="flex justify-between border-t pt-2">
                            <span className="text-slate-500">Total Kuantitas:</span>
                            <span className="font-bold">{totalQuantity.toLocaleString('id-ID')}</span>
                        </div>
                        <div className="flex justify-between border-t pt-2">
                            <span className="text-slate-500">Total Nilai:</span>
                            <span className="font-bold text-slate-900">{formatCurrency(totalValue)}</span>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {transfer.notes && (
                <Card className="bg-slate-50/50">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Catatan</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-slate-700">{transfer.notes}</p>
                    </CardContent>
                </Card>
            )}

            <Card>
                <CardHeader>
                    <CardTitle className="text-lg">Barang Dipindahkan</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow>
                                <TableHead>Produk</TableHead>
                                <TableHead>Kode Barang</TableHead>
                                <TableHead className="text-right">Diminta</TableHead>
                                <TableHead className="text-right">Terkirim</TableHead>
                                <TableHead className="text-right">Diterima</TableHead>
                                <TableHead className="text-right">Harga Pokok</TableHead>
                                <TableHead className="text-right font-bold">Total</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {transfer.stock_transfer_items?.map((item: any) => {
                                const requestedQty = Number(item.quantity_requested || 0)
                                const unitCost = Number(item.unit_cost || 0)
                                return (
                                    <TableRow key={item.id}>
                                        <TableCell className="font-medium text-slate-900">{item.products?.name || 'Produk tidak dikenal'}</TableCell>
                                        <TableCell className="text-slate-500 text-xs">{item.products?.sku || '-'}</TableCell>
                                        <TableCell className="text-right font-medium">{requestedQty.toLocaleString('id-ID')}</TableCell>
                                        <TableCell className="text-right">{item.quantity_sent != null ? Number(item.quantity_sent).toLocaleString('id-ID') : '-'}</TableCell>
                                        <TableCell className="text-right font-bold text-slate-900">{item.quantity_received != null ? Number(item.quantity_received).toLocaleString('id-ID') : '-'}</TableCell>
                                        <TableCell className="text-right text-slate-500">{formatCurrency(unitCost)}</TableCell>
                                        <TableCell className="text-right font-bold">{formatCurrency((requestedQty * unitCost))}</TableCell>
                                    </TableRow>
                                )
                            })}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
        </AccDocFrame>
    )
}
