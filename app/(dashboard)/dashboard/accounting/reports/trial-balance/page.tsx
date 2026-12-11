'use client'

import { formatCurrency } from '@/lib/utils'
import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { useRecalculateAccountBalances } from '@/lib/queries/chart-of-accounts'
import { FileDown, Calculator } from 'lucide-react'

export default function TrialBalancePage() {
    const recalcBalances = useRecalculateAccountBalances()
    const [asOfDate, setAsOfDate] = useState(new Date().toISOString().split('T')[0])

    const { data: rows = [], isLoading } = useQuery({
        queryKey: ['trial-balance', asOfDate],
        queryFn: async () => {
            const supabase = createClient()
            const { data, error } = await supabase.rpc('get_trial_balance_as_of', { p_as_of: asOfDate })
            if (error) throw error
            return data || []
        },
    })

    const totalDebit = rows.reduce((sum: number, row: any) => sum + (row.debit || 0), 0)
    const totalCredit = rows.reduce((sum: number, row: any) => sum + (row.credit || 0), 0)

    const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01

    return (
        <div className="p-6 space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold">Neraca Saldo</h1>
                    <p className="text-muted-foreground">Pastikan total debit sama dengan total kredit</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        onClick={() => recalcBalances.mutate()}
                        disabled={recalcBalances.isPending}
                    >
                        Segarkan Saldo
                    </Button>
                    <Button variant="outline">
                        <FileDown className="mr-2 h-4 w-4" />
                        Ekspor ke Excel
                    </Button>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Parameter Laporan</CardTitle>
                    <CardDescription>Pilih rentang tanggal laporan</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="asOfDate">Per Tanggal</Label>
                            <Input
                                id="asOfDate"
                                type="date"
                                value={asOfDate}
                                onChange={(e) => setAsOfDate(e.target.value)}
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                        <span>Laporan Neraca Saldo</span>
                        {isBalanced ? (
                            <span className="text-sm font-normal text-green-600 flex items-center gap-2">
                                <Calculator className="h-4 w-4" />
                                Seimbang ✓
                            </span>
                        ) : (
                            <span className="text-sm font-normal text-red-600 flex items-center gap-2">
                                <Calculator className="h-4 w-4" />
                                Tidak Seimbang!
                            </span>
                        )}
                    </CardTitle>
                    <CardDescription>Per {new Date(asOfDate).toLocaleDateString('id-ID')}</CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="text-center py-8 text-muted-foreground">Memuat laporan...</div>
                    ) : (
                        <>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Kode Akun</TableHead>
                                        <TableHead>Nama Rekening</TableHead>
                                        <TableHead className="text-right">Debit</TableHead>
                                        <TableHead className="text-right">Kredit</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.filter((row: any) => (row.debit || 0) !== 0 || (row.credit || 0) !== 0).map((row: any) => (
                                        <TableRow key={row.account_id}>
                                            <TableCell className="font-mono">{row.account_code}</TableCell>
                                            <TableCell>{row.account_name}</TableCell>
                                            <TableCell className="text-right font-mono">
                                                {row.debit > 0 ? formatCurrency(row.debit) : '-'}
                                            </TableCell>
                                            <TableCell className="text-right font-mono">
                                                {row.credit > 0 ? formatCurrency(row.credit) : '-'}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    <TableRow className="font-bold border-t-2">
                                        <TableCell colSpan={2}>Total</TableCell>
                                        <TableCell className="text-right font-mono">
                                            {formatCurrency(totalDebit)}
                                        </TableCell>
                                        <TableCell className="text-right font-mono">
                                            {formatCurrency(totalCredit)}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow className="font-bold bg-slate-50">
                                        <TableCell colSpan={2}>Selisih</TableCell>
                                        <TableCell colSpan={2} className={`text-right font-mono ${isBalanced ? 'text-green-600' : 'text-red-600'}`}>
                                            {formatCurrency(Math.abs(totalDebit - totalCredit))}
                                        </TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>

                            {!isBalanced && (
                                <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                                    <p className="text-sm text-red-800">
                                        <strong>Peringatan:</strong> Neraca saldo tidak seimbang. Silakan periksa jurnal Anda.
                                    </p>
                                </div>
                            )}
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
