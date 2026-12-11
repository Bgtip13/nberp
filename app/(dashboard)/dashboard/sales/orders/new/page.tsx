'use client'

import { useRouter } from 'next/navigation'
import { PermissionGuard } from '@/components/permission-guard'
import { SalesDocForm, type DocSubmit } from '@/components/erp/sales-doc-form'
import { useCreateSalesOrder } from '@/lib/queries/sales-orders'

export default function NewSalesOrderPage() {
    return (
        <PermissionGuard permission="sales.orders.create">
            <NewOrder />
        </PermissionGuard>
    )
}

function NewOrder() {
    const router = useRouter()
    const create = useCreateSalesOrder()

    const onSubmit = async ({ values: v, totals, status, andNew }: DocSubmit) => {
        await create.mutateAsync({
            customer_id: v.customerId,
            quotation_id: v.quotationId || undefined,
            warehouse_id: v.warehouseId || undefined,
            order_date: v.date,
            expected_delivery_date: v.secondDate || undefined,
            status: status === 'confirmed' ? 'confirmed' : 'draft',
            payment_status: 'unpaid',
            subtotal: totals.subtotal,
            discount_amount: totals.discountAmount,
            tax_amount: totals.taxAmount,
            shipping_charges: v.shipping,
            total_amount: totals.total,
            amount_paid: 0,
            notes: v.notes,
            term_and_conditions: v.terms,
            items: v.items.map(i => ({
                product_id: i.product_id, description: i.description, quantity: i.quantity, unit_price: i.unit_price,
                discount_percentage: i.discount_percentage, tax_percentage: i.tax_percentage,
            })),
        })
        if (!andNew) router.push('/dashboard/sales/orders')
    }

    return <SalesDocForm kind="order" mode="create" backHref="/dashboard/sales/orders" saving={create.isPending} onSubmit={onSubmit} />
}
