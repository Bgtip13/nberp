'use client'

import { AccDocFrame } from '@/components/erp/accurate-ui'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { useCreateVendor } from '@/lib/queries/vendors'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

type VendorFormData = {
    name: string
    contact_person: string
    phone: string
    email: string
    address: string
    city: string
    npwp: string
    payment_terms_days: number
    vendor_category: string
    notes: string
}

export default function NewVendorPage() {
    const router = useRouter()
    const createVendor = useCreateVendor()

    const { register, handleSubmit, setValue, formState: { errors } } = useForm<VendorFormData>({
        defaultValues: {
            payment_terms_days: 30,
        }
    })

    const onSubmit = async (data: VendorFormData) => {
        try {
            await createVendor.mutateAsync(data)

            toast.success('Berhasil', {
                description: 'Pemasok berhasil dibuat!',
            })

            router.push('/dashboard/vendors')
        } catch (error: any) {
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    return (
        <AccDocFrame listHref="/dashboard/vendors" title="Data Baru">
        <div className="px-4 sm:px-0">
            <div className="flex items-center mb-6">
                <Link href="/dashboard/vendors">
                    <Button variant="ghost" size="sm">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Kembali
                    </Button>
                </Link>
                <h2 className="text-xl font-semibold text-slate-800 ml-4">Tambah Pemasok Baru</h2>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Informasi Pemasok</CardTitle>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                        {/* Basic Info */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="name">Nama Pemasok *</Label>
                                <Input
                                    id="name"
                                    {...register('name', { required: 'Vendor name is required' })}
                                    placeholder="CV Maju Jaya"
                                />
                                {errors.name && (
                                    <p className="text-sm text-red-500">{errors.name.message}</p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="contact_person">Narahubung</Label>
                                <Input
                                    id="contact_person"
                                    {...register('contact_person')}
                                    placeholder="Budi Santoso"
                                />
                            </div>
                        </div>

                        {/* Contact Info */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="phone">Telepon *</Label>
                                <Input
                                    id="phone"
                                    {...register('phone', { required: 'Phone is required' })}
                                    placeholder="021-xxxxxxx"
                                />
                                {errors.phone && (
                                    <p className="text-sm text-red-500">{errors.phone.message}</p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="email">Email</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    {...register('email')}
                                    placeholder="pemasok@example.com"
                                />
                            </div>
                        </div>

                        {/* Address */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="address">Alamat</Label>
                                <Input
                                    id="address"
                                    {...register('address')}
                                    placeholder="Alamat lengkap"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="city">Kota</Label>
                                <Input
                                    id="city"
                                    {...register('city')}
                                    placeholder="Jakarta"
                                />
                            </div>
                        </div>

                        {/* Business Info */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="npwp">NPWP</Label>
                                <Input
                                    id="npwp"
                                    {...register('npwp')}
                                    placeholder="00.000.000.0-000.000"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="vendor_category">Kategori</Label>
                                <Select onValueChange={(value) => setValue('vendor_category', value)}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih kategori" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="OIL_SUPPLIER">Pemasok Oli</SelectItem>
                                        <SelectItem value="PARTS_SUPPLIER">Pemasok Suku Cadang</SelectItem>
                                        <SelectItem value="SERVICES">Jasa</SelectItem>
                                        <SelectItem value="OTHER">Lainnya</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="payment_terms_days">Termin Pembayaran (Hari)</Label>
                                <Input
                                    id="payment_terms_days"
                                    type="number"
                                    {...register('payment_terms_days')}
                                    placeholder="30"
                                />
                            </div>
                        </div>

                        {/* Notes */}
                        <div className="space-y-2">
                            <Label htmlFor="notes">Catatan</Label>
                            <Textarea
                                id="notes"
                                {...register('notes')}
                                placeholder="Catatan tambahan tentang pemasok ini..."
                                rows={3}
                            />
                        </div>

                        {/* Actions */}
                        <div className="flex gap-4">
                            <Button type="submit" disabled={createVendor.isPending}>
                                {createVendor.isPending ? 'Membuat...' : 'Buat Pemasok'}
                            </Button>
                            <Link href="/dashboard/vendors">
                                <Button type="button" variant="outline">
                                    Batal
                                </Button>
                            </Link>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
        </AccDocFrame>
    )
}
