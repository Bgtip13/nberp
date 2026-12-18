'use client'

import { useState } from 'react'
import { AccurateList, StatusBy, fieldFilter } from '@/components/erp/accurate-list'
import { useAdvances } from '@/lib/queries/hr'
import { PermissionGuard } from '@/components/permission-guard'
import { formatCurrency, formatNumber } from '@/lib/utils'
import { AdvanceDialog } from '@/components/hr/advances/advance-dialog'
import { statusLabel } from '@/lib/status-labels'

export default function AdvancesPage() {
    return (
        <PermissionGuard permission="hr.advances.create">
            <AdvancesContent />
        </PermissionGuard>
    )
}

function AdvancesContent() {
    const { data: advances, isLoading } = useAdvances()
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    type Row = NonNullable<typeof advances>[number]
    const rows = advances || []
    const activeCount = rows.filter(a => a.status === 'ACTIVE').length
    const totalBalance = rows.reduce((sum, a) => sum + (a.status === 'ACTIVE' ? Number(a.balance) : 0), 0)

    return (
        <>
            <AccurateList<Row>
                title="Kasbon & Pinjaman"
                rows={rows}
                loading={isLoading}
                onNew={() => setIsDialogOpen(true)}
                newLabel="Beri kasbon/pinjaman"
                queryKeys={[['advances']]}
                exportName="Kasbon_Pinjaman"
                emptyText="Tidak ada kasbon atau pinjaman."
                search={a => `${a.advance_number} ${a.employee?.full_name || ''} ${a.employee?.employee_code || ''}`}
                defaultSort={{ key: 'advance_number', order: 'desc' }}
                toolbarExtra={
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-600">
                        <span>Kasbon aktif: <b className="text-slate-900">{activeCount}</b></span>
                        <span>Total sisa: <b className="tabular-nums text-red-600">{formatCurrency(totalBalance)}</b></span>
                    </div>
                }
                filters={[
                    fieldFilter<Row>('status', 'Status', ['ACTIVE', 'COMPLETED'], a => a.status),
                    fieldFilter<Row>('type', 'Tipe', Array.from(new Set(rows.map(a => String(a.advance_type)))), a => String(a.advance_type)),
                ]}
                columns={[
                    { key: 'advance_number', label: 'No. Kasbon', width: 'w-44', render: a => a.advance_number, sort: a => a.advance_number || '' },
                    { key: 'employee', label: 'Karyawan', render: a => a.employee?.full_name, sort: a => (a.employee?.full_name || '').toLowerCase() },
                    { key: 'type', label: 'Tipe', width: 'w-36', render: a => String(a.advance_type), sort: a => String(a.advance_type) },
                    { key: 'amount', label: 'Jumlah', width: 'w-40', align: 'right', render: a => formatNumber(Number(a.amount), 0), sort: a => Number(a.amount), csv: a => a.amount },
                    { key: 'recovered', label: 'Sudah Dilunasi', width: 'w-40', align: 'right', optional: true, render: a => formatNumber(Number(a.amount_recovered), 0), sort: a => Number(a.amount_recovered), csv: a => a.amount_recovered },
                    { key: 'balance', label: 'Saldo', width: 'w-40', align: 'right', render: a => <span className={Number(a.balance) > 0 ? 'font-semibold text-red-600' : undefined}>{formatNumber(Number(a.balance), 0)}</span>, sort: a => Number(a.balance), csv: a => a.balance },
                    { key: 'installments', label: 'Cicilan', width: 'w-48', optional: true, render: a => `${a.installments} bulan (${formatNumber(Number(a.installment_amount), 0)}/bln)`, sort: a => Number(a.installments || 0), csv: a => a.installments },
                    { key: 'status', label: 'Status', width: 'w-36', render: a => <StatusBy status={a.status} />, sort: a => statusLabel(a.status), csv: a => statusLabel(a.status) },
                ]}
            />
            <AdvanceDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} />
        </>
    )
}
