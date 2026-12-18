'use client'

import { AccurateList, StatusBy, dateFilter, entityFilter, fieldFilter } from '@/components/erp/accurate-list'
import { Button } from '@/components/ui/button'
import { useCustomerInvoices, useApproveCustomerInvoice } from '@/lib/queries/customer-invoices-accounting'
import { useCreateReceiptVoucher } from '@/lib/queries/receipt-vouchers'
import { useBankAccounts } from '@/lib/queries/bank-accounts'
import { PermissionGuard } from '@/components/permission-guard'
import { Eye, Download, Printer, CreditCard } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { formatDate, formatCurrency, formatNumber } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { generateInvoicePDF } from '@/lib/utils/export'
import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { getCompanyInfo } from '@/lib/company-info'
import { statusLabel } from '@/lib/status-labels'

export default function CustomerInvoicesPage() {
    return (
        <PermissionGuard permission="accounting.customer_invoices.read">
            <CustomerInvoicesContent />
        </PermissionGuard>
    )
}

function CustomerInvoicesContent() {
    const { data: invoices, isLoading } = useCustomerInvoices()
    const approveInvoice = useApproveCustomerInvoice()
    const createReceipt = useCreateReceiptVoucher()
    const { data: bankAccounts } = useBankAccounts()
    const supabase = createClient()
    const router = useRouter()
    const [paymentOpen, setPaymentOpen] = useState(false)
    const [selectedInvoice, setSelectedInvoice] = useState<any>(null)
    const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'CHEQUE'>('CASH')
    const [bankAccountId, setBankAccountId] = useState<string>('')
    const [paymentAmount, setPaymentAmount] = useState('')

    const handleDownload = async (invoiceId: string) => {
        const { data: invoice, error } = await supabase
            .from('customer_invoices_accounting')
            .select(`
                *,
                customers (
                    id,
                    name,
                    customer_code
                ),
                customer_invoice_items_accounting (*)
            `)
            .eq('id', invoiceId)
            .single()

        if (error || !invoice) {
            toast.error('Gagal mengunduh PDF faktur')
            return
        }

        const productIds = Array.from(new Set((invoice.customer_invoice_items_accounting || [])
            .map((item: any) => item.product_id)
            .filter(Boolean)))
        const { data: products } = productIds.length
            ? await supabase.from('products').select('id, name, sku').in('id', productIds)
            : { data: [] }
        const productsById = new Map((products || []).map((product: any) => [product.id, product]))

        generateInvoicePDF({
            invoice_number: invoice.invoice_number,
            invoice_date: formatDate(invoice.invoice_date),
            due_date: formatDate(invoice.due_date),
            customer_name: invoice.customers?.name || 'Customer',
            items: (invoice.customer_invoice_items_accounting || []).map((item: any) => ({
                description: productsById.get(item.product_id)?.name || item.description || 'Item',
                quantity: item.quantity,
                unit_price: item.unit_price,
                amount: item.line_total,
            })),
            subtotal: invoice.subtotal,
            tax_amount: invoice.tax_amount,
            total_amount: invoice.total_amount,
            notes: invoice.notes || undefined,
        }, getCompanyInfo(), {
            filename: `Invoice_${invoice.invoice_number}.pdf`,
        })
    }

    const handlePrint = async (invoiceId: string) => {
        const { data: invoice, error } = await supabase
            .from('customer_invoices_accounting')
            .select(`
                *,
                customers (
                    id,
                    name,
                    customer_code
                ),
                customer_invoice_items_accounting (*)
            `)
            .eq('id', invoiceId)
            .single()

        if (error || !invoice) {
            toast.error('Gagal mencetak faktur')
            return
        }

        const productIds = Array.from(new Set((invoice.customer_invoice_items_accounting || [])
            .map((item: any) => item.product_id)
            .filter(Boolean)))
        const { data: products } = productIds.length
            ? await supabase.from('products').select('id, name, sku').in('id', productIds)
            : { data: [] }
        const productsById = new Map((products || []).map((product: any) => [product.id, product]))

        const doc = generateInvoicePDF({
            invoice_number: invoice.invoice_number,
            invoice_date: formatDate(invoice.invoice_date),
            due_date: formatDate(invoice.due_date),
            customer_name: invoice.customers?.name || 'Customer',
            items: (invoice.customer_invoice_items_accounting || []).map((item: any) => ({
                description: productsById.get(item.product_id)?.name || item.description || 'Item',
                quantity: item.quantity,
                unit_price: item.unit_price,
                amount: item.line_total,
            })),
            subtotal: invoice.subtotal,
            tax_amount: invoice.tax_amount,
            total_amount: invoice.total_amount,
            notes: invoice.notes || undefined,
        }, getCompanyInfo())

        doc.autoPrint()
        const url = doc.output('bloburl')
        window.open(url, '_blank', 'noopener,noreferrer')
    }

    const openPayment = (invoice: any) => {
        setSelectedInvoice(invoice)
        setPaymentMethod('CASH')
        setBankAccountId('')
        setPaymentAmount(String(Number(invoice.amount_due || 0)))
        setPaymentOpen(true)
    }

    const submitPayment = async () => {
        if (!selectedInvoice) return
        const amountDue = Number(selectedInvoice.amount_due || 0)
        if (amountDue <= 0) {
            toast.error('Faktur ini sudah lunas')
            return
        }
        const amount = Number(paymentAmount || 0)
        if (!amount || amount <= 0) {
            toast.error('Masukkan jumlah yang valid')
            return
        }
        if (amount > amountDue) {
            toast.error('Jumlah pembayaran tidak boleh melebihi sisa tagihan')
            return
        }

        const input = {
            customerId: selectedInvoice.customer_id,
            bankAccountId: paymentMethod === 'CASH' ? undefined : (bankAccountId || undefined),
            receiptDate: new Date().toISOString().split('T')[0],
            receiptMethod: paymentMethod,
            amount,
            notes: `Payment received for ${selectedInvoice.invoice_number}`,
            invoiceAllocations: [{
                invoice_id: selectedInvoice.id,
                amount_allocated: amount
            }]
        }

        try {
            await createReceipt.mutateAsync(input)
            toast.success('Pembayaran berhasil dicatat')
            setPaymentOpen(false)
        } catch (error: any) {
            toast.error(error.message || 'Gagal mencatat pembayaran')
        }
    }

    const getStatusBadge = (status: string) => {
        const colors: Record<string, string> = {
            'draft': 'bg-yellow-100 text-yellow-800',
            'approved': 'bg-primary/10 text-primary',
            'posted': 'bg-green-100 text-green-800',
            'cancelled': 'bg-red-100 text-red-800'
        }
        return colors[status] || 'bg-gray-100 text-gray-800'
    }

    const getPaymentStatusBadge = (status: string) => {
        const colors: Record<string, string> = {
            'unpaid': 'bg-red-100 text-red-800',
            'partial': 'bg-yellow-100 text-yellow-800',
            'paid': 'bg-green-100 text-green-800',
            'overdue': 'bg-red-100 text-red-800'
        }
        return colors[status] || 'bg-gray-100 text-gray-800'
    }

    type Row = NonNullable<typeof invoices>[number]
    const rows = invoices || []
    const dueOf = (i: Row) => Number(i.amount_due ?? (i.total_amount || 0) - ((i as any).amount_received || 0))
    const totalDue = rows.reduce((sum, i) => sum + Number(i.amount_due || 0), 0)
    const unpaidCount = rows.filter(i => i.payment_status === 'unpaid').length

    return (
        <>
            <AccurateList<Row>
                title="Faktur Pelanggan"
                rows={rows}
                loading={isLoading}
                newHref="/dashboard/accounting/customer-invoices/new"
                newLabel="Faktur baru"
                queryKeys={[['customer-invoices-accounting']]}
                exportName="Faktur_Pelanggan"
                emptyText="Faktur tidak ditemukan"
                rowHref={i => `/dashboard/accounting/customer-invoices/${i.id || i.invoice_number}`}
                search={i => `${i.invoice_number} ${(i as any).customers?.name || ''}`}
                defaultSort={{ key: 'invoice_date', order: 'desc' }}
                toolbarExtra={
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-600">
                        <span>Total piutang: <b className="tabular-nums text-slate-900">{formatCurrency(totalDue)}</b></span>
                        <span>Belum dibayar: <b className="text-slate-900">{unpaidCount}</b></span>
                    </div>
                }
                filters={[
                    dateFilter<Row>('Tanggal', i => i.invoice_date),
                    entityFilter<Row>('customer', 'Pelanggan', rows, i => (i as any).customer_id, i => (i as any).customers?.name),
                    fieldFilter<Row>('pay', 'Pembayaran', ['unpaid', 'partial', 'paid', 'overdue'], i => i.payment_status),
                ]}
                columns={[
                    { key: 'invoice_number', label: 'Nomor #', width: 'w-44', render: i => i.invoice_number, sort: i => i.invoice_number || '' },
                    { key: 'invoice_date', label: 'Tanggal', width: 'w-32', render: i => formatDate(i.invoice_date), sort: i => new Date(i.invoice_date).getTime(), csv: i => formatDate(i.invoice_date) },
                    { key: 'customer', label: 'Pelanggan', render: i => (i as any).customers?.name || '-', sort: i => ((i as any).customers?.name || '').toLowerCase() },
                    { key: 'source', label: 'Sumber', width: 'w-32', optional: true, render: i => (i as any).sales_source || '-', sort: i => (i as any).sales_source || '' },
                    { key: 'due_date', label: 'Jatuh Tempo', width: 'w-32', optional: true, render: i => formatDate(i.due_date), sort: i => new Date(i.due_date).getTime(), csv: i => formatDate(i.due_date) },
                    { key: 'status', label: 'Status', width: 'w-36', render: i => <StatusBy status={i.status} />, sort: i => statusLabel(i.status), csv: i => statusLabel(i.status) },
                    { key: 'pay', label: 'Pembayaran', width: 'w-36', render: i => <StatusBy status={i.payment_status} />, sort: i => i.payment_status || '', csv: i => statusLabel(i.payment_status) },
                    { key: 'total_amount', label: 'Total', width: 'w-40', align: 'right', render: i => formatNumber(Number(i.total_amount || 0), 0), sort: i => Number(i.total_amount || 0), csv: i => i.total_amount },
                    { key: 'amount_due', label: 'Sisa', width: 'w-40', align: 'right', render: i => formatNumber(dueOf(i), 0), sort: i => dueOf(i), csv: i => dueOf(i) },
                ]}
                rowActions={i => {
                    const isPaid = Number(i.amount_due || 0) <= 0
                    return [
                        { label: 'Lihat rincian', icon: <Eye className="h-4 w-4" />, href: `/dashboard/accounting/customer-invoices/${i.id || i.invoice_number}` },
                        { label: 'Catat pembayaran', icon: <CreditCard className="h-4 w-4" />, disabled: isPaid, title: isPaid ? 'Faktur sudah lunas' : undefined, onClick: () => openPayment(i) },
                        { label: 'Cetak', icon: <Printer className="h-4 w-4" />, onClick: () => handlePrint(i.id) },
                        { label: 'Unduh', icon: <Download className="h-4 w-4" />, onClick: () => handleDownload(i.id) },
                    ]
                }}
            />

            <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Catat Pembayaran</DialogTitle>
                    </DialogHeader>
                    {selectedInvoice && (
                        <div className="space-y-4">
                            <div className="rounded-md border bg-slate-50 p-3 text-sm">
                                <div className="flex items-center justify-between">
                                    <span className="text-slate-500">Faktur</span>
                                    <span className="font-mono font-semibold">{selectedInvoice.invoice_number}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-slate-500">Sisa Tagihan</span>
                                    <span className="font-mono font-semibold">{formatCurrency(Number(selectedInvoice.amount_due || 0))}</span>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>Metode Pembayaran</Label>
                                <Select value={paymentMethod} onValueChange={(value) => setPaymentMethod(value as any)}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih metode" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="CASH">Tunai</SelectItem>
                                        <SelectItem value="BANK_TRANSFER">Transfer Bank</SelectItem>
                                        <SelectItem value="CHEQUE">Cek/Giro</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            {paymentMethod !== 'CASH' && (
                                <div className="space-y-2">
                                    <Label>Rekening Bank</Label>
                                    <Select value={bankAccountId} onValueChange={setBankAccountId}>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Pilih rekening bank" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {(bankAccounts || []).map((account) => (
                                                <SelectItem key={account.id} value={account.id}>
                                                    {account.account_name} • {account.account_number}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                            <div className="space-y-2">
                                <Label>Jumlah (Rp)</Label>
                                <Input
                                    value={paymentAmount}
                                    onChange={(e) => setPaymentAmount(e.target.value)}
                                    type="number"
                                    min="0"
                                    step="0.01"
                                />
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setPaymentOpen(false)}>Batal</Button>
                        <Button onClick={submitPayment} disabled={createReceipt.isPending}>
                            {createReceipt.isPending ? 'Mencatat...' : 'Catat Pembayaran'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        
        </>
    )
}
