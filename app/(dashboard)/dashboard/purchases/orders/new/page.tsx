'use client'

import { formatCurrency } from '@/lib/utils'
import { useState, useEffect } from 'react'
import { useLocation } from '@/components/providers/location-provider'
import { useRouter } from 'next/navigation'
import { useVendors } from '@/lib/queries/vendors'
import { useProducts } from '@/lib/queries/products'
import { useLocations } from '@/lib/queries/locations'
import { useCreatePurchaseOrder } from '@/lib/queries/purchase-orders'
import { useQueryClient } from '@tanstack/react-query'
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
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { toast } from 'sonner'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import Link from 'next/link'

type POItem = {
    id: string
    product_id: string
    product_name: string
    product_sku: string
    quantity: number
    unit_price: number
    discount_percentage: number
    tax_percentage: number
    line_total: number
}

export default function NewPurchaseOrderPage() {
    const router = useRouter()
    const queryClient = useQueryClient()

    const [vendorId, setVendorId] = useState('')
    const [locationId, setLocationId] = useState('')

    // Satu gudang bawaan: lokasi diisi otomatis dan pilihannya disembunyikan
    const { currentLocationId: defaultLocationId } = useLocation()
    useEffect(() => {
        if (defaultLocationId) setLocationId(prev => prev || defaultLocationId)
    }, [defaultLocationId])
    const [poDate, setPoDate] = useState(new Date().toISOString().split('T')[0])
    const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('')
    const [notes, setNotes] = useState('')
    const [termsAndConditions, setTermsAndConditions] = useState('')
    const [items, setItems] = useState<POItem[]>([])

    const [selectedProductId, setSelectedProductId] = useState('')
    const [selectedQuantity, setSelectedQuantity] = useState('')
    const [selectedUnitPrice, setSelectedUnitPrice] = useState('')

    const { data: vendors } = useVendors()
    const { data: products } = useProducts()
    const { data: locations } = useLocations()
    const createPO = useCreatePurchaseOrder()

    const handleAddItem = () => {
        if (!selectedProductId || !selectedQuantity || !selectedUnitPrice) {
            toast.error('Kesalahan', {
                description: 'Pilih produk dan isi kuantitas serta harga',
            })
            return
        }

        const product = products?.find(p => p.id === selectedProductId)
        if (!product) return

        const quantity = Number(selectedQuantity)
        const unitPrice = Number(selectedUnitPrice)
        const lineTotal = quantity * unitPrice

        const newItem: POItem = {
            id: Math.random().toString(),
            product_id: selectedProductId,
            product_name: product.name,
            product_sku: product.sku,
            quantity,
            unit_price: unitPrice,
            discount_percentage: 0,
            tax_percentage: 0,
            line_total: lineTotal,
        }

        setItems([...items, newItem])
        setSelectedProductId('')
        setSelectedQuantity('')
        setSelectedUnitPrice('')
    }

    const handleRemoveItem = (id: string) => {
        setItems(items.filter(item => item.id !== id))
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!vendorId || !locationId) {
            toast.error('Kesalahan', {
                description: 'Silakan pilih pemasok dan lokasi',
            })
            return
        }

        if (items.length === 0) {
            toast.error('Kesalahan', {
                description: 'Tambahkan minimal satu barang',
            })
            return
        }

        try {
            await createPO.mutateAsync({
                vendorId,
                locationId,
                poDate,
                expectedDeliveryDate,
                items: items.map(item => ({
                    product_id: item.product_id,
                    quantity: item.quantity,
                    unit_price: item.unit_price,
                    discount_percentage: item.discount_percentage,
                    tax_percentage: item.tax_percentage,
                })),
                notes,
                termsAndConditions,
            })

            toast.success('Berhasil', {
                description: 'Pesanan pembelian berhasil dibuat!',
            })

            await queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
            await queryClient.refetchQueries({ queryKey: ['purchase-orders'] })

            router.push('/dashboard/purchases/orders')
            router.refresh()
        } catch (error: any) {
            toast.error('Kesalahan', {
                description: error.message,
            })
        }
    }

    const subtotal = items.reduce((sum, item) => sum + item.line_total, 0)

    return (
        <div className="px-4 sm:px-0">
            <div className="flex items-center mb-6">
                <Link href="/dashboard/purchases/orders">
                    <Button variant="ghost" size="sm">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Kembali
                    </Button>
                </Link>
                <h2 className="text-3xl font-bold text-gray-900 ml-4">Pesanan Pembelian Baru</h2>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                {/* PO Details */}
                <Card>
                    <CardHeader>
                        <CardTitle>Rincian Pesanan Pembelian</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="vendor">Pemasok *</Label>
                                <Select value={vendorId} onValueChange={setVendorId}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih pemasok" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {vendors?.map((vendor) => (
                                            <SelectItem key={vendor.id} value={vendor.id}>
                                                {vendor.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className={locationId ? 'hidden' : 'space-y-2'}>
                                <Label htmlFor="location">Lokasi Penerimaan *</Label>
                                <Select value={locationId} onValueChange={setLocationId}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih lokasi" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {locations?.map((location) => (
                                            <SelectItem key={location.id} value={location.id}>
                                                {location.name} ({location.code})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {!locations?.length && (
                                    <p className="text-xs text-red-600">Belum ada gudang aktif. Jalankan patch 011 di Supabase.</p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="po_date">Tanggal PO *</Label>
                                <Input
                                    id="po_date"
                                    type="date"
                                    value={poDate}
                                    onChange={(e) => setPoDate(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="expected_delivery">Perkiraan Tanggal Tiba</Label>
                                <Input
                                    id="expected_delivery"
                                    type="date"
                                    value={expectedDeliveryDate}
                                    onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                                />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Add Items */}
                <Card>
                    <CardHeader>
                        <CardTitle>Tambah Barang</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                            <div className="space-y-2 md:col-span-5">
                                <Label htmlFor="product">Produk</Label>
                                <Select value={selectedProductId} onValueChange={setSelectedProductId}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih produk" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {products?.map((product) => (
                                            <SelectItem key={product.id} value={product.id}>
                                                {product.name} ({product.sku})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="quantity">Kuantitas</Label>
                                <Input
                                    id="quantity"
                                    type="number"
                                    step="0.001"
                                    value={selectedQuantity}
                                    onChange={(e) => setSelectedQuantity(e.target.value)}
                                    placeholder="0"
                                />
                            </div>

                            <div className="space-y-2 md:col-span-3">
                                <Label htmlFor="unit_price">Harga Satuan</Label>
                                <Input
                                    id="unit_price"
                                    type="number"
                                    step="0.01"
                                    value={selectedUnitPrice}
                                    onChange={(e) => setSelectedUnitPrice(e.target.value)}
                                    placeholder="0.00"
                                />
                            </div>

                            <div className="flex items-end md:col-span-2">
                                <Button type="button" onClick={handleAddItem} className="w-full">
                                    <Plus className="mr-2 h-4 w-4" />
                                    Tambah
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Items List */}
                {items.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Barang Pesanan ({items.length})</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Produk</TableHead>
                                        <TableHead>Kode Barang</TableHead>
                                        <TableHead className="text-right">Kuantitas</TableHead>
                                        <TableHead className="text-right">Harga Satuan</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                        <TableHead className="text-right">Aksi</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {items.map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell className="font-medium">{item.product_name}</TableCell>
                                            <TableCell>{item.product_sku}</TableCell>
                                            <TableCell className="text-right">
                                                {item.quantity.toLocaleString('id-ID')}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {formatCurrency(item.unit_price)}
                                            </TableCell>
                                            <TableCell className="text-right font-medium">
                                                {formatCurrency(item.line_total)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleRemoveItem(item.id)}
                                                >
                                                    <Trash2 className="h-4 w-4 text-red-500" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    <TableRow>
                                        <TableCell colSpan={4} className="font-semibold">Total</TableCell>
                                        <TableCell className="text-right font-semibold">
                                            {formatCurrency(subtotal)}
                                        </TableCell>
                                        <TableCell></TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                )}

                {/* Notes */}
                <Card>
                    <CardHeader>
                        <CardTitle>Informasi Tambahan</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="notes">Catatan Internal</Label>
                            <Textarea
                                id="notes"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Catatan internal (tidak terlihat oleh pemasok)..."
                                rows={2}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="terms">Syarat & Ketentuan</Label>
                            <Textarea
                                id="terms"
                                value={termsAndConditions}
                                onChange={(e) => setTermsAndConditions(e.target.value)}
                                placeholder="Termin pembayaran, syarat pengiriman, dll..."
                                rows={3}
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* Actions */}
                <div className="flex gap-4">
                    <Button type="submit" disabled={createPO.isPending || items.length === 0}>
                        {createPO.isPending ? 'Membuat...' : 'Buat Pesanan Pembelian'}
                    </Button>
                    <Link href="/dashboard/purchases/orders">
                        <Button type="button" variant="outline">
                            Batal
                        </Button>
                    </Link>
                </div>
            </form>
        </div>
    )
}
