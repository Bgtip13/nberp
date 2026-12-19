'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { CreditCard, FileText, Undo2, Users, ArrowDown, ArrowUp, ArrowUpDown, CheckCircle, Download, Eye, FileSpreadsheet, MoreVertical, Plus, Printer, RefreshCw, Search, Settings2, List } from 'lucide-react'
import { toast } from 'sonner'
import { differenceInCalendarDays, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek, startOfYear, subMonths } from 'date-fns'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useSalesInvoices, useUpdateInvoiceStatus } from '@/lib/queries/sales-invoices'
import { useLocation } from '@/components/providers/location-provider'
import { PermissionGuard } from '@/components/permission-guard'
import { formatDate, formatNumber, cn, formatCurrency } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { generateInvoicePDF } from '@/lib/utils/export'
import { getCompanyInfo } from '@/lib/company-info'
import { FilterChip, FilterReset, MenuAction, ToolbarMenu, accOutlineBtn, accPrimaryBtn } from '@/components/erp/accurate-ui'

export default function SalesInvoicesPage() {
    return (
        <PermissionGuard permission="sales.invoices.read">
            <SalesInvoicesContent />
        </PermissionGuard>
    )
}

type StatusKey = 'draft' | 'unpaid' | 'partial' | 'paid' | 'void'
const STATUS_LABEL: Record<StatusKey, string> = {
    draft: 'Draf', unpaid: 'Belum Lunas', partial: 'Dibayar Sebagian', paid: 'Lunas', void: 'Dibatalkan',
}
const STATUS_TEXT: Record<StatusKey, string> = {
    draft: 'text-slate-500', unpaid: 'text-slate-800', partial: 'text-amber-700', paid: 'text-emerald-700', void: 'text-red-600',
}

/** Status tampilan ala Accurate: Lunas / Belum Lunas (turunan dari status + pembayaran). */
function displayStatus(inv: { status: string; total_amount: number; amount_paid: number }): StatusKey {
    if (inv.status === 'void') return 'void'
    if (inv.status === 'draft') return 'draft'
    const remaining = Number(inv.total_amount || 0) - Number(inv.amount_paid || 0)
    if (inv.status === 'paid' || remaining <= 0) return 'paid'
    if (Number(inv.amount_paid || 0) > 0) return 'partial'
    return 'unpaid'
}

const DATE_OPTIONS = [
    { value: 'all', label: 'Semua' },
    { value: 'today', label: 'Hari ini' },
    { value: 'week', label: 'Minggu ini' },
    { value: 'month', label: 'Bulan ini' },
    { value: 'lastmonth', label: 'Bulan lalu' },
    { value: 'year', label: 'Tahun ini' },
]

function dateRange(key: string): [string, string] | null {
    const now = new Date()
    const f = (d: Date) => format(d, 'yyyy-MM-dd')
    switch (key) {
        case 'today': return [f(now), f(now)]
        case 'week': return [f(startOfWeek(now, { weekStartsOn: 1 })), f(endOfWeek(now, { weekStartsOn: 1 }))]
        case 'month': return [f(startOfMonth(now)), f(endOfMonth(now))]
        case 'lastmonth': { const m = subMonths(now, 1); return [f(startOfMonth(m)), f(endOfMonth(m))] }
        case 'year': return [f(startOfYear(now)), f(now)]
        default: return null
    }
}

type SortKey = 'invoice_number' | 'invoice_date' | 'customer' | 'status' | 'notes' | 'age' | 'total_amount'
const PAGE = 100

