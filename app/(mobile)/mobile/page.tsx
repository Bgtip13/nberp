'use client'

import { Card } from '@/components/ui/card'
import { ShoppingCart, Package, Fuel, MapPin, Navigation, Truck, HardHat, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { useAutoSync } from '@/lib/offline/sync'
import { useLocationTracker } from '@/lib/hooks/use-location-tracker'
import { useAuth } from '@/components/providers/auth-provider'
import { useMyPendingTaskCounts } from '@/lib/queries/sales-workflow'

type Action = { label: string; href: string; icon: LucideIcon; color: string; badge?: number }

export default function MobileHomePage() {
    const { stats } = useAutoSync()
    const { isTracking } = useLocationTracker()
    const { user, hasPermission, hasRole, isAdmin, loading } = useAuth()

    const canDelivery = hasPermission('delivery.tasks.view')
    const canInstall = hasPermission('delivery.installations.view')
    const { data: counts } = useMyPendingTaskCounts({ delivery: canDelivery, installation: canInstall })
    const isFieldSales = isAdmin() || hasRole('FLEET_DRIVER') || hasRole('SALES_STAFF')

    const quickActions: Action[] = [
        ...(canDelivery ? [{ label: 'Tugas Pengiriman', href: '/mobile/tasks', icon: Truck, color: 'bg-blue-600', badge: counts?.DELIVERY }] : []),
        ...(canInstall ? [{ label: 'Tugas Instalasi', href: '/mobile/tasks', icon: HardHat, color: 'bg-indigo-600', badge: counts?.INSTALLATION }] : []),
        ...(isFieldSales ? [{
            label: isTracking ? 'Perjalanan Berjalan' : 'Mulai Perjalanan',
            href: '/mobile/trip',
            icon: isTracking ? Navigation : MapPin,
            color: isTracking ? 'bg-green-600 animate-pulse' : 'bg-primary',
        }] : []),
        ...(hasPermission('pos.sales.create') ? [{ label: 'Penjualan Baru', href: '/mobile/pos', icon: ShoppingCart, color: 'bg-primary/50' }] : []),
        ...(hasPermission('inventory.stock.view') ? [{ label: 'Lihat Stok', href: '/mobile/inventory', icon: Package, color: 'bg-green-500' }] : []),
        ...(isFieldSales ? [{ label: 'Catat BBM', href: '/mobile/fuel', icon: Fuel, color: 'bg-orange-500' }] : []),
    ]

    const hasTasks = canDelivery || canInstall
    const pendingTotal = (canDelivery ? counts?.DELIVERY ?? 0 : 0) + (canInstall ? counts?.INSTALLATION ?? 0 : 0)

    return (
        <div className="p-4 space-y-6">
            <div>
                <h1 className="text-2xl font-bold">Halo{user?.full_name ? `, ${user.full_name}` : ''}</h1>
                <p className="text-gray-600">
                    {hasTasks
                        ? pendingTotal > 0 ? `${pendingTotal} tugas menunggu Anda.` : 'Belum ada tugas yang menunggu.'
                        : 'Siap memulai hari Anda?'}
                </p>
            </div>

            {stats.total > 0 && (
                <Card className="p-4 bg-orange-50 border-orange-200">
                    <p className="text-sm font-medium text-orange-900">
                        {stats.total} data menunggu sinkronisasi
                    </p>
                </Card>
            )}

            {!loading && quickActions.length === 0 && (
                <Card className="p-4 text-sm text-gray-600">
                    Akun Anda belum memiliki menu aplikasi mobile. Hubungi administrator untuk mengatur izin peran Anda.
                </Card>
            )}

            <div className="grid grid-cols-2 gap-4">
                {quickActions.map((action) => {
                    const Icon = action.icon
                    return (
                        <Link key={action.label} href={action.href}>
                            <Card className="relative p-6 text-center hover:shadow-lg transition-shadow">
                                {!!action.badge && (
                                    <span className="absolute right-3 top-3 min-w-6 rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-bold text-white">
                                        {action.badge}
                                    </span>
                                )}
                                <div className={`w-12 h-12 ${action.color} rounded-full flex items-center justify-center mx-auto mb-3`}>
                                    <Icon className="w-6 h-6 text-white" />
                                </div>
                                <p className="font-medium">{action.label}</p>
                            </Card>
                        </Link>
                    )
                })}
            </div>

            {isFieldSales && (
                <Card className="p-4">
                    <h2 className="font-semibold mb-3">Aktivitas Hari Ini</h2>
                    <div className="space-y-2">
                        <div className="flex justify-between">
                            <span className="text-gray-600">Penjualan</span>
                            <span className="font-medium">Rp 0</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-600">Pelanggan</span>
                            <span className="font-medium">0</span>
                        </div>
                    </div>
                </Card>
            )}
        </div>
    )
}
