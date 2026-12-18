'use client'

import { AccurateList, StatusBy, dateFilter, entityFilter, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useVendorBills, useApproveVendorBill, useCancelVendorBill } from '@/lib/queries/vendor-bills'
import { useCreatePaymentVoucher } from '@/lib/queries/payment-vouchers'
import { useBankAccounts } from '@/lib/queries/bank-accounts'
import { PermissionGuard } from '@/components/permission-guard'
import { CheckCircle, Pencil, CreditCard, XCircle, Eye, Banknote } from 'lucide-react'
import { formatDate, formatCurrency, formatNumber } from '@/lib/utils'
import { VendorBill } from '@/lib/types/database'
import { statusLabel } from '@/lib/status-labels'

export default function VendorBillsPage() {
    return (
        <PermissionGuard permission="accounting.vendor_bills.read">
            <VendorBillsContent />
        </PermissionGuard>
    )
}

function VendorBillsContent() {
    const { data: bills, isLoading } = useVendorBills()
    const { data: bankAccounts } = useBankAccounts()
    const approveBill = useApproveVendorBill()
    const cancelBill = useCancelVendorBill()
    const createPayment = useCreatePaymentVoucher()

    // Payment dialog state
    const [billToCancel, setBillToCancel] = useState<{ id: string; number: string } | null>(null)
    const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
    const [selectedBill, setSelectedBill] = useState<(VendorBill & { vendors?: { name: string } }) | null>(null)
    const [paymentForm, setPaymentForm] = useState({
        paymentMethod: 'BANK_TRANSFER' as 'CASH' | 'BANK_TRANSFER' | 'CHEQUE',
        bankAccountId: '',
        amount: 0,
        referenceNumber: '',
        paymentDate: new Date().toISOString().split('T')[0]
    })

    const openPaymentDialog = (bill: any) => {
        setSelectedBill(bill)
        setPaymentForm({
            paymentMethod: 'BANK_TRANSFER',
            bankAccountId: bankAccounts?.[0]?.id || '',
            amount: bill.amount_due,
            referenceNumber: '',
            paymentDate: new Date().toISOString().split('T')[0]
        })
        setPaymentDialogOpen(true)
    }

    const handleCreatePayment = async () => {
        if (!selectedBill) return

        await createPayment.mutateAsync({
            vendorId: selectedBill.vendor_id,
            bankAccountId: paymentForm.paymentMethod !== 'CASH' ? paymentForm.bankAccountId : undefined,
            paymentDate: paymentForm.paymentDate,
            paymentMethod: paymentForm.paymentMethod,
            amount: paymentForm.amount,
            referenceNumber: paymentForm.referenceNumber || undefined,
            billAllocations: [{
                bill_id: selectedBill.id,
                amount_allocated: paymentForm.amount
            }]
        })

        setPaymentDialogOpen(false)
        setSelectedBill(null)
    }

    type Row = NonNullable<typeof bills>[number]
    const rows = bills || []
    const totalDue = rows.reduce((sum, b) => sum + Number(b.amount_due || 0), 0)
    const unpaidCount = rows.filter(b => b.payment_status === 'unpaid').length
    const overdueCount = rows.filter(b => b.payment_status === 'overdue').length
    const billLabel = (st: string) => (st === 'goods_received' ? 'Barang Diterima' : statusLabel(st))

    return (
        <>
            <AccurateList<Row>
                title="Faktur Pembelian"
                rows={rows}
                loading={isLoading}
                newHref="/dashboard/accounting/vendor-bills/new"
                newLabel="Faktur pembelian baru"
                queryKeys={[['vendor-bills']]}
                exportName="Faktur_Pembelian"
                emptyText="Tagihan tidak ditemukan"
                rowHref={b => `/dashboard/accounting/vendor-bills/${b.id}`}
                search={b => `${b.bill_number} ${(b as any).vendors?.name || ''} ${(b as any).goods_receipts?.grn_number || ''}`}
                defaultSort={{ key: 'bill_date', order: 'desc' }}
                toolbarExtra={
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-600">
                        <span>Total utang: <b className="tabular-nums text-slate-900">{formatCurrency(totalDue)}</b></span>
                        <span>Belum dibayar: <b className="text-slate-900">{unpaidCount}</b></span>
                        <span>Lewat jatuh tempo: <b className={overdueCount ? 'text-red-600' : 'text-slate-900'}>{overdueCount}</b></span>
                    </div>
                }
                filters={[
                    dateFilter<Row>('Tanggal', b => b.bill_date),
                    entityFilter<Row>('vendor', 'Pemasok', rows, b => b.vendor_id, b => (b as any).vendors?.name),
                    fieldFilter<Row>('status', 'Status', ['draft', 'approved', 'posted', 'goods_received', 'cancelled'], b => b.status),
                    fieldFilter<Row>('pay', 'Pembayaran', ['unpaid', 'partial', 'paid', 'overdue'], b => b.payment_status),
                ]}
                columns={[
                    { key: 'bill_number', label: 'Nomor #', width: 'w-44', render: b => b.bill_number, sort: b => b.bill_number || '' },
                    { key: 'bill_date', label: 'Tanggal', width: 'w-32', render: b => formatDate(b.bill_date), sort: b => new Date(b.bill_date).getTime(), csv: b => formatDate(b.bill_date) },
                    { key: 'vendor', label: 'Pemasok', render: b => (b as any).vendors?.name || '-', sort: b => ((b as any).vendors?.name || '').toLowerCase() },
                    { key: 'grn', label: 'No. GRN', width: 'w-40', optional: true, render: b => (b as any).goods_receipts?.grn_number || '', sort: b => (b as any).goods_receipts?.grn_number || '' },
                    { key: 'due_date', label: 'Jatuh Tempo', width: 'w-32', optional: true, render: b => formatDate(b.due_date), sort: b => new Date(b.due_date).getTime(), csv: b => formatDate(b.due_date) },
                    { key: 'status', label: 'Status', width: 'w-40', render: b => <StatusBy status={b.status} label={billLabel(b.status)} />, sort: b => billLabel(b.status), csv: b => billLabel(b.status) },
                    { key: 'pay', label: 'Pembayaran', width: 'w-36', optional: true, render: b => <StatusBy status={b.payment_status} />, sort: b => b.payment_status || '', csv: b => statusLabel(b.payment_status) },
                    { key: 'total_amount', label: 'Total', width: 'w-40', align: 'right', render: b => formatNumber(b.total_amount, 0), sort: b => Number(b.total_amount || 0), csv: b => b.total_amount },
                    { key: 'amount_due', label: 'Sisa', width: 'w-40', align: 'right', render: b => formatNumber(b.amount_due, 0), sort: b => Number(b.amount_due || 0), csv: b => b.amount_due },
                ]}
                rowActions={b => {
                    const isPayable = ['approved', 'posted', 'goods_received'].includes(b.status)
                    const items: AccAction[] = [{ label: 'Lihat rincian', icon: <Eye className="h-4 w-4" />, href: `/dashboard/accounting/vendor-bills/${b.id}` }]
                    if (b.status === 'draft') {
                        items.push({ label: 'Setujui & Posting', icon: <CheckCircle className="h-4 w-4" />, disabled: approveBill.isPending, onClick: () => approveBill.mutate(b.id) })
                        items.push({ label: 'Ubah', icon: <Pencil className="h-4 w-4" />, href: `/dashboard/accounting/vendor-bills/${b.id}/edit` })
                    }
                    if ((b as any).goods_receipts?.id) {
                        items.push({ label: 'Lihat GRN', icon: <Eye className="h-4 w-4" />, href: `/dashboard/purchases/grn/${(b as any).goods_receipts.id}` })
                    }
                    if (b.vendor_id) {
                        items.push({ label: 'Lihat pemasok', icon: <Eye className="h-4 w-4" />, href: `/dashboard/vendors/${b.vendor_id}` })
                    }
                    items.push({ label: 'Bayar', icon: <CreditCard className="h-4 w-4" />, disabled: !(isPayable && b.amount_due > 0), onClick: () => openPaymentDialog(b) })
                    if (b.status !== 'draft' && b.status !== 'cancelled') {
                        items.push({ label: 'Batalkan tagihan', icon: <XCircle className="h-4 w-4" />, danger: true, onClick: () => setBillToCancel({ id: b.id, number: b.bill_number }) })
                    }
                    return items
                }}
            />

            <AlertDialog open={!!billToCancel} onOpenChange={open => !open && setBillToCancel(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Batalkan Faktur Pembelian?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Ini akan membatalkan tagihan <strong>{billToCancel?.number}</strong> dan membuat jurnal pembalik. Tindakan ini tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Pertahankan Tagihan</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => { if (billToCancel) cancelBill.mutate(billToCancel.id); setBillToCancel(null) }}
                            className="bg-red-600 hover:bg-red-700"
                        >
                            Batalkan Tagihan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>


            {/* Make Payment Dialog */}
            <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
                <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Banknote className="h-5 w-5" />
                            Bayar
                        </DialogTitle>
                        <DialogDescription>
                            Buat bukti pembayaran untuk {selectedBill?.bill_number}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedBill && (
                        <div className="space-y-4">
                            {/* Bill Info */}
                            <div className="p-4 bg-slate-50 rounded-lg space-y-2">
                                <div className="flex justify-between">
                                    <span className="text-sm text-slate-600">Pemasok</span>
                                    <span className="font-medium">{(selectedBill as any).vendors?.name}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-sm text-slate-600">Total Tagihan</span>
                                    <span className="font-mono">{formatCurrency(selectedBill.total_amount)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-sm text-slate-600">Sisa Tagihan</span>
                                    <span className="font-mono font-bold text-red-600">{formatCurrency(selectedBill.amount_due)}</span>
                                </div>
                            </div>

                            {/* Payment Form */}
                            <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="paymentDate">Tanggal Pembayaran</Label>
                                        <Input
                                            id="paymentDate"
                                            type="date"
                                            value={paymentForm.paymentDate}
                                            onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="paymentMethod">Metode Pembayaran</Label>
                                        <Select
                                            value={paymentForm.paymentMethod}
                                            onValueChange={(value: 'CASH' | 'BANK_TRANSFER' | 'CHEQUE') =>
                                                setPaymentForm({ ...paymentForm, paymentMethod: value })
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="CASH">Tunai</SelectItem>
                                                <SelectItem value="BANK_TRANSFER">Transfer Bank</SelectItem>
                                                <SelectItem value="CHEQUE">Cek/Giro</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                {paymentForm.paymentMethod !== 'CASH' && (
                                    <div className="space-y-2">
                                        <Label htmlFor="bankAccount">Rekening Bank</Label>
                                        <Select
                                            value={paymentForm.bankAccountId}
                                            onValueChange={(value) => setPaymentForm({ ...paymentForm, bankAccountId: value })}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Pilih rekening bank" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {bankAccounts?.map((account: any) => (
                                                    <SelectItem key={account.id} value={account.id}>
                                                        {account.account_name} - {account.account_number}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <Label htmlFor="amount">Jumlah (Rp)</Label>
                                    <Input
                                        id="amount"
                                        type="number"
                                        value={paymentForm.amount}
                                        onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
                                        max={selectedBill.amount_due}
                                    />
                                    <p className="text-xs text-slate-500">
                                        Maks: {formatCurrency(selectedBill.amount_due)}
                                    </p>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="referenceNumber">Nomor Referensi (Opsional)</Label>
                                    <Input
                                        id="referenceNumber"
                                        placeholder="No. Cek/Giro, ID Transaksi, dll."
                                        value={paymentForm.referenceNumber}
                                        onChange={(e) => setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setPaymentDialogOpen(false)}>
                            Batal
                        </Button>
                        <Button
                            onClick={handleCreatePayment}
                            disabled={createPayment.isPending || !paymentForm.amount}
                            className="bg-green-600 hover:bg-green-700"
                        >
                            {createPayment.isPending ? 'Memproses...' : 'Buat Bukti Pembayaran'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
                </>
    )
}
