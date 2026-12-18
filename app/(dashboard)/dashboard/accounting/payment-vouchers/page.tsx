'use client'

import { useState } from 'react'
import { AccurateList, dateFilter, entityFilter } from '@/components/erp/accurate-list'
import { useSearchParams } from 'next/navigation'
import { usePaymentVouchers } from '@/lib/queries/payment-vouchers'
import { usePermission } from '@/components/providers/auth-provider'
import { VoucherDialog } from '@/components/accounting/voucher-dialog'
import { PermissionGuard } from '@/components/permission-guard'
import { formatDate, formatCurrency, formatNumber } from '@/lib/utils'

export default function PaymentVouchersPage() {
    return (
        <PermissionGuard permission="accounting.payment_vouchers.read">
            <PaymentVouchersContent />
        </PermissionGuard>
    )
}

function PaymentVouchersContent() {
    const searchParams = useSearchParams()
    const vendorBillId = searchParams.get('vendor_bill_id') || undefined
    const { data: vouchers, isLoading } = usePaymentVouchers(vendorBillId)

    const totalPaid = vouchers?.reduce((sum, v) => sum + v.amount, 0) || 0

    const { hasPermission: canCreate } = usePermission('accounting.payment_vouchers.create')
    const [isNewOpen, setIsNewOpen] = useState(searchParams.get('new') === '1')
    type Row = NonNullable<typeof vouchers>[number]
    const rows = vouchers || []
    const thisMonth = rows.filter(v => {
        const d = new Date(v.payment_date), now = new Date()
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    }).length

    return (
        <>
        <AccurateList<Row>
            title="Bukti Pembayaran"
            rows={rows}
            loading={isLoading}
            onNew={canCreate ? () => setIsNewOpen(true) : undefined}
            newLabel="Bukti pembayaran baru"
            queryKeys={[['payment-vouchers']]}
            exportName="Bukti_Pembayaran"
            emptyText="Tidak ada bukti pembayaran"
            search={v => `${v.voucher_number} ${(v as any).vendors?.name || ''} ${(v as any).reference_number || ''}`}
            defaultSort={{ key: 'payment_date', order: 'desc' }}
            toolbarExtra={
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-600">
                    <span>Total dibayar: <b className="tabular-nums text-slate-900">{formatCurrency(totalPaid)}</b></span>
                    <span>Bulan ini: <b className="text-slate-900">{thisMonth}</b></span>
                </div>
            }
            filters={[
                dateFilter<Row>('Tanggal', v => v.payment_date),
                entityFilter<Row>('vendor', 'Pemasok', rows, v => (v as any).vendor_id, v => (v as any).vendors?.name),
            ]}
            columns={[
                { key: 'voucher_number', label: 'Nomor #', width: 'w-44', render: v => v.voucher_number, sort: v => v.voucher_number || '' },
                { key: 'payment_date', label: 'Tanggal', width: 'w-32', render: v => formatDate(v.payment_date), sort: v => new Date(v.payment_date).getTime(), csv: v => formatDate(v.payment_date) },
                { key: 'vendor', label: 'Pemasok', render: v => (v as any).vendors?.name || '-', sort: v => ((v as any).vendors?.name || '').toLowerCase() },
                { key: 'method', label: 'Metode', width: 'w-36', render: v => v.payment_method, sort: v => String(v.payment_method || '') },
                { key: 'bank', label: 'Rekening', width: 'w-48', optional: true, render: v => (v as any).bank_accounts?.account_name || '', sort: v => (v as any).bank_accounts?.account_name || '' },
                { key: 'ref', label: 'Referensi', width: 'w-40', optional: true, render: v => (v as any).reference_number || '', sort: v => (v as any).reference_number || '' },
                { key: 'amount', label: 'Jumlah', width: 'w-40', align: 'right', render: v => formatNumber(v.amount, 0), sort: v => Number(v.amount || 0), csv: v => v.amount },
            ]}
        />
        <VoucherDialog kind="payment" open={isNewOpen} onOpenChange={setIsNewOpen} initialPartyId={searchParams.get('vendor') || undefined} />
        </>
    )
}
