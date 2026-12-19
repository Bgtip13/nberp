'use client'

import { useMemo } from 'react'
import { FileText, Download, Truck, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { useSalesOrders } from '@/lib/queries/sales-orders'
import { formatDate, formatCurrency } from '@/lib/utils'
import { useLocation } from '@/components/providers/location-provider'
import { PermissionGuard } from '@/components/permission-guard'
import { createClient } from '@/lib/supabase/client'
import { createSalesOrderPDF } from '@/lib/utils/export'
import { useDeliveryNotes } from '@/lib/queries/delivery-notes'
import { useSalesInvoices } from '@/lib/queries/sales-invoices'
import { getCompanyInfo } from '@/lib/company-info'
import { statusLabel } from '@/lib/status-labels'
import { AccurateList, StatusBy, StatusText, dateFilter, entityFilter, fieldFilter } from '@/components/erp/accurate-list'

export default function SalesOrdersPage() {
    return (
        <PermissionGuard permission="sales.orders.read">
            <SalesOrdersContent />
        </PermissionGuard>
    )
}

function SalesOrdersContent() {
    const { currentLocationId } = useLocation()
    const { data: orders, isLoading } = useSalesOrders()
    const { data: deliveryNotes } = useDeliveryNotes()
    const { data: invoices } = useSalesInvoices()
    const supabase = createClient()
    const deliveredOrderIds = new Set((deliveryNotes || []).map(note => note.sales_order_id).filter(Boolean))
    const invoicedOrderIds = new Set((invoices || []).map(invoice => (invoice as any).sales_order_id).filter(Boolean))

    const handleDownload = async (orderId: string) => {
        const { data: order, error } = await supabase
            .from('sales_orders')
            .select(`
                *,
                customers (
                    id,
                    name,
                    customer_code
                ),
                sales_order_items (
                    *,
                    products (
                        id,
                        name,
                        sku,
                        uom_id
                    )
                )
            `)
            .eq('id', orderId)
            .single()

        if (error || !order) {
            toast.error('Gagal mengunduh PDF pesanan')
            return
        }

        const doc = createSalesOrderPDF({
            order_number: order.order_number,
            order_date: formatDate(order.order_date),
            expected_delivery_date: order.expected_delivery_date ? formatDate(order.expected_delivery_date) : null,
            status: order.status,
            payment_status: order.payment_status,
            customer_name: order.customers?.name || 'Customer',
            customer_code: order.customers?.customer_code || '',
            items: (order.sales_order_items || []).map((item: any) => ({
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

    const rows = useMemo(() => (orders || []).filter(order => {
        if (!currentLocationId) return true
        const warehouseId = (order as any).warehouse_location_id
        return !warehouseId || warehouseId === currentLocationId
    }), [orders, currentLocationId])
    type Row = (typeof rows)[number]

    const payLabel: Record<string, string> = { paid: 'Lunas', partial: 'Sebagian', overdue: 'Lewat Jatuh Tempo', unpaid: 'Belum Dibayar' }
    const payTone = (s: string) => (s === 'paid' ? 'good' : s === 'partial' ? 'warn' : s === 'overdue' ? 'bad' : 'muted') as 'good' | 'warn' | 'bad' | 'muted'

    return (
        <AccurateList<Row>
            title="Pesanan Penjualan"
            rows={rows}
            loading={isLoading}
            newHref="/dashboard/sales/orders/new"
            newLabel="Pesanan baru"
            queryKeys={[['sales-orders']]}
            exportName="Pesanan_Penjualan"
            emptyText="Pesanan tidak ditemukan."
            rowHref={o => `/dashboard/sales/orders/${o.id}`}
            search={o => `${o.order_number} ${o.customers?.name || ''} ${o.customers?.customer_code || ''}`}
            defaultSort={{ key: 'order_date', order: 'desc' }}
            filters={[
                dateFilter<Row>('Tanggal', o => o.order_date),
                entityFilter<Row>('customer', 'Pelanggan', rows, o => o.customer_id, o => o.customers?.name),
                fieldFilter<Row>('status', 'Status', ['draft', 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'completed', 'cancelled'], o => o.status),
                fieldFilter<Row>('pay', 'Pembayaran', ['unpaid', 'partial', 'paid', 'overdue'], o => o.payment_status),
            ]}
            columns={[
                { key: 'order_number', label: 'Nomor #', width: 'w-44', render: o => o.order_number, sort: o => o.order_number || '' },
                { key: 'order_date', label: 'Tanggal', width: 'w-32', render: o => formatDate(o.order_date), sort: o => new Date(o.order_date).getTime(), csv: o => formatDate(o.order_date) },
                { key: 'customer', label: 'Pelanggan', render: o => o.customers?.name || '-', sort: o => (o.customers?.name || '').toLowerCase() },
                { key: 'status', label: 'Status', width: 'w-40', render: o => <StatusBy status={o.status} />, sort: o => statusLabel(o.status), csv: o => statusLabel(o.status) },
                { key: 'pay', label: 'Pembayaran', width: 'w-40', optional: true, render: o => <StatusText tone={payTone(o.payment_status)}>{payLabel[o.payment_status] || statusLabel(o.payment_status)}</StatusText>, sort: o => o.payment_status || '', csv: o => payLabel[o.payment_status] || '' },
                { key: 'total_amount', label: 'Total', width: 'w-40', align: 'right', render: o => formatCurrency(o.total_amount), sort: o => Number(o.total_amount || 0), csv: o => o.total_amount },
            ]}
            rowActions={o => {
                const locked = deliveredOrderIds.has(o.id) || invoicedOrderIds.has(o.id)
                const canShip = ['confirmed', 'processing', 'shipped'].includes(o.status)
                return [
                    { label: 'Lihat', icon: <FileText className="h-4 w-4" />, href: `/dashboard/sales/orders/${o.id}` },
                    { label: 'Ubah', icon: <Pencil className="h-4 w-4" />, href: `/dashboard/sales/orders/${o.id}/edit`, disabled: locked, title: locked ? 'Tidak dapat diubah setelah pengiriman atau faktur dibuat' : undefined },
                    { label: 'Buat DO', icon: <Truck className="h-4 w-4" />, href: `/dashboard/sales/deliveries/new?order_id=${o.id}`, disabled: !canShip, title: canShip ? undefined : 'Pesanan harus berstatus dikonfirmasi untuk dikirim' },
                    { label: 'Buat Faktur', icon: <FileText className="h-4 w-4" />, href: '/dashboard/sales/invoices/new', title: 'Faktur dibuat dari DO yang sudah selesai (POD + instalasi)' },
                    { label: 'Lihat faktur & DO', icon: <Truck className="h-4 w-4" />, href: `/dashboard/sales/invoices?q=${encodeURIComponent(o.order_number)}` },
                    { label: 'Unduh PDF', icon: <Download className="h-4 w-4" />, onClick: () => handleDownload(o.id) },
                ]
            }}
        />
    )
}
