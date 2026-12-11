'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { ChevronDown, LayoutDashboard, ShoppingCart, Package, Users, Truck, Calculator } from "lucide-react"

export function MainNav({
    className,
    ...props
}: React.HTMLAttributes<HTMLElement>) {
    const pathname = usePathname()

    const isActive = (path: string) => pathname?.startsWith(path)

    return (
        <nav
            className={cn("flex items-center space-x-2 lg:space-x-4", className)}
            {...props}
        >
            <Link
                href="/dashboard"
                className={cn(
                    "text-sm font-medium transition-colors hover:text-primary",
                    pathname === '/dashboard' ? "text-primary" : "text-muted-foreground"
                )}
            >
                <Button variant="ghost" size="sm" className={pathname === '/dashboard' ? "bg-accent" : ""}>
                    <LayoutDashboard className="mr-2 h-4 w-4" />
                    Dasbor
                </Button>
            </Link>

            {/* Sales & POS */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="sm"
                        className={cn(isActive('/dashboard/pos') ? "bg-accent text-accent-foreground" : "text-muted-foreground")}
                    >
                        <ShoppingCart className="mr-2 h-4 w-4" />
                        Penjualan & Kasir
                        <ChevronDown className="ml-1 h-3 w-3" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                    <DropdownMenuLabel>Kasir (Point of Sale)</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/pos">Kasir (POS)</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/pos/history">Riwayat Penjualan</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/pos/closing">Tutup Kas Harian</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Penjualan B2B & Pesanan</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/sales/quotations">Penawaran</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/sales/orders">Pesanan Penjualan</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/sales/invoices">Faktur Penjualan</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/sales/deliveries">Surat Jalan</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/sales/returns">Retur Penjualan</Link>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Inventory Management */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="sm"
                        className={cn(
                            (isActive('/dashboard/inventory') || isActive('/dashboard/products'))
                                ? "bg-accent text-accent-foreground" : "text-muted-foreground"
                        )}
                    >
                        <Package className="mr-2 h-4 w-4" />
                        Persediaan
                        <ChevronDown className="ml-1 h-3 w-3" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                    <DropdownMenuLabel>Manajemen Stok</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/inventory">Ringkasan Stok</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/products">Daftar Produk</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Operasional</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/inventory/adjustments">Penyesuaian Persediaan</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Laporan</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/inventory/valuation">Penilaian Persediaan</Link>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Procurement */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="sm"
                        className={cn(
                            (isActive('/dashboard/purchases') || isActive('/dashboard/vendors'))
                                ? "bg-accent text-accent-foreground" : "text-muted-foreground"
                        )}
                    >
                        <Truck className="mr-2 h-4 w-4" />
                        Pembelian
                        <ChevronDown className="ml-1 h-3 w-3" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                    <DropdownMenuLabel>Pemasok</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/vendors">Daftar Pemasok</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Pesanan</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/purchases/orders">Pesanan Pembelian</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/purchases/grn">Penerimaan Barang</Link>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Accounting */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="sm"
                        className={cn(
                            isActive('/dashboard/accounting')
                                ? "bg-accent text-accent-foreground" : "text-muted-foreground"
                        )}
                    >
                        <Calculator className="mr-2 h-4 w-4" />
                        Akuntansi
                        <ChevronDown className="ml-1 h-3 w-3" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                    <DropdownMenuLabel>Buku Besar</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/accounting/chart-of-accounts">Akun Perkiraan</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/accounting/bank-accounts">Rekening Bank</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/accounting/journal-entries">Jurnal Umum</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Utang Usaha</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/accounting/vendor-bills">Faktur Pembelian</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Piutang Usaha</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/accounting/customer-invoices">Faktur Pelanggan</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Laporan</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/accounting/reports/trial-balance">Neraca Saldo</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/reports/sales-tax">Laporan PPN</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/reports/wht">Laporan PPh</Link>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            {/* Fleet Management */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="sm"
                        className={cn(
                            isActive('/dashboard/fleet')
                                ? "bg-accent text-accent-foreground" : "text-muted-foreground"
                        )}
                    >
                        <Truck className="mr-2 h-4 w-4" />
                        Armada
                        <ChevronDown className="ml-1 h-3 w-3" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                    <DropdownMenuLabel>Operasional</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/fleet/vehicles">Kendaraan Toko Keliling</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/fleet/drivers">Pengemudi</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Pelacakan</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/fleet/trips">Perjalanan & Pelacakan Langsung</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Perawatan</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/fleet/maintenance">Catatan Servis</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Keuangan</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href="/dashboard/fleet/variances">Dasbor Selisih</Link>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

        </nav>
    )
}
