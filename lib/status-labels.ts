/** Label status dalam Bahasa Indonesia. Nilai di database tetap bahasa Inggris. */
const LABELS: Record<string, string> = {
  draft: 'Draf', pending: 'Menunggu', pending_approval: 'Menunggu Persetujuan', approved: 'Disetujui',
  posted: 'Terposting', cancelled: 'Dibatalkan', canceled: 'Dibatalkan', void: 'Dibatalkan', voided: 'Dibatalkan',
  rejected: 'Ditolak', sent: 'Terkirim', confirmed: 'Dikonfirmasi', processing: 'Diproses', in_progress: 'Sedang Berjalan',
  shipped: 'Dikirim', delivered: 'Terkirim (POD)', received: 'Diterima', partial: 'Sebagian', partially_received: 'Diterima Sebagian',
  completed: 'Selesai', complete: 'Selesai', closed: 'Ditutup', open: 'Terbuka', expired: 'Kedaluwarsa', converted: 'Dikonversi',
  paid: 'Lunas', unpaid: 'Belum Dibayar', overdue: 'Lewat Jatuh Tempo', refunded: 'Dikembalikan Dananya',
  active: 'Aktif', inactive: 'Nonaktif', suspended: 'Ditangguhkan', terminated: 'Diberhentikan', probation: 'Masa Percobaan',
  retired: 'Dipensiunkan', maintenance: 'Perawatan', planned: 'Direncanakan', resolved: 'Selesai', escalated: 'Dieskalasi',
  present: 'Hadir', absent: 'Tidak Hadir', late: 'Terlambat', half_day: 'Setengah Hari', on_leave: 'Cuti', leave: 'Cuti',
  processed: 'Diproses', generated: 'Dibuat', settled: 'Diselesaikan', issued: 'Diberikan', recovered: 'Dilunasi',
  reversed: 'Dibalik', failed: 'Gagal', synced: 'Tersinkron', retrying: 'Mencoba Ulang', online: 'Online', offline: 'Offline',
}

export function statusLabel(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-'
  const key = String(value).trim().toLowerCase().replace(/[\s-]+/g, '_')
  return LABELS[key] ?? String(value)
}
