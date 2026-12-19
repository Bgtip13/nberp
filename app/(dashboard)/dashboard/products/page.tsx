'use client'

import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { AccurateList, StatusText, type AccAction } from '@/components/erp/accurate-list'
import { useDeleteProduct, useProducts } from '@/lib/queries/products'
import { useLocation } from '@/components/providers/location-provider'
import { PermissionGuard } from '@/components/permission-guard'
import { formatNumber, formatCurrency } from '@/lib/utils'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

export default function ProductsPage() {
    return (
        <PermissionGuard permission="inventory.products.read">
            <ProductsContent />
        </PermissionGuard>
    )
}

function ProductsContent() {
    const { currentLocationId, allowedLocationIds } = useLocation()
    const { data: products, isLoading } = useProducts()
    const deleteProduct = useDeleteProduct()
    const [deletingId, setDeletingId] = useState<string | null>(null)
    const rows: any[] = products || []

    // Stok mengikuti lokasi terpilih; bila "semua lokasi", jumlahkan lokasi yang diizinkan
    const stockOf = (product: any): number => {
        if (currentLocationId && currentLocationId !== '') {
            return product.inventory_stock?.find((s: any) => s.location_id === currentLocationId)?.quantity_on_hand || 0
        }
        if (allowedLocationIds && allowedLocationIds.length > 0) {
            return product.inventory_stock?.reduce((sum: number, s: any) => (allowedLocationIds.includes(s.location_id) ? sum + (s.quantity_on_hand || 0) : sum), 0) || 0
        }
        return product.total_stock || 0
    }

    const categories = Array.from(new Set(rows.map(p => p.product_categories?.name).filter(Boolean))) as string[]

    const handleDelete = async () => {
        if (!deletingId) return
        try {
            await deleteProduct.mutateAsync(deletingId)
            toast.success('Produk berhasil dihapus')
        } catch (error: any) {
            toast.error('Gagal menghapus produk', { description: error.message })
        } finally {
            setDeletingId(null)
        }
    }

    return (
        <>
            <AccurateList<any>
                title="Produk"
                rows={rows}
                loading={isLoading}
                newHref="/dashboard/products/new"
                newLabel="Produk baru"
                queryKeys={[['products']]}
                exportName="Produk"
                emptyText="Produk tidak ditemukan. Tambahkan produk pertama Anda!"
                rowHref={p => `/dashboard/products/${p.id}/edit`}
                search={p => `${p.name || ''} ${p.code || ''} ${p.sku || ''} ${p.product_categories?.name || ''}`}
                defaultSort={{ key: 'name', order: 'asc' }}
                filters={[
                    {
                        key: 'category', label: 'Kategori',
                        options: [{ value: 'all', label: 'Semua' }, ...categories.sort().map(c => ({ value: c, label: c }))],
                        test: (p, v) => p.product_categories?.name === v,
                    },
                    {
                        key: 'status', label: 'Status',
                        options: [{ value: 'all', label: 'Semua' }, { value: 'active', label: 'Aktif' }, { value: 'inactive', label: 'Nonaktif' }],
                        test: (p, v) => (v === 'active' ? !!p.is_active : !p.is_active),
                    },
                ]}
                columns={[
                    { key: 'code', label: 'Kode/SKU', width: 'w-40', render: p => p.code || p.sku || '-', sort: p => String(p.code || p.sku || '') },
                    { key: 'name', label: 'Nama', render: p => p.name, sort: p => String(p.name || '').toLowerCase() },
                    { key: 'category', label: 'Kategori', width: 'w-48', optional: true, render: p => p.product_categories?.name || '-', sort: p => p.product_categories?.name || '' },
                    { key: 'uom', label: 'Satuan', width: 'w-28', render: p => p.units_of_measure?.code || p.uom_id, sort: p => p.units_of_measure?.code || '' },
                    { key: 'price', label: 'Harga', width: 'w-40', align: 'right', render: p => formatCurrency(p.selling_price), sort: p => Number(p.selling_price || 0), csv: p => p.selling_price },
                    { key: 'stock', label: currentLocationId ? 'Stok per Lokasi' : 'Total Stok', width: 'w-40', align: 'right', render: p => <b>{formatNumber(stockOf(p))}</b>, sort: p => stockOf(p), csv: p => stockOf(p) },
                    { key: 'status', label: 'Status', width: 'w-32', render: p => <StatusText tone={p.is_active ? 'good' : 'muted'}>{p.is_active ? 'Aktif' : 'Nonaktif'}</StatusText>, sort: p => (p.is_active ? 1 : 0), csv: p => (p.is_active ? 'Aktif' : 'Nonaktif') },
                ]}
                rowActions={p => [
                    { label: 'Ubah', icon: <Pencil className="h-4 w-4" />, href: `/dashboard/products/${p.id}/edit` },
                    { label: 'Hapus', icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => setDeletingId(p.id) },
                ] as AccAction[]}
            />

            <AlertDialog open={!!deletingId} onOpenChange={open => !open && setDeletingId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Apakah Anda benar-benar yakin?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Ini akan menghapus produk dan riwayat persediaannya secara permanen. Tindakan ini tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={handleDelete} disabled={deleteProduct.isPending}>
                            {deleteProduct.isPending ? 'Menghapus...' : 'Hapus Produk'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
