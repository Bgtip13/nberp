'use client'

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { MoreVertical } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Pencil, Trash2, Eye } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { emitSoftRefresh } from '@/lib/soft-refresh'

export function VendorsTable({ vendors, isLoading }: { vendors: any[], isLoading: boolean }) {
    const [deletingVendor, setDeletingVendor] = useState<any>(null)
    const supabase = createClient()
    const handleDelete = async () => {
        if (!deletingVendor) return

        const { error } = await supabase
            .from('vendors')
            .delete()
            .eq('id', deletingVendor.id)

        if (error) {
            toast.error('Gagal menghapus pemasok')
        } else {
            toast.success('Pemasok berhasil dihapus')
            emitSoftRefresh()
        }
        setDeletingVendor(null)
    }

    return (
        <>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Kode</TableHead>
                        <TableHead>Nama Pemasok</TableHead>
                        <TableHead>Narahubung</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Telepon</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {isLoading ? (
                        <TableRow>
                            <TableCell colSpan={7} className="text-center h-24 text-muted-foreground">
                                Memuat pemasok...
                            </TableCell>
                        </TableRow>
                    ) : vendors.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={7} className="text-center h-24 text-muted-foreground">
                                Pemasok tidak ditemukan. Tambahkan pemasok pertama Anda!
                            </TableCell>
                        </TableRow>
                    ) : (
                        vendors.map((vendor) => (
                            <TableRow key={vendor.id}>
                                <TableCell className="font-medium text-xs">{vendor.code || '-'}</TableCell>
                                <TableCell className="font-medium">{vendor.name}</TableCell>
                                <TableCell>{vendor.contact_person || '-'}</TableCell>
                                <TableCell>{vendor.email || '-'}</TableCell>
                                <TableCell>{vendor.phone || '-'}</TableCell>
                                <TableCell>
                                    <Badge variant={vendor.is_active ? 'default' : 'secondary'}>
                                        {vendor.is_active ? 'Aktif' : 'Nonaktif'}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right">
                                    <div className="flex items-center justify-end"><DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label="Aksi" className="rounded p-1.5 text-slate-500 hover:bg-slate-200"><MoreVertical className="h-4 w-4" /></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-48">
                                        <DropdownMenuItem asChild>
                                            <Link href={`/dashboard/vendors/${vendor.id}`}>
                                                <Eye className="mr-2 h-4 w-4" />
                                                Lihat
                                            </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem asChild>
                                            <Link href={`/dashboard/vendors/${vendor.id}`}>
                                                <Pencil className="mr-2 h-4 w-4" />
                                                Ubah
                                            </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => setDeletingVendor(vendor)} className="text-red-600 focus:text-red-600">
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

            <AlertDialog open={!!deletingVendor} onOpenChange={(open) => !open && setDeletingVendor(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Apakah Anda benar-benar yakin?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Ini akan menghapus pemasok <strong>{deletingVendor?.name}</strong> dan semua data terkait secara permanen. Tindakan ini tidak dapat dibatalkan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600 hover:bg-red-700 font-medium" onClick={handleDelete}>
                            Hapus Pemasok
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
