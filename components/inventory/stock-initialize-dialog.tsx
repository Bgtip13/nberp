'use client'

import { useState, useEffect } from 'react'
import { useLocations } from '@/lib/queries/locations'
import { useInitializeStock, useProductStock } from '@/lib/queries/inventory'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import { Package, AlertCircle, CheckCircle2 } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'

type Props = {
    productId: string
    productName: string
}

export function StockInitializeDialog({ productId, productName }: Props) {
    const [open, setOpen] = useState(false)
    const [showConfirmation, setShowConfirmation] = useState(false)
    const [locationId, setLocationId] = useState('')
    const [quantity, setQuantity] = useState('')
    const [unitCost, setUnitCost] = useState('')
    const [isUpdate, setIsUpdate] = useState(false)
    const [existingQuantity, setExistingQuantity] = useState(0)

    const { data: locations } = useLocations()
    const { data: productStock } = useProductStock(productId)
    const initializeStock = useInitializeStock()

    // Check if selected location already has stock
    useEffect(() => {
        if (locationId && productStock) {
            const existingStock = productStock.find(s => s.location_id === locationId)
            if (existingStock) {
                setIsUpdate(true)
                setExistingQuantity(existingStock.quantity_on_hand)
                // Optionally pre-fill with existing values
                setUnitCost(existingStock.average_cost.toString())
            } else {
                setIsUpdate(false)
                setExistingQuantity(0)
                setUnitCost('')
            }
        }
    }, [locationId, productStock])

    // Get locations that don't have stock yet
    const availableLocations = locations?.filter(loc => {
        return !productStock?.some(stock => stock.location_id === loc.id)
    })

    // Get locations that already have stock
    const locationsWithStock = locations?.filter(loc => {
        return productStock?.some(stock => stock.location_id === loc.id)
    })

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        e.stopPropagation()

        console.log('📝 Form submitted!', { locationId, quantity, unitCost })

        if (!locationId) {
            const errorMsg = 'Please select a location.'
            toast.error('Lokasi Wajib Diisi', {
                description: errorMsg,
            })
            return
        }

        if (!quantity || Number(quantity) <= 0) {
            const errorMsg = 'Please enter a valid quantity.'
            toast.error('Kuantitas Wajib Diisi', {
                description: errorMsg,
            })
            return
        }

        if (!unitCost || Number(unitCost) <= 0) {
            const errorMsg = 'Please enter a valid unit cost.'
            toast.error('Harga Pokok Wajib Diisi', {
                description: errorMsg,
            })
            return
        }

        // Show confirmation dialog if updating existing stock
        if (isUpdate) {
            console.log('⚠️ Showing update confirmation dialog...', { existingQuantity, quantity })
            setShowConfirmation(true)
            return
        }

        // For new stock, proceed directly
        console.log('ℹ️ Initializing new stock')
        await performStockUpdate()
    }

    const performStockUpdate = async () => {
        console.log('🎬 About to start try block...')

        try {
            console.log('🔄 Starting stock update...', { productId, locationId, quantity, unitCost })

            await initializeStock.mutateAsync({
                product_id: productId,
                location_id: locationId,
                quantity: Number(quantity),
                unit_cost: Number(unitCost),
            })

            console.log('✅ Stock update successful!')

            const successMessage = isUpdate
                ? `Successfully updated stock to ${quantity} units for ${productName}.`
                : `Successfully added ${quantity} units for ${productName}.`

            // Show both toast and alert for testing
            toast.success(isUpdate ? 'Stock Updated' : 'Stock Initialized', {
                description: successMessage,
                duration: 5000,
            })

            setOpen(false)
            setLocationId('')
            setQuantity('')
            setUnitCost('')
            setIsUpdate(false)
        } catch (error: any) {
            console.error('❌ Stock update failed:', error)

            const errorMessage = error.message || 'Unknown error occurred'

            toast.error('Kesalahan', {
                description: errorMessage,
            })
        }
    }

    // Check if all locations already have stock
    const allLocationsInitialized = availableLocations?.length === 0 && locationsWithStock && locationsWithStock.length > 0

    return (
        <>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                    <Button variant="outline" size="sm">
                        <Package className="mr-2 h-4 w-4" />
                        {productStock && productStock.length > 0 ? 'Kelola Stok' : 'Inisialisasi Stok'}
                    </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[900px]">
                    <form onSubmit={handleSubmit}>
                        <DialogHeader>
                            <DialogTitle>
                                {isUpdate ? 'Perbarui Stok' : 'Inisialisasi Stok'}
                            </DialogTitle>
                            <DialogDescription>
                                {isUpdate
                                    ? `Update stock quantity for ${productName}`
                                    : `Add opening stock for ${productName}`
                                }
                            </DialogDescription>
                        </DialogHeader>

                        <div className="grid gap-4 py-4">
                            {/* Show existing stock summary */}
                            {productStock && productStock.length > 0 && (
                                <Alert>
                                    <CheckCircle2 className="h-4 w-4" />
                                    <AlertDescription className="w-full">
                                        <div className="font-medium mb-2">Distribusi Stok Saat Ini:</div>
                                        <div className="space-y-1 text-sm">
                                            {productStock.map(stock => (
                                                <div key={stock.id} className="flex justify-between border-b border-slate-100 pb-1 last:border-0 last:pb-0">
                                                    <span className="text-slate-600">{stock.locations?.name}:</span>
                                                    <span className="font-bold text-slate-900">{stock.quantity_on_hand.toLocaleString('id-ID')} unit</span>
                                                </div>
                                            ))}
                                            <div className="pt-2 flex justify-between font-bold text-slate-900">
                                                <span>Total:</span>
                                                <span>{productStock.reduce((sum, s) => sum + s.quantity_on_hand, 0).toLocaleString('id-ID')} unit</span>
                                            </div>
                                        </div>
                                    </AlertDescription>
                                </Alert>
                            )}

                            {/* Warning if all locations have stock */}
                            {allLocationsInitialized && (
                                <Alert className="bg-amber-50 border-amber-200">
                                    <AlertCircle className="h-4 w-4 text-amber-600" />
                                    <AlertDescription className="text-amber-800">
                                        Semua lokasi sudah memiliki stok untuk produk ini. Pilih lokasi di bawah untuk memperbarui kuantitasnya.
                                    </AlertDescription>
                                </Alert>
                            )}

                            <div className="space-y-2">
                                <Label htmlFor="location">Lokasi Tujuan *</Label>
                                <Select value={locationId} onValueChange={setLocationId} name="location">
                                    <SelectTrigger id="location">
                                        <SelectValue placeholder="Pilih lokasi" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {/* Show locations without stock first */}
                                        {availableLocations && availableLocations.length > 0 && (
                                            <>
                                                <div className="px-2 py-1.5 text-xs font-bold text-slate-400 uppercase tracking-widest">
                                                    Lokasi Tersedia
                                                </div>
                                                {availableLocations.map((location) => (
                                                    <SelectItem key={location.id} value={location.id}>
                                                        {location.name} ({location.code})
                                                    </SelectItem>
                                                ))}
                                            </>
                                        )}

                                        {/* Show locations with stock (for updates) */}
                                        {locationsWithStock && locationsWithStock.length > 0 && (
                                            <>
                                                <div className="px-2 py-1.5 text-xs font-bold text-amber-500 uppercase tracking-widest border-t mt-1 pt-2">
                                                    Perbarui Stok yang Ada
                                                </div>
                                                {locationsWithStock.map((location) => {
                                                    const stock = productStock?.find(s => s.location_id === location.id)
                                                    return (
                                                        <SelectItem key={location.id} value={location.id}>
                                                            {location.name} ({location.code}) - Saat ini: {stock?.quantity_on_hand || 0}
                                                        </SelectItem>
                                                    )
                                                })}
                                            </>
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            {isUpdate && existingQuantity > 0 && (
                                <Alert variant="destructive" className="bg-red-50 text-red-900 border-red-200">
                                    <AlertCircle className="h-4 w-4 text-red-600" />
                                    <AlertDescription>
                                        <span className="inline">Lokasi ini saat ini memiliki <strong className="inline">{existingQuantity.toLocaleString('id-ID')} unit</strong>. Memasukkan kuantitas baru akan menggantikan nilai ini.</span>
                                    </AlertDescription>
                                </Alert>
                            )}

                            <div className="space-y-2">
                                <Label htmlFor="quantity">Kuantitas Baru *</Label>
                                <Input
                                    id="quantity"
                                    type="number"
                                    step="0.001"
                                    value={quantity}
                                    onChange={(e) => setQuantity(e.target.value)}
                                    placeholder={isUpdate ? `Current: ${existingQuantity}` : '100'}
                                    required
                                />
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                                    {isUpdate
                                        ? 'Masukkan TOTAL kuantitas BARU (akan menimpa yang ada)'
                                        : 'Masukkan kuantitas saldo awal'
                                    }
                                </p>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="unit_cost">Harga Pokok (Rp) *</Label>
                                <Input
                                    id="unit_cost"
                                    type="number"
                                    step="0.01"
                                    value={unitCost}
                                    onChange={(e) => setUnitCost(e.target.value)}
                                    placeholder="450.00"
                                    required
                                />
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                                    Biaya per unit untuk penilaian persediaan
                                </p>
                            </div>
                        </div>

                        <DialogFooter>
                            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={initializeStock.isPending}
                                className="bg-slate-900 text-white hover:bg-slate-800"
                                onClick={() => console.log('🖱️ Submit button clicked!')}
                            >
                                {initializeStock.isPending
                                    ? 'Memproses...'
                                    : isUpdate
                                        ? 'Perbarui Level Stok'
                                        : 'Inisialisasi Stok'
                                }
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Confirmation Dialog */}
            <AlertDialog open={showConfirmation} onOpenChange={setShowConfirmation}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Konfirmasi Pembaruan Stok</AlertDialogTitle>
                        <AlertDialogDescription>
                            Lokasi ini saat ini memiliki <strong>{existingQuantity.toLocaleString('id-ID')} unit</strong> dari {productName}.
                            <br /><br />
                            Anda akan mengganti ini dengan <strong>{quantity} unit</strong>.
                            <br /><br />
                            Tindakan ini akan memperbarui level stok secara permanen. Lanjutkan?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => console.log('❌ User cancelled update')}>
                            Batal
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                console.log('✅ User confirmed update')
                                setShowConfirmation(false)
                                performStockUpdate()
                            }}
                            className="bg-slate-900 text-white hover:bg-slate-800"
                        >
                            Ya, Perbarui Stok
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
