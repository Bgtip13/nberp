'use client'

import { AccurateList, StatusBy, dateFilter, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { statusLabel } from '@/lib/status-labels'
import { useState } from 'react'
import { useStockAdjustments, useSubmitAdjustment, useApproveAdjustment, useDeleteAdjustment } from '@/lib/queries/stock-adjustments'
import { PermissionGuard } from '@/components/permission-guard'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Check, Trash2, Send, Eye } from 'lucide-react'
import { toast } from 'sonner'
import { format } from 'date-fns'

import { useLocation } from '@/components/providers/location-provider'

// ... imports remain the same

export default function StockAdjustmentsPage() {
    return (
        <PermissionGuard permission="inventory.stock.adjust">
            <StockAdjustmentsContent />
        </PermissionGuard>
    )
}

function StockAdjustmentsContent() {
    const { currentLocationId } = useLocation()
    const { data: allAdjustmentsData, isLoading } = useStockAdjustments()
    const submitAdjustment = useSubmitAdjustment()
    const approveAdjustment = useApproveAdjustment()
    const deleteAdjustment = useDeleteAdjustment()

    // Filter adjustments based on location selection
    const allAdjustments = allAdjustmentsData?.filter(adjustment => {
        if (!currentLocationId || currentLocationId === '') return true
        return adjustment.location_id === currentLocationId
    })

    const [showApproveDialog, setShowApproveDialog] = useState(false)
    const [selectedAdjustment, setSelectedAdjustment] = useState<{ id: string, number: string } | null>(null)
    const [adjustmentToDelete, setAdjustmentToDelete] = useState<{ id: string, number: string } | null>(null)

    const getStatusColor = (status: string) => {
        const colors = {
            DRAFT: 'secondary' as const,
            PENDING_APPROVAL: 'default' as const,
            APPROVED: 'default' as const,
        }
        return colors[status as keyof typeof colors] || 'secondary'
    }

    const getTypeLabel = (type: string) => {
        const labels = {
            CYCLE_COUNT: 'Cycle Count',
            DAMAGE: 'Damage',
            EXPIRY: 'Expiry',
            LOSS: 'Loss',
            FOUND: 'Found',
            OTHER: 'Other',
        }
        return labels[type as keyof typeof labels] || type
    }

    const formatDate = (value: string | null | undefined, pattern: string) => {
        if (!value) return '-'
        const date = new Date(value)
        if (Number.isNaN(date.getTime())) return '-'
        return format(date, pattern)
    }

    const handleSubmit = async (id: string, adjustmentNumber: string) => {
        try {
            await submitAdjustment.mutateAsync(id)
            toast.success('Berhasil', {
                description: `Adjustment ${adjustmentNumber} submitted for approval.`,
            })
        } catch (error: any) {
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    const handleApprove = (id: string, adjustmentNumber: string) => {
        setSelectedAdjustment({ id, number: adjustmentNumber })
        setShowApproveDialog(true)
    }

    const performApproval = async () => {
        if (!selectedAdjustment) return

        console.log('🔄 Starting approval for adjustment:', selectedAdjustment.number)

        try {
            await approveAdjustment.mutateAsync(selectedAdjustment.id)
            console.log('✅ Adjustment approved successfully!')
            toast.success('Berhasil', {
                description: 'Penyesuaian disetujui dan stok diperbarui.',
                duration: 5000,
            })
            setShowApproveDialog(false)
            setSelectedAdjustment(null)
        } catch (error: any) {
            console.error('❌ Approval failed:', error)
            toast.error('Kesalahan', {
                description: error.message,
                duration: 5000,
            })
        }
    }

    const handleDelete = (id: string, adjustmentNumber: string) => {
        setAdjustmentToDelete({ id, number: adjustmentNumber })
    }

    const confirmDelete = async () => {
        if (!adjustmentToDelete) return

        try {
            await deleteAdjustment.mutateAsync(adjustmentToDelete.id)
            toast.success('Berhasil', {
                description: 'Penyesuaian dihapus',
            })
            setAdjustmentToDelete(null)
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
                <p className="text-slate-500 font-medium">Menyinkronkan penyesuaian...</p>
            </div>
        )
    }

    type Row = NonNullable<typeof allAdjustments>[number]
    const rows = allAdjustments || []

    return (
        <>
            <AccurateList<Row>
                title="Penyesuaian Persediaan"
                rows={rows}
                newHref="/dashboard/inventory/adjustments/new"
                newLabel="Penyesuaian baru"
                queryKeys={[['stock-adjustments']]}
                exportName="Penyesuaian_Persediaan"
                emptyText="Tidak ada penyesuaian"
                rowHref={a => `/dashboard/inventory/adjustments/${a.id}`}
                search={a => `${a.adjustment_number} ${a.locations?.name || ''} ${getTypeLabel(a.adjustment_type)}`}
                defaultSort={{ key: 'adjustment_date', order: 'desc' }}
                filters={[
                    dateFilter<Row>('Tanggal', a => a.adjustment_date),
                    fieldFilter<Row>('status', 'Status', ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'], a => a.status),
                    fieldFilter<Row>('type', 'Tipe', ['CYCLE_COUNT', 'DAMAGE', 'EXPIRY', 'LOSS', 'FOUND', 'OTHER'], a => a.adjustment_type),
                ]}
                columns={[
                    { key: 'number', label: 'Nomor #', width: 'w-44', render: a => a.adjustment_number, sort: a => a.adjustment_number || '' },
                    { key: 'adjustment_date', label: 'Tanggal', width: 'w-32', render: a => formatDate(a.adjustment_date, 'dd MMM yyyy'), sort: a => new Date(a.adjustment_date || a.created_at).getTime(), csv: a => formatDate(a.adjustment_date, 'dd MMM yyyy') },
                    { key: 'location', label: 'Lokasi', render: a => a.locations?.name || 'Tidak diketahui', sort: a => a.locations?.name || '' },
                    { key: 'type', label: 'Tipe', width: 'w-40', render: a => getTypeLabel(a.adjustment_type), sort: a => a.adjustment_type || '', csv: a => getTypeLabel(a.adjustment_type) },
                    { key: 'items', label: 'Produk', width: 'w-28', align: 'right', render: a => a.stock_adjustment_items?.length || 0, sort: a => a.stock_adjustment_items?.length || 0, csv: a => a.stock_adjustment_items?.length || 0 },
                    { key: 'status', label: 'Status', width: 'w-48', render: a => <StatusBy status={a.status} />, sort: a => statusLabel(a.status), csv: a => statusLabel(a.status) },
                ]}
                rowActions={a => {
                    const items: AccAction[] = [{ label: 'Lihat', icon: <Eye className="h-4 w-4" />, href: `/dashboard/inventory/adjustments/${a.id}` }]
                    if (a.status === 'DRAFT') {
                        items.push({ label: 'Kirim untuk persetujuan', icon: <Send className="h-4 w-4" />, onClick: () => handleSubmit(a.id, a.adjustment_number) })
                        items.push({ label: 'Hapus', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => handleDelete(a.id, a.adjustment_number) })
                    }
                    if (a.status === 'PENDING_APPROVAL') items.push({ label: 'Setujui', icon: <Check className="h-4 w-4" />, onClick: () => handleApprove(a.id, a.adjustment_number) })
                    return items
                }}
            />


            {/* Approval Confirmation Dialog */}
            <AlertDialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Setujui Penyesuaian Stok</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin ingin menyetujui penyesuaian <strong>{selectedAdjustment?.number}</strong>?
                            <br /><br />
                            Ini akan memperbarui jumlah stok secara permanen dan tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => console.log('❌ User cancelled approval')}>
                            Batal
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={performApproval}
                            className="bg-green-600 text-white hover:bg-green-700"
                        >
                            Ya, Setujui
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Delete Confirmation Dialog */}
            <AlertDialog open={!!adjustmentToDelete} onOpenChange={(open) => !open && setAdjustmentToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Penyesuaian?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Apakah Anda yakin ingin menghapus penyesuaian <span className="font-medium text-slate-900">{adjustmentToDelete?.number}</span>? Tindakan ini tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmDelete}
                            className="bg-red-600 hover:bg-red-700 text-white"
                        >
                            Hapus
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
                </>
    )
}
