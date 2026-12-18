'use client'

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { MoreVertical } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Pencil, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useDeleteProduct } from '@/lib/queries/products'
import { toast } from 'sonner'
import { useState } from 'react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

export function ProductsTable({
    products,
    isLoading,
    locationId,
    allowedLocationIds
}: {
    products: any[],
    isLoading: boolean,
    locationId?: string | null,
    allowedLocationIds?: string[]
}) {
    const [deletingId, setDeletingId] = useState<string | null>(null)
    const deleteProduct = useDeleteProduct()

    const handleDelete = async () => {
        if (!deletingId) return
        try {
            await deleteProduct.mutateAsync(deletingId)
            toast.success('Produk berhasil dihapus')
        } catch (error: any) {
            toast.error('Gagal menghapus produk', {
                description: error.message
            })
        } finally {
            setDeletingId(null)
        }
    }


    // Helper function to get location-specific stock
    const getLocationStock = (product: any) => {
        // If specific location selected
        if (locationId && locationId !== '') {
            // Find stock for the selected location
            const locationStock = product.inventory_stock?.find(
                (stock: any) => stock.location_id === locationId
            )
            return locationStock?.quantity_on_hand || 0
        }

        // If "All Locations" selected (or no location), filter by allowed locations
        if (allowedLocationIds && allowedLocationIds.length > 0) {
            return product.inventory_stock?.reduce((sum: number, stock: any) => {
                if (allowedLocationIds.includes(stock.location_id)) {
                    return sum + (stock.quantity_on_hand || 0)
                }
                return sum
            }, 0) || 0
        }

        // Fallback to total stock if no filtering possible (e.g. admin or no allowed list passed)
        return product.total_stock || 0
    }



    return (
        <>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Kode/SKU</TableHead>
                        <TableHead>Nama</TableHead>
                        <TableHead>Kategori</TableHead>
                        <TableHead>Satuan</TableHead>
                        <TableHead className="text-right">Harga</TableHead>
                        <TableHead className="text-right">
                            {locationId && locationId !== '' ? 'Stok per Lokasi' : 'Total Stok'}
                        </TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {isLoading ? (
                        <TableRow>
                            <TableCell colSpan={8} className="text-center h-24 text-muted-foreground">
                                Memuat produk...
                            </TableCell>
                        </TableRow>
                    ) : products.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={8} className="text-center h-24 text-muted-foreground">
                                Produk tidak ditemukan. Tambahkan produk pertama Anda!
                            </TableCell>
                        </TableRow>
                    ) : (
                        products.map((product) => (
                            <TableRow key={product.id}>
                                <TableCell className="font-medium text-xs">{product.code || product.sku || '-'}</TableCell>
                                <TableCell className="font-medium">{product.name}</TableCell>
                                <TableCell>{product.product_categories?.name || '-'}</TableCell>
                                <TableCell>{product.units_of_measure?.code || product.uom_id}</TableCell>
                                <TableCell className="text-right">{product.selling_price?.toFixed(2)}</TableCell>
                                <TableCell className="text-right font-bold">{getLocationStock(product)}</TableCell>
                                <TableCell>
                                    <Badge variant={product.is_active ? 'default' : 'secondary'}>
                                        {product.is_active ? 'Aktif' : 'Nonaktif'}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right">
                                    <div className="flex items-center justify-end"><DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label="Aksi" className="rounded p-1.5 text-slate-500 hover:bg-slate-200"><MoreVertical className="h-4 w-4" /></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-48">
                                        <DropdownMenuItem asChild>
                                            <Link href={`/dashboard/products/${product.id}/edit`}>
                                                <Pencil className="mr-2 h-4 w-4" />
                                                Ubah
                                            </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => setDeletingId(product.id)} className="text-red-600 focus:text-red-600">
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Hapus
                                        </DropdownMenuItem>
                                    </DropdownMenuContent></DropdownMenu></div>
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>

            <AlertDialog open={!!deletingId} onOpenChange={(open) => !open && setDeletingId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Apakah Anda benar-benar yakin?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Ini akan menghapus produk dan riwayat persediaannya secara permanen. Tindakan ini tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-red-600 hover:bg-red-700"
                            onClick={handleDelete}
                            disabled={deleteProduct.isPending}
                        >
                            {deleteProduct.isPending ? 'Menghapus...' : 'Hapus Produk'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
