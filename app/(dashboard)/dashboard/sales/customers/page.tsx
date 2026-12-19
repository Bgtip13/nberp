'use client'

import { useState } from 'react'
import { CreditCard, Edit, Eye, FileText, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { AccurateList, StatusText, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { CustomerDialog } from '@/components/customers/customer-dialog'
import { useCustomers, useDeleteCustomer } from '@/lib/queries/customers'
import { PermissionGuard } from '@/components/permission-guard'
import { formatCurrency } from '@/lib/utils'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

export default function CustomersPage() {
    return (
        <PermissionGuard permission="sales.customers.read">
            <CustomersContent />
        </PermissionGuard>
    )
}

function CustomersContent() {
    const { data: customers = [], isLoading } = useCustomers()
    const deleteCustomer = useDeleteCustomer()
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [selected, setSelected] = useState<(typeof customers)[number] | null>(null)
    const [isEditOpen, setIsEditOpen] = useState(false)
    const [isDeleteOpen, setIsDeleteOpen] = useState(false)
    type Row = (typeof customers)[number]

    const handleDelete = async () => {
        if (!selected) return
        try {
            await deleteCustomer.mutateAsync(selected.id)
            toast.success('Pelanggan berhasil dinonaktifkan')
            setIsDeleteOpen(false)
        } catch (error: any) {
            toast.error(error.message || 'Gagal menghapus pelanggan')
        }
    }

    return (
        <>
            <AccurateList<Row>
                title="Pelanggan"
                rows={customers}
                loading={isLoading}
                onNew={() => setIsAddOpen(true)}
                newLabel="Tambah pelanggan"
                queryKeys={[['customers']]}
                exportName="Pelanggan"
                emptyText="Pelanggan tidak ditemukan"
                rowHref={c => `/dashboard/sales/customers/${c.id}`}
                search={c => `${c.name || ''} ${c.customer_code || ''} ${c.phone || ''}`}
                defaultSort={{ key: 'name', order: 'asc' }}
                filters={[
                    fieldFilter<Row>('type', 'Tipe', ['INDIVIDUAL', 'BUSINESS'], c => c.customer_type),
                    {
                        key: 'status', label: 'Status',
                        options: [{ value: 'all', label: 'Semua' }, { value: 'active', label: 'Aktif' }, { value: 'inactive', label: 'Dinonaktifkan' }],
                        test: (c, v) => (v === 'active' ? !!c.is_active : !c.is_active),
                    },
                    {
                        key: 'balance', label: 'Saldo',
                        options: [{ value: 'all', label: 'Semua' }, { value: 'owing', label: 'Memiliki piutang' }],
                        test: c => Number(c.current_balance || 0) > 0,
                    },
                ]}
                columns={[
                    { key: 'code', label: 'Kode', width: 'w-36', render: c => c.customer_code, sort: c => String(c.customer_code || '') },
                    { key: 'name', label: 'Nama Pelanggan', render: c => c.name, sort: c => String(c.name || '').toLowerCase() },
                    { key: 'type', label: 'Tipe', width: 'w-32', optional: true, render: c => (c.customer_type === 'BUSINESS' ? 'Bisnis' : 'Perorangan'), sort: c => String(c.customer_type || '') },
                    { key: 'phone', label: 'Telepon', width: 'w-40', render: c => c.phone, sort: c => String(c.phone || '') },
                    { key: 'balance', label: 'Saldo', width: 'w-40', align: 'right', render: c => <span className={Number(c.current_balance || 0) > 0 ? 'font-semibold text-red-600' : undefined}>{formatCurrency(c.current_balance || 0)}</span>, sort: c => Number(c.current_balance || 0), csv: c => c.current_balance },
                    { key: 'credit_limit', label: 'Batas Kredit', width: 'w-40', align: 'right', optional: true, render: c => formatCurrency(c.credit_limit || 0), sort: c => Number(c.credit_limit || 0), csv: c => c.credit_limit },
                    { key: 'status', label: 'Status', width: 'w-36', render: c => <StatusText tone={c.is_active ? 'good' : 'muted'}>{c.is_active ? 'Aktif' : 'Dinonaktifkan'}</StatusText>, sort: c => (c.is_active ? 1 : 0), csv: c => (c.is_active ? 'Aktif' : 'Dinonaktifkan') },
                ]}
                rowActions={c => [
                    { label: 'Lihat', icon: <Eye className="h-4 w-4" />, href: `/dashboard/sales/customers/${c.id}` },
                    { label: 'Ubah', icon: <Edit className="h-4 w-4" />, onClick: () => { setSelected(c); setIsEditOpen(true) } },
                    { label: 'Faktur penjualan', icon: <FileText className="h-4 w-4" />, href: `/dashboard/sales/invoices?q=${encodeURIComponent(c.name || '')}` },
                    { label: 'Catat penerimaan', icon: <CreditCard className="h-4 w-4" />, href: `/dashboard/accounting/receipt-vouchers?new=1&customer=${c.id}` },
                    { label: 'Nonaktifkan', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => { setSelected(c); setIsDeleteOpen(true) } },
                ] as AccAction[]}
            />

            <CustomerDialog open={isAddOpen} onOpenChange={setIsAddOpen} />

            {selected && (
                <>
                    <CustomerDialog open={isEditOpen} onOpenChange={setIsEditOpen} customer={selected} />
                    <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Apakah Anda yakin?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Ini akan menonaktifkan pelanggan <strong>{selected.name}</strong>. Pelanggan tidak akan muncul di daftar aktif tetapi riwayatnya tetap tersimpan.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Batal</AlertDialogCancel>
                                <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
                                    Nonaktifkan
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </>
            )}
        </>
    )
}