function SalesInvoicesContent() {
    const router = useRouter()
    const qc = useQueryClient()
    const { currentLocationId } = useLocation()
    const { data: invoices, isLoading, isFetching } = useSalesInvoices()
    const [searchTerm, setSearchTerm] = useState(useSearchParams().get('q') || '')
    const [dateF, setDateF] = useState('all')
    const [customerF, setCustomerF] = useState('all')
    const [statusF, setStatusF] = useState('all')
    const [dueF, setDueF] = useState('all')
    const [sortBy, setSortBy] = useState<SortKey>('invoice_date')
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
    const [cols, setCols] = useState({ notes: true, age: true })
    const [limit, setLimit] = useState(PAGE)
    const supabase = createClient()
    const updateStatus = useUpdateInvoiceStatus()

    const handleDownload = async (invoiceId: string) => {
        const { data: invoice, error } = await supabase
            .from('sales_invoices')
            .select(`
                *,
                customers (
                    id,
                    name,
                    customer_code
                ),
                sales_invoice_items (
                    *,
                    products (
                        id,
                        name,
                        sku,
                        uom_id
                    )
                )
            `)
            .eq('id', invoiceId)
            .single()

        if (error || !invoice) {
            toast.error('Gagal mengunduh PDF faktur')
            return
        }

        generateInvoicePDF({
            invoice_number: invoice.invoice_number,
            invoice_date: formatDate(invoice.invoice_date),
            due_date: formatDate(invoice.due_date),
            customer_name: invoice.customers?.name || 'Customer',
            items: (invoice.sales_invoice_items || []).map((item: any) => ({
                description: item.products?.name || 'Item',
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
            .from('sales_invoices')
            .select(`
                *,
                customers (
                    id,
                    name,
                    customer_code
                ),
                sales_invoice_items (
                    *,
                    products (
                        id,
                        name,
                        sku,
                        uom_id
                    )
                )
            `)
            .eq('id', invoiceId)
            .single()

        if (error || !invoice) {
            toast.error('Gagal mencetak faktur')
            return
        }

        const doc = generateInvoicePDF({
            invoice_number: invoice.invoice_number,
            invoice_date: formatDate(invoice.invoice_date),
            due_date: formatDate(invoice.due_date),
            customer_name: invoice.customers?.name || 'Customer',
            items: (invoice.sales_invoice_items || []).map((item: any) => ({
                description: item.products?.name || 'Item',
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

    const customerOptions = useMemo(() => {
        const m = new Map<string, string>()
        invoices?.forEach(i => { if (i.customer_id && i.customers?.name) m.set(i.customer_id, i.customers.name) })
        return [{ value: 'all', label: 'Semua' }, ...[...m.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }))]
    }, [invoices])

    const today = new Date()
    const rows = useMemo(() => {
        const range = dateRange(dateF)
        const term = searchTerm.trim().toLowerCase()
        const list = (invoices || [])
            .filter(inv => {
                if (currentLocationId) {
                    const locationId = (inv as any).location_id
                    if (locationId && locationId !== currentLocationId) return false
                }
                if (range && (inv.invoice_date < range[0] || inv.invoice_date > range[1])) return false
                if (customerF !== 'all' && inv.customer_id !== customerF) return false
                const st = displayStatus(inv)
                if (statusF !== 'all' && st !== statusF) return false
                if (dueF !== 'all') {
                    const open = st === 'unpaid' || st === 'partial'
                    const overdue = open && inv.due_date && parseISO(inv.due_date) < new Date(new Date().setHours(0, 0, 0, 0))
                    if (dueF === 'overdue' && !overdue) return false
                    if (dueF === 'notdue' && (!open || overdue)) return false
                }
                if (term) {
                    return inv.invoice_number.toLowerCase().includes(term) ||
                        (inv.customers?.name || '').toLowerCase().includes(term) ||
                        (inv.notes || '').toLowerCase().includes(term) ||
                        (inv.sales_orders?.order_number || '').toLowerCase().includes(term)
                }
                return true
            })
            .map(inv => {
                const st = displayStatus(inv)
                const open = st === 'unpaid' || st === 'partial'
                const age = open && inv.due_date ? differenceInCalendarDays(today, parseISO(inv.due_date)) : null
                return { inv, st, age }
            })

        const val: Record<SortKey, (r: typeof list[number]) => string | number> = {
            invoice_number: r => r.inv.invoice_number || '',
            invoice_date: r => new Date(r.inv.invoice_date).getTime() * 1e3 + (Number(String(r.inv.invoice_number).replace(/\D/g, '').slice(-5)) || 0) / 1e2,
            customer: r => (r.inv.customers?.name || '').toLowerCase(),
            status: r => STATUS_LABEL[r.st],
            notes: r => (r.inv.notes || '').toLowerCase(),
            age: r => r.age ?? -Infinity,
            total_amount: r => Number(r.inv.total_amount || 0),
        }
        const get = val[sortBy]
        list.sort((a, b) => {
            const av = get(a), bv = get(b)
            if (av < bv) return sortOrder === 'asc' ? -1 : 1
            if (av > bv) return sortOrder === 'asc' ? 1 : -1
            return 0
        })
        return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [invoices, currentLocationId, dateF, customerF, statusF, dueF, searchTerm, sortBy, sortOrder])

    useEffect(() => { setLimit(PAGE) }, [dateF, customerF, statusF, dueF, searchTerm, sortBy, sortOrder])

    const filtersActive = dateF !== 'all' || customerF !== 'all' || statusF !== 'all' || dueF !== 'all'
    const resetFilters = () => { setDateF('all'); setCustomerF('all'); setStatusF('all'); setDueF('all') }

    const toggleSort = (k: SortKey) => {
        if (sortBy === k) setSortOrder(o => (o === 'asc' ? 'desc' : 'asc'))
        else { setSortBy(k); setSortOrder(k === 'invoice_date' || k === 'total_amount' ? 'desc' : 'asc') }
    }
    const SortIcon = ({ k }: { k: SortKey }) =>
        sortBy !== k ? <ArrowUpDown className="h-3 w-3 opacity-50" /> : sortOrder === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
    const Th = ({ k, children, className }: { k: SortKey; children: React.ReactNode; className?: string }) => (
        <TableHead className={className}>
            <button type="button" onClick={() => toggleSort(k)} className={cn('flex w-full items-center gap-1.5', className?.includes('text-right') ? 'justify-end' : 'justify-start')}>
                {children}<SortIcon k={k} />
            </button>
        </TableHead>
    )

    const exportCsv = () => {
        const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
        const lines = [['Nomor', 'Tanggal', 'Pelanggan', 'Status', 'Keterangan', 'Umur', 'Total'].map(esc).join(',')]
        rows.forEach(({ inv, st, age }) => lines.push([
            inv.invoice_number, formatDate(inv.invoice_date), inv.customers?.name, STATUS_LABEL[st], inv.notes, age ?? '', inv.total_amount,
        ].map(esc).join(',')))
        const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url; a.download = `Faktur_Penjualan_${format(new Date(), 'yyyyMMdd')}.csv`; a.click()
        URL.revokeObjectURL(url)
    }

    const visible = rows.slice(0, limit)
    const colCount = 6 + (cols.notes ? 1 : 0) + (cols.age ? 1 : 0)

    return (
        <div className="-m-3 flex h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            {/* Strip tab dokumen */}
            <div className="acc-no-print flex h-10 shrink-0 items-end gap-1 border-b border-slate-300 bg-white">
                <span className="flex h-10 w-12 items-center justify-center border border-b-white border-slate-300 bg-white text-slate-600" title="Daftar">
                    <List className="h-5 w-5" />
                </span>
                <Link href="/dashboard/sales/invoices/new" className="flex h-9 items-center gap-2 border border-b-0 border-slate-300 bg-slate-200 px-4 text-[15px] text-slate-600 hover:bg-slate-100">
                    Data Baru
                </Link>
            </div>

            {/* Chip filter */}
            <div className="acc-no-print flex flex-wrap items-center gap-2 px-3 pt-3">
                <FilterChip label="Tanggal" value={dateF} options={DATE_OPTIONS} onChange={setDateF} />
                <FilterChip label="Pelanggan" value={customerF} options={customerOptions} onChange={setCustomerF} width="w-72" />
                <FilterChip label="Status" value={statusF} onChange={setStatusF} options={[
                    { value: 'all', label: 'Semua' },
                    ...(['draft', 'unpaid', 'partial', 'paid', 'void'] as StatusKey[]).map(k => ({ value: k, label: STATUS_LABEL[k] })),
                ]} />
                <FilterChip label="Jatuh tempo" value={dueF} onChange={setDueF} options={[
                    { value: 'all', label: 'Semua' }, { value: 'overdue', label: 'Lewat jatuh tempo' }, { value: 'notdue', label: 'Belum jatuh tempo' },
                ]} />
                <FilterReset
                    active={filtersActive}
                    onReset={resetFilters}
                    items={[
                        dateF !== 'all' && { label: `Tanggal: ${DATE_OPTIONS.find(o => o.value === dateF)?.label}`, onClear: () => setDateF('all') },
                        customerF !== 'all' && { label: `Pelanggan: ${customerOptions.find(o => o.value === customerF)?.label}`, onClear: () => setCustomerF('all') },
                        statusF !== 'all' && { label: `Status: ${STATUS_LABEL[statusF as StatusKey]}`, onClear: () => setStatusF('all') },
                        dueF !== 'all' && { label: `Jatuh tempo: ${dueF === 'overdue' ? 'Lewat jatuh tempo' : 'Belum jatuh tempo'}`, onClear: () => setDueF('all') },
                    ].filter(Boolean) as { label: string; onClear: () => void }[]}
                />
            </div>

            {/* Toolbar */}
            <div className="acc-no-print flex flex-wrap items-center gap-2 px-3 py-3">
                <Link href="/dashboard/sales/invoices/new" className={accPrimaryBtn} title="Faktur baru" aria-label="Faktur baru">
                    <Plus className="h-5 w-5" />
                </Link>
                <button type="button" className={cn(accOutlineBtn, 'h-10 w-10 p-0')} title="Muat ulang" aria-label="Muat ulang"
                    onClick={() => qc.invalidateQueries({ queryKey: ['sales-invoices'] })}>
                    <RefreshCw className={cn('h-4 w-4', isFetching && 'animate-spin')} />
                </button>
                <div className="flex-1" />
                <ToolbarMenu icon={<Download className="h-4 w-4" />} title="Unduh">
                    {close => <MenuAction onClick={() => { exportCsv(); close() }}><FileSpreadsheet className="h-4 w-4 text-emerald-700" /> Ekspor ke CSV (Excel)</MenuAction>}
                </ToolbarMenu>
                <ToolbarMenu icon={<Printer className="h-4 w-4" />} title="Cetak daftar">
                    {close => <MenuAction onClick={() => { close(); setTimeout(() => window.print(), 50) }}><Printer className="h-4 w-4" /> Cetak daftar ini</MenuAction>}
                </ToolbarMenu>
                <ToolbarMenu icon={<Settings2 className="h-4 w-4" />} title="Kolom">
                    {() => (
                        <>
                            <div className="px-3 py-1 text-[11px] font-semibold uppercase text-slate-400">Tampilkan kolom</div>
                            <MenuAction checked={cols.notes} onClick={() => setCols(c => ({ ...c, notes: !c.notes }))}>Keterangan</MenuAction>
                            <MenuAction checked={cols.age} onClick={() => setCols(c => ({ ...c, age: !c.age }))}>Umur</MenuAction>
                        </>
                    )}
                </ToolbarMenu>
                <div className="relative">
                    <input
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        placeholder="Ketik dan [Enter]"
                        className="h-9 w-56 rounded border border-slate-300 bg-white pl-3 pr-8 text-sm outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                    />
                    <Search className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-slate-700" />
                </div>
                <div className="flex h-9 min-w-[4.5rem] items-center justify-center rounded border border-slate-300 bg-slate-100 px-3 text-sm tabular-nums text-slate-700" title="Jumlah faktur">
                    {formatNumber(rows.length, 0)}
                </div>
            </div>

            {/* Tabel */}
            <div
                className="acc-print-area acc-scroll min-h-0 flex-1 overflow-auto px-3 pb-3"
                onScroll={e => {
                    const el = e.currentTarget
                    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 200 && limit < rows.length) setLimit(l => l + PAGE)
                }}
            >
                <Table className="border-collapse">
                    <TableHeader>
                        <TableRow className="border-0 hover:bg-transparent">
                            <Th k="invoice_number" className="w-44">Nomor #</Th>
                            <Th k="invoice_date" className="w-32">Tanggal</Th>
                            <Th k="customer">Pelanggan</Th>
                            <Th k="status" className="w-40">Status</Th>
                            {cols.notes && <Th k="notes">Keterangan</Th>}
                            {cols.age && <Th k="age" className="w-24 text-right">Umur...</Th>}
                            <Th k="total_amount" className="w-40 text-right">Total</Th>
                            <TableHead className="acc-no-print w-10" />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            <TableRow><TableCell colSpan={colCount + 1} className="h-24 text-center text-slate-500">Memuat faktur...</TableCell></TableRow>
                        ) : visible.length === 0 ? (
                            <TableRow><TableCell colSpan={colCount + 1} className="h-24 text-center text-slate-500">Faktur tidak ditemukan.</TableCell></TableRow>
                        ) : visible.map(({ inv, st, age }) => (
                            <TableRow
                                key={inv.id}
                                className="cursor-pointer"
                                onClick={() => router.push(`/dashboard/sales/invoices/${inv.id}`)}
                            >
                                <TableCell className="text-[15px]">{inv.invoice_number}</TableCell>
                                <TableCell className="text-[15px]">{formatDate(inv.invoice_date)}</TableCell>
                                <TableCell className="text-[15px]">{inv.customers?.name || '-'}</TableCell>
                                <TableCell className={cn('text-[15px]', STATUS_TEXT[st])}>{STATUS_LABEL[st]}</TableCell>
                                {cols.notes && <TableCell className="max-w-[22rem] truncate text-[15px] text-slate-600">{inv.notes || ''}</TableCell>}
                                {cols.age && (
                                    <TableCell className={cn('text-right text-[15px] tabular-nums', age != null && age > 0 && 'font-semibold text-red-600')}>
                                        {age ?? ''}
                                    </TableCell>
                                )}
                                <TableCell className="text-right text-[15px] tabular-nums">{formatCurrency(inv.total_amount)}</TableCell>
                                <TableCell className="acc-no-print p-0 pr-1 text-right" onClick={e => e.stopPropagation()}>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <button type="button" aria-label="Aksi" className="rounded p-1.5 text-slate-500 hover:bg-slate-200"><MoreVertical className="h-4 w-4" /></button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-44">
                                            <DropdownMenuItem onClick={() => router.push(`/dashboard/sales/invoices/${inv.id}`)}><Eye className="mr-2 h-4 w-4" />Lihat</DropdownMenuItem>
                                            {inv.status !== 'draft' && inv.status !== 'void' && (
                                                <DropdownMenuItem onClick={() => router.push(`/dashboard/accounting/receipt-vouchers?new=1&customer=${inv.customer_id}`)}><CreditCard className="mr-2 h-4 w-4" />Catat penerimaan</DropdownMenuItem>
                                            )}
                                            {inv.status !== 'draft' && inv.status !== 'void' && (
                                                <DropdownMenuItem onClick={() => router.push(`/dashboard/sales/returns/new?invoice=${inv.id}`)}><Undo2 className="mr-2 h-4 w-4" />Buat retur</DropdownMenuItem>
                                            )}
                                            {inv.sales_order_id && (
                                                <DropdownMenuItem onClick={() => router.push(`/dashboard/sales/orders/${inv.sales_order_id}`)}><FileText className="mr-2 h-4 w-4" />Lihat pesanan</DropdownMenuItem>
                                            )}
                                            {inv.customer_id && (
                                                <DropdownMenuItem onClick={() => router.push(`/dashboard/sales/customers/${inv.customer_id}`)}><Users className="mr-2 h-4 w-4" />Lihat pelanggan</DropdownMenuItem>
                                            )}
                                            <DropdownMenuItem onClick={() => handlePrint(inv.id)}><Printer className="mr-2 h-4 w-4" />Cetak</DropdownMenuItem>
                                            <DropdownMenuItem onClick={() => handleDownload(inv.id)}><Download className="mr-2 h-4 w-4" />Unduh PDF</DropdownMenuItem>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem
                                                disabled={inv.status !== 'draft' || updateStatus.isPending}
                                                onClick={() => updateStatus.mutate({ id: inv.id, status: 'posted' })}
                                            ><CheckCircle className="mr-2 h-4 w-4" />Posting</DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                {visible.length < rows.length && (
                    <div className="py-3 text-center text-xs text-slate-500">Menampilkan {visible.length} dari {formatNumber(rows.length, 0)} faktur, gulir untuk memuat lebih banyak</div>
                )}
            </div>
        </div>
    )
}
