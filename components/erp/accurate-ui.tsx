'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronDown, Check, Filter, List, Save, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ */
/* Komponen bersama bergaya Accurate Online                            */
/* Dipakai oleh halaman daftar & form transaksi agar tampilannya sama. */
/* ------------------------------------------------------------------ */

function useClickOutside<T extends HTMLElement>(onOutside: () => void) {
    const ref = useRef<T>(null)
    useEffect(() => {
        const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onOutside() }
        document.addEventListener('mousedown', h)
        return () => document.removeEventListener('mousedown', h)
    }, [onOutside])
    return ref
}

/** Chip filter: "Status: Semua ▾" dengan menu pilihan. */
export function FilterChip({
    label, value, options, onChange, width = 'w-56',
}: {
    label: string
    value: string
    options: { value: string; label: string }[]
    onChange: (v: string) => void
    width?: string
}) {
    const [open, setOpen] = useState(false)
    const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))
    const current = options.find(o => o.value === value)
    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                className={cn(
                    'flex h-9 items-center gap-1.5 rounded border border-slate-300 bg-white px-3 text-[13px] text-slate-700 hover:bg-slate-50',
                    value !== 'all' && 'border-sky-400 bg-sky-50 text-sky-900',
                )}
            >
                <span>{label}: {current?.label ?? 'Semua'}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
            </button>
            {open && (
                <div className={cn('absolute left-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded border border-slate-300 bg-white py-1 shadow-lg', width)}>
                    {options.map(o => (
                        <button
                            key={o.value}
                            type="button"
                            onClick={() => { onChange(o.value); setOpen(false) }}
                            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[13px] hover:bg-slate-100"
                        >
                            <span>{o.label}</span>
                            {o.value === value && <Check className="h-3.5 w-3.5 text-sky-600" />}
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

/** Tombol ikon kecil dengan panah menu (unduh / cetak / pengaturan). */
export function ToolbarMenu({
    icon, title, children, align = 'right',
}: {
    icon: ReactNode
    title: string
    children: (close: () => void) => ReactNode
    align?: 'left' | 'right'
}) {
    const [open, setOpen] = useState(false)
    const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))
    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                title={title}
                aria-label={title}
                onClick={() => setOpen(o => !o)}
                className="flex h-9 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-sky-800 hover:bg-sky-50"
            >
                {icon}
                <ChevronDown className="h-3 w-3 text-slate-500" />
            </button>
            {open && (
                <div className={cn('absolute top-full z-50 mt-1 min-w-[12rem] rounded border border-slate-300 bg-white py-1 shadow-lg', align === 'right' ? 'right-0' : 'left-0')}>
                    {children(() => setOpen(false))}
                </div>
            )}
        </div>
    )
}

export function MenuAction({
    onClick, children, disabled, checked,
}: { onClick: () => void; children: ReactNode; disabled?: boolean; checked?: boolean }) {
    return (
        <button
            type="button"
            disabled={disabled}
            onClick={onClick}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
            {checked !== undefined && (
                <span className="flex h-4 w-4 items-center justify-center">{checked && <Check className="h-3.5 w-3.5 text-sky-600" />}</span>
            )}
            {children}
        </button>
    )
}

/** Tombol biru "+" / aksi utama pada toolbar daftar. */
export const accPrimaryBtn =
    'inline-flex h-10 items-center justify-center gap-1.5 rounded bg-[var(--acc-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--acc-primary-hover)] disabled:opacity-50'

/** Tombol outline biru muda (Ambil / Proses / refresh). */
export const accOutlineBtn =
    'inline-flex h-9 items-center justify-center gap-1 rounded border border-sky-600 bg-white px-3 text-[13px] text-sky-800 hover:bg-sky-50 disabled:opacity-50'

/**
 * Tombol filter di ujung baris chip: menu berisi filter yang sedang aktif
 * (bisa dihapus satu per satu) dan "Hapus semua filter".
 */
export function FilterReset({
    active, onReset, items = [],
}: { active: boolean; onReset: () => void; items?: { label: string; onClear: () => void }[] }) {
    const [open, setOpen] = useState(false)
    const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))
    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                title="Filter aktif"
                aria-label="Filter aktif"
                className={cn(
                    'flex h-9 items-center gap-1 rounded border px-2.5 hover:bg-sky-200',
                    active ? 'border-sky-500 bg-sky-200 text-sky-900' : 'border-sky-400 bg-sky-100 text-sky-800',
                )}
            >
                <Filter className="h-4 w-4" />
                {active && <span className="text-xs font-semibold">{items.length || ''}</span>}
                <ChevronDown className="h-3 w-3" />
            </button>
            {open && (
                <div className="absolute left-0 top-full z-50 mt-1 w-72 rounded border border-slate-300 bg-white py-1 shadow-lg">
                    <div className="px-3 py-1 text-[11px] font-semibold uppercase text-slate-400">Filter aktif</div>
                    {items.length === 0 ? (
                        <p className="px-3 py-2 text-[13px] text-slate-500">Belum ada filter aktif. Pilih filter pada tombol di sebelah kiri.</p>
                    ) : (
                        <>
                            {items.map(i => (
                                <div key={i.label} className="flex items-center justify-between gap-2 px-3 py-1.5 text-[13px] text-slate-700 hover:bg-slate-50">
                                    <span className="truncate">{i.label}</span>
                                    <button type="button" aria-label={`Hapus filter ${i.label}`} onClick={i.onClear} className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-red-600">
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            ))}
                            <button
                                type="button"
                                onClick={() => { onReset(); setOpen(false) }}
                                className="mt-1 w-full border-t border-slate-200 px-3 py-2 text-left text-[13px] font-medium text-sky-800 hover:bg-sky-50"
                            >
                                Hapus semua filter
                            </button>
                        </>
                    )}
                </div>
            )}
        </div>
    )
}

