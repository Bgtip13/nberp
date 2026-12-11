'use client'

import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PermissionGuard } from '@/components/permission-guard'
import { useAuth } from '@/components/providers/auth-provider'
import { useCategories } from '@/lib/queries/products'
import { useDeleteCategory } from '@/lib/queries/master-data'
import { CategoryDialog } from '@/components/master/master-dialogs'

export default function Page() {
    return (
        <PermissionGuard permission="inventory.products.read">
            <Content />
        </PermissionGuard>
    )
}

function Content() {
    const { hasPermission } = useAuth()
    const canEdit = hasPermission('inventory.products.update') || hasPermission('inventory.products.create')
    const { data = [], isLoading, error } = useCategories()
    const del = useDeleteCategory()
    const [q, setQ] = useState('')
    const [open, setOpen] = useState(false)
    const [edit, setEdit] = useState<any>(null)
    const rows = (data as any[]).filter(r => (r.code + ' ' + r.name).toLowerCase().includes(q.toLowerCase()))

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-bold">Kategori Barang</h1>
                    <p className="text-sm text-muted-foreground">Data master yang muncul sebagai pilihan pada form barang & jasa.</p>
                </div>
                {canEdit && <Button onClick={() => { setEdit(null); setOpen(true) }}><Plus className="mr-2 h-4 w-4" />Tambah</Button>}
            </div>
            <Input placeholder="Cari kode / nama..." value={q} onChange={e => setQ(e.target.value)} className="max-w-xs" />
            <Card><CardContent className="p-0">
                {error ? <div className="p-4 text-sm text-red-600">Gagal memuat: {(error as Error).message}</div> : (
                <Table>
                    <TableHeader><TableRow>
                        <TableHead className="w-32">Kode</TableHead><TableHead>Nama</TableHead><TableHead>Keterangan</TableHead>
                        {canEdit && <TableHead className="w-28 text-right">Aksi</TableHead>}
                    </TableRow></TableHeader>
                    <TableBody>
                        {isLoading && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Memuat...</TableCell></TableRow>}
                        {!isLoading && rows.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Belum ada data. Klik Tambah untuk membuat.</TableCell></TableRow>}
                        {rows.map(r => (
                            <TableRow key={r.id}>
                                <TableCell className="font-mono text-xs">{r.code}</TableCell>
                                <TableCell className="font-medium">{r.name}</TableCell>
                                <TableCell className="text-muted-foreground">{r.description || '—'}</TableCell>
                                {canEdit && <TableCell className="text-right">
                                    <Button size="icon" variant="ghost" onClick={() => { setEdit(r); setOpen(true) }}><Pencil className="h-4 w-4" /></Button>
                                    <Button size="icon" variant="ghost" className="text-red-600" disabled={del.isPending}
                                        onClick={() => { if (confirm('Hapus "' + r.name + '"?')) del.mutate(r.id) }}><Trash2 className="h-4 w-4" /></Button>
                                </TableCell>}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>)}
            </CardContent></Card>
            <CategoryDialog open={open} onOpenChange={setOpen} initial={edit} />
        </div>
    )
}
