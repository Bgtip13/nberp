'use client'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import dynamic from 'next/dynamic'
import { MapPin, Navigation } from "lucide-react"

// Dynamically import the map to avoid SSR issues
const LiveFleetMap = dynamic(() => import("@/components/fleet/live-map"), {
    ssr: false,
    loading: () => <div className="h-[600px] w-full bg-slate-100 animate-pulse flex items-center justify-center text-slate-400">Memuat Peta Armada...</div>
})

export default function FleetMapPage() {
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-slate-800">Pelacakan Armada Langsung</h1>
                    <p className="text-muted-foreground">Pantau armada aktif dan jaringan distribusi Anda secara real-time.</p>
                </div>
            </div>

            <Card className="border-slate-200 shadow-sm">
                <CardHeader className="bg-slate-50/50 border-b">
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-primary/10 rounded-lg">
                            <Navigation className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                            <CardTitle>Peta Armada Global</CardTitle>
                            <CardDescription>Menampilkan semua kendaraan yang sedang berjalan</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="h-[700px] w-full">
                        <LiveFleetMap />
                    </div>
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium">Perjalanan Aktif</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">Pembaruan Otomatis</div>
                        <p className="text-xs text-muted-foreground">Diperbarui setiap 30 detik</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium">Penyedia Peta</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">OpenStreetMap</div>
                        <p className="text-xs text-muted-foreground">Data GIS standar</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium">Presisi Pelacakan</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">Akurasi Tinggi</div>
                        <p className="text-xs text-muted-foreground">GPS + Kecepatan + Arah</p>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
