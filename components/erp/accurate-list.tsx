'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import {
    ArrowDown, ArrowUp, ArrowUpDown, Download, FileSpreadsheet, List, MoreVertical, Plus, Printer, RefreshCw, Search, Settings2,
} from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { FilterChip, FilterReset, MenuAction, ToolbarMenu, accOutlineBtn, accPrimaryBtn } from '@/components/erp/accurate-ui'
import { cn, formatNumber } from '@/lib/utils'
import { statusLabel } from '@/lib/status-labels'
import { endOfMonth, endOfWeek, format, startOfMonth, startOfWeek, startOfYear, subMonths } from 'date-fns'

/* ------------------------------------------------------------------ */
/* Daftar transaksi generik bergaya Accurate Online                    */
/* Chip filter + toolbar + tabel header biru-abu + menu aksi per baris */
/* ------------------------------------------------------------------ */

export type AccColumn<T> = {
    key: string
    label: string
    render: (row: T) => ReactNode
    /** nilai untuk pengurutan; tanpa ini kolom tidak bisa diurutkan */
    sort?: (row: T) => string | number
    /** nilai teks untuk ekspor CSV (default: sort() bila ada) */
    csv?: (row: T) => string | number | null | undefined
    align?: 'right'
    width?: string
    /** kolom bisa disembunyikan lewat menu pengaturan */
    optional?: boolean
    cellClassName?: (row: T) => string | undefined
}

export type AccFilter<T> = {
    key: string
    label: string
    options: { value: string; label: string }[]
    test: (row: T, value: string) => boolean
}

export type AccAction = {
    label: string
    icon?: ReactNode
    onClick?: () => void
    href?: string
    disabled?: boolean
    title?: string
    danger?: boolean
}

const PAGE = 100

