'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'

// Menampilkan pesan galat di layar, menggantikan "Application error" bawaan Next.js
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    useEffect(() => { console.error(error) }, [error])

    return (
        <div className="mx-auto max-w-xl space-y-3 p-8">
            <h2 className="text-lg font-semibold">Halaman ini mengalami galat</h2>
            <pre className="whitespace-pre-wrap rounded border bg-muted p-3 text-xs">{error.message}</pre>
            <div className="flex gap-2">
                <Button onClick={reset}>Coba lagi</Button>
                <Button variant="outline" onClick={() => window.location.reload()}>Muat ulang</Button>
            </div>
        </div>
    )
}
