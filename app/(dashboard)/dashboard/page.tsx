'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { PermissionGuard } from '@/components/permission-guard'
import { createClient } from '@/lib/supabase/client'
import { useLocation } from '@/components/providers/location-provider'
import { useAuth } from '@/components/providers/auth-provider'
import { Card, CardContent } from '@/components/ui/card'
import { Wallet, TrendingUp, ReceiptText, Landmark, PackageX, CalendarClock, Lock } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { SalesPipeline } from '@/components/dashboard/sales-pipeline'
import { KIND_STYLE, type MenuItem } from '@/lib/navigation/menu'
import { ALL_MENU_ITEMS } from '@/lib/navigation/menu'

const QUICK_ACCESS = [
    '/dashboard/sales/invoices', '/dashboard/pos', '/dashboard/sales/customers', '/dashboard/products',
    '/dashboard/purchases/orders', '/dashboard/accounting/vendor-bills', '/dashboard/accounting/journal-entries',
    '/dashboard/accounting/reports/financial',
]

export default function DashboardPage() {
    return (
        <PermissionGuard
            permission="dashboard.overview.view"
            fallback={
                <div className="flex h-[60vh] flex-col items-center justify-center text-center">
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900">Selamat Datang di NB Projects</h2>
                    <p className="mt-2 text-slate-600">Silakan pilih modul dari menu di sebelah kiri untuk memulai.</p>
                </div>
            }
        >
            <DashboardContent />
        </PermissionGuard>
    )
}

type Metrics = {
    salesToday: number; salesMonth: number; receivable: number; payable: number
    bank: number; lowStock: number; overdueInvoices: number; pendingPO: number
}

