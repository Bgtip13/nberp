'use client'

import { useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { PermissionGuard } from '@/components/permission-guard'
import { SalesDocForm, type DocItem, type DocSubmit, type DocValues } from '@/components/erp/sales-doc-form'
import { useSalesQuotation, useUpdateSalesQuotation } from '@/lib/queries/sales-quotations'
import { statusLabel } from '@/lib/status-labels'

export default function EditQuotationPage() {
    return (
        <PermissionGuard permission="sales.quotations.update">
            <EditQuotation />
        </PermissionGuard>
    )
}

function EditQuotation() {
    const router = useRouter()
    const params = useParams<{ id: string | string[] }>()
    const raw = params?.id
    const id = Array.isArray(raw) ? raw[0] : raw || ''
    const { data: q, isLoading } = useSalesQuotation(id)
    const update = useUpdateSalesQuotation()

    const initial = useMemo<Partial<DocValues> | undefined>(() => {
        if (!q) return undefined
        const items: DocItem[] = (q.sales_quotation_items || []).map((i: any) => ({
            key: i.id, product_id: i.product_id, name: i.products?.name || 'Item', sku: i.products?.sku || '',
            uom: '', isService: i.products?.item_type === 'SERVICE', description: i.description || '',
            quantity: Number(i.quantity), unit_price: Number(i.unit_price),
            discount_percentage: Number(i.discount_percentage || 0), tax_percentage: Number(i.tax_percentage || 0),
        }))
        return {
            customerId: q.customer_id || '',
            date: format(new Date(q.quotation_date), 'yyyy-MM-dd'),
            secondDate: q.valid_until ? format(new Date(q.valid_until), 'yyyy-MM-dd') : '',
            reference: q.reference_number || '', notes: q.notes || '', terms: q.term_and_conditions || '',
            shipping: Number(q.shipping_charges || 0),
            discountPercent: q.subtotal > 0 ? Number(((q.discount_amount / q.subtotal) * 100).toFixed(2)) : 0,
            items,
        }
    }, [q])

    if (isLoading) return <div className="p-8 text-center text-sm text-muted-foreground">Memuat penawaran...</div>
    if (!q) return <div className="p-8 text-center text-sm text-muted-foreground">Penawaran tidak ditemukan.</div>

    const lockedReason = q.status === 'converted'
        ? 'Penawaran ini sudah dijadikan pesanan penjualan dan tidak dapat diubah.' : undefined

    const onSubmit = async ({ values: v, totals, status }: DocSubmit) => {
        await update.mutateAsync({
            id: q.id,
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
        router.push(`/dashboard/sales/quotations/${q.id}`)
    }

    return (
        <SalesDocForm kind="quotation" mode="edit" backHref={`/dashboard/sales/quotations/${q.id}`}
            docNumber={q.quotation_number} statusLabel={statusLabel(q.status)} initial={initial}
            lockedReason={lockedReason} saving={update.isPending} onSubmit={onSubmit} />
    )
}
