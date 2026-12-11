// components/mobile/mobile-nav.tsx
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, ShoppingCart, Package, Fuel, User, ClipboardList, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/components/providers/auth-provider'

type NavItem = { label: string; href: string; icon: LucideIcon; show: boolean }

export function MobileNav() {
  const pathname = usePathname()
  const { hasPermission, hasRole, isAdmin, loading } = useAuth()

  // Menu mengikuti izin pengguna: Pengirim/Mekanik hanya melihat Tugas, Driver/Sales melihat
  // Kasir, Persediaan, dan BBM.
  const canTasks = hasPermission('delivery.tasks.view') || hasPermission('delivery.installations.view')
  const isFieldSales = isAdmin() || hasRole('FLEET_DRIVER') || hasRole('SALES_STAFF')

  const items: NavItem[] = [
    { label: 'Beranda', href: '/mobile', icon: Home, show: true },
    { label: 'Tugas', href: '/mobile/tasks', icon: ClipboardList, show: canTasks },
    { label: 'Kasir', href: '/mobile/pos', icon: ShoppingCart, show: hasPermission('pos.sales.create') },
    { label: 'Persediaan', href: '/mobile/inventory', icon: Package, show: hasPermission('inventory.stock.view') },
    { label: 'BBM', href: '/mobile/fuel', icon: Fuel, show: isFieldSales },
    { label: 'Profil', href: '/mobile/profile', icon: User, show: true },
  ]
  // Selama izin belum termuat tampilkan menu minimal agar tidak berkedip
  const navItems = loading ? items.filter(i => i.href === '/mobile' || i.href === '/mobile/profile') : items.filter(i => i.show)

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-bottom z-40">
      <div className="grid" style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}>
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = pathname === item.href ||
                          (item.href !== '/mobile' && pathname?.startsWith(item.href))

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex flex-col items-center justify-center py-2 px-1 min-h-[60px] transition-colors",
                isActive
                  ? "text-primary"
                  : "text-gray-600 hover:text-gray-900"
              )}
            >
              <Icon className={cn(
                "w-6 h-6 mb-1",
                isActive && "scale-110 transition-transform"
              )} />
              <span className={cn(
                "text-xs font-medium",
                isActive && "font-semibold"
              )}>
                {item.label}
              </span>
              {isActive && (
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-primary rounded-t-full" />
              )}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

// Mobile header with sync status
export function MobileHeader({ title }: { title: string }) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-gray-200 px-4 py-3 safe-area-top">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
        {/* Add sync status or other header actions */}
      </div>
    </header>
  )
}
