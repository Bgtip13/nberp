/**
 * Konstanta & helper pajak Indonesia.
 *
 * PPN: tarif nominal 12% (UU HPP). Untuk barang/jasa NON-mewah, DPP yang dipakai adalah
 * "nilai lain" = 11/12 x harga jual (PMK 131/2024), sehingga beban efektif = 11%.
 * Barang mewah (kena PPnBM) memakai DPP penuh dengan tarif 12%.
 *
 * Catatan: aturan pajak dapat berubah. Verifikasi dengan konsultan pajak sebelum dipakai.
 */
export const PPN_NOMINAL_RATE = 0.12
export const PPN_DPP_NILAI_LAIN = 11 / 12
/** Tarif efektif PPN untuk barang/jasa umum (non-mewah): 12% x 11/12 = 11% */
export const PPN_EFFECTIVE_RATE = PPN_NOMINAL_RATE * PPN_DPP_NILAI_LAIN
/** Tarif PPN barang mewah (DPP penuh) */
export const PPN_LUXURY_RATE = PPN_NOMINAL_RATE

/** Hitung PPN atas harga jual (belum termasuk PPN). */
export function hitungPPN(hargaJual: number, mewah = false): number {
  const rate = mewah ? PPN_LUXURY_RATE : PPN_EFFECTIVE_RATE
  return Math.round(hargaJual * rate)
}

/** Pisahkan PPN dari harga yang sudah termasuk PPN (harga inklusif). */
export function pisahkanPPN(hargaInklusif: number, mewah = false) {
  const rate = mewah ? PPN_LUXURY_RATE : PPN_EFFECTIVE_RATE
  const dpp = Math.round(hargaInklusif / (1 + rate))
  return { dpp, ppn: hargaInklusif - dpp }
}

/** Jenis PPh yang umum dipakai pada transaksi usaha. */
export const JENIS_PPH = [
  { kode: 'PPH21', nama: 'PPh Pasal 21', keterangan: 'Gaji/upah, honorarium karyawan & tenaga ahli' },
  { kode: 'PPH22', nama: 'PPh Pasal 22', keterangan: 'Pembelian barang oleh pemungut / impor' },
  { kode: 'PPH23', nama: 'PPh Pasal 23', keterangan: 'Jasa, sewa (selain tanah/bangunan), royalti' },
  { kode: 'PPH4_2', nama: 'PPh Pasal 4 ayat (2)', keterangan: 'Sewa tanah/bangunan, jasa konstruksi (final)' },
  { kode: 'PPH25', nama: 'PPh Pasal 25', keterangan: 'Angsuran PPh badan bulanan' },
] as const