/**
 * Strip tab di dalam halaman: tombol hijau "daftar" + tab "Data Baru".
 * Sama seperti Accurate: tombol hijau kembali ke daftar, tab menampilkan dokumen aktif.
 */
export function DocTabs({ listHref, title, closeHref }: { listHref: string; title: string; closeHref: string }) {
    return (
        <div className="flex h-10 shrink-0 items-end gap-1 border-b border-slate-300 bg-white pl-0">
            <Link
                href={listHref}
                title="Kembali ke daftar"
                aria-label="Kembali ke daftar"
                className="flex h-10 w-12 items-center justify-center rounded-tl bg-[var(--acc-green)] text-white hover:brightness-95"
            >
                <List className="h-5 w-5" />
            </Link>
            <div className="-mb-px flex h-10 items-center gap-3 border border-b-white border-slate-300 bg-white px-4 text-[15px] text-slate-800">
                {title}
                <Link href={closeHref} aria-label="Tutup" className="text-slate-500 hover:text-red-600"><X className="h-4 w-4" /></Link>
            </div>
        </div>
    )
}

/** Tab ikon vertikal di sisi kiri area rincian (seperti Accurate). */
export function SideTabs<T extends string>({
    value, onChange, items,
}: {
    value: T
    onChange: (v: T) => void
    items: { id: T; title: string; icon: ReactNode }[]
}) {
    return (
        <div className="flex w-11 shrink-0 flex-col gap-1 pt-3">
            {items.map(it => (
                <button
                    key={it.id}
                    type="button"
                    title={it.title}
                    aria-label={it.title}
                    onClick={() => onChange(it.id)}
                    className={cn(
                        'flex h-11 w-11 items-center justify-center rounded-l border border-r-0 text-slate-600',
                        value === it.id ? 'border-pink-400 bg-white text-pink-600' : 'border-slate-300 bg-slate-200 hover:bg-slate-100',
                    )}
                >
                    {it.icon}
                </button>
            ))}
        </div>
    )
}

/** Kotak ringkasan total di bawah grid (Sub Total | Pajak | Total). */
export function TotalBox({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
    return (
        <div className="min-w-[10rem] flex-1 border-l border-slate-300 px-4 py-2 first:border-l-0">
            <div className="text-[15px] text-slate-700">{label}</div>
            <div className={cn('mt-1 text-right text-xl tabular-nums text-slate-900', strong ? 'font-bold' : 'font-semibold')}>{children}</div>
        </div>
    )
}

/** Tombol simpan besar berwarna biru dengan menu panah (Simpan / Simpan & ...). */
export function SplitSave({
    onSave, disabled, saving, items, title = 'Simpan',
}: {
    onSave: () => void
    disabled?: boolean
    saving?: boolean
    title?: string
    items: { label: string; onClick: () => void; disabled?: boolean }[]
}) {
    const [open, setOpen] = useState(false)
    const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))
    return (
        <div ref={ref} className="relative flex h-[4.25rem] overflow-visible rounded bg-[var(--acc-primary)] text-white shadow">
            <button
                type="button"
                title={title}
                aria-label={title}
                disabled={disabled}
                onClick={onSave}
                className="flex w-16 items-center justify-center rounded-l hover:bg-[var(--acc-primary-hover)] disabled:opacity-60"
            >
                {saving ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Save className="h-8 w-8" />}
            </button>
            <button
                type="button"
                aria-label="Pilihan simpan"
                disabled={disabled}
                onClick={() => setOpen(o => !o)}
                className="flex w-8 items-center justify-center rounded-r border-l border-white/25 hover:bg-[var(--acc-primary-hover)] disabled:opacity-60"
            >
                <ChevronDown className="h-4 w-4" />
            </button>
            {open && (
                <div className="absolute right-0 top-full z-50 mt-1 min-w-[13rem] rounded border border-slate-300 bg-white py-1 text-slate-700 shadow-lg">
                    {items.map(it => (
                        <button
                            key={it.label}
                            type="button"
                            disabled={it.disabled}
                            onClick={() => { setOpen(false); it.onClick() }}
                            className="flex w-full items-center px-3 py-2 text-left text-[13px] hover:bg-slate-100 disabled:opacity-40"
                        >
                            {it.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

/** Bingkai halaman form/rincian: strip tab hijau + tab dokumen, lalu isi halaman di area abu muda. */
export function AccDocFrame({ listHref, title, children }: { listHref: string; title: string; children: ReactNode }) {
    return (
        <div className="-m-3 flex min-h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <DocTabs listHref={listHref} closeHref={listHref} title={title} />
            <div className="flex-1 bg-slate-50 p-3 sm:p-4">{children}</div>
        </div>
    )
}

/** Kartu tautan ke dokumen yang terkait (pesanan, pengiriman, penerimaan, dan sebagainya). */
export function RelatedLinks({ title = 'Dokumen Terkait', items }: {
    title?: string
    items: { label: string; hint?: string; href: string; hidden?: boolean }[]
}) {
    const shown = items.filter(i => !i.hidden)
    if (shown.length === 0) return null
    return (
        <div className="rounded border border-slate-300 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700">{title}</div>
            <ul className="divide-y divide-slate-100">
                {shown.map(i => (
                    <li key={i.label + i.href}>
                        <Link href={i.href} className="flex items-center justify-between gap-3 px-4 py-2 text-[14px] text-sky-800 hover:bg-sky-50">
                            <span>{i.label}</span>
                            {i.hint && <span className="truncate text-xs text-slate-500">{i.hint}</span>}
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    )
}
