/** Daftar bank di Indonesia untuk pilihan rekening (bukan input bebas). */
export const BANK_INDONESIA = [
  // Bank BUMN / Himbara
  'Bank Mandiri', 'Bank Rakyat Indonesia (BRI)', 'Bank Negara Indonesia (BNI)', 'Bank Tabungan Negara (BTN)', 'Bank Syariah Indonesia (BSI)',
  // Bank swasta nasional
  'Bank Central Asia (BCA)', 'Bank CIMB Niaga', 'Bank Permata', 'Bank Danamon', 'Bank OCBC NISP', 'Bank Panin',
  'Bank Maybank Indonesia', 'Bank Mega', 'Bank BTPN', 'Bank Sinarmas', 'Bank UOB Indonesia', 'Bank Muamalat Indonesia',
  'Bank KB Bukopin', 'Bank Syariah Mandiri', 'Bank DBS Indonesia', 'Bank HSBC Indonesia', 'Citibank Indonesia',
  // Bank digital
  'Bank Jago', 'SeaBank', 'blu by BCA Digital', 'Jenius (BTPN)', 'Allo Bank', 'Bank Neo Commerce', 'Line Bank (Hana)',
  // Bank Pembangunan Daerah
  'Bank DKI', 'Bank BJB', 'Bank Jateng', 'Bank Jatim', 'Bank DIY (BPD DIY)', 'Bank Sumut', 'Bank Nagari', 'Bank Kalsel',
  'Bank Kaltimtara', 'Bank Sulselbar', 'Bank NTB Syariah', 'Bank Papua',
  // Lainnya
  'Bank Lainnya',
] as const

export type BankIndonesia = (typeof BANK_INDONESIA)[number]
