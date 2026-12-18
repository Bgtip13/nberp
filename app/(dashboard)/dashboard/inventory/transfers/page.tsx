'use client'

import { AccurateList, StatusBy, dateFilter, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { statusLabel } from '@/lib/status-labels'
import { useState } from 'react'
import { useLocation } from '@/components/providers/location-provider'
import { useStockTransfers, useUpdateTransferStatus, useDeleteTransfer } from '@/lib/queries/stock-transfers'
import { PermissionGuard } from '@/components/permission-guard'
import { Check, X, Trash2, Eye, Send, CheckCircle } from 'lucide-react'
import { toast } from 'sonner'
import { format } from 'date-fns'

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

export default function StockTransfersPage() {
    return (
        <PermissionGuard permission="inventory.stock.transfer">
            <StockTransfersContent />
        </PermissionGuard>
    )
}

function StockTransfersContent() {
    const { currentLocationId } = useLocation()
    const { data: allTransfersData, isLoading } = useStockTransfers()
    const updateStatus = useUpdateTransferStatus()

    // Filter transfers based on location selection
    // Show transfer if it corresponds to FROM or TO the selected location
    const allTransfers = allTransfersData?.filter(transfer => {
        if (!currentLocationId || currentLocationId === '') return true
        return (
            transfer.from_location_id === currentLocationId ||
            transfer.to_location_id === currentLocationId
        )
    })
    const deleteTransfer = useDeleteTransfer()
    const [itemToDelete, setItemToDelete] = useState<{ id: string, number: string } | null>(null)

    const getStatusColor = (status: string) => {
        const colors = {
            DRAFT: 'secondary' as const,
            PENDING_APPROVAL: 'default' as const,
            APPROVED: 'default' as const,
            IN_TRANSIT: 'default' as const,
            COMPLETED: 'default' as const,
            CANCELLED: 'destructive' as const,
        }
        return colors[status as keyof typeof colors] || 'secondary'
    }

    const formatDate = (value: string | null | undefined, pattern: string) => {
        if (!value) return '-'
        const date = new Date(value)
        if (Number.isNaN(date.getTime())) return '-'
        return format(date, pattern)
    }

    const handleStatusChange = async (id: string, newStatus: string) => {
        console.log(`🎯 UI: handleStatusChange called - ID: ${id}, New Status: ${newStatus}`)
        try {
            await updateStatus.mutateAsync({ id, status: newStatus })
            console.log(`✅ UI: Status change successful`)
            toast.success('Berhasil', {
                description: `Transfer ${newStatus.toLowerCase()}`,
            })
        } catch (error: any) {
            console.error(`❌ UI: Status change failed:`, error)
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    const handleDelete = (id: string, transferNumber: string) => {
        setItemToDelete({ id, number: transferNumber })
    }

    const confirmDelete = async () => {
        if (!itemToDelete) return

        try {
            await deleteTransfer.mutateAsync(itemToDelete.id)
            toast.success('Berhasil', {
                description: 'Pemindahan dihapus',
            })
            setItemToDelete(null)
        } catch (error: any) {
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 space-y-4">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900"></div>
                <p className="text-slate-500 font-medium">Memuat pemindahan...</p>
            </div>
        )
    }

    type Row = NonNullable<typeof allTransfers>[number]
    const rows = allTransfers || []

    return (
        <>
            <AccurateList<Row>
                title="Pemindahan Barang"
                rows={rows}
                newHref="/dashboard/inventory/transfers/new"
                newLabel="Pemindahan baru"
                queryKeys={[['stock-transfers']]}
                exportName="Pemindahan_Barang"
                emptyText="Tidak ada pemindahan"
                rowHref={t => `/dashboard/inventory/transfers/${t.id}`}
                search={t => `${t.transfer_number} ${t.from_location?.name || ''} ${t.to_location?.name || ''}`}
                defaultSort={{ key: 'transfer_date', order: 'desc' }}
                filters={[
                    dateFilter<Row>('Tanggal', t => t.transfer_date),
                    fieldFilter<Row>('status', 'Status', ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'], t => t.status),
                ]}
                columns={[
                    { key: 'number', label: 'Nomor #', width: 'w-44', render: t => t.transfer_number, sort: t => t.transfer_number || '' },
                    { key: 'transfer_date', label: 'Tanggal', width: 'w-32', render: t => formatDate(t.transfer_date, 'dd MMM yyyy'), sort: t => new Date(t.transfer_date || t.created_at).getTime(), csv: t => formatDate(t.transfer_date, 'dd MMM yyyy') },
                    { key: 'from', label: 'Dari', render: t => t.from_location?.name || 'Tidak diketahui', sort: t => t.from_location?.name || '' },
                    { key: 'to', label: 'Ke', render: t => t.to_location?.name || 'Tidak diketahui', sort: t => t.to_location?.name || '' },
                    { key: 'items', label: 'Barang', width: 'w-28', align: 'right', render: t => t.stock_transfer_items?.length || 0, sort: t => t.stock_transfer_items?.length || 0, csv: t => t.stock_transfer_items?.length || 0 },
                    { key: 'status', label: 'Status', width: 'w-48', render: t => <StatusBy status={t.status} />, sort: t => statusLabel(t.status), csv: t => statusLabel(t.status) },
                ]}
                rowActions={t => {
                    const items: AccAction[] = [{ label: 'Lihat', icon: <Eye className="h-4 w-4" />, href: `/dashboard/inventory/transfers/${t.id}` }]
                    if (t.status === 'DRAFT') {
                        items.push({ label: 'Kirim untuk persetujuan', icon: <Send className="h-4 w-4" />, onClick: () => handleStatusChange(t.id, 'PENDING_APPROVAL') })
                        items.push({ label: 'Hapus', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => handleDelete(t.id, t.transfer_number) })
                    }
                    if (t.status === 'PENDING_APPROVAL') {
                        items.push({ label: 'Setujui', icon: <Check className="h-4 w-4" />, onClick: () => handleStatusChange(t.id, 'APPROVED') })
                        items.push({ label: 'Batalkan', icon: <X className="h-4 w-4" />, danger: true, onClick: () => handleStatusChange(t.id, 'CANCELLED') })
                    }
                    if (t.status === 'APPROVED') items.push({ label: 'Tandai selesai', icon: <CheckCircle className="h-4 w-4" />, onClick: () => handleStatusChange(t.id, 'COMPLETED') })
                    return items
                }}
            />


            <AlertDialog open={!!itemToDelete} onOpenChange={(open) => !open && setItemToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Pemindahan?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin ingin menghapus pemindahan <span className="font-medium text-slate-900">{itemToDelete?.number}</span>? Tindakan ini tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmDelete}
                            className="bg-red-600 hover:bg-red-700 text-white"
                        >
                            Hapus Pemindahan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
                </>
    )
}
