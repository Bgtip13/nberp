'use client'

import { useState } from 'react'
import { CreditCard, Eye, FileText, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { AccurateList, StatusText, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { useVendors } from '@/lib/queries/vendors'
import { PermissionGuard } from '@/components/permission-guard'
import { createClient } from '@/lib/supabase/client'
import { emitSoftRefresh } from '@/lib/soft-refresh'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

export default function VendorsPage() {
    return (
        <PermissionGuard permission="procurement.vendors.read">
            <VendorsContent />
        </PermissionGuard>
    )
}

function VendorsContent() {
    const { data: vendors, isLoading } = useVendors()
    const supabase = createClient()
    const [deletingVendor, setDeletingVendor] = useState<any>(null)
    const rows: any[] = vendors || []

    const handleDelete = async () => {
        if (!deletingVendor) return
        const { error } = await supabase.from('vendors').delete().eq('id', deletingVendor.id)
        if (error) {
            toast.error('Gagal menghapus pemasok')
        } else {
            toast.success('Pemasok berhasil dihapus')
            emitSoftRefresh()
        }
        setDeletingVendor(null)
    }

    return (
        <>
            <AccurateList<any>
                title="Pemasok"
                rows={rows}
                loading={isLoading}
                newHref="/dashboard/vendors/new"
                newLabel="Pemasok baru"
                queryKeys={[['vendors']]}
                exportName="Pemasok"
                emptyText="Pemasok tidak ditemukan. Tambahkan pemasok pertama Anda!"
                rowHref={v => `/dashboard/vendors/${v.id}`}
                search={v => `${v.name || ''} ${v.code || ''} ${v.contact_person || ''} ${v.email || ''} ${v.phone || ''}`}
                defaultSort={{ key: 'name', order: 'asc' }}
                filters={[
                    {
                        key: 'status', label: 'Status',
                        options: [{ value: 'all', label: 'Semua' }, { value: 'active', label: 'Aktif' }, { value: 'inactive', label: 'Nonaktif' }],
                        test: (v, val) => (val === 'active' ? !!v.is_active : !v.is_active),
                    },
                ]}
                columns={[
                    { key: 'code', label: 'Kode', width: 'w-36', render: v => v.code || '-', sort: v => String(v.code || '') },
                    { key: 'name', label: 'Nama Pemasok', render: v => v.name, sort: v => String(v.name || '').toLowerCase() },
                    { key: 'contact', label: 'Narahubung', width: 'w-48', optional: true, render: v => v.contact_person || '-', sort: v => v.contact_person || '' },
                    { key: 'email', label: 'Email', width: 'w-56', optional: true, render: v => v.email || '-', sort: v => v.email || '' },
                    { key: 'phone', label: 'Telepon', width: 'w-40', render: v => v.phone || '-', sort: v => v.phone || '' },
                    { key: 'status', label: 'Status', width: 'w-32', render: v => <StatusText tone={v.is_active ? 'good' : 'muted'}>{v.is_active ? 'Aktif' : 'Nonaktif'}</StatusText>, sort: v => (v.is_active ? 1 : 0), csv: v => (v.is_active ? 'Aktif' : 'Nonaktif') },
                ]}
                rowActions={v => [
                    { label: 'Lihat', icon: <Eye className="h-4 w-4" />, href: `/dashboard/vendors/${v.id}` },
                    { label: 'Ubah', icon: <Pencil className="h-4 w-4" />, href: `/dashboard/vendors/${v.id}/edit` },
                    { label: 'Pesanan pembelian baru', icon: <FileText className="h-4 w-4" />, href: `/dashboard/purchases/orders/new?vendor=${v.id}` },
                    { label: 'Catat pembayaran', icon: <CreditCard className="h-4 w-4" />, href: `/dashboard/accounting/payment-vouchers?new=1&vendor=${v.id}` },
                    { label: 'Hapus', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => setDeletingVendor(v) },
                ] as AccAction[]}
            />

            <AlertDialog open={!!deletingVendor} onOpenChange={open => !open && setDeletingVendor(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Apakah Anda benar-benar yakin?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Ini akan menghapus pemasok <strong>{deletingVendor?.name}</strong> dan semua data terkait secara permanen. Tindakan ini tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600 hover:bg-red-700 font-medium" onClick={handleDelete}>
                            Hapus Pemasok
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
