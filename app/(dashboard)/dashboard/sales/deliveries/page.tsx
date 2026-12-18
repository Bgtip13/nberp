'use client'

import { AccurateList, StatusBy, dateFilter, entityFilter, fieldFilter } from '@/components/erp/accurate-list'
import { statusLabel } from '@/lib/status-labels'
import { useMemo } from 'react'
import { Truck, Download, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { useDeliveryNotes } from '@/lib/queries/delivery-notes'
import { useLocation } from '@/components/providers/location-provider'
import { PermissionGuard } from '@/components/permission-guard'
import { formatDate } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { createDeliveryNotePDF } from '@/lib/utils/export'
import { getCompanyInfo } from '@/lib/company-info'

export default function DeliveryNotesPage() {
    return (
        <PermissionGuard permission="sales.deliveries.read">
            <DeliveryNotesContent />
        </PermissionGuard>
    )
}

function DeliveryNotesContent() {
    const { currentLocationId } = useLocation()
    const { data: notes, isLoading } = useDeliveryNotes()
    const supabase = createClient()

    const handleDownload = async (noteId: string) => {
        const { data: note, error } = await supabase
            .from('delivery_notes')
            .select(`
                *,
                customers (
                    id,
                    name,
                    customer_code
                ),
                sales_orders (order_number),
                delivery_note_items (
                    *,
                    products (
                        id,
                        name,
                        sku,
                        uom_id
                    )
                )
            `)
            .eq('id', noteId)
            .single()

        if (error || !note) {
            toast.error('Gagal mengunduh PDF surat jalan')
            return
        }

        const doc = createDeliveryNotePDF({
            delivery_note_number: note.delivery_note_number,
            delivery_date: formatDate(note.delivery_date),
            status: note.status,
            tracking_number: note.tracking_number,
            driver_name: note.driver_name,
            vehicle_number: note.vehicle_number,
            customer_name: note.customers?.name || 'Customer',
            customer_code: note.customers?.customer_code || '',
            order_number: note.sales_orders?.order_number || '',
            items: (note.delivery_note_items || []).map((item: any) => ({
                description: item.products?.name || 'Item',
                quantity_delivered: item.quantity_delivered,
            })),
            notes: note.notes,
        }, getCompanyInfo())

        doc.save(`DeliveryNote_${note.delivery_note_number}.pdf`)
    }

    const handlePrint = async (noteId: string) => {
        const { data: note, error } = await supabase
            .from('delivery_notes')
            .select(`
                *,
                customers (
                    id,
                    name,
                    customer_code
                ),
                sales_orders (order_number),
                delivery_note_items (
                    *,
                    products (
                        id,
                        name,
                        sku,
                        uom_id
                    )
                )
            `)
            .eq('id', noteId)
            .single()

        if (error || !note) {
            toast.error('Gagal mencetak surat jalan')
            return
        }

        const doc = createDeliveryNotePDF({
            delivery_note_number: note.delivery_note_number,
            delivery_date: formatDate(note.delivery_date),
            status: note.status,
            tracking_number: note.tracking_number,
            driver_name: note.driver_name,
            vehicle_number: note.vehicle_number,
            customer_name: note.customers?.name || 'Customer',
            customer_code: note.customers?.customer_code || '',
            order_number: note.sales_orders?.order_number || '',
            items: (note.delivery_note_items || []).map((item: any) => ({
                description: item.products?.name || 'Item',
                quantity_delivered: item.quantity_delivered,
            })),
            notes: note.notes,
        }, getCompanyInfo())

        doc.autoPrint()
        const url = doc.output('bloburl')
        window.open(url, '_blank', 'noopener,noreferrer')
    }

    const rows = useMemo(() => (notes || []).filter(note => {
        if (!currentLocationId) return true
        const locationId = (note as any).warehouse_location_id || (note as any).location_id
        return !locationId || locationId === currentLocationId
    }), [notes, currentLocationId])
    type Row = (typeof rows)[number]
    const doLabel = (s: string) => ({ confirmed: 'Menunggu Pengiriman', shipped: 'Terkirim - Menunggu Instalasi', delivered: 'Terkirim - Menunggu Instalasi', completed: 'Selesai' } as Record<string, string>)[s] || statusLabel(s)

    return (
        <AccurateList<Row>
            title="Surat Jalan"
            rows={rows}
            loading={isLoading}
            newHref="/dashboard/sales/deliveries/new"
            newLabel="Surat jalan baru"
            queryKeys={[['delivery-notes']]}
            exportName="Surat_Jalan"
            emptyText="Tidak ada surat jalan."
            rowHref={n => `/dashboard/sales/deliveries/${n.id}`}
            search={n => `${n.delivery_note_number} ${n.customers?.name || ''} ${n.sales_orders?.order_number || ''} ${n.driver_name || ''} ${n.vehicle_number || ''}`}
            defaultSort={{ key: 'delivery_date', order: 'desc' }}
            filters={[
                dateFilter<Row>('Tanggal', n => n.delivery_date),
                entityFilter<Row>('customer', 'Pelanggan', rows, n => (n as any).customer_id, n => n.customers?.name),
                fieldFilter<Row>('status', 'Status', ['draft', 'confirmed', 'shipped', 'delivered', 'completed', 'cancelled'], n => n.status),
            ]}
            columns={[
                { key: 'number', label: 'Nomor #', width: 'w-44', render: n => n.delivery_note_number, sort: n => n.delivery_note_number || '' },
                { key: 'delivery_date', label: 'Tanggal', width: 'w-32', render: n => formatDate(n.delivery_date), sort: n => new Date(n.delivery_date).getTime(), csv: n => formatDate(n.delivery_date) },
                { key: 'customer', label: 'Pelanggan', render: n => n.customers?.name || '-', sort: n => (n.customers?.name || '').toLowerCase() },
                { key: 'order', label: 'No. Pesanan', width: 'w-40', render: n => n.sales_orders?.order_number || '', sort: n => n.sales_orders?.order_number || '' },
                { key: 'driver', label: 'Pengemudi / Kendaraan', width: 'w-56', optional: true, render: n => [n.driver_name, n.vehicle_number].filter(Boolean).join(' / ') || '-', sort: n => n.driver_name || '' },
                { key: 'status', label: 'Status', width: 'w-60', render: n => <StatusBy status={n.status} label={doLabel(n.status)} />, sort: n => doLabel(n.status), csv: n => doLabel(n.status) },
            ]}
            rowActions={n => [
                { label: 'Lihat', icon: <Truck className="h-4 w-4" />, href: `/dashboard/sales/deliveries/${n.id}` },
                { label: 'Cetak', icon: <Printer className="h-4 w-4" />, onClick: () => handlePrint(n.id) },
                { label: 'Unduh PDF', icon: <Download className="h-4 w-4" />, onClick: () => handleDownload(n.id) },
            ]}
        />
    )
}
