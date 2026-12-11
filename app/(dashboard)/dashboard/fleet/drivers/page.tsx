'use client'

import { useState, useEffect } from "react"
import { PermissionGuard } from "@/components/permission-guard"
import { createClient } from "@/lib/supabase/client"
import { FleetDriver } from "@/types/fleet"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Plus, Search, Pencil, Trash } from "lucide-react"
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
    const [search, setSearch] = useState("")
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

    const filteredDrivers = drivers.filter(d =>
        d.employee?.full_name?.toLowerCase().includes(search.toLowerCase()) ||
        d.license_number.toLowerCase().includes(search.toLowerCase())
    )

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'ACTIVE': return 'bg-green-100 text-green-800'
            case 'SUSPENDED': return 'bg-red-100 text-red-800'
            case 'ON_LEAVE': return 'bg-yellow-100 text-yellow-800'
            default: return 'bg-slate-100 text-slate-800'
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Pengemudi</h1>
                    <p className="text-muted-foreground">Kelola pengemudi dan SIM armada</p>
                </div>
                <Button onClick={() => setIsAddOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" /> Tambah Pengemudi
                </Button>
            </div>

            <Card>
                <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:space-y-0 pb-4">
                    <CardTitle className="text-base font-medium">Daftar Pengemudi</CardTitle>
                    <div className="relative w-full sm:w-[250px]">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Cari pengemudi..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="pl-9"
                        />
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nama Pengemudi</TableHead>
                                <TableHead>Nomor SIM</TableHead>
                                <TableHead>Masa Berlaku SIM</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24 text-muted-foreground">Memuat...</TableCell>
                                </TableRow>
                            ) : filteredDrivers.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24 text-muted-foreground">Pengemudi tidak ditemukan</TableCell>
                                </TableRow>
                            ) : (
                                filteredDrivers.map((driver) => (
                                    <TableRow key={driver.id}>
                                        <TableCell className="font-medium">
                                            <div>{driver.employee?.full_name || 'Tidak diketahui'}</div>
                                            <div className="text-xs text-muted-foreground">{driver.employee?.employee_code}</div>
                                        </TableCell>
                                        <TableCell>{driver.license_number}</TableCell>
                                        <TableCell>{format(new Date(driver.license_expiry), "MMM dd, yyyy")}</TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={getStatusColor(driver.status)}>
                                                {statusLabel(driver.status)}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => setEditingDriver(driver)}
                                                >
                                                    <Pencil className="mr-2 h-4 w-4" />
                                                    Ubah
                                                </Button>
                                                <Button
                                                    variant="destructive"
                                                    size="sm"
                                                    onClick={() => setDeletingDriver(driver)}
                                                >
                                                    <Trash className="mr-2 h-4 w-4" />
                                                    Hapus
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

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
        </div>
    )
}
