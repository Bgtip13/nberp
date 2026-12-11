'use client'

import dynamic from 'next/dynamic'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

const LiveFleetMap = dynamic(() => import('@/components/fleet/live-map'), {
    ssr: false,
    loading: () => <Skeleton className="h-[600px] w-full rounded-lg" />
})

export default function FleetLivePage() {
    return (
        <div className="flex-1 space-y-4 p-8 pt-6">
            <div className="flex items-center justify-between space-y-2">
                <h2 className="text-3xl font-bold tracking-tight">Pelacakan Armada Langsung</h2>
                <p className="text-muted-foreground">Tampilan real-time seluruh kendaraan yang aktif.</p>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Peta Perjalanan Aktif</CardTitle>
                </CardHeader>
                <CardContent className="p-0 border-t">
                    <LiveFleetMap />
                </CardContent>
            </Card>
        </div>
    )
}
