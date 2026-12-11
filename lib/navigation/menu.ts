import {
  ShoppingCart, ShoppingBag, Package, Landmark, BookOpen, BarChart3, Users, Truck, Settings,
  Receipt, FileText, ClipboardList, PackageCheck, Undo2, Store, Contact, Boxes, ArrowLeftRight,
  SlidersHorizontal, Banknote, Scale, CalendarCheck, Wallet, MapPin, Car, UserCog, Wrench, Radar,
  AlertTriangle, ShieldCheck, Building2, Percent, FileSpreadsheet, HandCoins, ClipboardCheck,
  LayoutDashboard, Calculator, UserRound, CalendarOff, History, CreditCard, FileSignature,
  Gauge, LineChart, PiggyBank, Camera, HardHat, Tags, Ruler, type LucideIcon,
} from 'lucide-react'

/**
 * Jenis menu (warna ubin mengikuti kebiasaan Accurate):
 *  transaksi = hijau, master = biru, laporan = ungu, pengaturan = oranye
 */
export type MenuKind = 'transaksi' | 'master' | 'laporan' | 'pengaturan'

export interface MenuItem {
  label: string
  href: string
  permission: string
  kind: MenuKind
  icon: LucideIcon
  keywords?: string
}

export interface MenuModule {
  id: string
  label: string
  icon: LucideIcon
  items: MenuItem[]
}

export const DASHBOARD_HREF = '/dashboard'

