'use client'

import { useState } from 'react'
import { Truck, HardHat } from 'lucide-react'
import { TaskList } from '@/components/delivery/task-list'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/components/providers/auth-provider'
import type { TaskType } from '@/lib/queries/sales-workflow'

/** Tugas lapangan: pengiriman (POD) untuk Pengirim/Driver, instalasi untuk Mekanik. */
export default function MobileTasksPage() {
    const { hasPermission, loading } = useAuth()
    const canDelivery = hasPermission('delivery.tasks.view')
    const canInstall = hasPermission('delivery.installations.view')
    const [picked, setPicked] = useState<TaskType | null>(null)

    if (loading) {
        return <div className="p-8 text-center text-sm text-muted-foreground">Memuat...</div>
    }
    if (!canDelivery && !canInstall) {
        return (
            <div className="p-6 text-center text-sm text-muted-foreground">
                Akun Anda belum memiliki izin untuk melihat tugas pengiriman atau instalasi.
                Hubungi administrator.
            </div>
        )
    }

    const active: TaskType = picked ?? (canDelivery ? 'DELIVERY' : 'INSTALLATION')

    return (
        <div className="space-y-3 p-4">
            {canDelivery && canInstall && (
                <div className="grid grid-cols-2 gap-2">
                    <Button variant={active === 'DELIVERY' ? 'default' : 'outline'} onClick={() => setPicked('DELIVERY')}>
                        <Truck className="mr-2 h-4 w-4" /> Pengiriman
                    </Button>
                    <Button variant={active === 'INSTALLATION' ? 'default' : 'outline'} onClick={() => setPicked('INSTALLATION')}>
                        <HardHat className="mr-2 h-4 w-4" /> Instalasi
                    </Button>
                </div>
            )}
            <TaskList key={active} type={active} basePath="/mobile/tasks" />
        </div>
    )
}
