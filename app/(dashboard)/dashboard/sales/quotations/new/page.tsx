'use client'

import { useRouter } from 'next/navigation'
import { PermissionGuard } from '@/components/permission-guard'
import { SalesDocForm, type DocSubmit } from '@/components/erp/sales-doc-form'
import { useCreateSalesQuotation } from '@/lib/queries/sales-quotations'

export default function NewQuotationPage() {
    return (
        <PermissionGuard permission="sales.quotations.create">
            <NewQuotation />
        </PermissionGuard>
    )
}

function NewQuotation() {
    const router = useRouter()
    const create = useCreateSalesQuotation()

    const onSubmit = async ({ values: v, totals, status, andNew }: DocSubmit) => {
        await create.mutateAsync({
            customer_id: v.customerId,
            quotation_date: v.date,
            valid_until: v.secondDate || v.date,
            reference_number: v.reference,
            status: status === 'pending' ? 'pending' : 'draft',
            subtotal: totals.subtotal,
            discount_amount: totals.discountAmount,
            tax_amount: totals.taxAmount,
            shipping_charges: v.shipping,
            total_amount: totals.total,
            notes: v.notes,
            term_and_conditions: v.terms,
            items: v.items.map(i => ({
                product_id: i.product_id, description: i.description, quantity: i.quantity,
                unit_price: i.unit_price, discount_percentage: i.discount_percentage, tax_percentage: i.tax_percentage,
            })),
        })
        if (!andNew) router.push('/dashboard/sales/quotations')
    }

    return <SalesDocForm kind="quotation" mode="create" backHref="/dashboard/sales/quotations" saving={create.isPending} onSubmit={onSubmit} />
}
