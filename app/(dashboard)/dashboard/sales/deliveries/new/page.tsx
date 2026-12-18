'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { FileText, NotebookPen, Truck } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectEmpty, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { format } from 'date-fns'
import { useCreateDeliveryNote } from '@/lib/queries/delivery-notes'
import { useConfirmDeliveryNote, useUsersByRole, DRIVER_ROLE_CODES, MECHANIC_ROLE_CODES } from '@/lib/queries/sales-workflow'
import { useSalesOrders, useSalesOrder } from '@/lib/queries/sales-orders'
import { toast } from 'sonner'
import { MethodFields, type Shipping } from '@/components/delivery/method-fields'
import { createClient } from '@/lib/supabase/client'
import { DocTabs, SideTabs, SplitSave, TotalBox } from '@/components/erp/accurate-ui'
import { Combobox } from '@/components/erp/combobox'
import { formatNumber } from '@/lib/utils'

export default function NewDeliveryNotePage() {
    const router = useRouter()
    const searchParams = useSearchParams()

    // If order_id is passed, pre-select it
    const preSelectedOrderId = searchParams.get('order_id')

    const createDeliveryNote = useCreateDeliveryNote()
    const confirmDelivery = useConfirmDeliveryNote()
    const { data: drivers } = useUsersByRole(DRIVER_ROLE_CODES)
    const { data: mechanics } = useUsersByRole(MECHANIC_ROLE_CODES)
    const [driverId, setDriverId] = useState('')
    const [mechanicId, setMechanicId] = useState('')
    const [ship, setShip] = useState<Shipping>({ method: 'INTERNAL', courierName: '', needsInstallation: true })
    const external = ship.method === 'EXTERNAL'
    const { data: orders } = useSalesOrders()
    const supabase = createClient()

    const [selectedOrderId, setSelectedOrderId] = useState(preSelectedOrderId || '')
    const [deliveryDate, setDeliveryDate] = useState(format(new Date(), 'yyyy-MM-dd'))
    const [vehicleNumber, setVehicleNumber] = useState('')
    const [driverName, setDriverName] = useState('')
    const [trackingNumber, setTrackingNumber] = useState('')
    const [notes, setNotes] = useState('')
    const [section, setSection] = useState<'rincian' | 'pengiriman' | 'catatan'>('rincian')

    // Fetch details of selected order to populate items
    const { data: selectedOrder } = useSalesOrder(selectedOrderId)

    const [itemsToDeliver, setItemsToDeliver] = useState<{
        sales_order_item_id: string
        product_id: string
        product_name: string
        quantity_ordered: number
        quantity_already_delivered: number
        quantity_to_deliver: number
    }[]>([])

    // Populate items when order selection changes
    useEffect(() => {
        if (!selectedOrder) return

        const loadDeliveredQuantities = async () => {
            const { data, error } = await supabase
                .from('delivery_note_items')
                .select('sales_order_item_id, quantity_delivered, delivery_notes!inner(sales_order_id)')
                .eq('delivery_notes.sales_order_id', selectedOrder.id)
                .neq('delivery_notes.status', 'cancelled')

            if (error) {
                console.warn('Failed to load delivered quantities:', error)
            }

            const deliveredByItem = (data || []).reduce((acc: Record<string, number>, row: any) => {
                const current = acc[row.sales_order_item_id] || 0
                acc[row.sales_order_item_id] = current + Number(row.quantity_delivered || 0)
                return acc
            }, {})

            const items = selectedOrder.sales_order_items.map(item => {
                const ordered = Number(item.quantity || 0)
                const delivered = Number(deliveredByItem[item.id] || 0)
                const remaining = Math.max(ordered - delivered, 0)

                return {
                    sales_order_item_id: item.id,
                    product_id: item.product_id,
                    product_name: item.products?.name || 'Unknown Product',
                    quantity_ordered: ordered,
                    quantity_already_delivered: delivered,
                    quantity_to_deliver: remaining
                }
            })

            setItemsToDeliver(items)
        }

        loadDeliveredQuantities()
    }, [selectedOrder, supabase])

    const updateQuantity = (itemId: string, qty: number) => {
        setItemsToDeliver(prev => prev.map(item =>
            item.sales_order_item_id === itemId ? { ...item, quantity_to_deliver: qty } : item
        ))
    }

    const handleSubmit = async (confirm: boolean) => {
        if (!selectedOrderId || !selectedOrder) {
            toast.error('Silakan pilih pesanan penjualan')
            return
        }

        const validItems = itemsToDeliver.filter(i => i.quantity_to_deliver > 0)

        if (validItems.length === 0) {
            toast.error('Isi kuantitas kirim untuk minimal satu barang')
            return
        }
        if (validItems.some(i => i.quantity_to_deliver > i.quantity_ordered - i.quantity_already_delivered)) {
            toast.error('Kuantitas kirim melebihi sisa pesanan')
            return
        }
        if (confirm && external && !ship.courierName.trim()) {
            toast.error('Isi nama ekspedisi')
            return
        }
        if (confirm && !external && !driverId) {
            toast.error('Pilih pengirim sebelum mengonfirmasi DO')
            return
        }
        if (confirm && !external && ship.needsInstallation && !mechanicId) {
            toast.error('Pilih mekanik yang akan melakukan instalasi')
            return
        }

        try {
            const note = await createDeliveryNote.mutateAsync({
                sales_order_id: selectedOrderId,
                customer_id: selectedOrder.customer_id,
                delivery_date: deliveryDate,
                vehicle_number: vehicleNumber,
                driver_name: driverName,
                tracking_number: trackingNumber,
                notes,
                delivery_method: ship.method,
                courier_name: external ? ship.courierName.trim() : null,
                needs_installation: ship.needsInstallation,
                items: validItems.map(i => ({
                    sales_order_item_id: i.sales_order_item_id,
                    product_id: i.product_id,
                    quantity_delivered: i.quantity_to_deliver
                }))
            })
            if (confirm) {
                await confirmDelivery.mutateAsync({ deliveryNoteId: note.id, driverId, mechanicId, trackingNumber, ...ship })
            }
            router.push('/dashboard/sales/deliveries')
        } catch (error) {
            // Error handled by mutation
        }
    }

    const unfulfilledOrders = orders?.filter(o => ['confirmed', 'processing', 'shipped'].includes(o.status))

    const orderOptions = useMemo(() => (unfulfilledOrders || []).map(o => ({
        value: o.id,
        label: o.customers?.name || 'Tanpa nama pelanggan',
        right: o.order_number,
        sub: format(new Date(o.order_date), 'dd/MM/yyyy'),
        keywords: `${o.order_number} ${o.customers?.name || ''}`,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    })), [orders])

    const lbl = 'text-[15px] text-slate-700'
    const req = <span className="ml-1 text-red-500">*</span>
    const inputCls = 'h-10 rounded border-slate-300 bg-white text-[15px] shadow-none'
    const listHref = '/dashboard/sales/deliveries'
    const busy = createDeliveryNote.isPending || confirmDelivery.isPending
    const canSave = !!selectedOrderId && !busy
    const totalToDeliver = itemsToDeliver.reduce((sum, i) => sum + (Number(i.quantity_to_deliver) || 0), 0)
    const totalOrdered = itemsToDeliver.reduce((sum, i) => sum + i.quantity_ordered, 0)

    return (
        <div className="-m-3 flex min-h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <DocTabs listHref={listHref} closeHref={listHref} title="Data Baru" />

            <div className="grid shrink-0 items-start gap-x-8 gap-y-3 border-b border-slate-200 px-4 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
                <div className="space-y-3">
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Pesanan{req}</span>
                        <Combobox
                            options={orderOptions}
                            value={selectedOrderId}
                            onChange={id => setSelectedOrderId(id)}
                            placeholder="Cari/Pilih Pesanan Penjualan..."
                            emptyText="Belum ada pesanan berstatus dikonfirmasi"
                            className="[&>div:first-child]:h-10"
                            inputClassName="text-[15px]"
                        />
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Tanggal{req}</span>
                        <Input className={inputCls + ' max-w-[14rem]'} type="date" value={deliveryDate} onChange={e => setDeliveryDate(e.target.value)} />
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>No DO #{req}</span>
                        <Input className={inputCls + ' bg-slate-100 font-mono'} readOnly tabIndex={-1} value="(Otomatis)" />
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>No. Resi</span>
                        <Input className={inputCls} value={trackingNumber} onChange={e => setTrackingNumber(e.target.value)} placeholder="Opsional" />
                    </div>
                    {selectedOrder && (
                        <div className="grid grid-cols-[8rem_1fr] items-start gap-2 text-[14px]">
                            <span className={lbl}>Alamat</span>
                            <span className="text-slate-600">{selectedOrder.delivery_address || 'Alamat belum diisi'}</span>
                        </div>
                    )}
                </div>

                <div className="flex flex-col items-end gap-2">
                    <SplitSave
                        title="Simpan & konfirmasi DO"
                        saving={busy}
                        disabled={!canSave}
                        onSave={() => handleSubmit(true)}
                        items={[
                            { label: 'Simpan & Konfirmasi DO', onClick: () => handleSubmit(true), disabled: !canSave },
                            { label: 'Simpan sebagai Draf', onClick: () => handleSubmit(false), disabled: !canSave },
                        ]}
                    />
                </div>
            </div>

            <div className="flex min-h-0 flex-1 bg-slate-50 px-3 pt-3">
                <SideTabs
                    value={section}
                    onChange={setSection}
                    items={[
                        { id: 'rincian', title: 'Barang yang Dikirim', icon: <FileText className="h-5 w-5" /> },
                        { id: 'pengiriman', title: 'Pengiriman', icon: <Truck className="h-5 w-5" /> },
                        { id: 'catatan', title: 'Catatan', icon: <NotebookPen className="h-5 w-5" /> },
                    ]}
                />
                <div className="flex min-w-0 flex-1 flex-col rounded border border-slate-300 bg-white">
                    {section === 'rincian' && (
                        <>
                            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
                                <span className="text-[13px] text-slate-500">{itemsToDeliver.length ? `${itemsToDeliver.length} baris` : ''}</span>
                                <h2 className="text-xl text-slate-800">Barang yang Dikirim{req}</h2>
                            </div>
                            <div className="acc-scroll min-h-0 flex-1 overflow-auto">
                                <table className="w-full min-w-[720px] border-collapse text-[15px]">
                                    <thead>
                                        <tr className="bg-[var(--acc-head)] text-[13px] text-white">
                                            <th className="w-10 px-2 py-2.5" />
                                            <th className="px-3 py-2.5 text-left font-semibold">Nama Barang &amp; Jasa</th>
                                            <th className="w-28 px-3 py-2.5 text-right font-semibold">Dipesan</th>
                                            <th className="w-28 px-3 py-2.5 text-right font-semibold">Terkirim</th>
                                            <th className="w-28 px-3 py-2.5 text-right font-semibold">Sisa</th>
                                            <th className="w-36 px-3 py-2.5 text-right font-semibold">Dikirim Sekarang</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {!selectedOrderId ? (
                                            <tr><td colSpan={6} className="h-28 text-center text-slate-500">Belum ada data. Pilih pesanan penjualan untuk menampilkan barangnya.</td></tr>
                                        ) : itemsToDeliver.length === 0 ? (
                                            <tr><td colSpan={6} className="h-28 text-center text-slate-500">Memuat rincian...</td></tr>
                                        ) : itemsToDeliver.map((item, i) => {
                                            const remaining = item.quantity_ordered - item.quantity_already_delivered
                                            const over = item.quantity_to_deliver > remaining
                                            return (
                                                <tr key={item.sales_order_item_id} className="border-b border-slate-200 hover:bg-[var(--acc-row-hover)]">
                                                    <td className="px-2 py-2 text-center text-xs text-slate-400">{i + 1}</td>
                                                    <td className="px-3 py-2">{item.product_name}</td>
                                                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(item.quantity_ordered)}</td>
                                                    <td className="px-3 py-2 text-right tabular-nums text-slate-500">{formatNumber(item.quantity_already_delivered)}</td>
                                                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(remaining)}</td>
                                                    <td className="px-3 py-1.5">
                                                        <Input type="number" min={0} max={remaining} step="0.001" className={`h-8 text-right ${over ? 'border-red-500 text-red-600' : ''}`} value={item.quantity_to_deliver} onChange={e => updateQuantity(item.sales_order_item_id, parseFloat(e.target.value) || 0)} />
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}

                    {section === 'pengiriman' && (
                        <div className="max-w-xl space-y-4 p-5">
                            <h2 className="text-xl text-slate-800">Pengiriman</h2>
                            <MethodFields value={ship} onChange={setShip} />
                            {!external && (
                                <div className="space-y-2">
                                    <Label>Pengirim *</Label>
                                    <Select value={driverId} onValueChange={setDriverId}>
                                        <SelectTrigger><SelectValue placeholder="Pilih pengirim" /></SelectTrigger>
                                        <SelectContent>
                                            {drivers?.length ? drivers.map(u => (
                                                <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>
                                            )) : <SelectEmpty>Belum ada pengguna berperan Pengirim (Pengaturan → Pengguna)</SelectEmpty>}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                            {ship.needsInstallation && (
                                <div className="space-y-2">
                                    <Label>Mekanik (instalasi) {external ? '(opsional)' : '*'}</Label>
                                    <Select value={mechanicId} onValueChange={setMechanicId}>
                                        <SelectTrigger><SelectValue placeholder="Pilih mekanik" /></SelectTrigger>
                                        <SelectContent>
                                            {mechanics?.length ? mechanics.map(u => (
                                                <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>
                                            )) : <SelectEmpty>Belum ada pengguna berperan Mekanik (Pengaturan → Pengguna)</SelectEmpty>}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Nama Pengemudi</Label>
                                    <Input value={driverName} onChange={e => setDriverName(e.target.value)} placeholder="Opsional" />
                                </div>
                                <div className="space-y-2">
                                    <Label>No. Kendaraan</Label>
                                    <Input value={vehicleNumber} onChange={e => setVehicleNumber(e.target.value)} placeholder="Opsional" />
                                </div>
                            </div>
                            <p className="text-xs text-slate-500">
                                Setelah dikonfirmasi, stok berkurang. Bukti kirim diisi pengirim lewat aplikasi, atau manual oleh admin di halaman DO.
                            </p>
                        </div>
                    )}

                    {section === 'catatan' && (
                        <div className="space-y-2 p-5">
                            <h2 className="text-xl text-slate-800">Catatan</h2>
                            <Textarea rows={6} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Instruksi pengiriman..." className="text-[15px]" />
                        </div>
                    )}
                </div>
            </div>

            <div className="flex shrink-0 justify-end bg-slate-50 px-3 py-3">
                <div className="flex w-full max-w-xl flex-wrap rounded border border-slate-300 bg-white">
                    <TotalBox label="Total Dipesan">{formatNumber(totalOrdered)}</TotalBox>
                    <TotalBox label="Dikirim Sekarang" strong>{formatNumber(totalToDeliver)}</TotalBox>
                </div>
            </div>
        </div>
    )
}
