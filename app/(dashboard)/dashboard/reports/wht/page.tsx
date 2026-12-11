'use client'

import { formatCurrency } from '@/lib/utils'
import { useState } from 'react'
import { useWHTReport, getTaxPeriods, getCurrentTaxPeriod } from '@/lib/queries/tax-reports'
import { PermissionGuard } from '@/components/permission-guard'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FileSpreadsheet, Printer } from 'lucide-react'
import * as XLSX from 'xlsx'

export default function WHTReportPage() {
    return (
        <PermissionGuard permission="accounting:reports:view">
            <WHTReportContent />
        </PermissionGuard>
    )
}

function WHTReportContent() {
    const currentPeriod = getCurrentTaxPeriod()
    const [selectedPeriod, setSelectedPeriod] = useState(
        `${currentPeriod.startDate}_${currentPeriod.endDate}`
    )

    const periods = getTaxPeriods()
    const period = periods.find((p) => p.value === selectedPeriod) || currentPeriod

    const { data: report, isLoading } = useWHTReport(period.startDate, period.endDate)

    const exportToExcel = () => {
        if (!report) return

        const wb = XLSX.utils.book_new()

        // Summary Sheet
        const summaryData = [
            ['WITHHOLDING TAX MONTHLY RETURN'],
            ['Federal Board of Revenue (FBR) - Pakistan'],
            [''],
            ['Tax Period:', report.period],
            [''],
            ['SUMMARY'],
            ['Description', 'Amount (Rp)'],
            ['Total Payments Made', report.total_payments.toLocaleString('id-ID')],
            ['Total WHT Deducted', report.total_wht_deducted.toLocaleString('id-ID')],
            [''],
            ['WHT Rate:', (report.total_wht_deducted / report.total_payments * 100).toFixed(2) + '%'],
        ]
        const summarySheet = XLSX.utils.aoa_to_sheet(summaryData)
        XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary')

        // By Type Sheet
        const typeData = [
            ['WHT BY TRANSACTION TYPE'],
            [''],
            ['Type', 'Rate (%)', 'Gross Amount (Rp)', 'WHT Amount (Rp)', 'Transactions'],
            ...report.wht_by_type.map((item) => [
                item.type,
                item.rate,
                item.gross_amount.toLocaleString('id-ID'),
                item.wht_amount.toLocaleString('id-ID'),
                item.count,
            ]),
            [''],
            ['Total', '', report.total_payments.toLocaleString('id-ID'), report.total_wht_deducted.toLocaleString('id-ID'), ''],
        ]
        const typeSheet = XLSX.utils.aoa_to_sheet(typeData)
        XLSX.utils.book_append_sheet(wb, typeSheet, 'By Type')

        // By Vendor Sheet
        const vendorData = [
            ['WHT BY VENDOR'],
            [''],
            ['Vendor Name', 'NTN Number', 'Gross Amount (Rp)', 'WHT Amount (Rp)', 'Transactions'],
            ...report.wht_by_vendor.map((item) => [
                item.vendor_name,
                item.vendor_ntn || 'N/A',
                item.gross_amount.toLocaleString('id-ID'),
                item.wht_amount.toLocaleString('id-ID'),
                item.transactions,
            ]),
            [''],
            ['Total', '', report.total_payments.toLocaleString('id-ID'), report.total_wht_deducted.toLocaleString('id-ID'), ''],
        ]
        const vendorSheet = XLSX.utils.aoa_to_sheet(vendorData)
        XLSX.utils.book_append_sheet(wb, vendorSheet, 'By Vendor')

        XLSX.writeFile(wb, `WHT_Return_${period.label.replace(' ', '_')}.xlsx`)
    }

    const printReport = () => {
        window.print()
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                        Laporan Pemotongan PPh Bulanan
                    </h1>
                    <p className="text-slate-500">Rekap pemotongan PPh (mis. PPh 22/23) untuk persiapan pelaporan</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={printReport}>
                        <Printer className="h-4 w-4 mr-2" />
                        Cetak
                    </Button>
                    <Button onClick={exportToExcel} disabled={!report}>
                        <FileSpreadsheet className="h-4 w-4 mr-2" />
                        Ekspor ke Excel
                    </Button>
                </div>
            </div>

            {/* Period Selection */}
            <Card>
                <CardHeader>
                    <CardTitle>Masa Pajak</CardTitle>
                    <CardDescription>Pilih bulan untuk membuat laporan</CardDescription>
                </CardHeader>
                <CardContent>
                    <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                        <SelectTrigger className="w-[300px]">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {periods.map((p) => (
                                <SelectItem key={p.value} value={p.value}>
                                    {p.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </CardContent>
            </Card>

            {isLoading ? (
                <Card>
                    <CardContent className="py-12 text-center text-slate-500">
                        Memuat laporan...
                    </CardContent>
                </Card>
            ) : report ? (
                <>
                    {/* Summary Card */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Ringkasan</CardTitle>
                            <CardDescription>Masa Pajak: {report.period}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-4 md:grid-cols-3">
                                <div className="space-y-1">
                                    <p className="text-sm text-slate-500">Total Pembayaran</p>
                                    <p className="text-2xl font-bold">
                                        {formatCurrency(report.total_payments)}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm text-slate-500">Total PPh Dipotong</p>
                                    <p className="text-2xl font-bold text-primary">
                                        {formatCurrency(report.total_wht_deducted)}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm text-slate-500">Rata-rata Tarif PPh</p>
                                    <p className="text-2xl font-bold">
                                        {report.total_payments > 0
                                            ? ((report.total_wht_deducted / report.total_payments) * 100).toFixed(2)
                                            : '0.00'}%
                                    </p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Tabbed Details */}
                    <Tabs defaultValue="type" className="space-y-4">
                        <TabsList>
                            <TabsTrigger value="type">Per Jenis Transaksi</TabsTrigger>
                            <TabsTrigger value="vendor">Per Pemasok</TabsTrigger>
                        </TabsList>

                        <TabsContent value="type">
                            <Card>
                                <CardHeader>
                                    <CardTitle>PPh per Jenis Transaksi</CardTitle>
                                    <CardDescription>Rincian pemotongan pajak berdasarkan kategori transaksi</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Tipe</TableHead>
                                                <TableHead>Tarif</TableHead>
                                                <TableHead className="text-right">Jumlah Bruto</TableHead>
                                                <TableHead className="text-right">Jumlah PPh</TableHead>
                                                <TableHead className="text-right">Transaksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {report.wht_by_type.length === 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="text-center h-24 text-muted-foreground">
                                                        Tidak ada transaksi PPh pada periode ini
                                                    </TableCell>
                                                </TableRow>
                                            ) : (
                                                <>
                                                    {report.wht_by_type.map((item, index) => (
                                                        <TableRow key={index}>
                                                            <TableCell className="font-medium">{item.type}</TableCell>
                                                            <TableCell>{item.rate}%</TableCell>
                                                            <TableCell className="text-right">
                                                                {formatCurrency(item.gross_amount)}
                                                            </TableCell>
                                                            <TableCell className="text-right">
                                                                {formatCurrency(item.wht_amount)}
                                                            </TableCell>
                                                            <TableCell className="text-right">{item.count}</TableCell>
                                                        </TableRow>
                                                    ))}
                                                    <TableRow className="bg-slate-50 font-bold">
                                                        <TableCell>Total</TableCell>
                                                        <TableCell></TableCell>
                                                        <TableCell className="text-right">
                                                            {formatCurrency(report.total_payments)}
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            {formatCurrency(report.total_wht_deducted)}
                                                        </TableCell>
                                                        <TableCell></TableCell>
                                                    </TableRow>
                                                </>
                                            )}
                                        </TableBody>
                                    </Table>
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="vendor">
                            <Card>
                                <CardHeader>
                                    <CardTitle>PPh per Pemasok</CardTitle>
                                    <CardDescription>Ringkasan pemotongan pajak per pemasok</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Nama Pemasok</TableHead>
                                                <TableHead>NPWP</TableHead>
                                                <TableHead className="text-right">Jumlah Bruto</TableHead>
                                                <TableHead className="text-right">Jumlah PPh</TableHead>
                                                <TableHead className="text-right">Transaksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {report.wht_by_vendor.length === 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="text-center h-24 text-muted-foreground">
                                                        Tidak ada transaksi pemasok pada periode ini
                                                    </TableCell>
                                                </TableRow>
                                            ) : (
                                                <>
                                                    {report.wht_by_vendor.map((item, index) => (
                                                        <TableRow key={index}>
                                                            <TableCell className="font-medium">{item.vendor_name}</TableCell>
                                                            <TableCell>{item.vendor_ntn || 'N/A'}</TableCell>
                                                            <TableCell className="text-right">
                                                                {formatCurrency(item.gross_amount)}
                                                            </TableCell>
                                                            <TableCell className="text-right">
                                                                {formatCurrency(item.wht_amount)}
                                                            </TableCell>
                                                            <TableCell className="text-right">{item.transactions}</TableCell>
                                                        </TableRow>
                                                    ))}
                                                    <TableRow className="bg-slate-50 font-bold">
                                                        <TableCell>Total</TableCell>
                                                        <TableCell></TableCell>
                                                        <TableCell className="text-right">
                                                            {formatCurrency(report.total_payments)}
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            {formatCurrency(report.total_wht_deducted)}
                                                        </TableCell>
                                                        <TableCell></TableCell>
                                                    </TableRow>
                                                </>
                                            )}
                                        </TableBody>
                                    </Table>
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>

                    {/* FBR Compliance Note */}
                    <Card className="border-primary/20 bg-primary/5">
                        <CardContent className="pt-6">
                            <div className="flex gap-3">
                                <FileSpreadsheet className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                    <p className="font-medium text-primary">Kepatuhan Pajak (DJP)</p>
                                    <p className="text-sm text-primary">
                                        Laporan ini adalah rekap untuk membantu pelaporan PPh. Ekspor ke Excel untuk arsip atau diteruskan ke akuntan/konsultan pajak. Pastikan NPWP semua pemasok tercatat dengan benar. Tarif PPh mengikuti ketentuan yang berlaku (mis. PPh 23 atas jasa 2%, PPh 22 atas pembelian barang 1,5%); verifikasi dengan konsultan pajak Anda.
                                    </p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </>
            ) : (
                <Card>
                    <CardContent className="py-12 text-center text-slate-500">
                        Tidak ada data pada periode yang dipilih
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
