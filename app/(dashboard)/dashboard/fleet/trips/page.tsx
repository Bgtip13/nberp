'use client'

import { AccurateList, StatusBy, dateFilter, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { formatNumber, formatCurrency } from '@/lib/utils'
import { useEffect, useMemo, useState } from "react"
import { PermissionGuard } from "@/components/permission-guard"
import { createClient } from "@/lib/supabase/client"
import { FleetTrip, FleetFuelLog } from "@/types/fleet"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Plus, Pencil, Trash, DollarSign, Fuel, MapPin } from "lucide-react"
import Link from "next/link"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { ListSortControls } from "@/components/list-sort-controls"
import { TripDialog } from "@/components/fleet/trip-dialog"
import { FuelDialog } from "@/components/fleet/fuel-dialog"
import { CashDepositDialog } from "@/components/fleet/cash-deposit-dialog"
import { FuelAllowanceDialog } from "@/components/fleet/fuel-allowance-dialog"
import { format } from "date-fns"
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
import { id as idLocale } from 'date-fns/locale'
import { statusLabel } from '@/lib/status-labels'

export default function TripsPage() {
    return (
        <PermissionGuard permission="fleet:trips:view">
            <TripsContent />
        </PermissionGuard>
    )
}

function TripsContent() {
    const [trips, setTrips] = useState<FleetTrip[]>([])
    const [fuelLogs, setFuelLogs] = useState<FleetFuelLog[]>([])
    const [loading, setLoading] = useState(true)
    const [isTripAddOpen, setIsTripAddOpen] = useState(false)
    const [isFuelAddOpen, setIsFuelAddOpen] = useState(false)
    const [editingTrip, setEditingTrip] = useState<FleetTrip | undefined>()
    const [deletingTrip, setDeletingTrip] = useState<FleetTrip | null>(null)
    const [cashDepositTrip, setCashDepositTrip] = useState<FleetTrip | null>(null)
    const [fuelAllowanceTrip, setFuelAllowanceTrip] = useState<FleetTrip | null>(null)
    const [tab, setTab] = useState<'trips' | 'fuel'>('trips')
    const supabase = createClient()

    const fetchTrips = async () => {
        const query = supabase
            .from("fleet_trips")
            .select(`
                *, 
                vehicle:fleet_vehicles(registration_number, make, model), 
                driver:fleet_drivers(*, employee:employees(full_name, employee_code))
            `)
            .order("start_time", { ascending: false })

        const { data, error } = await query

        if (error) {
            toast.error("Gagal memuat data perjalanan")
        } else if (data) {
            setTrips(data as any)
        }
    }

    const fetchFuelLogs = async () => {
        const { data, error } = await supabase
            .from("fleet_fuel_logs")
            .select("*, vehicle:fleet_vehicles(registration_number)")
            .order("log_date", { ascending: false })

        if (error) {
            toast.error("Gagal memuat catatan BBM")
        } else if (data) {
            setFuelLogs(data)
        }
    }

    const handleDeleteTrip = async () => {
        if (!deletingTrip) return

        const { error } = await supabase
            .from("fleet_trips")
            .delete()
            .eq("id", deletingTrip.id)

        if (error) {
            toast.error("Gagal menghapus perjalanan")
        } else {
            toast.success("Perjalanan berhasil dihapus")
            fetchTrips()
            emitSoftRefresh()
        }
        setDeletingTrip(null)
    }

    useEffect(() => {
        const load = async () => {
            setLoading(true)
            await Promise.all([fetchTrips(), fetchFuelLogs()])
            setLoading(false)
        }
        load()
    }, [])

    const tabSwitch = (
        <div className="inline-flex overflow-hidden rounded border border-slate-300 text-[13px]">
            {([['trips', 'Perjalanan'], ['fuel', 'Catatan BBM']] as const).map(([k, label]) => (
                <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={`h-9 px-3 ${tab === k ? 'bg-[var(--acc-pink)] font-semibold text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                >
                    {label}
                </button>
            ))}
        </div>
    )

    return (
        <>
            {tab === 'trips' ? (
                <AccurateList<FleetTrip>
                    title="Perjalanan"
                    rows={trips}
                    loading={loading}
                    onNew={() => setIsTripAddOpen(true)}
                    newLabel="Perjalanan baru"
                    onRefresh={fetchTrips}
                    exportName="Perjalanan"
                    emptyText="Perjalanan tidak ditemukan"
                    toolbarExtra={tabSwitch}
                    search={t => `${(t as any).vehicle?.registration_number || ''} ${(t as any).driver?.employee?.full_name || ''} ${t.start_location || ''} ${t.end_location || ''}`}
                    defaultSort={{ key: 'start_time', order: 'desc' }}
                    filters={[
                        dateFilter<FleetTrip>('Tanggal', t => t.start_time),
                        fieldFilter<FleetTrip>('status', 'Status', ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'], t => t.status),
                    ]}
                    columns={[
                        { key: 'start_time', label: 'Tanggal', width: 'w-44', render: t => format(new Date(t.start_time), "dd MMM yyyy, HH:mm", { locale: idLocale }), sort: t => new Date(t.start_time).getTime(), csv: t => format(new Date(t.start_time), 'dd/MM/yyyy HH:mm') },
                        { key: 'vehicle', label: 'Kendaraan', width: 'w-44', render: t => (t as any).vehicle?.registration_number, sort: t => (t as any).vehicle?.registration_number || '' },
                        { key: 'driver', label: 'Pengemudi', width: 'w-52', render: t => (t as any).driver?.employee?.full_name || 'N/A', sort: t => (t as any).driver?.employee?.full_name || '' },
                        { key: 'route', label: 'Rute / Tujuan', render: t => `${t.start_location} → ${t.end_location || '...'}`, sort: t => String(t.start_location || ''), csv: t => `${t.start_location} - ${t.end_location || ''}` },
                        { key: 'status', label: 'Status', width: 'w-40', render: t => <StatusBy status={t.status} />, sort: t => statusLabel(t.status), csv: t => statusLabel(t.status) },
                    ]}
                    rowActions={t => {
                        const items: AccAction[] = [{ label: 'Jejak GPS', icon: <MapPin className="h-4 w-4" />, href: `/dashboard/fleet/trips/${t.id}/gps` }]
                        if (t.status === 'COMPLETED') items.push({ label: 'Setoran Tunai', icon: <DollarSign className="h-4 w-4" />, onClick: () => setCashDepositTrip(t) })
                        if (t.status === 'IN_PROGRESS') items.push({ label: 'Uang Saku BBM', icon: <Fuel className="h-4 w-4" />, onClick: () => setFuelAllowanceTrip(t) })
                        items.push({ label: 'Ubah', icon: <Pencil className="h-4 w-4" />, onClick: () => setEditingTrip(t) })
                        items.push({ label: 'Hapus', icon: <Trash className="h-4 w-4" />, danger: true, onClick: () => setDeletingTrip(t) })
                        return items
                    }}
                />
            ) : (
                <AccurateList<FleetFuelLog>
                    title="Catatan BBM"
                    rows={fuelLogs}
                    loading={loading}
                    onNew={() => setIsFuelAddOpen(true)}
                    newLabel="Catat BBM"
                    onRefresh={fetchFuelLogs}
                    exportName="Catatan_BBM"
                    emptyText="Catatan BBM tidak ditemukan"
                    toolbarExtra={tabSwitch}
                    search={l => `${(l as any).vehicle?.registration_number || ''}`}
                    defaultSort={{ key: 'log_date', order: 'desc' }}
                    filters={[dateFilter<FleetFuelLog>('Tanggal', l => l.log_date)]}
                    columns={[
                        { key: 'log_date', label: 'Tanggal', width: 'w-44', render: l => format(new Date(l.log_date), "dd MMM yyyy, HH:mm", { locale: idLocale }), sort: l => new Date(l.log_date).getTime(), csv: l => format(new Date(l.log_date), 'dd/MM/yyyy HH:mm') },
                        { key: 'vehicle', label: 'Kendaraan', render: l => (l as any).vehicle?.registration_number, sort: l => (l as any).vehicle?.registration_number || '' },
                        { key: 'liters', label: 'Liter', width: 'w-32', align: 'right', render: l => `${formatNumber(Number(l.liters || 0))} L`, sort: l => Number(l.liters || 0), csv: l => l.liters },
                        { key: 'total_cost', label: 'Biaya', width: 'w-40', align: 'right', render: l => formatCurrency(Number(l.total_cost ?? 0)), sort: l => Number(l.total_cost ?? 0), csv: l => l.total_cost },
                        { key: 'odometer', label: 'Odometer (km)', width: 'w-44', align: 'right', render: l => l.odometer_reading?.toLocaleString('id-ID'), sort: l => Number(l.odometer_reading || 0), csv: l => l.odometer_reading },
                    ]}
                />
            )}

            <TripDialog
                open={isTripAddOpen}
                onOpenChange={setIsTripAddOpen}
                onSuccess={fetchTrips}
            />

            <TripDialog
                trip={editingTrip}
                open={!!editingTrip}
                onOpenChange={(open) => !open && setEditingTrip(undefined)}
                onSuccess={fetchTrips}
            />

            <FuelDialog
                open={isFuelAddOpen}
                onOpenChange={setIsFuelAddOpen}
                onSuccess={fetchFuelLogs}
            />

            <CashDepositDialog
                open={!!cashDepositTrip}
                onOpenChange={(open) => !open && setCashDepositTrip(null)}
                tripId={cashDepositTrip?.id}
                driverId={cashDepositTrip?.driver_id}
                vehicleId={cashDepositTrip?.vehicle_id}
            />

            <FuelAllowanceDialog
                open={!!fuelAllowanceTrip}
                onOpenChange={(open) => !open && setFuelAllowanceTrip(null)}
                tripId={fuelAllowanceTrip?.id}
                driverId={fuelAllowanceTrip?.driver_id}
                vehicleId={fuelAllowanceTrip?.vehicle_id}
            />

            <AlertDialog open={!!deletingTrip} onOpenChange={(open) => !open && setDeletingTrip(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Apakah Anda yakin?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tindakan ini tidak dapat dibatalkan. Ini akan menghapus catatan perjalanan secara permanen.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600" onClick={handleDeleteTrip}>Hapus</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
