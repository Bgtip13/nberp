import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { format } from "date-fns"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Zona waktu & locale default aplikasi (Indonesia, WIB). */
export const LOCALE = 'id-ID'
export const TIME_ZONE = 'Asia/Jakarta'

/** Format angka gaya Indonesia: 1.250.000 (titik ribuan, koma desimal). */
export function formatNumber(value: number | string | null | undefined, maxFractionDigits = 2) {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '0'
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: maxFractionDigits }).format(n)
}

/** Format Rupiah: Rp 1.250.000 (tanpa desimal, sesuai praktik akuntansi di Indonesia). */
export function formatCurrency(amount: number | string | null | undefined) {
  const n = Number(amount ?? 0)
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0)
}

/** Alias agar kode lebih mudah dibaca. */
export const formatRupiah = formatCurrency

export function formatDate(date: string | Date | null | undefined) {
  if (!date) return "-"
  try {
    return format(new Date(date), "dd/MM/yyyy")
  } catch (error) {
    return "-"
  }
}

/** Tanggal + jam gaya Indonesia (WIB). */
export function formatDateTime(date: string | Date | null | undefined) {
  if (!date) return "-"
  try {
    return new Intl.DateTimeFormat(LOCALE, {
      dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE,
    }).format(new Date(date)) + ' WIB'
  } catch (error) {
    return "-"
  }
}

export async function getFormattedAddress(lat: number, lon: number): Promise<string> {
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`)
    const data = await response.json()
    return data.display_name || `${lat.toFixed(6)}, ${lon.toFixed(6)}`
  } catch (error) {
    return `${lat.toFixed(6)}, ${lon.toFixed(6)}`
  }
}
