'use client'

import { AccurateList, StatusBy, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { useState, useEffect } from "react"
import { PermissionGuard } from "@/components/permission-guard"
import { createClient } from "@/lib/supabase/client"
import { FleetVehicle } from "@/types/fleet"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Plus, Search, Pencil, Trash, Wrench, Route } from "lucide-react"
import { Input } from "@/components/ui/input"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { VehicleDialog } from "@/components/fleet/vehicle-dialog"
import { toast } from "sonner"
import { emitSoftRefresh } from "@/lib/soft-refresh"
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
import { statusLabel } from '@/lib/status-labels'

export default function VehiclesPage() {
    return (
        <PermissionGuard permission="fleet:vehicles:view">
            <VehiclesContent />
        </PermissionGuard>
    )
}

function VehiclesContent() {
    const [vehicles, setVehicles] = useState<FleetVehicle[]>([])
    const [loading, setLoading] = useState(true)
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [editingVehicle, setEditingVehicle] = useState<FleetVehicle | undefined>()
    const [deletingVehicle, setDeletingVehicle] = useState<FleetVehicle | null>(null)
    const supabase = createClient()

    const fetchVehicles = async () => {
        setLoading(true)
        const { data, error } = await supabase
            .from("fleet_vehicles")
            .select("*")
            .order("created_at", { ascending: false })

        if (error) {
            toast.error("Gagal memuat data kendaraan")
        } else {
            setVehicles(data || [])
        }
        setLoading(false)
    }

    useEffect(() => {
        fetchVehicles()
    }, [])

    const handleDelete = async () => {
        if (!deletingVehicle) return

        const { error } = await supabase
            .from("fleet_vehicles")
            .delete()
            .eq("id", deletingVehicle.id)

        if (error) {
            toast.error("Gagal menghapus kendaraan")
        } else {
            toast.success("Kendaraan berhasil dihapus")
            fetchVehicles()
            emitSoftRefresh()
        }
        setDeletingVehicle(null)
    }

    return (
        <>
            <AccurateList<FleetVehicle>
                title="Kendaraan"
                rows={vehicles}
                loading={loading}
                onNew={() => setIsAddOpen(true)}
                newLabel="Tambah kendaraan"
                onRefresh={fetchVehicles}
                exportName="Kendaraan"
                emptyText="Kendaraan tidak ditemukan"
                search={v => `${v.registration_number} ${v.make} ${v.model}`}
                defaultSort={{ key: 'registration_number', order: 'asc' }}
                filters={[
                    fieldFilter<FleetVehicle>('status', 'Status', ['ACTIVE', 'MAINTENANCE', 'RETIRED'], v => v.status),
                ]}
                columns={[
                    { key: 'registration_number', label: 'Nomor Polisi', width: 'w-44', render: v => v.registration_number, sort: v => v.registration_number || '' },
                    { key: 'model', label: 'Merek / Model', render: v => `${v.make} ${v.model}`, sort: v => `${v.make} ${v.model}`.toLowerCase() },
                    { key: 'year', label: 'Tahun', width: 'w-28', render: v => v.year, sort: v => Number(v.year || 0), csv: v => v.year },
                    { key: 'status', label: 'Status', width: 'w-40', render: v => <StatusBy status={v.status} />, sort: v => statusLabel(v.status), csv: v => statusLabel(v.status) },
                    { key: 'mileage', label: 'Jarak Tempuh (km)', width: 'w-48', align: 'right', render: v => Number(v.current_mileage || 0).toLocaleString('id-ID'), sort: v => Number(v.current_mileage || 0), csv: v => v.current_mileage },
                ]}
                rowActions={v => [
                    { label: 'Ubah', icon: <Pencil className="h-4 w-4" />, onClick: () => setEditingVehicle(v) },
                    { label: 'Riwayat perawatan', icon: <Wrench className="h-4 w-4" />, href: `/dashboard/fleet/maintenance?q=${encodeURIComponent(v.registration_number)}` },
                    { label: 'Riwayat perjalanan', icon: <Route className="h-4 w-4" />, href: `/dashboard/fleet/trips?q=${encodeURIComponent(v.registration_number)}` },
                    { label: 'Hapus', icon: <Trash className="h-4 w-4" />, danger: true, onClick: () => setDeletingVehicle(v) },
                ] as AccAction[]}
            />

            <VehicleDialog
                open={isAddOpen}
                onOpenChange={setIsAddOpen}
                onSuccess={fetchVehicles}
            />

            <VehicleDialog
                vehicle={editingVehicle}
                open={!!editingVehicle}
                onOpenChange={(open) => !open && setEditingVehicle(undefined)}
                onSuccess={fetchVehicles}
            />

            <AlertDialog open={!!deletingVehicle} onOpenChange={(open) => !open && setDeletingVehicle(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Apakah Anda yakin?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tindakan ini tidak dapat dibatalkan. Ini akan menghapus kendaraan dan semua catatan terkait secara permanen.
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
