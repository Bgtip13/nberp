'use client'

import { AccurateList, StatusBy, dateFilter, entityFilter, fieldFilter } from '@/components/erp/accurate-list'
import { FileText, Trash2, Pencil } from 'lucide-react'
import { useSalesQuotations, useDeleteSalesQuotation } from '@/lib/queries/sales-quotations'
import { useLocation } from '@/components/providers/location-provider'
import { useConvertQuotationToOrder } from '@/lib/queries/sales-orders'
import { PermissionGuard } from '@/components/permission-guard'
import { formatDate, formatCurrency } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { statusLabel } from '@/lib/status-labels'

export default function SalesQuotationsPage() {
    return (
        <PermissionGuard permission="sales.quotations.read">
            <SalesQuotationsContent />
        </PermissionGuard>
    )
}

function SalesQuotationsContent() {
    const { data: quotations, isLoading } = useSalesQuotations()
    const deleteQuotation = useDeleteSalesQuotation()
    const convertToOrder = useConvertQuotationToOrder()
    const supabase = createClient()

    const { currentLocationId } = useLocation()
    const handleConvert = (quotationId: string) => {
        convertToOrder.mutate({ id: quotationId, warehouseId: currentLocationId })
    }

    type Row = NonNullable<typeof quotations>[number]
    const rows = quotations || []

    return (
        <AccurateList<Row>
            title="Penawaran Penjualan"
            rows={rows}
            loading={isLoading}
            newHref="/dashboard/sales/quotations/new"
            newLabel="Penawaran baru"
            queryKeys={[['sales-quotations']]}
            exportName="Penawaran_Penjualan"
            emptyText="Belum ada penawaran. Buat satu untuk memulai."
            rowHref={q => `/dashboard/sales/quotations/${q.id}`}
            search={q => `${q.quotation_number} ${q.customers?.name || ''} ${q.reference_number || ''}`}
            defaultSort={{ key: 'quotation_date', order: 'desc' }}
            filters={[
                dateFilter<Row>('Tanggal', q => q.quotation_date),
                entityFilter<Row>('customer', 'Pelanggan', rows, q => (q as any).customer_id, q => q.customers?.name),
                fieldFilter<Row>('status', 'Status', ['draft', 'pending', 'approved', 'rejected', 'converted', 'expired'], q => q.status),
            ]}
            columns={[
                { key: 'number', label: 'Nomor #', width: 'w-44', render: q => q.quotation_number, sort: q => q.quotation_number || '' },
                { key: 'quotation_date', label: 'Tanggal', width: 'w-32', render: q => formatDate(q.quotation_date), sort: q => new Date(q.quotation_date).getTime(), csv: q => formatDate(q.quotation_date) },
                { key: 'customer', label: 'Pelanggan', render: q => q.customers?.name || '-', sort: q => (q.customers?.name || '').toLowerCase() },
                { key: 'ref', label: 'Referensi', width: 'w-36', optional: true, render: q => q.reference_number || '', sort: q => q.reference_number || '' },
                { key: 'valid_until', label: 'Berlaku Sampai', width: 'w-36', optional: true, render: q => formatDate(q.valid_until), sort: q => new Date(q.valid_until).getTime(), csv: q => formatDate(q.valid_until) },
                { key: 'status', label: 'Status', width: 'w-36', render: q => <StatusBy status={q.status} />, sort: q => statusLabel(q.status), csv: q => statusLabel(q.status) },
                { key: 'total_amount', label: 'Total', width: 'w-40', align: 'right', render: q => formatCurrency(q.total_amount), sort: q => Number(q.total_amount || 0), csv: q => q.total_amount },
            ]}
            rowActions={q => [
                { label: 'Lihat', icon: <FileText className="h-4 w-4" />, href: `/dashboard/sales/quotations/${q.id}` },
                { label: 'Ubah', icon: <Pencil className="h-4 w-4" />, href: `/dashboard/sales/quotations/${q.id}/edit` },
                { label: 'Konversi ke pesanan', icon: <FileText className="h-4 w-4" />, disabled: q.status === 'converted' || convertToOrder.isPending, onClick: () => handleConvert(q.id) },
                {
                    label: 'Hapus', icon: <Trash2 className="h-4 w-4" />, danger: true,
                    disabled: q.status !== 'draft' || deleteQuotation.isPending,
                    title: q.status === 'draft' ? 'Hapus draf penawaran' : 'Hanya draf yang dapat dihapus',
                    onClick: () => { if (confirm('Yakin ingin menghapus draf ini?')) deleteQuotation.mutate(q.id) },
                },
            ]}
        />
    )
}