function DashboardContent() {
    const { allowedLocationIds, currentLocationId } = useLocation()
    const { hasPermission } = useAuth()
    const [m, setM] = useState<Metrics | null>(null)

    useEffect(() => {
        const load = async () => {
            const supabase = createClient()
            const locs = currentLocationId ? [currentLocationId] : allowedLocationIds
            const now = new Date()
            const today = now.toISOString().split('T')[0]
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0]
            const sum = (rows: any[] | null, k: string) => (rows || []).reduce((s, r) => s + Number(r[k] || 0), 0)
            const safe = async <T,>(p: PromiseLike<T>, fb: T): Promise<T> => { try { return await p } catch { return fb } }

            const [td, mo, ar, ap, bank, stock, overdue, po] = await Promise.all([
                locs.length ? safe(supabase.from('pos_sales').select('total_amount').gte('sale_date', today).in('location_id', locs), { data: [] } as any) : Promise.resolve({ data: [] } as any),
                locs.length ? safe(supabase.from('pos_sales').select('total_amount').gte('sale_date', monthStart).in('location_id', locs), { data: [] } as any) : Promise.resolve({ data: [] } as any),
                safe(supabase.from('customer_invoices_accounting').select('amount_due').in('status', ['approved', 'posted']).in('payment_status', ['unpaid', 'partial', 'overdue']), { data: [] } as any),
                safe(supabase.from('vendor_bills').select('amount_due').in('status', ['approved', 'posted']).in('payment_status', ['unpaid', 'partial', 'overdue']), { data: [] } as any),
                safe(supabase.from('bank_accounts').select('current_balance').eq('is_active', true), { data: [] } as any),
                locs.length ? safe(supabase.from('inventory_stock').select('quantity_on_hand').in('location_id', locs), { data: [] } as any) : Promise.resolve({ data: [] } as any),
                safe(supabase.from('customer_invoices_accounting').select('*', { count: 'exact', head: true }).in('status', ['approved', 'posted']).neq('payment_status', 'paid').lt('due_date', today), { count: 0 } as any),
                safe(supabase.from('purchase_orders').select('*', { count: 'exact', head: true }).in('status', ['DRAFT', 'PENDING_APPROVAL']), { count: 0 } as any),
            ])

            setM({
                salesToday: sum(td.data, 'total_amount'),
                salesMonth: sum(mo.data, 'total_amount'),
                receivable: sum(ar.data, 'amount_due'),
                payable: sum(ap.data, 'amount_due'),
                bank: sum(bank.data, 'current_balance'),
                lowStock: (stock.data || []).filter((s: any) => Number(s.quantity_on_hand) < 10).length,
                overdueInvoices: overdue.count || 0,
                pendingPO: po.count || 0,
            })
        }
        load()
    }, [allowedLocationIds, currentLocationId])

    const cards = [
        { label: 'Penjualan Hari Ini', value: m && formatCurrency(m.salesToday), icon: TrendingUp, tone: 'text-emerald-600 bg-emerald-50', href: '/dashboard/pos/history' },
        { label: 'Penjualan Bulan Ini', value: m && formatCurrency(m.salesMonth), icon: Wallet, tone: 'text-sky-600 bg-sky-50', href: '/dashboard/pos/history' },
        { label: 'Piutang Usaha', value: m && formatCurrency(m.receivable), icon: ReceiptText, tone: 'text-amber-600 bg-amber-50', href: '/dashboard/accounting/customer-invoices' },
        { label: 'Utang Usaha', value: m && formatCurrency(m.payable), icon: ReceiptText, tone: 'text-rose-600 bg-rose-50', href: '/dashboard/accounting/vendor-bills' },
        { label: 'Saldo Kas & Bank', value: m && formatCurrency(m.bank), icon: Landmark, tone: 'text-violet-600 bg-violet-50', href: '/dashboard/accounting/bank-accounts' },
        { label: 'Stok Menipis', value: m && `${m.lowStock} barang`, icon: PackageX, tone: 'text-orange-600 bg-orange-50', href: '/dashboard/inventory' },
    ]

    const quick = QUICK_ACCESS.map(h => ALL_MENU_ITEMS.find(i => i.href === h)).filter(Boolean) as MenuItem[]

    const alerts = m ? [
        m.overdueInvoices > 0 && { text: `${m.overdueInvoices} faktur penjualan lewat jatuh tempo`, href: '/dashboard/accounting/customer-invoices' },
        m.pendingPO > 0 && { text: `${m.pendingPO} pesanan pembelian menunggu proses/persetujuan`, href: '/dashboard/purchases/orders' },
        m.lowStock > 0 && { text: `${m.lowStock} barang stoknya menipis`, href: '/dashboard/inventory' },
    ].filter(Boolean) as { text: string; href: string }[] : []

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-xl font-semibold text-slate-800">Dasbor</h1>
                <p className="text-sm text-slate-500">Ringkasan usaha Anda hari ini.</p>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                {cards.map(c => {
                    const Icon = c.icon
                    return (
                        <Link key={c.label} href={c.href} className="group block">
                            <Card className="border-l-4 border-l-[var(--acc-primary)] shadow-none transition-colors group-hover:border-sky-500 group-hover:bg-sky-50/40">
                                <CardContent className="flex items-center gap-3 p-4">
                                    <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded', c.tone)}><Icon className="h-5 w-5" /></span>
                                    <div className="min-w-0">
                                        <p className="truncate text-xs text-slate-500">{c.label}</p>
                                        <p className="truncate text-base font-semibold text-slate-900 sm:text-lg">{c.value ?? '…'}</p>
                                    </div>
                                </CardContent>
                            </Card>
                        </Link>
                    )
                })}
            </div>

            <SalesPipeline />

            <section>
                <h2 className="mb-2 text-sm font-semibold text-slate-700">Akses Cepat</h2>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                    {quick.map(item => {
                        const Icon = item.icon
                        const style = KIND_STYLE[item.kind]
                        const ok = hasPermission(item.permission)
                        const cls = cn('relative flex h-[84px] flex-col items-center justify-center gap-1.5 rounded-md border p-2 transition-colors', style.tile, !ok && 'cursor-not-allowed opacity-50')
                        const inner = (<><Icon className={cn('h-6 w-6', style.icon)} /><span className="line-clamp-2 text-center text-[11px] font-medium leading-tight text-slate-700">{item.label}</span>{!ok && <Lock className="absolute right-1 top-1 h-3 w-3 text-red-500" />}</>)
                        return ok ? <Link key={item.href} href={item.href} className={cls}>{inner}</Link> : <div key={item.href} className={cls}>{inner}</div>
                    })}
                </div>
            </section>

            {alerts.length > 0 && (
                <section>
                    <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><CalendarClock className="h-4 w-4" />Perlu Perhatian</h2>
                    <div className="divide-y rounded-md border">
                        {alerts.map(a => (
                            <Link key={a.text} href={a.href} className="flex items-center justify-between px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                                {a.text}<span className="text-xs text-blue-600">Lihat →</span>
                            </Link>
                        ))}
                    </div>
                </section>
            )}
        </div>
    )
}