export const MENU_MODULES: MenuModule[] = [
  {
    id: 'penjualan', label: 'Penjualan', icon: ShoppingCart,
    items: [
      { label: 'Penawaran Penjualan', href: '/dashboard/sales/quotations', permission: 'sales.quotations.read', kind: 'transaksi', icon: FileSignature, keywords: 'quotation penawaran' },
      { label: 'Pesanan Penjualan', href: '/dashboard/sales/orders', permission: 'sales.orders.read', kind: 'transaksi', icon: ClipboardList, keywords: 'sales order so' },
      { label: 'Pengiriman Pesanan', href: '/dashboard/sales/deliveries', permission: 'sales.deliveries.read', kind: 'transaksi', icon: Truck, keywords: 'surat jalan delivery' },
      { label: 'Tugas Pengiriman (POD)', href: '/dashboard/delivery/pod', permission: 'delivery.tasks.view', kind: 'transaksi', icon: Camera, keywords: 'pod proof of delivery pengirim bukti kirim' },
      { label: 'Tugas Instalasi Mekanik', href: '/dashboard/delivery/installations', permission: 'delivery.installations.view', kind: 'transaksi', icon: HardHat, keywords: 'mekanik instalasi pemasangan pengerjaan' },
      { label: 'Faktur Penjualan', href: '/dashboard/sales/invoices', permission: 'sales.invoices.read', kind: 'transaksi', icon: FileText, keywords: 'invoice faktur' },
      { label: 'Penerimaan Penjualan', href: '/dashboard/accounting/receipt-vouchers', permission: 'accounting.receipt_vouchers.read', kind: 'transaksi', icon: HandCoins, keywords: 'terima pembayaran pelanggan' },
      { label: 'Retur Penjualan', href: '/dashboard/sales/returns', permission: 'sales.returns.read', kind: 'transaksi', icon: Undo2, keywords: 'return' },
      { label: 'Kasir (POS)', href: '/dashboard/pos', permission: 'pos.sales.create', kind: 'transaksi', icon: Store, keywords: 'pos kasir point of sale' },
      { label: 'Tutup Kas Harian', href: '/dashboard/pos/closing', permission: 'pos.closing.view', kind: 'transaksi', icon: ClipboardCheck, keywords: 'closing tutup kasir' },
      { label: 'Pelanggan', href: '/dashboard/sales/customers', permission: 'sales.customers.read', kind: 'master', icon: Contact, keywords: 'customer' },
      { label: 'Riwayat Penjualan POS', href: '/dashboard/pos/history', permission: 'pos.sales.view', kind: 'laporan', icon: History },
    ],
  },
  {
    id: 'pembelian', label: 'Pembelian', icon: ShoppingBag,
    items: [
      { label: 'Pesanan Pembelian', href: '/dashboard/purchases/orders', permission: 'procurement.purchase_orders.read', kind: 'transaksi', icon: ClipboardList, keywords: 'purchase order po' },
      { label: 'Penerimaan Barang', href: '/dashboard/purchases/grn', permission: 'procurement.grn.read', kind: 'transaksi', icon: PackageCheck, keywords: 'grn goods receipt' },
      { label: 'Faktur Pembelian', href: '/dashboard/accounting/vendor-bills', permission: 'accounting.vendor_bills.read', kind: 'transaksi', icon: Receipt, keywords: 'vendor bill tagihan' },
      { label: 'Pembayaran Pembelian', href: '/dashboard/accounting/payment-vouchers', permission: 'accounting.payment_vouchers.read', kind: 'transaksi', icon: Banknote, keywords: 'bayar pemasok' },
      { label: 'Pemasok', href: '/dashboard/vendors', permission: 'procurement.vendors.read', kind: 'master', icon: Building2, keywords: 'vendor supplier' },
    ],
  },
  {
    id: 'persediaan', label: 'Persediaan', icon: Package,
    items: [
      { label: 'Barang & Jasa', href: '/dashboard/products', permission: 'inventory.products.read', kind: 'master', icon: Boxes, keywords: 'produk barang product' },
      { label: 'Kategori Barang', href: '/dashboard/inventory/categories', permission: 'inventory.products.read', kind: 'master', icon: Tags, keywords: 'kategori category jenis' },
      { label: 'Satuan', href: '/dashboard/inventory/units', permission: 'inventory.products.read', kind: 'master', icon: Ruler, keywords: 'satuan unit uom pcs' },
      { label: 'Penyesuaian Persediaan', href: '/dashboard/inventory/adjustments', permission: 'inventory.stock.adjust', kind: 'transaksi', icon: SlidersHorizontal, keywords: 'adjustment opname' },
      { label: 'Ringkasan Stok', href: '/dashboard/inventory', permission: 'inventory.stock.view', kind: 'laporan', icon: Package, keywords: 'stok inventory' },
      { label: 'Penilaian Persediaan', href: '/dashboard/inventory/valuation', permission: 'inventory.stock.view', kind: 'laporan', icon: Gauge, keywords: 'valuation hpp fifo' },
    ],
  },
  {
    id: 'kasbank', label: 'Kas & Bank', icon: Landmark,
    items: [
      { label: 'Pembayaran', href: '/dashboard/accounting/payment-vouchers', permission: 'accounting.payment_vouchers.read', kind: 'transaksi', icon: Banknote },
      { label: 'Penerimaan', href: '/dashboard/accounting/receipt-vouchers', permission: 'accounting.receipt_vouchers.read', kind: 'transaksi', icon: HandCoins },
      { label: 'Rekening Bank', href: '/dashboard/accounting/bank-accounts', permission: 'accounting.bank_accounts.read', kind: 'master', icon: CreditCard, keywords: 'bank rekening' },
    ],
  },
  {
    id: 'bukubesar', label: 'Buku Besar', icon: BookOpen,
    items: [
      { label: 'Akun Perkiraan', href: '/dashboard/accounting/chart-of-accounts', permission: 'accounting.chart_of_accounts.read', kind: 'master', icon: BookOpen, keywords: 'coa chart of accounts akun' },
      { label: 'Jurnal Umum', href: '/dashboard/accounting/journal-entries', permission: 'accounting.journal_entries.read', kind: 'transaksi', icon: FileSpreadsheet, keywords: 'journal' },
      { label: 'Faktur Pelanggan (Piutang)', href: '/dashboard/accounting/customer-invoices', permission: 'accounting.customer_invoices.read', kind: 'laporan', icon: Wallet, keywords: 'piutang receivable' },
    ],
  },
  {
    id: 'laporan', label: 'Laporan', icon: BarChart3,
    items: [
      { label: 'Laporan Keuangan', href: '/dashboard/accounting/reports/financial', permission: 'accounting.reports.read', kind: 'laporan', icon: LineChart, keywords: 'laba rugi neraca umur piutang utang' },
      { label: 'Neraca Saldo', href: '/dashboard/accounting/reports/trial-balance', permission: 'accounting.reports.read', kind: 'laporan', icon: Scale, keywords: 'trial balance' },
      { label: 'Register Transaksi', href: '/dashboard/accounting/reports/registers', permission: 'accounting.reports.read', kind: 'laporan', icon: FileSpreadsheet },
      { label: 'Laporan PPN', href: '/dashboard/reports/sales-tax', permission: 'accounting.reports.read', kind: 'laporan', icon: Percent, keywords: 'ppn pajak spt masa' },
      { label: 'Laporan PPh', href: '/dashboard/reports/wht', permission: 'accounting.reports.read', kind: 'laporan', icon: Calculator, keywords: 'pph potongan pajak' },
    ],
  },
  {
    id: 'karyawan', label: 'Karyawan', icon: Users,
    items: [
      { label: 'Data Karyawan', href: '/dashboard/hr/employees', permission: 'hr.employees.read', kind: 'master', icon: UserRound },
      { label: 'Absensi', href: '/dashboard/hr/attendance', permission: 'hr.attendance.view', kind: 'transaksi', icon: CalendarCheck },
      { label: 'Cuti', href: '/dashboard/hr/leaves', permission: 'hr.leaves.request', kind: 'transaksi', icon: CalendarOff },
      { label: 'Kasbon & Pinjaman', href: '/dashboard/hr/advances', permission: 'hr.advances.create', kind: 'transaksi', icon: PiggyBank },
      { label: 'Penggajian', href: '/dashboard/hr/payroll', permission: 'hr.payroll.view', kind: 'transaksi', icon: Wallet, keywords: 'gaji payroll bpjs pph21' },
    ],
  },
  {
    id: 'armada', label: 'Armada', icon: Truck,
    items: [
      { label: 'Perjalanan', href: '/dashboard/fleet/trips', permission: 'fleet:trips:view', kind: 'transaksi', icon: MapPin },
      { label: 'Perawatan Kendaraan', href: '/dashboard/fleet/maintenance', permission: 'fleet:maintenance:view', kind: 'transaksi', icon: Wrench },
      { label: 'Kendaraan', href: '/dashboard/fleet/vehicles', permission: 'fleet:vehicles:view', kind: 'master', icon: Car },
      { label: 'Pengemudi', href: '/dashboard/fleet/drivers', permission: 'fleet:drivers:view', kind: 'master', icon: UserCog },
      { label: 'Pelacakan Langsung', href: '/dashboard/fleet/live', permission: 'fleet:trips:view', kind: 'laporan', icon: Radar },
      { label: 'Peta Armada', href: '/dashboard/fleet/maps', permission: 'fleet:trips:view', kind: 'laporan', icon: MapPin },
      { label: 'Selisih Armada', href: '/dashboard/fleet/variances', permission: 'fleet:trips:view', kind: 'laporan', icon: AlertTriangle },
    ],
  },
  {
    id: 'pengaturan', label: 'Pengaturan', icon: Settings,
    items: [
      { label: 'Profil Perusahaan', href: '/setup', permission: 'settings.company.manage', kind: 'pengaturan', icon: Building2, keywords: 'persiapan data perusahaan setup npwp' },
      { label: 'Pengguna', href: '/dashboard/settings/users', permission: 'settings.users.read', kind: 'pengaturan', icon: Users, keywords: 'user' },
      { label: 'Hak Akses (Peran)', href: '/dashboard/settings/roles', permission: 'settings.roles.manage', kind: 'pengaturan', icon: ShieldCheck, keywords: 'role akses grup permission' },
    ],
  },
]

