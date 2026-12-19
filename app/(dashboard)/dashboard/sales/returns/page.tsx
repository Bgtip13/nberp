'use client'

import { AccurateList, StatusBy, dateFilter, entityFilter, fieldFilter } from '@/components/erp/accurate-list'
import { statusLabel } from '@/lib/status-labels'
import { useMemo } from 'react'
import { RotateCcw, Download } from 'lucide-react'
import { toast } from 'sonner'
import { PermissionGuard } from '@/components/permission-guard'
import { useSalesReturns } from '@/lib/queries/sales-returns'
import { useLocation } from '@/components/providers/location-provider'
import { formatDate, formatCurrency } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { createSalesReturnPDF } from '@/lib/utils/export'
import { getCompanyInfo } from '@/lib/company-info'

export default function SalesReturnsPage() {
    return (
        <PermissionGuard permission="sales.returns.read">
            <SalesReturnsContent />
        </PermissionGuard>
    )
}

function SalesReturnsContent() {
    const { currentLocationId } = useLocation()
    const { data: returns, isLoading } = useSalesReturns()
    const supabase = createClient()

    const handleDownload = async (returnId: string) => {
        const { data: salesReturn, error } = await supabase
            .from('sales_returns')
            .select(`
                *,
                customers (
                    id,
                    name,
                    customer_code
                ),
                sales_invoices (invoice_number),
                sales_return_items (
                    *,
                    products (
                        id,
                        name,
                        sku,
                        uom_id
                    )
                )
            `)
            .eq('id', returnId)
            .single()

        if (error || !salesReturn) {
            toast.error('Gagal mengunduh PDF retur')
            return
        }

        const doc = createSalesReturnPDF({
            return_number: salesReturn.return_number,
            return_date: formatDate(salesReturn.return_date),
            status: salesReturn.status,
            reason: salesReturn.reason,
            customer_name: salesReturn.customers?.name || 'Customer',
            customer_code: salesReturn.customers?.customer_code || '',
            invoice_number: salesReturn.sales_invoices?.invoice_number || '',
            refund_amount: salesReturn.refund_amount,
            items: (salesReturn.sales_return_items || []).map((item: any) => ({
                description: item.products?.name || 'Item',
                quantity_returned: item.quantity_returned,
                condition: item.condition,
                action: item.action,
            })),
        }, getCompanyInfo())

        doc.save(`SalesReturn_${salesReturn.return_number}.pdf`)
    }

    const rows = useMemo(() => (returns || []).filter(ret => {
        if (!currentLocationId) return true
        const locationId = (ret as any).warehouse_location_id || (ret as any).location_id
        return !locationId || locationId === currentLocationId
    }), [returns, currentLocationId])
    type Row = (typeof rows)[number]

    return (
        <AccurateList<Row>
            title="Retur Penjualan"
            rows={rows}
            loading={isLoading}
            newHref="/dashboard/sales/returns/new"
            newLabel="Retur baru"
            queryKeys={[['sales-returns']]}
            exportName="Retur_Penjualan"
            emptyText="Retur tidak ditemukan."
            rowHref={r => `/dashboard/sales/returns/${r.id}`}
            search={r => `${r.return_number} ${r.customers?.name || ''} ${r.sales_invoices?.invoice_number || ''}`}
            defaultSort={{ key: 'return_date', order: 'desc' }}
            filters={[
                dateFilter<Row>('Tanggal', r => r.return_date),
                entityFilter<Row>('customer', 'Pelanggan', rows, r => (r as any).customer_id, r => r.customers?.name),
                fieldFilter<Row>('status', 'Status', ['draft', 'approved', 'completed', 'refunded'], r => r.status),
            ]}
            columns={[
                { key: 'number', label: 'Nomor #', width: 'w-44', render: r => r.return_number, sort: r => r.return_number || '' },
                { key: 'return_date', label: 'Tanggal', width: 'w-32', render: r => formatDate(r.return_date), sort: r => new Date(r.return_date).getTime(), csv: r => formatDate(r.return_date) },
                { key: 'customer', label: 'Pelanggan', render: r => r.customers?.name || '-', sort: r => (r.customers?.name || '').toLowerCase() },
                { key: 'invoice', label: 'No. Faktur', width: 'w-44', render: r => r.sales_invoices?.invoice_number || '-', sort: r => r.sales_invoices?.invoice_number || '' },
                { key: 'status', label: 'Status', width: 'w-44', render: r => <StatusBy status={r.status} />, sort: r => statusLabel(r.status), csv: r => statusLabel(r.status) },
                { key: 'refund', label: 'Pengembalian', width: 'w-40', align: 'right', render: r => formatCurrency(r.refund_amount), sort: r => Number(r.refund_amount || 0), csv: r => r.refund_amount },
            ]}
            rowActions={r => [
                { label: 'Lihat', icon: <RotateCcw className="h-4 w-4" />, href: `/dashboard/sales/returns/${r.id}` },
                { label: 'Unduh PDF', icon: <Download className="h-4 w-4" />, onClick: () => handleDownload(r.id) },
            ]}
        />
    )
}
