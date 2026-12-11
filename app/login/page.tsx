'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BrandLogo, BrandName } from '@/components/brand'
import { toast } from 'sonner'
import { homePathForRoles, needsVehicle } from '@/lib/utils/role-routing'

export default function LoginPage() {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const router = useRouter()
    const supabase = createClient()

    // Sistem baru yang belum punya admin -> arahkan ke aktivasi satu langkah
    useEffect(() => {
        supabase.rpc('needs_onboarding').then(({ data }) => {
            if (data === true) router.replace('/onboarding')
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)

        const { data, error } = await supabase.auth.signInWithPassword({ email, password })

        if (error) {
            toast.error('Gagal Masuk', { description: error.message })
            setLoading(false)
            return
        }

        toast.success('Berhasil masuk!')

        // Petugas lapangan (Pengirim, Mekanik, Driver, Sales Lapangan) bekerja lewat aplikasi mobile.
        // Memakai RPC get_user_roles (hanya peran aktif) agar konsisten dengan sisa aplikasi.
        const { data: userRoles } = await supabase.rpc('get_user_roles', { p_user_id: data.user.id })
        const roles = (userRoles || []) as { role_code: string; role_name: string }[]

        if (homePathForRoles(roles) === '/mobile') {
            router.push(needsVehicle(roles) ? '/mobile/select-vehicle' : '/mobile')
        } else {
            router.push('/dashboard')
        }

        router.refresh()
        setLoading(false)
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
            <Card className="w-full max-w-md">
                <CardHeader className="items-center text-center">
                    <BrandLogo className="mb-2 h-20 w-20" textClassName="text-3xl" />
                    <CardTitle className="text-2xl font-bold"><BrandName /></CardTitle>
                    <CardDescription>Masuk untuk mengakses sistem</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleLogin} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="email">Email</Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="nama@perusahaan.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">Kata Sandi</Label>
                            <Input
                                id="password"
                                type="password"
                                placeholder="Masukkan kata sandi Anda"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </div>
                        <Button type="submit" className="w-full" disabled={loading}>
                            {loading ? 'Memuat...' : 'Masuk'}
                        </Button>
                        <p className="text-center text-xs text-muted-foreground">
                            Belum punya akun? Hubungi administrator perusahaan Anda.
                        </p>
                    </form>
                </CardContent>
            </Card>
        </div>
    )
}