/** Semua item menu (tanpa duplikat href) untuk pencarian dan judul tab. */
export const ALL_MENU_ITEMS: (MenuItem & { module: string })[] = (() => {
  const seen = new Set<string>()
  const out: (MenuItem & { module: string })[] = []
  for (const m of MENU_MODULES) for (const it of m.items) {
    if (seen.has(it.href)) continue
    seen.add(it.href); out.push({ ...it, module: m.label })
  }
  return out
})()

/** Cari item menu yang cocok untuk sebuah path (prefix terpanjang). */
export function findMenuItem(pathname: string) {
  let best: (typeof ALL_MENU_ITEMS)[number] | undefined
  for (const it of ALL_MENU_ITEMS) {
    if (pathname === it.href || pathname.startsWith(it.href + '/')) {
      if (!best || it.href.length > best.href.length) best = it
    }
  }
  return best
}

export const KIND_STYLE: Record<MenuKind, { tile: string; icon: string; label: string }> = {
  transaksi: { tile: 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200', icon: 'text-emerald-700', label: 'Transaksi' },
  master: { tile: 'bg-sky-50 hover:bg-sky-100 border-sky-200', icon: 'text-sky-700', label: 'Data Master' },
  laporan: { tile: 'bg-violet-50 hover:bg-violet-100 border-violet-200', icon: 'text-violet-700', label: 'Laporan' },
  pengaturan: { tile: 'bg-amber-50 hover:bg-amber-100 border-amber-200', icon: 'text-amber-700', label: 'Pengaturan' },
}

export { LayoutDashboard }
