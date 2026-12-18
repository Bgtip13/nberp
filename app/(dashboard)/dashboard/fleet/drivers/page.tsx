'use client'

import { AccurateList, StatusBy, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { useState, useEffect } from "react"
import { PermissionGuard } from "@/components/permission-guard"
import { createClient } from "@/lib/supabase/client"
import { FleetDriver } from "@/types/fleet"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Plus, Search, Pencil, Trash, Route } from "lucide-react"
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
import { DriverDialog } from "@/components/fleet/driver-dialog"
import { toast } from "sonner"
import { format } from "date-fns"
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

export default function DriversPage() {
    return (
        <PermissionGuard permission="fleet:drivers:view">
            <DriversContent />
        </PermissionGuard>
    )
}

function DriversContent() {
    const [drivers, setDrivers] = useState<FleetDriver[]>([])
    const [loading, setLoading] = useState(true)
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [editingDriver, setEditingDriver] = useState<FleetDriver | undefined>()
    const [deletingDriver, setDeletingDriver] = useState<FleetDriver | null>(null)
    const supabase = createClient()

    const fetchDrivers = async () => {
        setLoading(true)
        const { data, error } = await supabase
            .from("fleet_drivers")
            .select(`
                *,
                employee:employees(full_name, employee_code)
            `)
            .order("created_at", { ascending: false })

        if (error) {
            toast.error("Gagal memuat data pengemudi")
        } else {
            // Map the joined data correctly to our type
            const mappedDrivers = (data || []).map((d: any) => ({
                ...d,
                employee: d.employee // Expecting simple join
            }))
            setDrivers(mappedDrivers)
        }
        setLoading(false)
    }

    useEffect(() => {
        fetchDrivers()
    }, [])

    const handleDelete = async () => {
        if (!deletingDriver) return

        const { error } = await supabase
            .from("fleet_drivers")
            .delete()
            .eq("id", deletingDriver.id)

        if (error) {
            toast.error("Gagal menghapus pengemudi")
        } else {
            toast.success("Pengemudi berhasil dihapus")
            fetchDrivers()
            emitSoftRefresh()
        }
        setDeletingDriver(null)
    }

    return (
        <>
            <AccurateList<FleetDriver>
                title="Pengemudi"
                rows={drivers}
                loading={loading}
                onNew={() => setIsAddOpen(true)}
                newLabel="Tambah pengemudi"
                onRefresh={fetchDrivers}
                exportName="Pengemudi"
                emptyText="Pengemudi tidak ditemukan"
                search={d => `${d.employee?.full_name || ''} ${d.employee?.employee_code || ''} ${d.license_number}`}
                defaultSort={{ key: 'name', order: 'asc' }}
                filters={[
                    fieldFilter<FleetDriver>('status', 'Status', ['ACTIVE', 'ON_LEAVE', 'SUSPENDED'], d => d.status),
                ]}
                columns={[
                    { key: 'name', label: 'Nama Pengemudi', render: d => d.employee?.full_name || 'Tidak diketahui', sort: d => (d.employee?.full_name || '').toLowerCase() },
                    { key: 'code', label: 'Kode Karyawan', width: 'w-40', optional: true, render: d => d.employee?.employee_code || '', sort: d => d.employee?.employee_code || '' },
                    { key: 'license', label: 'Nomor SIM', width: 'w-48', render: d => d.license_number, sort: d => d.license_number || '' },
                    { key: 'expiry', label: 'Masa Berlaku SIM', width: 'w-48', render: d => format(new Date(d.license_expiry), 'dd/MM/yyyy'), sort: d => new Date(d.license_expiry).getTime(), csv: d => format(new Date(d.license_expiry), 'dd/MM/yyyy'), cellClassName: d => (new Date(d.license_expiry) < new Date() ? 'text-red-600 font-semibold' : undefined) },
                    { key: 'status', label: 'Status', width: 'w-40', render: d => <StatusBy status={d.status} />, sort: d => statusLabel(d.status), csv: d => statusLabel(d.status) },
                ]}
                rowActions={d => [
                    { label: 'Ubah', icon: <Pencil className="h-4 w-4" />, onClick: () => setEditingDriver(d) },
                    { label: 'Riwayat perjalanan', icon: <Route className="h-4 w-4" />, href: `/dashboard/fleet/trips?q=${encodeURIComponent(d.employee?.full_name || '')}` },
                    { label: 'Hapus', icon: <Trash className="h-4 w-4" />, danger: true, onClick: () => setDeletingDriver(d) },
                ] as AccAction[]}
            />

            <DriverDialog
                open={isAddOpen}
                onOpenChange={setIsAddOpen}
                onSuccess={fetchDrivers}
            />

            <DriverDialog
                driver={editingDriver}
                open={!!editingDriver}
                onOpenChange={(open) => !open && setEditingDriver(undefined)}
                onSuccess={fetchDrivers}
            />

            <AlertDialog open={!!deletingDriver} onOpenChange={(open) => !open && setDeletingDriver(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Apakah Anda yakin?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tindakan ini tidak dapat dibatalkan. Ini akan menghapus data pengemudi secara permanen.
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
