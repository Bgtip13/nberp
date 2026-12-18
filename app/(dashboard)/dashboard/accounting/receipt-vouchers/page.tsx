'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { AccurateList, dateFilter, entityFilter } from '@/components/erp/accurate-list'
import { useReceiptVouchers } from '@/lib/queries/receipt-vouchers'
import { usePermission } from '@/components/providers/auth-provider'
import { VoucherDialog } from '@/components/accounting/voucher-dialog'
import { PermissionGuard } from '@/components/permission-guard'
import { formatDate, formatCurrency, formatNumber } from '@/lib/utils'

export default function ReceiptVouchersPage() {
    return (
        <PermissionGuard permission="accounting.receipt_vouchers.read">
            <ReceiptVouchersContent />
        </PermissionGuard>
    )
}

function ReceiptVouchersContent() {
    const searchParams = useSearchParams()
    const { data: vouchers, isLoading } = useReceiptVouchers()

    const totalReceived = vouchers?.reduce((sum, v) => sum + v.amount, 0) || 0

    const { hasPermission: canCreate } = usePermission('accounting.receipt_vouchers.create')
    const [isNewOpen, setIsNewOpen] = useState(searchParams.get('new') === '1')
    type Row = NonNullable<typeof vouchers>[number]
    const rows = vouchers || []
    const thisMonth = rows.filter(v => {
        const d = new Date(v.receipt_date), now = new Date()
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    }).length

    return (
        <>
        <AccurateList<Row>
            title="Bukti Penerimaan"
            rows={rows}
            loading={isLoading}
            onNew={canCreate ? () => setIsNewOpen(true) : undefined}
            newLabel="Bukti penerimaan baru"
            queryKeys={[['receipt-vouchers']]}
            exportName="Bukti_Penerimaan"
            emptyText="Tidak ada bukti penerimaan"
            search={v => `${v.voucher_number} ${(v as any).customers?.name || ''}`}
            defaultSort={{ key: 'receipt_date', order: 'desc' }}
            toolbarExtra={
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-600">
                    <span>Total diterima: <b className="tabular-nums text-slate-900">{formatCurrency(totalReceived)}</b></span>
                    <span>Bulan ini: <b className="text-slate-900">{thisMonth}</b></span>
                </div>
            }
            filters={[
                dateFilter<Row>('Tanggal', v => v.receipt_date),
                entityFilter<Row>('customer', 'Pelanggan', rows, v => (v as any).customer_id, v => (v as any).customers?.name),
            ]}
            columns={[
                { key: 'voucher_number', label: 'Nomor #', width: 'w-44', render: v => v.voucher_number, sort: v => v.voucher_number || '' },
                { key: 'receipt_date', label: 'Tanggal', width: 'w-32', render: v => formatDate(v.receipt_date), sort: v => new Date(v.receipt_date).getTime(), csv: v => formatDate(v.receipt_date) },
                { key: 'customer', label: 'Pelanggan', render: v => (v as any).customers?.name || '-', sort: v => ((v as any).customers?.name || '').toLowerCase() },
                { key: 'method', label: 'Metode', width: 'w-36', render: v => v.payment_method, sort: v => String(v.payment_method || '') },
                { key: 'bank', label: 'Rekening', width: 'w-48', optional: true, render: v => (v as any).bank_accounts?.account_name || '', sort: v => (v as any).bank_accounts?.account_name || '' },
                { key: 'amount', label: 'Jumlah', width: 'w-40', align: 'right', render: v => formatNumber(v.amount, 0), sort: v => Number(v.amount || 0), csv: v => v.amount },
            ]}
        />
        <VoucherDialog kind="receipt" open={isNewOpen} onOpenChange={setIsNewOpen} initialPartyId={searchParams.get('customer') || undefined} />
        </>
    )
}
