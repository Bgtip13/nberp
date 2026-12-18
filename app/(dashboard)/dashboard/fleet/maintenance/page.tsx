'use client'

import { AccurateList, dateFilter, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { formatCurrency, formatNumber } from '@/lib/utils'
import { useEffect, useMemo, useState } from "react"
import { PermissionGuard } from "@/components/permission-guard"
import { createClient } from "@/lib/supabase/client"
import { FleetMaintenance } from "@/types/fleet"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Plus, Pencil, Trash } from "lucide-react"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { MaintenanceDialog } from "@/components/fleet/maintenance-dialog"
import { format } from "date-fns"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { emitSoftRefresh } from "@/lib/soft-refresh"
import { ListSortControls } from "@/components/list-sort-controls"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"

export default function MaintenancePage() {
    return (
        <PermissionGuard permission="fleet:maintenance:view">
            <MaintenanceContent />
        </PermissionGuard>
    )
}

function MaintenanceContent() {
    const [maintenanceRecords, setMaintenanceRecords] = useState<FleetMaintenance[]>([])
    const [loading, setLoading] = useState(true)
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [editingMaintenance, setEditingMaintenance] = useState<FleetMaintenance | undefined>()
    const [deletingMaintenance, setDeletingMaintenance] = useState<FleetMaintenance | null>(null)
    const supabase = createClient()

    const fetchMaintenance = async () => {
        setLoading(true)
        const { data } = await supabase
            .from("fleet_maintenance")
            .select("*, vehicle:fleet_vehicles(registration_number)")
            .order("service_date", { ascending: false })

        if (data) setMaintenanceRecords(data)
        setLoading(false)
    }

    useEffect(() => {
        fetchMaintenance()
    }, [])

    const handleDelete = async () => {
        if (!deletingMaintenance) return

        const { error } = await supabase
            .from("fleet_maintenance")
            .delete()
            .eq("id", deletingMaintenance.id)

        if (error) {
            toast.error("Gagal menghapus catatan perawatan")
        } else {
            toast.success("Catatan berhasil dihapus")
            fetchMaintenance()
            emitSoftRefresh()
        }
        setDeletingMaintenance(null)
    }

    const rows = maintenanceRecords
    type Row = FleetMaintenance
    const types = Array.from(new Set(rows.map(r => String(r.service_type || '')).filter(Boolean)))
    const totalCost = rows.reduce((sum, r) => sum + Number(r.cost || 0), 0)

    return (
        <>
            <AccurateList<Row>
                title="Perawatan"
                rows={rows}
                loading={loading}
                onNew={() => setIsAddOpen(true)}
                newLabel="Catat perawatan"
                onRefresh={fetchMaintenance}
                exportName="Perawatan_Armada"
                emptyText="Tidak ada catatan"
                search={r => `${(r as any).vehicle?.registration_number || ''} ${r.service_type || ''} ${r.vendor_name || ''} ${r.description || ''}`}
                defaultSort={{ key: 'service_date', order: 'desc' }}
                toolbarExtra={
                    <div className="text-[13px] text-slate-600">Total biaya: <b className="tabular-nums text-slate-900">{formatCurrency(totalCost)}</b></div>
                }
                filters={[
                    dateFilter<Row>('Tanggal', r => r.service_date),
                    fieldFilter<Row>('type', 'Tipe', types, r => String(r.service_type || '')),
                ]}
                columns={[
                    { key: 'service_date', label: 'Tanggal', width: 'w-32', render: r => format(new Date(r.service_date), 'dd/MM/yyyy'), sort: r => new Date(r.service_date).getTime(), csv: r => format(new Date(r.service_date), 'dd/MM/yyyy') },
                    { key: 'vehicle', label: 'Kendaraan', width: 'w-44', render: r => (r as any).vehicle?.registration_number, sort: r => (r as any).vehicle?.registration_number || '' },
                    { key: 'service_type', label: 'Tipe', width: 'w-44', render: r => r.service_type, sort: r => String(r.service_type || '') },
                    { key: 'description', label: 'Deskripsi', optional: true, render: r => r.description, sort: r => String(r.description || '') },
                    { key: 'vendor', label: 'Bengkel / Pemasok', width: 'w-48', render: r => r.vendor_name, sort: r => String(r.vendor_name || '') },
                    { key: 'cost', label: 'Biaya', width: 'w-40', align: 'right', render: r => formatNumber(Number(r.cost || 0), 0), sort: r => Number(r.cost || 0), csv: r => r.cost },
                ]}
                rowActions={r => [
                    { label: 'Ubah', icon: <Pencil className="h-4 w-4" />, onClick: () => setEditingMaintenance(r) },
                    { label: 'Hapus', icon: <Trash className="h-4 w-4" />, danger: true, onClick: () => setDeletingMaintenance(r) },
                ] as AccAction[]}
            />

            <MaintenanceDialog
                open={isAddOpen || !!editingMaintenance}
                onOpenChange={(open) => {
                    if (!open) {
                        setIsAddOpen(false)
                        setEditingMaintenance(undefined)
                    }
                }}
                maintenance={editingMaintenance}
                onSuccess={fetchMaintenance}
            />

            <AlertDialog open={!!deletingMaintenance} onOpenChange={(open) => !open && setDeletingMaintenance(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Apakah Anda yakin?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tindakan ini tidak dapat dibatalkan. Ini akan menghapus catatan perawatan secara permanen.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600" onClick={handleDelete}>Hapus</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