export function AccurateList<T extends { id: string }>({
    title, rows, loading, columns, filters = [], search, defaultSort, newHref, newLabel, onNew, rowHref, rowActions,
    queryKeys = [], onRefresh, exportName, emptyText = 'Data tidak ditemukan.', toolbarExtra,
}: {
    title: string
    rows: T[] | undefined
    loading?: boolean
    columns: AccColumn<T>[]
    filters?: AccFilter<T>[]
    /** teks yang dicari saat mengetik di kotak pencarian */
    search: (row: T) => string
    defaultSort: { key: string; order: 'asc' | 'desc' }
    newHref?: string
    newLabel?: string
    /** alternatif newHref: tombol baru membuka dialog */
    onNew?: () => void
    rowHref?: (row: T) => string
    rowActions?: (row: T) => AccAction[]
    /** query key react-query yang dimuat ulang oleh tombol refresh */
    queryKeys?: string[][]
    /** muat ulang manual untuk halaman yang tidak memakai react-query */
    onRefresh?: () => void | Promise<void>
    exportName?: string
    emptyText?: string
    toolbarExtra?: ReactNode
}) {
    const router = useRouter()
    const qc = useQueryClient()
    const initialQ = useSearchParams().get('q') || ''
    const [term, setTerm] = useState(initialQ)
    const [fv, setFv] = useState<Record<string, string>>({})
    const [sortKey, setSortKey] = useState(defaultSort.key)
    const [order, setOrder] = useState<'asc' | 'desc'>(defaultSort.order)
    const [hidden, setHidden] = useState<Record<string, boolean>>({})
    const [limit, setLimit] = useState(PAGE)
    const [refreshing, setRefreshing] = useState(false)

    const shown = columns.filter(c => !hidden[c.key])
    const filtersActive = filters.some(f => (fv[f.key] || 'all') !== 'all')

    const view = useMemo(() => {
        const t = term.trim().toLowerCase()
        let list = (rows || []).filter(r => {
            for (const f of filters) {
                const v = fv[f.key] || 'all'
                if (v !== 'all' && !f.test(r, v)) return false
            }
            return !t || search(r).toLowerCase().includes(t)
        })
        const col = columns.find(c => c.key === sortKey)
        if (col?.sort) {
            const get = col.sort
            list = [...list].sort((a, b) => {
                const av = get(a), bv = get(b)
                if (av < bv) return order === 'asc' ? -1 : 1
                if (av > bv) return order === 'asc' ? 1 : -1
                return 0
            })
        }
        return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rows, term, fv, sortKey, order])

    useEffect(() => { setLimit(PAGE) }, [term, fv, sortKey, order])

    const toggleSort = (c: AccColumn<T>) => {
        if (!c.sort) return
        if (sortKey === c.key) setOrder(o => (o === 'asc' ? 'desc' : 'asc'))
        else { setSortKey(c.key); setOrder(c.align === 'right' ? 'desc' : 'asc') }
    }

    const refresh = async () => {
        setRefreshing(true)
        try {
            await Promise.all(queryKeys.map(k => qc.invalidateQueries({ queryKey: k })))
            await onRefresh?.()
        } finally { setRefreshing(false) }
    }

    const exportCsv = () => {
        const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
        const out = [shown.map(c => esc(c.label)).join(',')]
        view.forEach(r => out.push(shown.map(c => esc(c.csv ? c.csv(r) : c.sort ? c.sort(r) : '')).join(',')))
        const blob = new Blob(['\ufeff' + out.join('\n')], { type: 'text/csv;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url; a.download = `${exportName || title.replace(/\s+/g, '_')}.csv`; a.click()
        URL.revokeObjectURL(url)
    }

    const visible = view.slice(0, limit)
    const span = shown.length + 1

    return (
        <div className="-m-3 flex h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            {/* Strip tab dokumen */}
            <div className="acc-no-print flex h-10 shrink-0 items-end gap-1 border-b border-slate-300 bg-white">
                <span className="flex h-10 w-12 items-center justify-center border border-b-white border-slate-300 bg-white text-slate-600" title="Daftar">
                    <List className="h-5 w-5" />
                </span>
                {newHref && (
                    <Link href={newHref} className="flex h-9 items-center border border-b-0 border-slate-300 bg-slate-200 px-4 text-[15px] text-slate-600 hover:bg-slate-100">
                        Data Baru
                    </Link>
                )}
                {!newHref && onNew && (
                    <button type="button" onClick={onNew} className="flex h-9 items-center border border-b-0 border-slate-300 bg-slate-200 px-4 text-[15px] text-slate-600 hover:bg-slate-100">
                        Data Baru
                    </button>
                )}
                <span className="ml-auto px-4 pb-2 text-sm font-semibold text-slate-600">{title}</span>
            </div>

            {filters.length > 0 && (
                <div className="acc-no-print flex flex-wrap items-center gap-2 px-3 pt-3">
                    {filters.map(f => (
                        <FilterChip
                            key={f.key}
                            label={f.label}
                            value={fv[f.key] || 'all'}
                            options={f.options}
                            onChange={v => setFv(p => ({ ...p, [f.key]: v }))}
                            width="w-64"
                        />
                    ))}
                    <FilterReset
                        active={filtersActive}
                        onReset={() => setFv({})}
                        items={filters
                            .filter(f => (fv[f.key] || 'all') !== 'all')
                            .map(f => ({
                                label: `${f.label}: ${f.options.find(o => o.value === fv[f.key])?.label ?? fv[f.key]}`,
                                onClear: () => setFv(p => ({ ...p, [f.key]: 'all' })),
                            }))}
                    />
                </div>
            )}

            <div className="acc-no-print flex flex-wrap items-center gap-2 px-3 py-3">
                {newHref && (
                    <Link href={newHref} className={accPrimaryBtn} title={newLabel || 'Baru'} aria-label={newLabel || 'Baru'}>
                        <Plus className="h-5 w-5" />
                    </Link>
                )}
                {!newHref && onNew && (
                    <button type="button" onClick={onNew} className={accPrimaryBtn} title={newLabel || 'Baru'} aria-label={newLabel || 'Baru'}>
                        <Plus className="h-5 w-5" />
                    </button>
                )}
                {(queryKeys.length > 0 || onRefresh) && (
                    <button type="button" className={cn(accOutlineBtn, 'h-10 w-10 p-0')} title="Muat ulang" aria-label="Muat ulang" onClick={refresh}>
                        <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                    </button>
                )}
                {toolbarExtra}
                <div className="flex-1" />
                <ToolbarMenu icon={<Download className="h-4 w-4" />} title="Unduh">
                    {close => <MenuAction onClick={() => { exportCsv(); close() }}><FileSpreadsheet className="h-4 w-4 text-emerald-700" /> Ekspor ke CSV (Excel)</MenuAction>}
                </ToolbarMenu>
                <ToolbarMenu icon={<Printer className="h-4 w-4" />} title="Cetak daftar">
                    {close => <MenuAction onClick={() => { close(); setTimeout(() => window.print(), 50) }}><Printer className="h-4 w-4" /> Cetak daftar ini</MenuAction>}
                </ToolbarMenu>
                {columns.some(c => c.optional) && (
                    <ToolbarMenu icon={<Settings2 className="h-4 w-4" />} title="Kolom">
                        {() => (
                            <>
                                <div className="px-3 py-1 text-[11px] font-semibold uppercase text-slate-400">Tampilkan kolom</div>
                                {columns.filter(c => c.optional).map(c => (
                                    <MenuAction key={c.key} checked={!hidden[c.key]} onClick={() => setHidden(h => ({ ...h, [c.key]: !h[c.key] }))}>{c.label}</MenuAction>
                                ))}
                            </>
                        )}
                    </ToolbarMenu>
                )}
                <div className="relative">
                    <input
                        value={term}
                        onChange={e => setTerm(e.target.value)}
                        placeholder="Ketik dan [Enter]"
                        className="h-9 w-56 rounded border border-slate-300 bg-white pl-3 pr-8 text-sm outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                    />
                    <Search className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-slate-700" />
                </div>
                <div className="flex h-9 min-w-[4.5rem] items-center justify-center rounded border border-slate-300 bg-slate-100 px-3 text-sm tabular-nums text-slate-700" title="Jumlah data">
                    {formatNumber(view.length, 0)}
                </div>
            </div>

            <div
                className="acc-print-area acc-scroll min-h-0 flex-1 overflow-auto px-3 pb-3"
                onScroll={e => {
                    const el = e.currentTarget
                    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 200 && limit < view.length) setLimit(l => l + PAGE)
                }}
            >
                <Table className="border-collapse">
                    <TableHeader>
                        <TableRow className="border-0 hover:bg-transparent">
                            {shown.map(c => (
                                <TableHead key={c.key} className={cn(c.width, c.align === 'right' && 'text-right')}>
                                    {c.sort ? (
                                        <button type="button" onClick={() => toggleSort(c)} className={cn('flex w-full items-center gap-1.5', c.align === 'right' ? 'justify-end' : 'justify-start')}>
                                            {c.label}
                                            {sortKey !== c.key ? <ArrowUpDown className="h-3 w-3 opacity-50" /> : order === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                                        </button>
                                    ) : c.label}
                                </TableHead>
                            ))}
                            {rowActions && <TableHead className="acc-no-print w-10" />}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow><TableCell colSpan={span} className="h-24 text-center text-slate-500">Memuat data...</TableCell></TableRow>
                        ) : visible.length === 0 ? (
                            <TableRow><TableCell colSpan={span} className="h-24 text-center text-slate-500">{emptyText}</TableCell></TableRow>
                        ) : visible.map(r => (
                            <TableRow key={r.id} className={rowHref ? 'cursor-pointer' : undefined} onClick={rowHref ? () => router.push(rowHref(r)) : undefined}>
                                {shown.map(c => (
                                    <TableCell key={c.key} className={cn('text-[15px]', c.align === 'right' && 'text-right tabular-nums', c.cellClassName?.(r))}>
                                        {c.render(r)}
                                    </TableCell>
                                ))}
                                {rowActions && (
                                    <TableCell className="acc-no-print p-0 pr-1 text-right" onClick={e => e.stopPropagation()}>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <button type="button" aria-label="Aksi" className="rounded p-1.5 text-slate-500 hover:bg-slate-200"><MoreVertical className="h-4 w-4" /></button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-48">
                                                {rowActions(r).map(a => a.href && !a.disabled ? (
                                                    <DropdownMenuItem key={a.label} asChild title={a.title} className={a.danger ? 'text-red-600 focus:text-red-600' : undefined}>
                                                        <Link href={a.href}>{a.icon && <span className="mr-2 flex">{a.icon}</span>}{a.label}</Link>
                                                    </DropdownMenuItem>
                                                ) : (
                                                    <DropdownMenuItem key={a.label} disabled={a.disabled} title={a.title} onClick={a.onClick} className={a.danger ? 'text-red-600 focus:text-red-600' : undefined}>
                                                        {a.icon && <span className="mr-2 flex">{a.icon}</span>}{a.label}
                                                    </DropdownMenuItem>
                                                ))}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                )}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                {visible.length < view.length && (
                    <div className="py-3 text-center text-xs text-slate-500">Menampilkan {visible.length} dari {formatNumber(view.length, 0)} data, gulir untuk memuat lebih banyak</div>
                )}
            </div>
        </div>
    )
}

/** Teks status ala Accurate (tanpa pil berwarna). */
export function StatusText({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'good' | 'warn' | 'bad' | 'muted' }) {
    const cls = { default: 'text-slate-800', good: 'text-emerald-700', warn: 'text-amber-700', bad: 'text-red-600', muted: 'text-slate-500' }[tone]
    return <span className={cls}>{children}</span>
}

const TONE: Record<string, 'good' | 'warn' | 'bad' | 'muted'> = {
    completed: 'good', complete: 'good', delivered: 'good', paid: 'good', received: 'good', approved: 'good', confirmed: 'good', posted: 'good', refunded: 'good', active: 'good', closed: 'good', resolved: 'good', settled: 'good',
    pending: 'warn', pending_approval: 'warn', partial: 'warn', partially_received: 'warn', processing: 'warn', shipped: 'warn', in_progress: 'warn', unpaid: 'warn', open: 'warn', sent: 'warn',
    cancelled: 'bad', canceled: 'bad', void: 'bad', voided: 'bad', rejected: 'bad', overdue: 'bad', expired: 'bad', failed: 'bad', inactive: 'bad',
    draft: 'muted',
}

/** Status sebagai teks berwarna lembut (bukan pil), memakai label Indonesia. */
export function StatusBy({ status, label }: { status: string | null | undefined; label?: string }) {
    const key = String(status ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')
    return <StatusText tone={TONE[key] ?? 'default'}>{label ?? statusLabel(status)}</StatusText>
}

/** Opsi filter dari daftar nilai status. */
export function statusOptions(values: string[]) {
    return [{ value: 'all', label: 'Semua' }, ...values.map(v => ({ value: v, label: statusLabel(v) }))]
}

export const DATE_FILTER_OPTIONS = [
    { value: 'all', label: 'Semua' },
    { value: 'today', label: 'Hari ini' },
    { value: 'week', label: 'Minggu ini' },
    { value: 'month', label: 'Bulan ini' },
    { value: 'lastmonth', label: 'Bulan lalu' },
    { value: 'year', label: 'Tahun ini' },
]

function rangeOf(key: string): [string, string] | null {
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

/** Filter tanggal siap pakai: dateFilter('Tanggal', r => r.order_date). */
export function dateFilter<T>(label: string, get: (row: T) => string | null | undefined): AccFilter<T> {
    return {
        key: 'date', label, options: DATE_FILTER_OPTIONS,
        test: (r, v) => {
            const d = get(r)?.slice(0, 10)
            const range = rangeOf(v)
            return !range || (!!d && d >= range[0] && d <= range[1])
        },
    }
}

/** Filter pilihan tunggal berdasarkan nilai bidang, mis. status. */
export function fieldFilter<T>(key: string, label: string, values: string[], get: (row: T) => string | null | undefined): AccFilter<T> {
    return { key, label, options: statusOptions(values), test: (r, v) => get(r) === v }
}

/** Filter pelanggan/pemasok dari data yang ada. */
export function entityFilter<T>(key: string, label: string, rows: T[] | undefined, idOf: (row: T) => string | null | undefined, nameOf: (row: T) => string | null | undefined): AccFilter<T> {
    const m = new Map<string, string>()
    rows?.forEach(r => { const id = idOf(r); const n = nameOf(r); if (id && n) m.set(id, n) })
    return {
        key, label,
        options: [{ value: 'all', label: 'Semua' }, ...[...m.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([value, l]) => ({ value, label: l }))],
        test: (r, v) => idOf(r) === v,
    }
}

/**
 * Bingkai halaman daftar bergaya Accurate untuk halaman yang masih memakai tabel sendiri:
 * strip tab, toolbar (+, refresh, cari, jumlah data), lalu area tabel yang bisa digulir.
 */
export function AccListFrame({
    title, newHref, newLabel, search, count, toolbarExtra, children, before,
}: {
    title: string
    newHref?: string
    newLabel?: string
    search?: { value: string; onChange: (v: string) => void; placeholder?: string }
    count?: number
    toolbarExtra?: ReactNode
    before?: ReactNode
    children: ReactNode
}) {
    const qc = useQueryClient()
    const [refreshing, setRefreshing] = useState(false)
    return (
        <div className="-m-3 flex h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <div className="acc-no-print flex h-10 shrink-0 items-end gap-1 border-b border-slate-300 bg-white">
                <span className="flex h-10 w-12 items-center justify-center border border-b-white border-slate-300 bg-white text-slate-600" title="Daftar">
                    <List className="h-5 w-5" />
                </span>
                {newHref && (
                    <Link href={newHref} className="flex h-9 items-center border border-b-0 border-slate-300 bg-slate-200 px-4 text-[15px] text-slate-600 hover:bg-slate-100">
                        Data Baru
                    </Link>
                )}
                <span className="ml-auto px-4 pb-2 text-sm font-semibold text-slate-600">{title}</span>
            </div>
            <div className="acc-no-print flex flex-wrap items-center gap-2 px-3 py-3">
                {newHref && (
                    <Link href={newHref} className={accPrimaryBtn} title={newLabel || 'Baru'} aria-label={newLabel || 'Baru'}>
                        <Plus className="h-5 w-5" />
                    </Link>
                )}
                <button
                    type="button"
                    className={cn(accOutlineBtn, 'h-10 w-10 p-0')}
                    title="Muat ulang"
                    aria-label="Muat ulang"
                    onClick={async () => { setRefreshing(true); try { await qc.invalidateQueries() } finally { setRefreshing(false) } }}
                >
                    <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                </button>
                {toolbarExtra}
                <div className="flex-1" />
                <ToolbarMenu icon={<Printer className="h-4 w-4" />} title="Cetak daftar">
                    {close => <MenuAction onClick={() => { close(); setTimeout(() => window.print(), 50) }}><Printer className="h-4 w-4" /> Cetak daftar ini</MenuAction>}
                </ToolbarMenu>
                {search && (
                    <div className="relative">
                        <input
                            value={search.value}
                            onChange={e => search.onChange(e.target.value)}
                            placeholder={search.placeholder || 'Ketik dan [Enter]'}
                            className="h-9 w-64 rounded border border-slate-300 bg-white pl-3 pr-8 text-sm outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                        />
                        <Search className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-slate-700" />
                    </div>
                )}
                {count !== undefined && (
                    <div className="flex h-9 min-w-[4.5rem] items-center justify-center rounded border border-slate-300 bg-slate-100 px-3 text-sm tabular-nums text-slate-700" title="Jumlah data">
                        {formatNumber(count, 0)}
                    </div>
                )}
            </div>
            <div className="acc-print-area acc-scroll min-h-0 flex-1 space-y-3 overflow-auto px-3 pb-3">
                {before}
                {children}
            </div>
        </div>
    )
}
