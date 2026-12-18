'use client'

import { AccListFrame } from '@/components/erp/accurate-list'
import { useState } from 'react'
import { Plus, Calculator, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { usePayrollPeriods, useProcessPayroll, usePayslips } from '@/lib/queries/hr'
import { PermissionGuard } from '@/components/permission-guard'
import { formatCurrency } from '@/lib/utils'
import { formatDate } from '@/lib/utils'
import { PayrollPeriodDialog } from '@/components/hr/payroll/payroll-period-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import { statusLabel } from '@/lib/status-labels'

export default function PayrollPage() {
    const { data: periods, isLoading: periodsLoading } = usePayrollPeriods()
    const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null)
    const { data: payslips, isLoading: payslipsLoading } = usePayslips(selectedPeriodId || undefined)
    const processPayroll = useProcessPayroll()
    const [isDialogOpen, setIsDialogOpen] = useState(false)

    const handleProcess = async (periodId: string) => {
        try {
            await processPayroll.mutateAsync(periodId)
            toast.success('Penggajian berhasil diproses')
            setSelectedPeriodId(periodId)
        } catch (error) {
            toast.error('Gagal memproses penggajian')
        }
    }

    return (
        <PermissionGuard permission="hr.payroll.view">
            <AccListFrame title="Proses Penggajian" toolbarExtra={<><Button onClick={() => setIsDialogOpen(true)}>
                        <Plus className="mr-2 h-4 w-4" /> Buat Periode
                    </Button></>}>

                <div className="grid gap-6 md:grid-cols-3">
                    <div className="md:col-span-1 space-y-4">
                        <h3 className="font-semibold text-lg">Periode Gaji</h3>
                        <div className="space-y-2">
                            {periodsLoading ? (
                                [...Array(3)].map((_, i) => <Skeleton key={i} className="h-20 w-full" />)
                            ) : (
                                periods?.map((period) => (
                                    <Card
                                        key={period.id}
                                        className={`cursor-pointer transition-colors ${selectedPeriodId === period.id ? 'border-primary ring-1 ring-primary' : 'hover:bg-slate-50'}`}
                                        onClick={() => setSelectedPeriodId(period.id)}
                                    >
                                        <CardContent className="p-4">
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <div className="font-bold">{period.period_name}</div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {formatDate(period.start_date)} - {formatDate(period.end_date)}
                                                    </div>
                                                </div>
                                                <Badge variant={period.status === 'PAID' ? 'success' : 'outline'}>
                                                    {statusLabel(period.status)}
                                                </Badge>
                                            </div>
                                            {period.status === 'DRAFT' && (
                                                <Button
                                                    className="w-full mt-3 h-8 text-xs"
                                                    variant="secondary"
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        handleProcess(period.id)
                                                    }}
                                                    disabled={processPayroll.isPending}
                                                >
                                                    <Calculator className="mr-1 h-3 w-3" /> Proses Sekarang
                                                </Button>
                                            )}
                                        </CardContent>
                                    </Card>
                                ))
                            )}
                        </div>
                    </div>

                    <div className="md:col-span-2 space-y-4">
                        <h3 className="font-semibold text-lg">
                            {selectedPeriodId ? `Slip Gaji ${periods?.find(p => p.id === selectedPeriodId)?.period_name ?? ''}` : 'Pilih periode untuk melihat slip gaji'}
                        </h3>
                        {selectedPeriodId ? (
                            <Card>
                                <CardContent className="p-0">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Karyawan</TableHead>
                                                <TableHead className="text-right">Gaji Pokok</TableHead>
                                                <TableHead className="text-right">Tunjangan</TableHead>
                                                <TableHead className="text-right">Potongan</TableHead>
                                                <TableHead className="text-right font-bold">Gaji Bersih</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {payslipsLoading ? (
                                                <TableRow><TableCell colSpan={5}><Skeleton className="h-20 w-full" /></TableCell></TableRow>
                                            ) : (
                                                payslips?.map((slip) => (
                                                    <TableRow key={slip.id}>
                                                        <TableCell>
                                                            <div className="font-medium">{slip.employee.full_name}</div>
                                                            <div className="text-xs text-muted-foreground">{slip.employee.employee_code}</div>
                                                        </TableCell>
                                                        <TableCell className="text-right">{formatCurrency(Number(slip.basic_salary))}</TableCell>
                                                        <TableCell className="text-right text-green-600">
                                                            +{formatCurrency(Number(slip.allowances) + Number(slip.commission) + Number(slip.overtime))}
                                                        </TableCell>
                                                        <TableCell className="text-right text-destructive">
                                                            -{formatCurrency(Number(slip.total_deductions))}
                                                        </TableCell>
                                                        <TableCell className="text-right font-bold">{formatCurrency(Number(slip.net_salary))}</TableCell>
                                                    </TableRow>
                                                ))
                                            )}
                                            {!!payslips?.length && (
                                                <TableRow className="bg-slate-50 font-semibold hover:bg-slate-50">
                                                    <TableCell>Total ({payslips.length} karyawan)</TableCell>
                                                    <TableCell className="text-right">{formatCurrency(payslips.reduce((t, x) => t + Number(x.basic_salary), 0))}</TableCell>
                                                    <TableCell className="text-right text-green-600">+{formatCurrency(payslips.reduce((t, x) => t + Number(x.allowances) + Number(x.commission) + Number(x.overtime), 0))}</TableCell>
                                                    <TableCell className="text-right text-destructive">-{formatCurrency(payslips.reduce((t, x) => t + Number(x.total_deductions), 0))}</TableCell>
                                                    <TableCell className="text-right">{formatCurrency(payslips.reduce((t, x) => t + Number(x.net_salary), 0))}</TableCell>
                                                </TableRow>
                                            )}
                                            {payslips?.length === 0 && !payslipsLoading && (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                                                        Belum ada slip gaji untuk periode ini. Klik 'Proses Sekarang' di atas.
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-[400px] border-2 border-dashed rounded-lg bg-slate-50 text-muted-foreground">
                                <FileText className="h-12 w-12 mb-4 opacity-20" />
                                <p>Pilih periode gaji dari daftar di sebelah kiri.</p>
                            </div>
                        )}
                    </div>
                </div>

                <PayrollPeriodDialog
                    open={isDialogOpen}
                    onOpenChange={setIsDialogOpen}
                />
            </AccListFrame>
        </PermissionGuard>
    )
}
