'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ComboOption = { value: string; label: string; sub?: string; keywords?: string; /** teks rata kanan (mis. kode pelanggan), gaya Accurate */ right?: string }

/**
 * Combobox ringan (tanpa portal) dengan pencarian dan navigasi keyboard.
 * Dipakai di form transaksi agar pilihan pelanggan/barang selalu dapat diklik,
 * dibuka, dicari, dan dipilih - termasuk di dalam dialog.
 */
export function Combobox({
    options, value, onChange, placeholder = 'Pilih...', emptyText = 'Tidak ada data', disabled, className, inputClassName, clearOnSelect,
}: {
    options: ComboOption[]
    value?: string
    onChange: (value: string, option: ComboOption) => void
    placeholder?: string
    emptyText?: string
    disabled?: boolean
    className?: string
    inputClassName?: string
    /** true: kolom dikosongkan setelah memilih (dipakai untuk baris "tambah barang") */
    clearOnSelect?: boolean
}) {
    const root = useRef<HTMLDivElement>(null)
    const [open, setOpen] = useState(false)
    const [q, setQ] = useState('')
    const [active, setActive] = useState(0)
    const selected = options.find(o => o.value === value)

    const list = useMemo(() => {
        const term = q.trim().toLowerCase()
        const rows = term
            ? options.filter(o => `${o.label} ${o.sub ?? ''} ${o.keywords ?? ''}`.toLowerCase().includes(term))
            : options
        return rows.slice(0, 60)
    }, [options, q])

    useEffect(() => {
        const onDoc = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) { setOpen(false); setQ('') } }
        document.addEventListener('mousedown', onDoc)
        return () => document.removeEventListener('mousedown', onDoc)
    }, [])
    useEffect(() => { setActive(0) }, [q, open])

    const pick = (o: ComboOption) => {
        onChange(o.value, o)
        setOpen(false)
        setQ('')
    }

    return (
        <div ref={root} className={cn('relative', className)}>
            <div
                className={cn(
                    'flex h-8 w-full items-center gap-1 rounded border border-slate-300 bg-white px-2 text-sm focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500',
                    disabled && 'cursor-not-allowed bg-slate-100 opacity-70',
                )}
                onClick={() => !disabled && setOpen(true)}
            >
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <input
                    disabled={disabled}
                    className={cn('min-w-0 flex-1 bg-transparent outline-none placeholder:text-slate-400', inputClassName)}
                    placeholder={selected && !clearOnSelect ? selected.label : placeholder}
                    value={open ? q : (clearOnSelect ? '' : selected?.label ?? '')}
                    onFocus={() => setOpen(true)}
                    onChange={e => { setQ(e.target.value); setOpen(true) }}
                    onKeyDown={e => {
                        if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(a + 1, list.length - 1)) }
                        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
                        else if (e.key === 'Enter' && open && list[active]) { e.preventDefault(); pick(list[active]) }
                        else if (e.key === 'Escape') { setOpen(false); setQ('') }
                    }}
                />
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </div>
            {open && (
                <div className="absolute left-0 right-0 top-full z-[160] mt-0.5 max-h-72 min-w-[20rem] overflow-y-auto rounded border border-slate-300 bg-white shadow-lg" role="listbox">
                    {list.length === 0 ? (
                        <div className="px-3 py-3 text-center text-xs text-slate-500">{emptyText}</div>
                    ) : list.map((o, i) => (
                        <button
                            key={o.value}
                            type="button"
                            role="option"
                            aria-selected={o.value === value}
                            onMouseDown={e => { e.preventDefault(); pick(o) }}
                            onMouseEnter={() => setActive(i)}
                            className={cn(
                                'flex w-full flex-col items-stretch border-b border-slate-100 px-3 py-2 text-left text-sm last:border-b-0',
                                i === active ? 'bg-slate-200/80' : 'hover:bg-slate-50',
                                o.value === value && 'font-semibold',
                            )}
                        >
                            <span className="flex items-baseline justify-between gap-4">
                                <span className="text-[15px] text-slate-800">{o.label}</span>
                                {o.right && <span className="shrink-0 text-xs tabular-nums text-slate-600">{o.right}</span>}
                            </span>
                            {o.sub && <span className="mt-0.5 text-xs leading-snug text-slate-500">{o.sub}</span>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}
