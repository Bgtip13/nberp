'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Building2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { createClient } from '@/lib/supabase/client'
import { runOnboarding, type OnboardingState } from '@/app/actions/onboarding'
import { toast } from 'sonner'

/**
 * Aktivasi pertama kali (1 halaman). Hanya bisa dipakai selama belum ada Super Admin;
 * setelah itu halaman ini otomatis mengalihkan ke /login.
 */
export default function OnboardingPage() {
    const router = useRouter()
    const [checking, setChecking] = useState(true)
    const [dbError, setDbError] = useState<string | null>(null)
    const [state, formAction, pending] = useActionState<OnboardingState | null, FormData>(runOnboarding, null)

    useEffect(() => {
        createClient()
            .rpc('needs_onboarding')
            .then(({ data, error }) => {
                if (error) {
                    setDbError('Database belum siap. Jalankan migrasi, seed, dan patch 005–009 di Supabase terlebih dahulu.')
                } else if (data === false) {
                    router.replace('/login')
                    return
                }
                setChecking(false)
            })
    }, [router])

    useEffect(() => {
        if (!state) return
        if (state.success) {
            toast.success(state.message)
            // Sesi belum ada; arahkan ke login (email & kata sandi baru saja dibuat)
            router.replace('/login')
        } else {
            toast.error(state.message)
        }
    }, [state, router])

    if (checking) {
        return (
            <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Memeriksa sistem...
            </div>
        )
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
            <Card className="w-full max-w-lg">
                <CardHeader className="text-center">
                    <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                        <Building2 className="h-7 w-7" />
                    </div>
                    <CardTitle className="text-2xl">Aktivasi Sistem</CardTitle>
                    <CardDescription>Isi data perusahaan dan akun administrator. Hanya sekali, tidak sampai satu menit.</CardDescription>
                </CardHeader>
                <CardContent>
                    {dbError && (
                        <p className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{dbError}</p>
                    )}
                    <form action={formAction} className="space-y-5">
                        <fieldset className="space-y-3">
                            <legend className="mb-1 text-sm font-semibold text-slate-700">Perusahaan</legend>
                            <div className="space-y-2">
                                <Label htmlFor="companyName">Nama perusahaan *</Label>
                                <Input id="companyName" name="companyName" placeholder="PT Maju Jaya" required />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="logo">Logo (opsional, PNG/JPG/WEBP, maks 1 MB)</Label>
                                <Input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" />
                            </div>
                        </fieldset>

                        <fieldset className="space-y-3">
                            <legend className="mb-1 text-sm font-semibold text-slate-700">Akun Administrator</legend>
                            <div className="space-y-2">
                                <Label htmlFor="fullName">Nama lengkap *</Label>
                                <Input id="fullName" name="fullName" required />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="email">Email *</Label>
                                <Input id="email" name="email" type="email" autoComplete="username" required />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-2">
                                    <Label htmlFor="password">Kata sandi * (min. 8)</Label>
                                    <Input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="confirmPassword">Ulangi kata sandi *</Label>
                                    <Input id="confirmPassword" name="confirmPassword" type="password" minLength={8} autoComplete="new-password" required />
                                </div>
                            </div>
                        </fieldset>

                        <Button type="submit" className="w-full" disabled={pending || !!dbError}>
                            {pending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Mengaktifkan...</> : 'Aktifkan Sistem'}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    )
}
