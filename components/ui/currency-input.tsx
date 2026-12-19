'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

const fmtInt = (n: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n)

/** "1.234,5" -> 1234.5 */
function parse(text: string): number {
    if (!text) return 0
    const n = Number(text.replace(/\./g, '').replace(',', '.'))
    return Number.isFinite(n) ? n : 0
}

/** angka -> "1.234,5" (tanpa desimal bila bulat); 0 tampil kosong agar placeholder terlihat */
function format(value: number | null | undefined): string {
    if (!value) return ''
    const [int, dec] = String(Math.abs(value)).split('.')
    return `${value < 0 ? '-' : ''}${fmtInt(Number(int))}${dec ? ',' + dec.slice(0, 2) : ''}`
}

/**
 * Isian nominal Rupiah: awalan "Rp", titik pemisah ribuan otomatis, koma untuk desimal.
 * - Terkontrol: value + onValueChange
 * - Di dalam <form> tanpa state: name + defaultValue (nilai angka murni dikirim lewat input tersembunyi)
 */
export function CurrencyInput({
    value, defaultValue, onValueChange, name, id, className, placeholder = '0', disabled, required, allowDecimal = true, prefix = true, 'aria-label': ariaLabel,
}: {
    value?: number | null
    defaultValue?: number | null
    onValueChange?: (value: number) => void
    name?: string
    id?: string
    className?: string
    placeholder?: string
    disabled?: boolean
    required?: boolean
    allowDecimal?: boolean
    prefix?: boolean
    'aria-label'?: string
}) {
    const controlled = value !== undefined
    const [text, setText] = useState(() => format(controlled ? value : defaultValue))

    // sinkronkan bila nilai dari luar berubah (mis. alokasi otomatis, reset form)
    useEffect(() => {
        if (controlled && parse(text) !== Number(value || 0)) setText(format(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, controlled])

    const onChange = (raw: string) => {
        let cleaned = raw.replace(/[^\d,]/g, '')
        const comma = cleaned.indexOf(',')
        if (!allowDecimal) cleaned = cleaned.replace(/,/g, '')
        else if (comma >= 0) cleaned = cleaned.slice(0, comma + 1) + cleaned.slice(comma + 1).replace(/,/g, '').slice(0, 2)
        const [intPart, decPart] = cleaned.split(',')
        const intDigits = intPart.replace(/^0+(?=\d)/, '')
        const shown = (intDigits ? fmtInt(Number(intDigits)) : (decPart !== undefined ? '0' : '')) + (decPart !== undefined ? ',' + decPart : '')
        setText(shown)
        onValueChange?.(parse(shown))
    }

    return (
        <div className="relative">
            {prefix && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">Rp</span>}
            <input
                id={id}
                type="text"
                inputMode={allowDecimal ? 'decimal' : 'numeric'}
                autoComplete="off"
                aria-label={ariaLabel}
                disabled={disabled}
                required={required}
                placeholder={placeholder}
                value={text}
                onChange={e => onChange(e.target.value)}
                className={cn(
                    'h-9 w-full min-w-0 rounded border border-slate-300 bg-white py-1 pr-3 text-right text-base tabular-nums outline-none md:text-sm',
                    prefix ? 'pl-8' : 'pl-3',
                    'focus-visible:border-sky-500 focus-visible:ring-1 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-50',
                    className,
                )}
            />
            {name && <input type="hidden" name={name} value={parse(text)} />}
        </div>
    )
}
