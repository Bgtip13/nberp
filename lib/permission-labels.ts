/**
 * Label izin akses dalam bahasa Indonesia. Hanya untuk tampilan:
 * kode izin di database (mis. accounting.journal_entries.delete) tidak berubah.
 */

const MODULES: Record<string, string> = {
    dashboard: 'Dasbor',
    inventory: 'Persediaan',
    hr: 'SDM',
    pos: 'Kasir',
    sales: 'Penjualan',
    procurement: 'Pembelian',
    accounting: 'Akuntansi',
    fleet: 'Armada',
    reports: 'Laporan',
    settings: 'Pengaturan',
    delivery: 'Pengiriman & Instalasi',
    system: 'Sistem',
}

const RESOURCES: Record<string, string> = {
    overview: 'Ringkasan',
    products: 'Produk',
    stock: 'Stok',
    locations: 'Lokasi',
    reports: 'Laporan',
    employees: 'Karyawan',
    attendance: 'Absensi',
    leaves: 'Cuti',
    advances: 'Kasbon & Pinjaman',
    payroll: 'Penggajian',
    sales: 'Penjualan',
    closing: 'Tutup Kasir Harian',
    customers: 'Pelanggan',
    quotations: 'Penawaran',
    orders: 'Pesanan Penjualan',
    invoices: 'Faktur Penjualan',
    returns: 'Retur',
    deliveries: 'Surat Jalan',
    vendors: 'Pemasok',
    purchase_orders: 'Pesanan Pembelian',
    grn: 'Penerimaan Barang (GRN)',
    vendor_bills: 'Faktur Pembelian',
    payment_vouchers: 'Bukti Pembayaran',
    receipt_vouchers: 'Bukti Penerimaan',
    journal_entries: 'Jurnal Umum',
    chart_of_accounts: 'Bagan Akun',
    customer_invoices: 'Faktur Pelanggan',
    bank_accounts: 'Rekening Bank',
    vehicles: 'Kendaraan',
    drivers: 'Pengemudi',
    trips: 'Perjalanan',
    maintenance: 'Perawatan',
    variances: 'Selisih',
    trial_balance: 'Neraca Saldo',
    profit_loss: 'Laba Rugi',
    balance_sheet: 'Neraca',
    aging: 'Umur Piutang & Utang',
    registers: 'Register Transaksi',
    company: 'Perusahaan',
    users: 'Pengguna',
    roles: 'Peran & Izin Akses',
    tasks: 'Tugas Pengiriman (POD)',
    installations: 'Tugas Instalasi Mekanik',
    audit_logs: 'Log Audit',
    health: 'Kesehatan Sistem',
}

const ACTIONS: Record<string, string> = {
    adjust: 'Sesuaikan',
    approve: 'Setujui',
    approve_adjustment: 'Setujui Penyesuaian',
    approve_transfer: 'Setujui Pemindahan',
    cancel: 'Batalkan',
    convert: 'Konversi',
    create: 'Buat',
    delete: 'Hapus',
    email: 'Kirim Email',
    manage: 'Kelola',
    mark: 'Catat',
    perform: 'Lakukan',
    post: 'Posting',
    read: 'Lihat',
    request: 'Ajukan',
    reverse: 'Balik (Jurnal Pembalik)',
    send: 'Kirim',
    transfer: 'Pindahkan',
    update: 'Ubah',
    view: 'Lihat',
    void: 'Batalkan (Void)',
    write: 'Ubah',
}

const pretty = (key: string) =>
    key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

export const moduleLabel = (module: string) => MODULES[module] ?? pretty(module)
export const resourceLabel = (resource: string) => RESOURCES[resource] ?? pretty(resource)
export const actionLabel = (action: string) => ACTIONS[action] ?? pretty(action)

/** Judul kelompok izin, mis. "Akuntansi / Jurnal Umum". */
export const permissionGroupTitle = (p: { module: string; resource: string }) =>
    `${moduleLabel(p.module)} / ${resourceLabel(p.resource)}`

/** Judul satu izin, mis. "Hapus Jurnal Umum". */
export const permissionTitle = (p: { resource: string; action: string }) =>
    `${actionLabel(p.action)} ${resourceLabel(p.resource)}`

/** Keterangan satu izin, mis. "Akuntansi - Jurnal Umum: Hapus". */
export const permissionDescription = (p: { module: string; resource: string; action: string }) =>
    `${moduleLabel(p.module)} - ${resourceLabel(p.resource)}: ${actionLabel(p.action)}`
