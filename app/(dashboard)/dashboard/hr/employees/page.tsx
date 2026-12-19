'use client'

import { useState } from 'react'
import { Pencil, Trash2, Wallet, CalendarDays } from 'lucide-react'
import { toast } from 'sonner'
import { AccurateList, StatusBy, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { PermissionGuard } from '@/components/permission-guard'
import { usePermission } from '@/components/providers/auth-provider'
import { EmployeeDialog } from '@/components/hr/employees/employee-dialog'
import { useEmployees, useUpdateEmployee } from '@/lib/queries/hr'
import { statusLabel } from '@/lib/status-labels'
import { formatCurrency } from '@/lib/utils'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

export default function EmployeesPage() {
    return (
        <PermissionGuard permission="hr.employees.read">
            <EmployeesContent />
        </PermissionGuard>
    )
}

function EmployeesContent() {
    const { data: employees, isLoading } = useEmployees()
    const updateEmployee = useUpdateEmployee()
    const { hasPermission: canCreate } = usePermission('hr.employees.create')
    const { hasPermission: canUpdate } = usePermission('hr:employees:update')
    const { hasPermission: canDelete } = usePermission('hr:employees:delete')
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [editing, setEditing] = useState<any>(null)
    const [deactivating, setDeactivating] = useState<any>(null)
    type Row = NonNullable<typeof employees>[number]
    const rows = employees || []

    const departments = Array.from(new Set(rows.map(e => e.department?.name).filter(Boolean))) as string[]

    const handleDeactivate = async () => {
        if (!deactivating) return
        try {
            await updateEmployee.mutateAsync({
                id: deactivating.id,
                employment_status: 'INACTIVE',
                leaving_date: new Date().toISOString().split('T')[0],
            })
            toast.success('Karyawan dinonaktifkan')
        } catch {
            toast.error('Gagal menonaktifkan karyawan')
        } finally {
            setDeactivating(null)
        }
    }

    return (
        <>
            <AccurateList<Row>
                title="Data Karyawan"
                rows={rows}
                loading={isLoading}
                onNew={canCreate ? () => setIsAddOpen(true) : undefined}
                newLabel="Tambah karyawan"
                queryKeys={[['employees']]}
                exportName="Karyawan"
                emptyText="Karyawan tidak ditemukan."
                search={e => `${e.full_name} ${e.employee_code} ${e.designation || ''} ${e.department?.name || ''}`}
                defaultSort={{ key: 'name', order: 'asc' }}
                filters={[
                    {
                        key: 'dept', label: 'Departemen',
                        options: [{ value: 'all', label: 'Semua' }, ...departments.sort().map(d => ({ value: d, label: d }))],
                        test: (e, v) => e.department?.name === v,
                    },
                    fieldFilter<Row>('status', 'Status', ['ACTIVE', 'ON_LEAVE', 'PROBATION', 'INACTIVE', 'TERMINATED'], e => e.employment_status),
                ]}
                columns={[
                    { key: 'code', label: 'Kode', width: 'w-36', render: e => e.employee_code, sort: e => e.employee_code || '' },
                    { key: 'name', label: 'Nama Karyawan', render: e => e.full_name, sort: e => (e.full_name || '').toLowerCase() },
                    { key: 'dept', label: 'Departemen', width: 'w-44', render: e => e.department?.name || '-', sort: e => e.department?.name || '' },
                    { key: 'designation', label: 'Jabatan', width: 'w-48', render: e => e.designation, sort: e => e.designation || '' },
                    { key: 'salary', label: 'Gaji Pokok', width: 'w-40', align: 'right', optional: true, render: e => formatCurrency(Number(e.basic_salary || 0)), sort: e => Number(e.basic_salary || 0), csv: e => e.basic_salary },
                    { key: 'commission', label: 'Komisi (%)', width: 'w-32', align: 'right', optional: true, render: e => (e.commission_rate ? `${e.commission_rate}%` : '-'), sort: e => Number(e.commission_rate || 0), csv: e => e.commission_rate },
                    { key: 'status', label: 'Status', width: 'w-40', render: e => <StatusBy status={e.employment_status} />, sort: e => statusLabel(e.employment_status), csv: e => statusLabel(e.employment_status) },
                ]}
                rowActions={e => {
                    const items: AccAction[] = []
                    if (canUpdate) items.push({ label: 'Ubah', icon: <Pencil className="h-4 w-4" />, onClick: () => setEditing(e) })
                    items.push({ label: 'Kasbon karyawan', icon: <Wallet className="h-4 w-4" />, href: `/dashboard/hr/advances?q=${encodeURIComponent(e.full_name)}` })
                    items.push({ label: 'Cuti karyawan', icon: <CalendarDays className="h-4 w-4" />, href: `/dashboard/hr/leaves?q=${encodeURIComponent(e.full_name)}` })
                    if (canDelete) items.push({ label: 'Nonaktifkan', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => setDeactivating(e) })
                    return items
                }}
            />

            <EmployeeDialog open={isAddOpen} onOpenChange={setIsAddOpen} />
            <EmployeeDialog open={!!editing} onOpenChange={(open: boolean) => !open && setEditing(null)} employee={editing} />

            <AlertDialog open={!!deactivating} onOpenChange={open => !open && setDeactivating(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Nonaktifkan Karyawan?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin ingin menonaktifkan <strong>{deactivating?.full_name}</strong>? Ini akan menandai karyawan sebagai nonaktif dan tanggal keluar diisi hari ini.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={handleDeactivate} disabled={updateEmployee.isPending}>
                            {updateEmployee.isPending ? 'Menonaktifkan...' : 'Nonaktifkan'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
