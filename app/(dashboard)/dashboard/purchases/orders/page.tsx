'use client'

import { AccurateList, StatusBy, dateFilter, entityFilter, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { formatCurrency } from '@/lib/utils'
import { useState } from 'react'
import { usePurchaseOrders, useUpdatePOStatus, useDeletePurchaseOrder } from '@/lib/queries/purchase-orders'
import { useGoodsReceipts } from '@/lib/queries/goods-receipts'
import { createClient } from '@/lib/supabase/client'
import { createPurchaseOrderPDF } from '@/lib/utils/export'
import { PermissionGuard } from '@/components/permission-guard'
import { toast } from 'sonner'
import { Check, X, Trash2, Send, Eye, Package, Download, Printer } from 'lucide-react'
import { format } from 'date-fns'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { getCompanyInfo } from '@/lib/company-info'
import { id as idLocale } from 'date-fns/locale'
import { statusLabel } from '@/lib/status-labels'

export default function PurchaseOrdersPage() {
    return (
        <PermissionGuard permission="procurement.purchase_orders.read">
            <PurchaseOrdersContent />
        </PermissionGuard>
    )
}

function PurchaseOrdersContent() {
    const { data: allOrders, isLoading } = usePurchaseOrders()
    const { data: grns } = useGoodsReceipts()
    const updateStatus = useUpdatePOStatus()
    const deletePO = useDeletePurchaseOrder()
    const [orderToDelete, setOrderToDelete] = useState<{ id: string, number: string } | null>(null)
    const supabase = createClient()

    const formatDate = (date: string | null) => {
        if (!date) return '-'
        return format(new Date(date), 'dd MMM yyyy', { locale: idLocale })
    }

    const handleDownload = async (orderId: string) => {
        const { data: order, error } = await supabase
            .from('purchase_orders')
            .select(`
                *,
                vendors(id, vendor_code, name),
                locations(id, code, name),
                purchase_order_items!fk_po_items_po(
                    *,
                    products!fk_po_items_product(id, sku, name)
                )
            `)
            .eq('id', orderId)
            .single()

        if (error || !order) {
            toast.error('Gagal mengunduh PDF pesanan pembelian', {
                description: error?.message || 'Pesanan pembelian tidak ditemukan',
            })
            return
        }

        createPurchaseOrderPDF({
            po_number: order.po_number,
            po_date: formatDate(order.po_date),
            expected_delivery_date: order.expected_delivery_date ? formatDate(order.expected_delivery_date) : null,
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
        }, getCompanyInfo()).save(`PurchaseOrder_${order.po_number}.pdf`)
    }

    const handlePrint = async (orderId: string) => {
        const { data: order, error } = await supabase
            .from('purchase_orders')
            .select(`
                *,
                vendors(id, vendor_code, name),
                locations(id, code, name),
                purchase_order_items!fk_po_items_po(
                    *,
                    products!fk_po_items_product(id, sku, name)
                )
            `)
            .eq('id', orderId)
            .single()

        if (error || !order) {
            toast.error('Gagal mencetak pesanan pembelian', {
                description: error?.message || 'Pesanan pembelian tidak ditemukan',
            })
            return
        }

        const doc = createPurchaseOrderPDF({
            po_number: order.po_number,
            po_date: formatDate(order.po_date),
            expected_delivery_date: order.expected_delivery_date ? formatDate(order.expected_delivery_date) : null,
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

        doc.autoPrint()
        const url = doc.output('bloburl')
        window.open(url, '_blank', 'noopener,noreferrer')
    }

    const handleStatusChange = async (id: string, newStatus: string) => {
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

    const handleDelete = async () => {
        if (!orderToDelete) return

        try {
            await deletePO.mutateAsync(orderToDelete.id)
            toast.success('Berhasil', {
                description: 'Pesanan pembelian dihapus',
            })
            setOrderToDelete(null)
        } catch (error: any) {
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    const grnOrderIds = new Set((grns || []).map((grn: any) => grn.po_id).filter(Boolean))

    if (isLoading) {
        return <div className="flex items-center justify-center h-64">Memuat...</div>
    }

    type Row = NonNullable<typeof allOrders>[number]
    const rows = allOrders || []

    return (
        <>
            <AccurateList<Row>
                title="Pesanan Pembelian"
                rows={rows}
                newHref="/dashboard/purchases/orders/new"
                newLabel="Pesanan baru"
                queryKeys={[['purchase-orders']]}
                exportName="Pesanan_Pembelian"
                emptyText="Pesanan pembelian tidak ditemukan"
                rowHref={o => `/dashboard/purchases/orders/${o.id}`}
                search={o => `${o.po_number} ${o.vendors?.name || ''}`}
                defaultSort={{ key: 'po_date', order: 'desc' }}
                filters={[
                    dateFilter<Row>('Tanggal', o => o.po_date),
                    entityFilter<Row>('vendor', 'Pemasok', rows, o => (o as any).vendor_id, o => o.vendors?.name),
                    fieldFilter<Row>('status', 'Status', ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT_TO_VENDOR', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'], o => o.status),
                ]}
                columns={[
                    { key: 'po_number', label: 'Nomor #', width: 'w-44', render: o => o.po_number, sort: o => o.po_number || '' },
                    { key: 'po_date', label: 'Tanggal', width: 'w-32', render: o => formatDate(o.po_date), sort: o => new Date(o.po_date || o.created_at).getTime(), csv: o => formatDate(o.po_date) },
                    { key: 'vendor', label: 'Pemasok', render: o => o.vendors?.name || '-', sort: o => (o.vendors?.name || '').toLowerCase() },
                    { key: 'eta', label: 'Perkiraan Tiba', width: 'w-36', optional: true, render: o => formatDate(o.expected_delivery_date), sort: o => (o.expected_delivery_date ? new Date(o.expected_delivery_date).getTime() : 0), csv: o => formatDate(o.expected_delivery_date) },
                    { key: 'status', label: 'Status', width: 'w-44', render: o => <StatusBy status={o.status} />, sort: o => statusLabel(o.status), csv: o => statusLabel(o.status) },
                    { key: 'total_amount', label: 'Total', width: 'w-40', align: 'right', render: o => formatCurrency(o.total_amount), sort: o => Number(o.total_amount || 0), csv: o => o.total_amount },
                ]}
                rowActions={o => {
                    const canReceive = ['APPROVED', 'SENT_TO_VENDOR', 'PARTIALLY_RECEIVED'].includes(o.status)
                    const hasGrn = grnOrderIds.has(o.id)
                    const items: AccAction[] = [
                        { label: 'Lihat', icon: <Eye className="h-4 w-4" />, href: `/dashboard/purchases/orders/${o.id}` },
                        { label: 'Cetak', icon: <Printer className="h-4 w-4" />, onClick: () => handlePrint(o.id) },
                        { label: 'Unduh PDF', icon: <Download className="h-4 w-4" />, onClick: () => handleDownload(o.id) },
                    ]
                    if (o.status === 'DRAFT') {
                        items.push({ label: 'Kirim untuk persetujuan', icon: <Send className="h-4 w-4" />, onClick: () => handleStatusChange(o.id, 'PENDING_APPROVAL') })
                        items.push({ label: 'Hapus', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => setOrderToDelete({ id: o.id, number: o.po_number }) })
                    }
                    if (o.status === 'PENDING_APPROVAL') {
                        items.push({ label: 'Setujui', icon: <Check className="h-4 w-4" />, onClick: () => handleStatusChange(o.id, 'APPROVED') })
                        items.push({ label: 'Batalkan', icon: <X className="h-4 w-4" />, danger: true, onClick: () => handleStatusChange(o.id, 'CANCELLED') })
                    }
                    if (o.status === 'APPROVED') {
                        items.push({ label: 'Tandai terkirim ke pemasok', icon: <Send className="h-4 w-4" />, onClick: () => handleStatusChange(o.id, 'SENT_TO_VENDOR') })
                    }
                    items.push({
                        label: 'Terima barang (GRN)',
                        icon: <Package className="h-4 w-4" />,
                        href: `/dashboard/purchases/grn/new?po=${o.id}`,
                        disabled: !canReceive || hasGrn,
                        title: hasGrn ? 'GRN sudah dibuat untuk pesanan ini' : !canReceive ? 'Penerimaan tersedia setelah disetujui' : undefined,
                    })
                    return items
                }}
            />

            <AlertDialog open={!!orderToDelete} onOpenChange={(open) => !open && setOrderToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Pesanan Pembelian?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin ingin menghapus pesanan pembelian <span className="font-medium text-slate-900">{orderToDelete?.number}</span>? Tindakan ini tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            className="bg-red-600 hover:bg-red-700 text-white"
                            disabled={deletePO.isPending}
                        >
                            {deletePO.isPending ? 'Menghapus...' : 'Hapus Pesanan'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
