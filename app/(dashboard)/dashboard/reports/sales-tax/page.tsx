'use client'

import { formatCurrency } from '@/lib/utils'
import { useState } from 'react'
import { useSalesTaxReport, getTaxPeriods, getCurrentTaxPeriod } from '@/lib/queries/tax-reports'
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
import { FileSpreadsheet, Download, Printer } from 'lucide-react'
import * as XLSX from 'xlsx'

export default function SalesTaxReportPage() {
    return (
        <PermissionGuard permission="accounting:reports:view">
            <SalesTaxReportContent />
        </PermissionGuard>
    )
}

function SalesTaxReportContent() {
    const currentPeriod = getCurrentTaxPeriod()
    const [selectedPeriod, setSelectedPeriod] = useState(
        `${currentPeriod.startDate}_${currentPeriod.endDate}`
    )

    const periods = getTaxPeriods()
    const period = periods.find((p) => p.value === selectedPeriod) || currentPeriod

    const { data: report, isLoading } = useSalesTaxReport(period.startDate, period.endDate)

    const exportToExcel = () => {
        if (!report) return

        // Create workbook
        const wb = XLSX.utils.book_new()

        // Summary Sheet
        const summaryData = [
            ['SALES TAX MONTHLY RETURN'],
            ['Federal Board of Revenue (FBR) - Pakistan'],
            [''],
            ['Tax Period:', report.period],
            [''],
            ['SUMMARY'],
            ['Description', 'Amount (Rp)'],
            ['Total Sales', report.total_sales.toLocaleString('id-ID')],
            ['Taxable Sales', report.taxable_sales.toLocaleString('id-ID')],
            ['Exempt Sales', report.exempt_sales.toLocaleString('id-ID')],
            [''],
            ['Output Tax (Sales Tax Collected)', report.output_tax.toLocaleString('id-ID')],
            ['Input Tax (Sales Tax Paid)', report.input_tax.toLocaleString('id-ID')],
            [''],
            ['Net Payable / (Refundable)', report.net_payable.toLocaleString('id-ID')],
        ]
        const summarySheet = XLSX.utils.aoa_to_sheet(summaryData)
        XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary')

        // Sales by Rate Sheet
        const rateData = [
            ['SALES BREAKDOWN BY TAX RATE'],
            [''],
            ['Tax Rate (%)', 'Taxable Amount (Rp)', 'Tax Amount (Rp)'],
            ...report.sales_by_rate.map((item) => [
                item.rate,
                item.amount.toLocaleString('id-ID'),
                item.tax.toLocaleString('id-ID'),
            ]),
            [''],
            ['Total', report.taxable_sales.toLocaleString('id-ID'), report.output_tax.toLocaleString('id-ID')],
        ]
        const rateSheet = XLSX.utils.aoa_to_sheet(rateData)
        XLSX.utils.book_append_sheet(wb, rateSheet, 'By Tax Rate')

        // Export
        XLSX.writeFile(wb, `Sales_Tax_Return_${period.label.replace(' ', '_')}.xlsx`)
    }

    const printReport = () => {
        window.print()
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                        Laporan PPN Bulanan (SPT Masa PPN)
                    </h1>
                    <p className="text-slate-500">Rekap PPN untuk persiapan pelaporan SPT Masa PPN</p>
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
                            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                                <div className="space-y-1">
                                    <p className="text-sm text-slate-500">Total Penjualan</p>
                                    <p className="text-2xl font-bold">
                                        {formatCurrency(report.total_sales)}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm text-slate-500">Penjualan Kena Pajak</p>
                                    <p className="text-2xl font-bold">
                                        {formatCurrency(report.taxable_sales)}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm text-slate-500">Penjualan Dibebaskan</p>
                                    <p className="text-2xl font-bold">
                                        {formatCurrency(report.exempt_sales)}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm text-slate-500">PPN Keluaran</p>
                                    <p className="text-2xl font-bold text-red-600">
                                        {formatCurrency(report.output_tax)}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm text-slate-500">PPN Masukan</p>
                                    <p className="text-2xl font-bold text-green-600">
                                        {formatCurrency(report.input_tax)}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm text-slate-500">PPN Kurang/(Lebih) Bayar</p>
                                    <p className={`text-2xl font-bold ${report.net_payable >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                                        {formatCurrency(Math.abs(report.net_payable))}
                                        {report.net_payable < 0 && ' (Lebih Bayar)'}
                                    </p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Sales by Tax Rate */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Rincian Penjualan per Tarif Pajak</CardTitle>
                            <CardDescription>Rincian penjualan berdasarkan tarif pajak yang berlaku</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Tarif Pajak</TableHead>
                                        <TableHead className="text-right">Dasar Pengenaan Pajak (DPP)</TableHead>
                                        <TableHead className="text-right">Jumlah Pajak</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {report.sales_by_rate.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={4} className="text-center h-24 text-muted-foreground">
                                                Tidak ada penjualan kena pajak pada periode ini
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        <>
                                            {report.sales_by_rate.map((item, index) => (
                                                <TableRow key={index}>
                                                    <TableCell className="font-medium">{item.rate}%</TableCell>
                                                    <TableCell className="text-right">
                                                        {formatCurrency(item.amount)}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        {formatCurrency(item.tax)}
                                                    </TableCell>
                                                    <TableCell className="text-right font-medium">
                                                        {formatCurrency((item.amount + item.tax))}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                            <TableRow className="bg-slate-50 font-bold">
                                                <TableCell>Total</TableCell>
                                                <TableCell className="text-right">
                                                    {formatCurrency(report.taxable_sales)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {formatCurrency(report.output_tax)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {formatCurrency((report.taxable_sales + report.output_tax))}
                                                </TableCell>
                                            </TableRow>
                                        </>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>

                    {/* FBR Compliance Note */}
                    <Card className="border-primary/20 bg-primary/5">
                        <CardContent className="pt-6">
                            <div className="flex gap-3">
                                <FileSpreadsheet className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                    <p className="font-medium text-primary">Kepatuhan Pajak (DJP)</p>
                                    <p className="text-sm text-primary">
                                        Laporan ini adalah rekap untuk membantu penyusunan SPT Masa PPN. Ekspor ke Excel untuk arsip atau diteruskan ke akuntan/konsultan pajak. Pastikan semua faktur penjualan tercatat dengan tarif pajak yang benar sebelum pelaporan. Pembuatan faktur pajak resmi dilakukan melalui Coretax DJP.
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
