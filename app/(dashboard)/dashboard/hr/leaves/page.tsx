'use client'

import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { AccurateList, StatusBy, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { useLeaveRequests, useProcessLeave } from '@/lib/queries/hr'
import { PermissionGuard } from '@/components/permission-guard'
import { usePermission } from '@/components/providers/auth-provider'
import { formatDate } from '@/lib/utils'
import { LeaveRequestDialog } from '@/components/hr/leaves/leave-request-dialog'
import { statusLabel } from '@/lib/status-labels'

export default function LeavesPage() {
    return (
        <PermissionGuard permission="hr.leaves.request">
            <LeavesContent />
        </PermissionGuard>
    )
}

function LeavesContent() {
    const { data: requests, isLoading } = useLeaveRequests()
    const processLeave = useProcessLeave()
    const { hasPermission: canApprove } = usePermission('hr.leaves.approve')
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    type Row = NonNullable<typeof requests>[number]
    const rows = requests || []

    const handleAction = async (requestId: string, action: 'APPROVE' | 'REJECT') => {
        try {
            await processLeave.mutateAsync({ requestId, action })
            toast.success(action === 'APPROVE' ? 'Pengajuan cuti disetujui' : 'Pengajuan cuti ditolak')
        } catch {
            toast.error('Gagal memproses pengajuan cuti')
        }
    }

    return (
        <>
            <AccurateList<Row>
                title="Manajemen Cuti"
                rows={rows}
                loading={isLoading}
                onNew={() => setIsDialogOpen(true)}
                newLabel="Ajukan cuti"
                queryKeys={[['leave-requests']]}
                exportName="Pengajuan_Cuti"
                emptyText="Tidak ada pengajuan cuti."
                search={r => `${r.request_number} ${r.employee?.full_name || ''} ${r.leave_type?.leave_type_name || ''}`}
                defaultSort={{ key: 'from_date', order: 'desc' }}
                filters={[
                    fieldFilter<Row>('status', 'Status', ['PENDING', 'APPROVED', 'REJECTED'], r => r.status),
                ]}
                columns={[
                    { key: 'request_number', label: 'No. Pengajuan', width: 'w-44', render: r => r.request_number, sort: r => r.request_number || '' },
                    { key: 'employee', label: 'Karyawan', render: r => r.employee?.full_name, sort: r => (r.employee?.full_name || '').toLowerCase() },
                    { key: 'type', label: 'Jenis Cuti', width: 'w-44', render: r => r.leave_type?.leave_type_name, sort: r => r.leave_type?.leave_type_name || '' },
                    { key: 'from_date', label: 'Tanggal', width: 'w-56', render: r => `${formatDate(r.from_date)} - ${formatDate(r.to_date)}`, sort: r => new Date(r.from_date).getTime(), csv: r => `${formatDate(r.from_date)} - ${formatDate(r.to_date)}` },
                    { key: 'days', label: 'Hari', width: 'w-24', align: 'right', render: r => r.total_days, sort: r => Number(r.total_days || 0), csv: r => r.total_days },
                    { key: 'status', label: 'Status', width: 'w-40', render: r => <StatusBy status={r.status} />, sort: r => statusLabel(r.status), csv: r => statusLabel(r.status) },
                ]}
                rowActions={r => {
                    const items: AccAction[] = []
                    if (r.status === 'PENDING' && canApprove) {
                        items.push({ label: 'Setujui', icon: <Check className="h-4 w-4" />, disabled: processLeave.isPending, onClick: () => handleAction(r.id, 'APPROVE') })
                        items.push({ label: 'Tolak', icon: <X className="h-4 w-4" />, danger: true, disabled: processLeave.isPending, onClick: () => handleAction(r.id, 'REJECT') })
                    }
                    return items
                }}
            />
            <LeaveRequestDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} />
        </>
    )
}
