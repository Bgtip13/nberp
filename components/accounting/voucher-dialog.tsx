'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Combobox } from '@/components/erp/combobox'
import { useBankAccounts } from '@/lib/queries/bank-accounts'
import { useVendors } from '@/lib/queries/vendors'
import { useCustomers } from '@/lib/queries/customers'
import { useVendorBills } from '@/lib/queries/vendor-bills'
import { useCustomerInvoices } from '@/lib/queries/customer-invoices-accounting'
import { useCreatePaymentVoucher } from '@/lib/queries/payment-vouchers'
import { useCreateReceiptVoucher } from '@/lib/queries/receipt-vouchers'
import { formatCurrency, formatDate, formatNumber } from '@/lib/utils'

type Method = 'CASH' | 'BANK_TRANSFER' | 'CHEQUE'

/**
 * Dialog tambah Bukti Pembayaran (ke pemasok) atau Bukti Penerimaan (dari pelanggan).
 * Jumlah bisa dialokasikan ke tagihan/faktur yang masih terbuka; sisanya tercatat sebagai uang muka.
 */
export function VoucherDialog({
    kind, open, onOpenChange, initialPartyId,
}: { kind: 'payment' | 'receipt'; open: boolean; onOpenChange: (open: boolean) => void; initialPartyId?: string }) {
    const isPayment = kind === 'payment'
    const today = () => new Date().toISOString().split('T')[0]

    const { data: banks } = useBankAccounts()
    const { data: vendors } = useVendors()
    const { data: customers } = useCustomers()
    const { data: bills, isLoading: loadingBills, isError: billsError } = useVendorBills()
    const { data: invoices, isLoading: loadingInvoices, isError: invoicesError } = useCustomerInvoices()
    const createPayment = useCreatePaymentVoucher()
    const createReceipt = useCreateReceiptVoucher()

    const [partyId, setPartyId] = useState('')
    const [date, setDate] = useState(today())
    const [method, setMethod] = useState<Method>('BANK_TRANSFER')
    const [bankId, setBankId] = useState('')
    const [amount, setAmount] = useState('')
    const [reference, setReference] = useState('')
    const [notes, setNotes] = useState('')
    const [alloc, setAlloc] = useState<Record<string, string>>({})
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        if (!open) return
        setPartyId(initialPartyId || ''); setDate(today()); setMethod('BANK_TRANSFER'); setAmount(''); setReference(''); setNotes(''); setAlloc({})
    }, [open, initialPartyId])

    useEffect(() => {
        if (open && !bankId && banks?.length) setBankId(banks[0].id)
    }, [open, banks, bankId])

    const partyOptions = useMemo(() => {
        const list: any[] = (isPayment ? vendors : customers) || []
        return list.map(p => ({
            value: p.id,
            label: p.name,
            right: isPayment ? (p.vendor_code || p.code) : p.customer_code,
            keywords: `${p.name} ${p.vendor_code || ''} ${p.code || ''} ${p.customer_code || ''}`,
        }))
    }, [isPayment, vendors, customers])

    // Semua dokumen milik pihak terpilih yang masih punya sisa, lalu dipisah: bisa dialokasikan atau belum
    type Doc = { id: string; number: string; date: string; due: number; payable: boolean; note?: string }
    const { openDocs, blockedDocs, otherCount } = useMemo(() => {
        const empty = { openDocs: [] as Doc[], blockedDocs: [] as Doc[], otherCount: 0 }
        if (!partyId) return empty
        const docs: Doc[] = []
        let other = 0
        if (isPayment) {
            for (const b of ((bills as any[]) || [])) {
                if (b.vendor_id !== partyId) continue
                const due = Number(b.amount_due ?? (Number(b.total_amount || 0) - Number(b.amount_paid || 0)))
                if (b.status === 'cancelled' || due <= 0) { other++; continue }
                const payable = ['approved', 'posted', 'goods_received'].includes(b.status)
                docs.push({ id: b.id, number: b.bill_number, date: b.bill_date, due, payable, note: payable ? undefined : 'Draf: setujui dulu di Faktur Pembelian' })
            }
        } else {
            for (const i of ((invoices as any[]) || [])) {
                if (i.customer_id !== partyId) continue
                const due = Number(i.amount_due ?? (Number(i.total_amount || 0) - Number(i.amount_received || 0)))
                if (i.status === 'cancelled' || due <= 0) { other++; continue }
                const payable = i.status !== 'draft'
                docs.push({ id: i.id, number: i.invoice_number, date: i.invoice_date, due, payable, note: payable ? undefined : 'Draf: terbitkan dulu di Faktur Penjualan' })
            }
        }
        const byDate = (x: Doc, y: Doc) => new Date(x.date).getTime() - new Date(y.date).getTime()
        return { openDocs: docs.filter(d => d.payable).sort(byDate), blockedDocs: docs.filter(d => !d.payable).sort(byDate), otherCount: other }
    }, [isPayment, partyId, bills, invoices])
    const loadingDocs = isPayment ? loadingBills : loadingInvoices
    const docsError = isPayment ? billsError : invoicesError

    const total = Number(amount) || 0
    const allocated = Object.values(alloc).reduce((s, v) => s + (Number(v) || 0), 0)

    const autoAllocate = () => {
        let left = total
        const next: Record<string, string> = {}
        for (const d of openDocs) {
            if (left <= 0) break
            const take = Math.min(left, d.due)
            next[d.id] = String(take)
            left -= take
        }
        setAlloc(next)
    }

    const submit = async () => {
        if (!partyId) return toast.error(isPayment ? 'Pilih pemasok' : 'Pilih pelanggan')
        if (total <= 0) return toast.error('Jumlah harus lebih dari 0')
        if (method !== 'CASH' && !bankId) return toast.error('Pilih rekening bank')
        if (allocated > total + 0.0001) return toast.error('Total alokasi melebihi jumlah')
        for (const d of openDocs) {
            if ((Number(alloc[d.id]) || 0) > d.due + 0.0001) return toast.error(`Alokasi untuk ${d.number} melebihi sisa ${formatNumber(d.due, 0)}`)
        }
        const allocations = openDocs.filter(d => Number(alloc[d.id]) > 0).map(d => ({ id: d.id, amount: Number(alloc[d.id]) }))
        setSaving(true)
        try {
            if (isPayment) {
                await createPayment.mutateAsync({
                    vendorId: partyId,
                    bankAccountId: method !== 'CASH' ? bankId : undefined,
                    paymentDate: date,
                    paymentMethod: method,
                    amount: total,
                    referenceNumber: reference || undefined,
                    notes: notes || undefined,
                    billAllocations: allocations.map(a => ({ bill_id: a.id, amount_allocated: a.amount })),
                })
            } else {
                await createReceipt.mutateAsync({
                    customerId: partyId,
                    bankAccountId: method !== 'CASH' ? bankId : undefined,
                    receiptDate: date,
                    receiptMethod: method,
                    amount: total,
                    notes: notes || undefined,
                    invoiceAllocations: allocations.map(a => ({ invoice_id: a.id, amount_allocated: a.amount })),
                })
            }
            onOpenChange(false)
        } catch {
            // pesan galat sudah ditampilkan oleh hook
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[640px]">
                <DialogHeader>
                    <DialogTitle>{isPayment ? 'Bukti Pembayaran Baru' : 'Bukti Penerimaan Baru'}</DialogTitle>
                    <DialogDescription>
                        {isPayment ? 'Catat pembayaran ke pemasok.' : 'Catat penerimaan dari pelanggan.'} Bukti otomatis diposting ke Buku Besar.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="space-y-2">
                        <Label>{isPayment ? 'Pemasok' : 'Pelanggan'} <span className="text-red-500">*</span></Label>
                        <Combobox
                            options={partyOptions}
                            value={partyId}
                            onChange={id => { setPartyId(id); setAlloc({}) }}
                            placeholder={isPayment ? 'Cari/Pilih Pemasok...' : 'Cari/Pilih Pelanggan...'}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Tanggal <span className="text-red-500">*</span></Label>
                            <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label>Metode</Label>
                            <Select value={method} onValueChange={(v: Method) => setMethod(v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="CASH">Tunai</SelectItem>
                                    <SelectItem value="BANK_TRANSFER">Transfer Bank</SelectItem>
                                    <SelectItem value="CHEQUE">Cek/Giro</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {method !== 'CASH' && (
                        <div className="space-y-2">
                            <Label>Rekening Bank <span className="text-red-500">*</span></Label>
                            <Select value={bankId} onValueChange={setBankId}>
                                <SelectTrigger><SelectValue placeholder="Pilih rekening" /></SelectTrigger>
                                <SelectContent>
                                    {(banks || []).map(b => (
                                        <SelectItem key={b.id} value={b.id}>{b.account_name}{b.account_number ? ` - ${b.account_number}` : ''}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    <div className={isPayment ? 'grid grid-cols-2 gap-4' : ''}>
                        <div className="space-y-2">
                            <Label>Jumlah <span className="text-red-500">*</span></Label>
                            <Input type="number" min={0} value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" />
                        </div>
                        {isPayment && (
                            <div className="space-y-2">
                                <Label>No. Referensi</Label>
                                <Input value={reference} onChange={e => setReference(e.target.value)} placeholder="No. transfer / cek" />
                            </div>
                        )}
                    </div>

                    {partyId && (
                        <div className="space-y-2 rounded border border-slate-300">
                            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
                                <span className="text-sm font-medium text-slate-700">
                                    {isPayment ? 'Alokasi ke tagihan terbuka' : 'Alokasi ke faktur terbuka'}
                                </span>
                                <Button type="button" variant="outline" size="sm" onClick={autoAllocate} disabled={total <= 0 || openDocs.length === 0}>
                                    Alokasi otomatis
                                </Button>
                            </div>
                            {loadingDocs ? (
                                <p className="px-3 pb-3 text-sm text-slate-500">Memuat {isPayment ? 'tagihan' : 'faktur'}...</p>
                            ) : docsError ? (
                                <p className="px-3 pb-3 text-sm text-red-600">Gagal memuat {isPayment ? 'tagihan' : 'faktur'}. Tutup dialog lalu coba lagi.</p>
                            ) : openDocs.length === 0 && blockedDocs.length === 0 ? (
                                <p className="px-3 pb-3 text-sm text-slate-500">
                                    Tidak ada {isPayment ? 'tagihan' : 'faktur'} terbuka untuk {isPayment ? 'pemasok' : 'pelanggan'} ini
                                    {otherCount > 0 ? ` (${otherCount} sudah lunas atau dibatalkan)` : ''}. Jumlah dicatat sebagai uang muka.
                                </p>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {openDocs.map(d => (
                                        <div key={d.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                                            <div className="min-w-0 flex-1">
                                                <div className="font-medium">{d.number}</div>
                                                <div className="text-xs text-slate-500">{formatDate(d.date)} · Sisa {formatCurrency(d.due)}</div>
                                            </div>
                                            <Input
                                                className="h-8 w-36 text-right"
                                                type="number"
                                                min={0}
                                                max={d.due}
                                                value={alloc[d.id] ?? ''}
                                                onChange={e => setAlloc(a => ({ ...a, [d.id]: e.target.value }))}
                                                placeholder="0"
                                            />
                                        </div>
                                    ))}
                                    {blockedDocs.map(d => (
                                        <div key={d.id} className="flex items-center gap-3 bg-slate-50 px-3 py-2 text-sm text-slate-400">
                                            <div className="min-w-0 flex-1">
                                                <div className="font-medium">{d.number}</div>
                                                <div className="text-xs">{formatDate(d.date)} · Sisa {formatCurrency(d.due)} · {d.note}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div className="flex justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                                <span>Teralokasi</span>
                                <span className={allocated > total ? 'font-semibold text-red-600' : 'font-semibold'}>
                                    {formatCurrency(allocated)} dari {formatCurrency(total)}
                                </span>
                            </div>
                        </div>
                    )}

                    <div className="space-y-2">
                        <Label>Catatan</Label>
                        <Textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Opsional" />
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Batal</Button>
                    <Button onClick={submit} disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan & Posting'}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
