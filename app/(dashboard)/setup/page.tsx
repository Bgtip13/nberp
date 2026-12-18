'use client'

import { BANK_INDONESIA } from '@/lib/constants/banks-id'
import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BrandLogo, BrandName, useBranding } from '@/components/brand'
import { updateCompanyLogo, removeCompanyLogo } from '@/app/actions/branding'
import { useCompanySettings } from '@/lib/queries/company-settings'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { CheckCircle2, Building2, Calendar, Banknote, DollarSign, FileText, ArrowRight, ArrowLeft, Users2 } from 'lucide-react'
import { emitSoftRefresh } from '@/lib/soft-refresh'
import { formatCurrency } from '@/lib/utils'

type SetupStep = 1 | 2 | 3 | 4 | 5 | 6 | 7

export default function SetupWizardPage() {
    const router = useRouter()
    const [currentStep, setCurrentStep] = useState<SetupStep>(1)
    const [isSubmitting, setIsSubmitting] = useState(false)

    // Step 1: Company Information
    const [companyName, setCompanyName] = useState('')
    const [npwp, setNpwp] = useState('')
    const [pkp_number, setPkpNumber] = useState('')
    const [address, setAddress] = useState('')
    const [city, setCity] = useState('')
    const [phone, setPhone] = useState('')
    const [email, setEmail] = useState('')

    // Step 2: Fiscal Year
    const [fiscalYearStart, setFiscalYearStart] = useState(`${new Date().getFullYear()}-01-01`)
    const [fiscalYearEnd, setFiscalYearEnd] = useState(`${new Date().getFullYear()}-12-31`)

    // Step 3: Bank Accounts
    const [bankName, setBankName] = useState('Bank Central Asia (BCA)')
    const [accountNumber, setAccountNumber] = useState('')
    const [swift_code, setSwiftCode] = useState('')
    const [bankOpeningBalance, setBankOpeningBalance] = useState('500000')

    // Step 4: Opening Balances
    const [cashInHand, setCashInHand] = useState('100000')
    const [inventoryValue, setInventoryValue] = useState('200000')

    // Step 5: HR & Payroll Settings
    const [hrTaxThreshold, setHrTaxThreshold] = useState('54000000') // PTKP tahunan (TK/0)
    const [bpjsKesRate, setBpjsKesRate] = useState('1')
    const [bpjsJhtRate, setBpjsJhtRate] = useState('2')
    const [bpjsJpRate, setBpjsJpRate] = useState('1')

    // Step 5: General Tax Settings
    const [gstRate, setGstRate] = useState('11')
    const [whtGoodsRate, setWhtGoodsRate] = useState('1.5')
    const [whtServicesRate, setWhtServicesRate] = useState('2')

    // Isi awal dari data yang sudah tersimpan (nama perusahaan dari aktivasi, dsb.)
    const queryClient = useQueryClient()
    const { data: existing } = useCompanySettings()
    const prefilled = useRef(false)
    useEffect(() => {
        if (!existing || prefilled.current) return
        prefilled.current = true
        setCompanyName(existing.company_name || '')
        setNpwp(existing.npwp || '')
        setPkpNumber(existing.pkp_number || '')
        setAddress(existing.address || '')
        setCity(existing.city || '')
        setPhone(existing.phone || '')
        setEmail(existing.email || '')
    }, [existing])

    // Logo perusahaan (unggah langsung, terpisah dari tombol Simpan wizard)
    const branding = useBranding()
    const [logoBusy, setLogoBusy] = useState(false)
    const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return
        setLogoBusy(true)
        const fd = new FormData()
        fd.append('logo', file)
        const res = await updateCompanyLogo(fd)
        setLogoBusy(false)
        if (res.success) {
            toast.success(res.message)
            queryClient.invalidateQueries({ queryKey: ['branding'] })
        } else {
            toast.error(res.message)
        }
    }
    const handleLogoRemove = async () => {
        setLogoBusy(true)
        const res = await removeCompanyLogo()
        setLogoBusy(false)
        if (res.success) {
            toast.success(res.message)
            queryClient.invalidateQueries({ queryKey: ['branding'] })
        } else {
            toast.error(res.message)
        }
    }

    const totalSteps = 7
    const progress = (currentStep / totalSteps) * 100

    const handleNext = () => {
        if (currentStep < 7) {
            setCurrentStep((currentStep + 1) as SetupStep)
        }
    }

    const handlePrevious = () => {
        if (currentStep > 1) {
            setCurrentStep((currentStep - 1) as SetupStep)
        }
    }

    const handleFinish = async () => {
        setIsSubmitting(true)
        const supabase = createClient()

        try {
            // Update company settings
            const { error: companyError } = await supabase
                .from('company_settings')
                .update({
                    company_name: companyName,
                    npwp,
                    pkp_number,
                    address,
                    city,
                    phone,
                    email,
                    hr_income_tax_threshold: parseFloat(hrTaxThreshold),
                    bpjs_kes_employee_rate: parseFloat(bpjsKesRate),
                    bpjs_jht_employee_rate: parseFloat(bpjsJhtRate),
                    bpjs_jp_employee_rate: parseFloat(bpjsJpRate),
                    gst_rate: parseFloat(gstRate),
                    wht_goods_rate: parseFloat(whtGoodsRate),
                    wht_services_rate: parseFloat(whtServicesRate)
                })
                .eq('id', (await supabase.from('company_settings').select('id').single()).data?.id)

            if (companyError) throw companyError

            // Update bank account
            const { error: bankError } = await supabase
                .from('bank_accounts')
                .update({
                    bank_name: bankName,
                    account_number: accountNumber,
                    swift_code,
                    opening_balance: parseFloat(bankOpeningBalance),
                    current_balance: parseFloat(bankOpeningBalance)
                })
                .eq('is_default', true)

            if (bankError) throw bankError

            // Update opening balances in Chart of Accounts
            await supabase
                .from('chart_of_accounts')
                .update({ opening_balance: parseFloat(cashInHand), current_balance: parseFloat(cashInHand) })
                .eq('account_code', '1010')

            await supabase
                .from('chart_of_accounts')
                .update({ opening_balance: parseFloat(bankOpeningBalance), current_balance: parseFloat(bankOpeningBalance) })
                .eq('account_code', '1020')

            await supabase
                .from('chart_of_accounts')
                .update({ opening_balance: parseFloat(inventoryValue), current_balance: parseFloat(inventoryValue) })
                .eq('account_code', '1200')

            // Calculate owner's capital (balancing entry)
            const totalAssets = parseFloat(cashInHand) + parseFloat(bankOpeningBalance) + parseFloat(inventoryValue)
            await supabase
                .from('chart_of_accounts')
                .update({ opening_balance: totalAssets, current_balance: totalAssets })
                .eq('account_code', '3010')

            toast.success('Pengaturan awal berhasil diselesaikan!')
            emitSoftRefresh()
            router.push('/dashboard')
        } catch (error: any) {
            console.error('Setup error:', error)
            toast.error('Gagal menyelesaikan pengaturan: ' + error.message)
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-6">
            <div className="max-w-4xl mx-auto">
                {/* Header */}
                <div className="text-center mb-8">
                    <BrandLogo className="mx-auto mb-3 h-24 w-24" textClassName="text-5xl" />
                    <h1 className="text-4xl font-bold text-slate-900 mb-2">Selamat Datang di <BrandName /></h1>
                    <p className="text-slate-600">Mari atur sistem akuntansi Anda dalam beberapa langkah mudah</p>
                </div>

                {/* Progress Bar */}
                <div className="mb-8">
                    <div className="flex justify-between mb-2">
                        <span className="text-sm font-medium text-slate-700">Langkah {currentStep} dari {totalSteps}</span>
                        <span className="text-sm font-medium text-slate-700">{Math.round(progress)}% Selesai</span>
                    </div>
                    <Progress value={progress} className="h-2" />
                </div>

                {/* Setup Card */}
                <Card className="shadow-xl">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            {currentStep === 1 && <><Building2 className="h-6 w-6" /> Informasi Perusahaan</>}
                            {currentStep === 2 && <><Calendar className="h-6 w-6" /> Tahun Buku</>}
                            {currentStep === 3 && <><Banknote className="h-6 w-6" /> Rekening Bank</>}
                            {currentStep === 4 && <><DollarSign className="h-6 w-6" /> Saldo Awal</>}
                            {currentStep === 5 && <><FileText className="h-6 w-6" /> Konfigurasi Pajak</>}
                            {currentStep === 6 && <><Users2 className="h-6 w-6" /> Pengaturan SDM & Penggajian</>}
                            {currentStep === 7 && <><CheckCircle2 className="h-6 w-6" /> Tinjau & Konfirmasi</>}
                        </CardTitle>
                        <CardDescription>
                            {currentStep === 1 && 'Masukkan data usaha Anda'}
                            {currentStep === 2 && 'Atur tahun buku Anda (Indonesia: Januari-Desember)'}
                            {currentStep === 3 && 'Tambahkan rekening bank utama Anda'}
                            {currentStep === 4 && 'Tentukan saldo awal Anda'}
                            {currentStep === 5 && 'Periksa tarif pajak Indonesia'}
                            {currentStep === 6 && 'Atur pajak dan potongan gaji'}
                            {currentStep === 7 && 'Tinjau semua pengaturan sebelum menyimpan'}
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-6">
                        {/* Step 1: Company Information */}
                        {currentStep === 1 && (
                            <div className="space-y-4">
                                <div className="flex flex-col items-start gap-4 rounded-lg border bg-slate-50 p-4 sm:flex-row sm:items-center">
                                    <BrandLogo className="h-16 w-16" textClassName="text-2xl" />
                                    <div className="w-full flex-1 space-y-2">
                                        <Label htmlFor="logoFile">Logo perusahaan</Label>
                                        <Input id="logoFile" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoChange} disabled={logoBusy} />
                                        <p className="text-xs text-muted-foreground">PNG/JPG/WEBP, maks 1 MB. Tampil di header, halaman login, dan dokumen.</p>
                                    </div>
                                    {branding.logoUrl && (
                                        <Button type="button" variant="outline" size="sm" onClick={handleLogoRemove} disabled={logoBusy}>Hapus</Button>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="companyName">Nama Perusahaan *</Label>
                                        <Input id="companyName" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="city">Kota *</Label>
                                        <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="npwp">NPWP</Label>
                                        <Input id="npwp" value={npwp} onChange={(e) => setNpwp(e.target.value)} placeholder="00.000.000.0-000.000" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="pkp_number">No. Pengukuhan PKP (jika PKP)</Label>
                                        <Input id="pkp_number" value={pkp_number} onChange={(e) => setPkpNumber(e.target.value)} placeholder="S-000PKP/WPJ.00/KP.0000/0000" />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="address">Alamat</Label>
                                    <Textarea id="address" value={address} onChange={(e) => setAddress(e.target.value)} rows={2} />
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="phone">Telepon</Label>
                                        <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="021-1234567 / 08xx-xxxx-xxxx" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="email">Email</Label>
                                        <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 2: Fiscal Year */}
                        {currentStep === 2 && (
                            <div className="space-y-4">
                                <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 mb-4">
                                    <p className="text-sm text-primary">
                                        <strong>Tahun Buku Indonesia:</strong> 1 Januari s.d. 31 Desember (umumnya)
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="fyStart">Tanggal Mulai Tahun Buku</Label>
                                        <Input id="fyStart" type="date" value={fiscalYearStart} onChange={(e) => setFiscalYearStart(e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="fyEnd">Tanggal Akhir Tahun Buku</Label>
                                        <Input id="fyEnd" type="date" value={fiscalYearEnd} onChange={(e) => setFiscalYearEnd(e.target.value)} />
                                    </div>
                                </div>

                                <div className="bg-slate-100 rounded-lg p-4">
                                    <p className="text-sm text-slate-700">
                                        <strong>Tahun Buku Berjalan:</strong> {fiscalYearStart} s.d. {fiscalYearEnd}
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* Step 3: Bank Account */}
                        {currentStep === 3 && (
                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor="bankName">Nama Bank *</Label>
                                    <Select value={bankName} onValueChange={setBankName}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {BANK_INDONESIA.map((b) => (
                                                <SelectItem key={b} value={b}>{b}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="accountNumber">Nomor Rekening *</Label>
                                        <Input id="accountNumber" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="swift_code">Kode SWIFT (opsional)</Label>
                                        <Input id="swift_code" value={swift_code} onChange={(e) => setSwiftCode(e.target.value)} placeholder="CENAIDJA" />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="bankBalance">Saldo Awal (Rp) *</Label>
                                    <Input
                                        id="bankBalance"
                                        type="number"
                                        value={bankOpeningBalance}
                                        onChange={(e) => setBankOpeningBalance(e.target.value)}
                                        placeholder="500000"
                                    />
                                </div>
                            </div>
                        )}

                        {/* Step 4: Opening Balances */}
                        {currentStep === 4 && (
                            <div className="space-y-4">
                                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
                                    <p className="text-sm text-amber-800">
                                        Masukkan saldo awal usaha Anda per tanggal mulai tahun buku.
                                    </p>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="cashInHand">Kas di Tangan (Rp)</Label>
                                    <Input
                                        id="cashInHand"
                                        type="number"
                                        value={cashInHand}
                                        onChange={(e) => setCashInHand(e.target.value)}
                                        placeholder="100000"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="inventory">Nilai Persediaan (Rp)</Label>
                                    <Input
                                        id="inventory"
                                        type="number"
                                        value={inventoryValue}
                                        onChange={(e) => setInventoryValue(e.target.value)}
                                        placeholder="200000"
                                    />
                                </div>

                                <div className="bg-slate-100 rounded-lg p-4">
                                    <p className="text-sm text-slate-700 mb-2"><strong>Ringkasan:</strong></p>
                                    <div className="space-y-1 text-sm">
                                        <div className="flex justify-between">
                                            <span>Kas di Tangan:</span>
                                            <span className="font-medium">{formatCurrency(parseFloat(cashInHand || '0'))}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span>Saldo Bank:</span>
                                            <span className="font-medium">{formatCurrency(parseFloat(bankOpeningBalance || '0'))}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span>Persediaan:</span>
                                            <span className="font-medium">{formatCurrency(parseFloat(inventoryValue || '0'))}</span>
                                        </div>
                                        <div className="flex justify-between border-t pt-1 mt-2">
                                            <span className="font-bold">Total Aset:</span>
                                            <span className="font-bold">{formatCurrency((parseFloat(cashInHand || '0') + parseFloat(bankOpeningBalance || '0') + parseFloat(inventoryValue || '0')))}</span>
                                        </div>
                                        <div className="flex justify-between text-green-700">
                                            <span className="font-bold">Modal Pemilik:</span>
                                            <span className="font-bold">{formatCurrency((parseFloat(cashInHand || '0') + parseFloat(bankOpeningBalance || '0') + parseFloat(inventoryValue || '0')))}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 5: Tax Configuration */}
                        {currentStep === 5 && (
                            <div className="space-y-4">
                                <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                                    <p className="text-sm text-green-800">
                                        <strong>Tarif Pajak Indonesia</strong> - Sudah dikonfigurasi dan siap dipakai
                                    </p>
                                </div>

                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4 items-center p-3 bg-slate-50 rounded-lg">
                                        <Label htmlFor="gstRate">Tarif PPN Efektif (%)</Label>
                                        <Input id="gstRate" type="number" value={gstRate} onChange={(e) => setGstRate(e.target.value)} />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4 items-center p-3 bg-slate-50 rounded-lg">
                                        <Label htmlFor="whtGoods">PPh atas Barang (PPh 22) %</Label>
                                        <Input id="whtGoods" type="number" value={whtGoodsRate} onChange={(e) => setWhtGoodsRate(e.target.value)} />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4 items-center p-3 bg-slate-50 rounded-lg">
                                        <Label htmlFor="whtServices">PPh atas Jasa (PPh 23) %</Label>
                                        <Input id="whtServices" type="number" value={whtServicesRate} onChange={(e) => setWhtServicesRate(e.target.value)} />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 6: HR & Payroll Settings */}
                        {currentStep === 6 && (
                            <div className="space-y-4">
                                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 mb-4">
                                    <p className="text-sm text-emerald-800">
                                        Pengaturan ini dipakai untuk menghitung gaji bulanan secara otomatis.
                                    </p>
                                </div>

                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="hrTaxThreshold">PTKP per Tahun (Rp)</Label>
                                        <Input
                                            id="hrTaxThreshold"
                                            type="number"
                                            value={hrTaxThreshold}
                                            onChange={(e) => setHrTaxThreshold(e.target.value)}
                                            placeholder="54000000"
                                        />
                                        <p className="text-[0.7rem] text-muted-foreground">Penghasilan Tidak Kena Pajak. Rp54.000.000 untuk TK/0 (belum menikah, tanpa tanggungan). PPh 21 dihitung dengan tarif progresif Pasal 17 sebagai estimasi bulanan.</p>
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="bpjsKesRate">BPJS Kesehatan - Porsi Karyawan (%)</Label>
                                        <Input id="bpjsKesRate" type="number" step="0.01" value={bpjsKesRate} onChange={(e) => setBpjsKesRate(e.target.value)} placeholder="1" />
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="bpjsJhtRate">BPJS Ketenagakerjaan JHT - Porsi Karyawan (%)</Label>
                                        <Input id="bpjsJhtRate" type="number" step="0.01" value={bpjsJhtRate} onChange={(e) => setBpjsJhtRate(e.target.value)} placeholder="2" />
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="bpjsJpRate">BPJS Ketenagakerjaan JP - Porsi Karyawan (%)</Label>
                                        <Input id="bpjsJpRate" type="number" step="0.01" value={bpjsJpRate} onChange={(e) => setBpjsJpRate(e.target.value)} placeholder="1" />
                                        <p className="text-[0.7rem] text-muted-foreground">Batas upah BPJS dapat diubah di tabel company_settings dan perlu diperbarui berkala.</p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 7: Review & Confirm */}
                        {currentStep === 7 && (
                            <div className="space-y-4">
                                <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 mb-4">
                                    <p className="text-sm text-primary">
                                        Silakan tinjau pengaturan Anda. Dapat diubah nanti di halaman pengaturan.
                                    </p>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <h3 className="font-semibold mb-2">Informasi Perusahaan</h3>
                                        <div className="bg-slate-50 rounded-lg p-3 space-y-1 text-sm">
                                            <p><strong>Nama:</strong> {companyName}</p>
                                            <p><strong>NPWP:</strong> {npwp}</p>
                                            <p><strong>No. PKP:</strong> {pkp_number}</p>
                                            <p><strong>Kota:</strong> {city}</p>
                                        </div>
                                    </div>

                                    <div>
                                        <h3 className="font-semibold mb-2">Tahun Buku</h3>
                                        <div className="bg-slate-50 rounded-lg p-3 text-sm">
                                            <p>{fiscalYearStart} s.d. {fiscalYearEnd}</p>
                                        </div>
                                    </div>

                                    <div>
                                        <h3 className="font-semibold mb-2">Rekening Bank</h3>
                                        <div className="bg-slate-50 rounded-lg p-3 space-y-1 text-sm">
                                            <p><strong>Bank:</strong> {bankName}</p>
                                            <p><strong>Rekening:</strong> {accountNumber}</p>
                                            <p><strong>Saldo Awal:</strong> {formatCurrency(parseFloat(bankOpeningBalance))}</p>
                                        </div>
                                    </div>

                                    <div>
                                        <h3 className="font-semibold mb-2">Saldo Awal</h3>
                                        <div className="bg-slate-50 rounded-lg p-3 space-y-1 text-sm">
                                            <p><strong>Tunai:</strong> {formatCurrency(parseFloat(cashInHand))}</p>
                                            <p><strong>Persediaan:</strong> {formatCurrency(parseFloat(inventoryValue))}</p>
                                            <p className="text-green-700 font-bold pt-2 border-t"><strong>Total Modal:</strong> {formatCurrency((parseFloat(cashInHand) + parseFloat(bankOpeningBalance) + parseFloat(inventoryValue)))}</p>
                                        </div>
                                    </div>
                                    <div>
                                        <h3 className="font-semibold mb-2">Pengaturan Pajak</h3>
                                        <div className="bg-slate-50 rounded-lg p-3 space-y-1 text-sm">
                                            <p><strong>Tarif PPN:</strong> {gstRate}%</p>
                                            <p><strong>PPh (Barang):</strong> {whtGoodsRate}%</p>
                                            <p><strong>PPh (Jasa):</strong> {whtServicesRate}%</p>
                                        </div>
                                    </div>
                                    <div>
                                        <h3 className="font-semibold mb-2">SDM & Penggajian</h3>
                                        <div className="bg-slate-50 rounded-lg p-3 space-y-1 text-sm">
                                            <p><strong>PTKP/Tahun:</strong> {formatCurrency(parseFloat(hrTaxThreshold))}</p>
                                            <p><strong>BPJS Kesehatan:</strong> {bpjsKesRate}%</p>
                                            <p><strong>BPJS JHT / JP:</strong> {bpjsJhtRate}% / {bpjsJpRate}%</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Navigation Buttons */}
                        <div className="flex justify-between pt-6 border-t">
                            <Button
                                variant="outline"
                                onClick={handlePrevious}
                                disabled={currentStep === 1 || isSubmitting}
                            >
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Sebelumnya
                            </Button>

                            {currentStep < 7 ? (
                                <Button onClick={handleNext}>
                                    Berikutnya
                                    <ArrowRight className="ml-2 h-4 w-4" />
                                </Button>
                            ) : (
                                <Button onClick={handleFinish} disabled={isSubmitting}>
                                    {isSubmitting ? 'Menyiapkan...' : 'Selesaikan Pengaturan'}
                                    <CheckCircle2 className="ml-2 h-4 w-4" />
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card >
            </div >
        </div >
    )
}
