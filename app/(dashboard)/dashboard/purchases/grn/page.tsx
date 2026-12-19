'use client'

import { AccurateList, StatusBy, dateFilter, entityFilter, fieldFilter } from '@/components/erp/accurate-list'
import { formatCurrency } from '@/lib/utils'
import { useGoodsReceipts } from '@/lib/queries/goods-receipts'
import { createClient } from '@/lib/supabase/client'
import { createGoodsReceiptPDF } from '@/lib/utils/export'
import { PermissionGuard } from '@/components/permission-guard'
import { Download, Eye, Printer } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { getCompanyInfo } from '@/lib/company-info'
import { id as idLocale } from 'date-fns/locale'
import { statusLabel } from '@/lib/status-labels'

export default function GoodsReceiptsPage() {
    return (
        <PermissionGuard permission="procurement.grn.read">
            <GoodsReceiptsContent />
        </PermissionGuard>
    )
}

function GoodsReceiptsContent() {
    const { data: grns, isLoading } = useGoodsReceipts()
    const supabase = createClient()

    const formatDate = (date: string | null) => {
        if (!date) return '-'
        return format(new Date(date), 'dd MMM yyyy', { locale: idLocale })
    }

    const handleDownload = async (grnId: string) => {
        const { data: grn, error } = await supabase
            .from('goods_receipts')
            .select(`
                *,
                vendors(id, vendor_code, name),
                locations(id, code, name),
                purchase_orders(id, po_number),
                goods_receipt_items(
                    *,
                    products!goods_receipt_items_product_id_fkey(id, sku, name)
                )
            `)
            .eq('id', grnId)
            .single()

        if (error || !grn) {
            toast.error('Gagal mengunduh PDF penerimaan barang', {
                description: error?.message || 'Penerimaan barang tidak ditemukan',
            })
            return
        }

        createGoodsReceiptPDF({
            grn_number: grn.grn_number,
            receipt_date: formatDate(grn.receipt_date),
            status: grn.status,
            po_number: grn.purchase_orders?.po_number || null,
            vendor_name: grn.vendors?.name || 'Vendor',
            location_name: grn.locations ? `${grn.locations.name} (${grn.locations.code})` : null,
            items: (grn.goods_receipt_items || []).map((item: any) => ({
                description: item.products?.name || 'Item',
                quantity_received: item.quantity_received,
                unit_cost: item.unit_cost,
                line_total: item.quantity_received * item.unit_cost,
            })),
            total_amount: grn.total_amount || 0,
            notes: grn.notes || undefined,
        }, getCompanyInfo()).save(`GRN_${grn.grn_number}.pdf`)
    }

    const handlePrint = async (grnId: string) => {
        const { data: grn, error } = await supabase
            .from('goods_receipts')
            .select(`
                *,
                vendors(id, vendor_code, name),
                locations(id, code, name),
                purchase_orders(id, po_number),
                goods_receipt_items(
                    *,
                    products!goods_receipt_items_product_id_fkey(id, sku, name)
                )
            `)
            .eq('id', grnId)
            .single()

        if (error || !grn) {
            toast.error('Gagal mencetak penerimaan barang', {
                description: error?.message || 'Penerimaan barang tidak ditemukan',
            })
            return
        }

        const doc = createGoodsReceiptPDF({
            grn_number: grn.grn_number,
            receipt_date: formatDate(grn.receipt_date),
            status: grn.status,
            po_number: grn.purchase_orders?.po_number || null,
            vendor_name: grn.vendors?.name || 'Vendor',
            location_name: grn.locations ? `${grn.locations.name} (${grn.locations.code})` : null,
            items: (grn.goods_receipt_items || []).map((item: any) => ({
                description: item.products?.name || 'Item',
                quantity_received: item.quantity_received,
                unit_cost: item.unit_cost,
                line_total: item.quantity_received * item.unit_cost,
            })),
            total_amount: grn.total_amount || 0,
            notes: grn.notes || undefined,
        }, getCompanyInfo())

        doc.autoPrint()
        const url = doc.output('bloburl')
        window.open(url, '_blank', 'noopener,noreferrer')
    }

    if (isLoading) {
        return <div className="flex items-center justify-center h-64">Memuat...</div>
    }

    type Row = NonNullable<typeof grns>[number]
    const rows = grns || []

    return (
        <AccurateList<Row>
            title="Penerimaan Barang"
            rows={rows}
            newHref="/dashboard/purchases/grn/new"
            newLabel="Penerimaan baru"
            queryKeys={[['goods-receipts']]}
            exportName="Penerimaan_Barang"
            emptyText="Tidak ada penerimaan barang"
            rowHref={g => `/dashboard/purchases/grn/${g.id}`}
            search={g => `${g.grn_number} ${g.purchase_orders?.po_number || ''} ${g.vendors?.name || ''}`}
            defaultSort={{ key: 'receipt_date', order: 'desc' }}
            filters={[
                dateFilter<Row>('Tanggal', g => g.receipt_date),
                entityFilter<Row>('vendor', 'Pemasok', rows, g => (g as any).vendor_id, g => g.vendors?.name),
                fieldFilter<Row>('status', 'Status', ['DRAFT', 'PENDING', 'RECEIVED', 'CANCELLED'], g => g.status),
            ]}
            columns={[
                { key: 'grn_number', label: 'Nomor #', width: 'w-44', render: g => g.grn_number, sort: g => g.grn_number || '' },
                { key: 'receipt_date', label: 'Tanggal', width: 'w-32', render: g => formatDate(g.receipt_date), sort: g => new Date(g.receipt_date || g.created_at).getTime(), csv: g => formatDate(g.receipt_date) },
                { key: 'po_number', label: 'No. PO', width: 'w-40', render: g => g.purchase_orders?.po_number || '-', sort: g => g.purchase_orders?.po_number || '' },
                { key: 'vendor', label: 'Pemasok', render: g => g.vendors?.name || '-', sort: g => (g.vendors?.name || '').toLowerCase() },
                { key: 'location', label: 'Lokasi', width: 'w-40', optional: true, render: g => g.locations?.name || '-', sort: g => g.locations?.name || '' },
                { key: 'status', label: 'Status', width: 'w-36', render: g => <StatusBy status={g.status} />, sort: g => statusLabel(g.status), csv: g => statusLabel(g.status) },
                { key: 'total_amount', label: 'Total', width: 'w-40', align: 'right', render: g => formatCurrency(g.total_amount), sort: g => Number(g.total_amount || 0), csv: g => g.total_amount },
            ]}
            rowActions={g => [
                { label: 'Lihat', icon: <Eye className="h-4 w-4" />, href: `/dashboard/purchases/grn/${g.id}` },
                ...(g.purchase_orders?.id ? [{ label: 'Lihat PO', icon: <Eye className="h-4 w-4" />, href: `/dashboard/purchases/orders/${g.purchase_orders.id}` }] : []),
                { label: 'Faktur pembelian', icon: <Eye className="h-4 w-4" />, href: `/dashboard/accounting/vendor-bills?q=${encodeURIComponent(g.grn_number)}` },
                { label: 'Cetak', icon: <Printer className="h-4 w-4" />, onClick: () => handlePrint(g.id) },
                { label: 'Unduh PDF', icon: <Download className="h-4 w-4" />, onClick: () => handleDownload(g.id) },
            ]}
        />
    )
}
