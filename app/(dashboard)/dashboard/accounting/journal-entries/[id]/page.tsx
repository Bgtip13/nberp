'use client'

import { AccDocFrame } from '@/components/erp/accurate-ui'
import { statusLabel } from '@/lib/status-labels'
import { use, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Separator } from '@/components/ui/separator'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { PermissionGuard } from '@/components/permission-guard'
import {
    useJournalEntry,
    usePostJournalEntry,
    useDeleteJournalEntry,
    useReverseJournalEntry
} from '@/lib/queries/journal-entries'
import { formatDate, formatCurrency } from '@/lib/utils'
import {
    ArrowLeft,
    Printer,
    FileDown,
    Send,
    Pencil,
    Trash2,
    RotateCcw,
    BookOpen,
    Eye
} from 'lucide-react'

interface PageProps {
    params: Promise<{ id: string }>
}

export default function JournalEntryDetailPage({ params }: PageProps) {
    const { id } = use(params)

    return (
        <AccDocFrame listHref="/dashboard/accounting/journal-entries" title="Rincian">
        <PermissionGuard permission="accounting.journal_entries.read">
            <JournalEntryDetail entryId={id} />
        </PermissionGuard>
        </AccDocFrame>
    )
}

function JournalEntryDetail({ entryId }: { entryId: string }) {
    const router = useRouter()
    const printRef = useRef<HTMLDivElement>(null)

    const { data: entry, isLoading, error } = useJournalEntry(entryId)
    const postEntry = usePostJournalEntry()
    const deleteEntry = useDeleteJournalEntry()
    const reverseEntry = useReverseJournalEntry()

    const handlePrint = () => {
        window.print()
    }

    const handleDownloadPDF = async () => {
        const { jsPDF } = await import('jspdf')
        const doc = new jsPDF()

        if (!entry) return

        // Header
        doc.setFontSize(18)
        doc.text('Jurnal Umum', 105, 20, { align: 'center' })

        doc.setFontSize(12)
        doc.text(`No. Jurnal: ${entry.journal_number}`, 20, 35)
        doc.text(`Tanggal: ${formatDate(entry.journal_date)}`, 20, 42)
        doc.text(`Tipe: ${getTypeLabel(entry.journal_type)}`, 20, 49)
        doc.text(`Status: ${statusLabel(entry.status).toUpperCase()}`, 20, 56)

        if (entry.narration) {
            doc.text(`Keterangan: ${entry.narration}`, 20, 63)
        }

        // Table header
        let y = 80
        doc.setFontSize(10)
        doc.setFont('helvetica', 'bold')
        doc.text('Akun', 20, y)
        doc.text('Deskripsi', 80, y)
        doc.text('Debit', 140, y, { align: 'right' })
        doc.text('Kredit', 180, y, { align: 'right' })

        doc.line(20, y + 2, 190, y + 2)

        // Table rows
        doc.setFont('helvetica', 'normal')
        y += 10

        entry.journal_entry_lines?.forEach((line) => {
            doc.text(`${line.chart_of_accounts.account_code} - ${line.chart_of_accounts.account_name}`, 20, y)
            doc.text(line.description || '', 80, y)
            doc.text(line.debit_amount ? formatCurrency(line.debit_amount) : '', 140, y, { align: 'right' })
            doc.text(line.credit_amount ? formatCurrency(line.credit_amount) : '', 180, y, { align: 'right' })
            y += 8
        })

        // Totals
        doc.line(20, y, 190, y)
        y += 8
        doc.setFont('helvetica', 'bold')
        doc.text('Total', 80, y)
        doc.text(formatCurrency(entry.total_debit), 140, y, { align: 'right' })
        doc.text(formatCurrency(entry.total_credit), 180, y, { align: 'right' })

        // Footer
        y += 20
        doc.setFontSize(8)
        doc.setFont('helvetica', 'normal')
        doc.text(`Dibuat pada ${new Date().toLocaleString('id-ID')}`, 20, y)

        doc.save(`${entry.journal_number}.pdf`)
    }

    const handlePost = async () => {
        await postEntry.mutateAsync(entryId)
    }

    const handleDelete = async () => {
        await deleteEntry.mutateAsync(entryId)
        router.push('/dashboard/accounting/journal-entries')
    }

    const handleReverse = async () => {
        const result = await reverseEntry.mutateAsync(entryId)
        if (result?.id) {
            router.push(`/dashboard/accounting/journal-entries/${result.id}`)
        }
    }

    const getStatusBadge = (status: string) => {
        const colors: Record<string, string> = {
            'draft': 'bg-yellow-100 text-yellow-800 border-yellow-300',
            'posted': 'bg-green-100 text-green-800 border-green-300',
            'cancelled': 'bg-red-100 text-red-800 border-red-300'
        }
        return colors[status] || 'bg-gray-100 text-gray-800'
    }

    const getTypeLabel = (type: string) => {
        const labels: Record<string, string> = {
            'OPENING': 'Opening Balance',
            'MANUAL': 'Manual Entry',
            'AUTO': 'Automatic',
            'ADJUSTMENT': 'Adjustment',
            'CLOSING': 'Closing Entry',
            'REVERSAL': 'Reversal Entry'
        }
        return labels[type] || type
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-96">
                <div className="text-center">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-4"></div>
                    <p className="text-slate-600">Memuat jurnal...</p>
                </div>
            </div>
        )
    }

    if (error || !entry) {
        return (
            <div className="flex flex-col items-center justify-center h-96">
                <h2 className="text-xl font-semibold text-slate-900">Jurnal Tidak Ditemukan</h2>
                <p className="text-slate-600 mt-2">Jurnal yang diminta tidak dapat ditemukan.</p>
                <Button asChild className="mt-4">
                    <Link href="/dashboard/accounting/journal-entries">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Kembali ke Jurnal Umum
                    </Link>
                </Button>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header with Back Button */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" asChild>
                        <Link href="/dashboard/accounting/journal-entries">
                            <ArrowLeft className="h-5 w-5" />
                        </Link>
                    </Button>
                    <div>
                        <div className="flex items-center gap-3">
                            <h1 className="text-xl font-semibold tracking-tight text-slate-800 text-slate-900">
                                {entry.journal_number}
                            </h1>
                            <Badge className={getStatusBadge(entry.status)} variant="outline">
                                {statusLabel(entry.status).toUpperCase()}
                            </Badge>
                        </div>
                        <p className="text-muted-foreground">
                            {getTypeLabel(entry.journal_type)} • {formatDate(entry.journal_date)}
                        </p>
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2">
                    {/* Standard Actions - Always Available */}
                    <Button variant="outline" size="sm" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" />
                        Cetak
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleDownloadPDF}>
                        <FileDown className="mr-2 h-4 w-4" />
                        Unduh PDF
                    </Button>

                    <Separator orientation="vertical" className="h-8 mx-2" />

                    {/* Status-Based Actions */}
                    {entry.status === 'draft' && (
                        <>
                            <PermissionGuard permission="accounting.journal_entries.post">
                                <Button
                                    size="sm"
                                    className="bg-green-600 hover:bg-green-700"
                                    onClick={handlePost}
                                    disabled={postEntry.isPending}
                                >
                                    <Send className="mr-2 h-4 w-4" />
                                    {postEntry.isPending ? 'Memposting...' : 'Posting Jurnal'}
                                </Button>
                            </PermissionGuard>

                            <PermissionGuard permission="accounting.journal_entries.write">
                                <Button variant="outline" size="sm" asChild>
                                    <Link href={`/dashboard/accounting/journal-entries/${entryId}/edit`}>
                                        <Pencil className="mr-2 h-4 w-4" />
                                        Ubah
                                    </Link>
                                </Button>
                            </PermissionGuard>

                            <PermissionGuard permission="accounting.journal_entries.delete">
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="destructive" size="sm">
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Hapus
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Hapus Jurnal?</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                Apakah Anda yakin ingin menghapus jurnal <strong>{entry.journal_number}</strong>? Tindakan ini tidak dapat dibatalkan.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Batal</AlertDialogCancel>
                                            <AlertDialogAction
                                                onClick={handleDelete}
                                                className="bg-red-600 hover:bg-red-700"
                                                disabled={deleteEntry.isPending}
                                            >
                                                {deleteEntry.isPending ? 'Menghapus...' : 'Hapus'}
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </PermissionGuard>
                        </>
                    )}

                    {entry.status === 'posted' && (
                        <>
                            <PermissionGuard permission="accounting.journal_entries.reverse">
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" size="sm">
                                            <RotateCcw className="mr-2 h-4 w-4" />
                                            Balik Jurnal
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Balik Jurnal Ini?</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                Ini akan membuat jurnal baru dengan debit dan kredit berlawanan untuk membalik pengaruh dari <strong>{entry.journal_number}</strong>. Jurnal asli tidak akan berubah.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Batal</AlertDialogCancel>
                                            <AlertDialogAction
                                                onClick={handleReverse}
                                                disabled={reverseEntry.isPending}
                                            >
                                                {reverseEntry.isPending ? 'Membuat Jurnal Pembalik...' : 'Buat Jurnal Pembalik'}
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </PermissionGuard>

                            <Button variant="outline" size="sm" asChild>
                                <Link href="/dashboard/accounting/chart-of-accounts">
                                    <BookOpen className="mr-2 h-4 w-4" />
                                    Lihat di Buku Besar
                                </Link>
                            </Button>
                        </>
                    )}

                    {entry.status === 'cancelled' && (
                        <div className="flex items-center gap-2 text-slate-500">
                            <Eye className="h-4 w-4" />
                            <span className="text-sm">Hanya Lihat</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Entry Details Card */}
            <div className="grid gap-6 md:grid-cols-3">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Total Debit</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900">
                            {formatCurrency(entry.total_debit)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Total Kredit</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900">
                            {formatCurrency(entry.total_credit)}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Saldo</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className={`text-2xl font-bold ${entry.total_debit === entry.total_credit ? 'text-green-600' : 'text-red-600'}`}>
                            {entry.total_debit === entry.total_credit ? 'Seimbang' : 'Tidak Seimbang'}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Narration */}
            {entry.narration && (
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium">Keterangan</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-slate-700">{entry.narration}</p>
                    </CardContent>
                </Card>
            )}

            {/* Journal Entry Lines */}
            <Card ref={printRef}>
                <CardHeader>
                    <CardTitle>Baris Jurnal</CardTitle>
                    <CardDescription>Entri debit dan kredit yang memengaruhi akun buku besar</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-[100px]">Kode Akun</TableHead>
                                <TableHead>Nama Rekening</TableHead>
                                <TableHead>Deskripsi</TableHead>
                                <TableHead className="text-right">Debit (Rp)</TableHead>
                                <TableHead className="text-right">Kredit (Rp)</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {entry.journal_entry_lines?.map((line, index) => (
                                <TableRow key={line.id || index}>
                                    <TableCell className="font-mono font-medium">
                                        {line.chart_of_accounts.account_code}
                                    </TableCell>
                                    <TableCell>{line.chart_of_accounts.account_name}</TableCell>
                                    <TableCell className="text-slate-600">{line.description || '-'}</TableCell>
                                    <TableCell className="text-right font-mono">
                                        {line.debit_amount ? line.debit_amount.toLocaleString('id-ID') : '-'}
                                    </TableCell>
                                    <TableCell className="text-right font-mono">
                                        {line.credit_amount ? line.credit_amount.toLocaleString('id-ID') : '-'}
                                    </TableCell>
                                </TableRow>
                            ))}
                            {/* Totals Row */}
                            <TableRow className="bg-slate-50 font-semibold">
                                <TableCell colSpan={3} className="text-right">
                                    Total
                                </TableCell>
                                <TableCell className="text-right font-mono">
                                    {entry.total_debit.toLocaleString('id-ID')}
                                </TableCell>
                                <TableCell className="text-right font-mono">
                                    {entry.total_credit.toLocaleString('id-ID')}
                                </TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {/* Metadata */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-sm font-medium">Informasi Jurnal</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 text-sm">
                        <div>
                            <p className="text-slate-500">Dibuat</p>
                            <p className="font-medium">{formatDate(entry.created_at)}</p>
                        </div>
                        {entry.posted_at && (
                            <div>
                                <p className="text-slate-500">Terposting</p>
                                <p className="font-medium">{formatDate(entry.posted_at)}</p>
                            </div>
                        )}
                        {entry.reference_number && (
                            <div>
                                <p className="text-slate-500">Referensi</p>
                                <p className="font-medium">{entry.reference_number}</p>
                            </div>
                        )}
                        {entry.reference_type && (
                            <div>
                                <p className="text-slate-500">Sumber Transaksi</p>
                                <p className="font-medium">{entry.reference_type}</p>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Print Styles */}
            <style jsx global>{`
                @media print {
                    body * {
                        visibility: hidden;
                    }
                    .space-y-6, .space-y-6 * {
                        visibility: visible;
                    }
                    .space-y-6 {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                    }
                    button, a[href] {
                        display: none !important;
                    }
                }
            `}</style>
        </div>
    )
}
