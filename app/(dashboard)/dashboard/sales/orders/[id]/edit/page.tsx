'use client'

import { useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { PermissionGuard } from '@/components/permission-guard'
import { SalesDocForm, type DocItem, type DocSubmit, type DocValues } from '@/components/erp/sales-doc-form'
import { useSalesOrder, useUpdateSalesOrder } from '@/lib/queries/sales-orders'
import { useDeliveryNotes } from '@/lib/queries/delivery-notes'
import { useSalesInvoices } from '@/lib/queries/sales-invoices'
import { statusLabel } from '@/lib/status-labels'

export default function EditSalesOrderPage() {
    return (
        <PermissionGuard permission="sales.orders.update">
            <EditOrder />
        </PermissionGuard>
    )
}

function EditOrder() {
    const router = useRouter()
    const params = useParams<{ id: string | string[] }>()
    const raw = params?.id
    const id = Array.isArray(raw) ? raw[0] : raw || ''
    const { data: order, isLoading } = useSalesOrder(id)
    const { data: notes } = useDeliveryNotes()
    const { data: invoices } = useSalesInvoices()
    const update = useUpdateSalesOrder()

    const initial = useMemo<Partial<DocValues> | undefined>(() => {
        if (!order) return undefined
        const items: DocItem[] = (order.sales_order_items || []).map((i: any) => ({
            key: i.id, product_id: i.product_id, name: i.products?.name || 'Item', sku: i.products?.sku || '',
            uom: '', isService: false, description: i.description || '', quantity: Number(i.quantity), unit_price: Number(i.unit_price),
            discount_percentage: Number(i.discount_percentage || 0), tax_percentage: Number(i.tax_percentage || 0),
        }))
        return {
            customerId: order.customer_id || '',
            date: format(new Date(order.order_date), 'yyyy-MM-dd'),
            secondDate: order.expected_delivery_date ? format(new Date(order.expected_delivery_date), 'yyyy-MM-dd') : '',
            warehouseId: order.warehouse_id || '', notes: order.notes || '', terms: order.term_and_conditions || '',
            shipping: Number(order.shipping_charges || 0),
            discountPercent: order.subtotal > 0 ? Number(((order.discount_amount / order.subtotal) * 100).toFixed(2)) : 0,
            items,
        }
    }, [order])

    if (isLoading) return <div className="p-8 text-center text-sm text-muted-foreground">Memuat pesanan...</div>
    if (!order) return <div className="p-8 text-center text-sm text-muted-foreground">Pesanan tidak ditemukan.</div>

    const hasDelivery = (notes || []).some(n => n.sales_order_id === order.id && n.status !== 'cancelled')
    const hasInvoice = (invoices || []).some(i => (i as any).sales_order_id === order.id)
    const lockedReason = ['processing', 'shipped', 'completed', 'cancelled'].includes(order.status) || hasDelivery || hasInvoice
        ? 'Pesanan ini sudah diproses (memiliki DO atau faktur) atau ditutup sehingga tidak dapat diubah.' : undefined

    const onSubmit = async ({ values: v, totals, status }: DocSubmit) => {
        await update.mutateAsync({
            id: order.id,
            customer_id: v.customerId,
            quotation_id: order.quotation_id || undefined,
            warehouse_id: v.warehouseId || undefined,
            order_date: v.date,
            expected_delivery_date: v.secondDate || undefined,
            status: status === 'confirmed' ? 'confirmed' : 'draft',
            payment_status: order.payment_status || 'unpaid',
            subtotal: totals.subtotal,
            discount_amount: totals.discountAmount,
            tax_amount: totals.taxAmount,
            shipping_charges: v.shipping,
            total_amount: totals.total,
            amount_paid: order.amount_paid || 0,
            notes: v.notes,
            term_and_conditions: v.terms,
            items: v.items.map(i => ({
                product_id: i.product_id, description: i.description, quantity: i.quantity, unit_price: i.unit_price,
                discount_percentage: i.discount_percentage, tax_percentage: i.tax_percentage,
            })),
        })
        router.push(`/dashboard/sales/orders/${order.id}`)
    }

    return (
        <SalesDocForm kind="order" mode="edit" backHref={`/dashboard/sales/orders/${order.id}`}
            docNumber={order.order_number} statusLabel={statusLabel(order.status)} initial={initial}
            lockedReason={lockedReason} saving={update.isPending} onSubmit={onSubmit} />
    )
}
