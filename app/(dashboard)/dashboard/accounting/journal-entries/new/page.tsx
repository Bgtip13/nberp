'use client'

import { DocTabs, SideTabs, SplitSave, TotalBox } from '@/components/erp/accurate-ui'
import { formatNumber } from '@/lib/utils'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useChartOfAccounts } from '@/lib/queries/chart-of-accounts'
import { useCreateJournalEntry } from '@/lib/queries/journal-entries'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Combobox } from '@/components/erp/combobox'
import { toast } from 'sonner'
import { FileText, NotebookPen, Trash2 } from 'lucide-react'
import { PermissionGuard } from '@/components/permission-guard'

type JournalLine = {
    id: string
    account_id: string
    account_name: string
    account_code: string
    description: string
    debit_amount: number
    credit_amount: number
}

type FormData = {
    journal_date: string
    reference_number: string
    narration: string
}

export default function NewJournalEntryPage() {
    return (
        <PermissionGuard permission="accounting.journal_entries.create">
            <NewJournalEntryContent />
        </PermissionGuard>
    )
}

function NewJournalEntryContent() {
    const router = useRouter()
    const { data: accounts } = useChartOfAccounts()
    const createEntry = useCreateJournalEntry()

    const [lines, setLines] = useState<JournalLine[]>([])
    const [journalDate, setJournalDate] = useState(new Date().toISOString().split('T')[0])
    const [referenceNumber, setReferenceNumber] = useState('')
    const [narration, setNarration] = useState('')
    const [section, setSection] = useState<'rincian' | 'catatan'>('rincian')

    const accountOptions = useMemo(() => (accounts || [])
        .filter(acc => !lines.some(line => line.account_id === acc.id))
        .map(acc => ({
            value: acc.id,
            label: acc.account_name,
            right: acc.account_code,
            keywords: `${acc.account_code} ${acc.account_name}`,
        })), [accounts, lines])

    const addAccount = (accountId: string) => {
        const account = accounts?.find(a => a.id === accountId)
        if (!account) return
        setLines(prev => [...prev, {
            id: Math.random().toString(),
            account_id: account.id,
            account_name: account.account_name,
            account_code: account.account_code,
            description: '',
            debit_amount: 0,
            credit_amount: 0,
        }])
    }

    // Isi debit mengosongkan kredit pada baris yang sama, dan sebaliknya
    const updateLine = (id: string, patch: Partial<Pick<JournalLine, 'description' | 'debit_amount' | 'credit_amount'>>) => {
        setLines(prev => prev.map(l => {
            if (l.id !== id) return l
            const next = { ...l, ...patch }
            if (patch.debit_amount && patch.debit_amount > 0) next.credit_amount = 0
            if (patch.credit_amount && patch.credit_amount > 0) next.debit_amount = 0
            return next
        }))
    }

    const handleRemoveLine = (id: string) => setLines(prev => prev.filter(line => line.id !== id))

    const totalDebits = lines.reduce((sum, line) => sum + line.debit_amount, 0)
    const totalCredits = lines.reduce((sum, line) => sum + line.credit_amount, 0)
    const difference = totalDebits - totalCredits
    const isBalanced = Math.abs(difference) < 0.01

    const submit = async (status: 'draft' | 'posted') => {
        if (!journalDate) {
            toast.error('Tanggal wajib diisi')
            return
        }
        if (lines.length < 2) {
            toast.error('Jurnal minimal harus memiliki 2 baris')
            return
        }
        if (lines.some(l => l.debit_amount === 0 && l.credit_amount === 0)) {
            toast.error('Setiap baris harus memiliki debit atau kredit')
            return
        }
        if (!isBalanced) {
            toast.error('Jurnal tidak seimbang. Total debit harus sama dengan total kredit.')
            return
        }

        try {
            await createEntry.mutateAsync({
                entry: {
                    journal_type: 'MANUAL',
                    journal_date: journalDate,
                    reference_number: referenceNumber || undefined,
                    narration: narration || undefined,
                    status,
                },
                lines: lines.map(line => ({
                    account_id: line.account_id,
                    description: line.description,
                    debit_amount: line.debit_amount,
                    credit_amount: line.credit_amount,
                }))
            })

            router.push('/dashboard/accounting/journal-entries')
        } catch {
            // Error handled by mutation
        }
    }

    const lbl = 'text-[15px] text-slate-700'
    const req = <span className="ml-1 text-red-500">*</span>
    const inputCls = 'h-10 rounded border-slate-300 bg-white text-[15px] shadow-none'
    const listHref = '/dashboard/accounting/journal-entries'
    const canSave = lines.length >= 2 && !createEntry.isPending

    return (
        <div className="-m-3 flex min-h-[calc(100vh-5.25rem)] flex-col bg-white sm:-m-5">
            <DocTabs listHref={listHref} closeHref={listHref} title="Data Baru" />

            <div className="grid shrink-0 items-start gap-x-8 gap-y-3 border-b border-slate-200 px-4 py-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
                <div className="space-y-3">
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>Tanggal{req}</span>
                        <Input className={inputCls + ' max-w-[14rem]'} type="date" value={journalDate} onChange={e => setJournalDate(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>No. Referensi</span>
                        <Input className={inputCls} value={referenceNumber} onChange={e => setReferenceNumber(e.target.value)} placeholder="Opsional" />
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="grid grid-cols-[8rem_1fr] items-center gap-2">
                        <span className={lbl}>No Jurnal #{req}</span>
                        <Input className={inputCls + ' bg-slate-100 font-mono'} readOnly tabIndex={-1} value="(Otomatis)" />
                    </div>
                    <div className="grid grid-cols-[8rem_1fr] items-start gap-2">
                        <span className={lbl + ' pt-2'}>Keterangan</span>
                        <Textarea rows={2} value={narration} onChange={e => setNarration(e.target.value)} placeholder="Deskripsi jurnal" className="text-[15px]" />
                    </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                    <SplitSave
                        title="Simpan sebagai draf"
                        saving={createEntry.isPending}
                        disabled={!canSave}
                        onSave={() => submit('draft')}
                        items={[
                            { label: 'Simpan Draf', onClick: () => submit('draft'), disabled: !canSave },
                            { label: 'Simpan & Posting', onClick: () => submit('posted'), disabled: !canSave || !isBalanced },
                        ]}
                    />
                </div>
            </div>

            <div className="flex min-h-0 flex-1 bg-slate-50 px-3 pt-3">
                <SideTabs
                    value={section}
                    onChange={setSection}
                    items={[
                        { id: 'rincian', title: 'Rincian Akun', icon: <FileText className="h-5 w-5" /> },
                        { id: 'catatan', title: 'Catatan', icon: <NotebookPen className="h-5 w-5" /> },
                    ]}
                />
                <div className="flex min-w-0 flex-1 flex-col rounded border border-slate-300 bg-white">
                    {section === 'rincian' && (
                        <>
                            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
                                <span className={`text-[13px] ${lines.length > 0 && !isBalanced ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
                                    {lines.length === 0 ? '' : isBalanced ? 'Seimbang' : `Selisih ${formatNumber(Math.abs(difference), 0)} (${difference > 0 ? 'debit lebih besar' : 'kredit lebih besar'})`}
                                </span>
                                <h2 className="text-xl text-slate-800">Rincian Akun{req}</h2>
                            </div>
                            <div className="acc-scroll min-h-0 flex-1 overflow-auto">
                                <table className="w-full min-w-[820px] border-collapse text-[15px]">
                                    <thead>
                                        <tr className="bg-[var(--acc-head)] text-[13px] text-white">
                                            <th className="w-10 px-2 py-2.5" />
                                            <th className="w-32 px-3 py-2.5 text-left font-semibold">Kode Akun</th>
                                            <th className="px-3 py-2.5 text-left font-semibold">Nama Akun</th>
                                            <th className="w-56 px-3 py-2.5 text-left font-semibold">Keterangan</th>
                                            <th className="w-40 px-3 py-2.5 text-right font-semibold">Debit</th>
                                            <th className="w-40 px-3 py-2.5 text-right font-semibold">Kredit</th>
                                            <th className="w-12 px-2 py-2.5" />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {lines.length === 0 && (
                                            <tr><td colSpan={7} className="h-24 text-center text-slate-500">Belum ada data. Pilih akun pada baris di bawah.</td></tr>
                                        )}
                                        {lines.map((line, i) => (
                                            <tr key={line.id} className="border-b border-slate-200 hover:bg-[var(--acc-row-hover)]">
                                                <td className="px-2 py-2 text-center text-xs text-slate-400">{i + 1}</td>
                                                <td className="px-3 py-2 font-mono text-slate-600">{line.account_code}</td>
                                                <td className="px-3 py-2">{line.account_name}</td>
                                                <td className="px-3 py-1.5"><Input className="h-8" value={line.description} onChange={e => updateLine(line.id, { description: e.target.value })} placeholder="Opsional" /></td>
                                                <td className="px-3 py-1.5"><Input type="number" min={0} step="0.01" className="h-8 text-right" value={line.debit_amount || ''} onChange={e => updateLine(line.id, { debit_amount: parseFloat(e.target.value) || 0 })} placeholder="0" /></td>
                                                <td className="px-3 py-1.5"><Input type="number" min={0} step="0.01" className="h-8 text-right" value={line.credit_amount || ''} onChange={e => updateLine(line.id, { credit_amount: parseFloat(e.target.value) || 0 })} placeholder="0" /></td>
                                                <td className="px-2 py-2 text-center">
                                                    <button type="button" aria-label="Hapus baris" onClick={() => handleRemoveLine(line.id)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                                                </td>
                                            </tr>
                                        ))}
                                        <tr className="bg-slate-50">
                                            <td className="px-2 py-2" />
                                            <td className="px-3 py-2" colSpan={6}>
                                                <Combobox options={accountOptions} onChange={id => addAccount(id)} clearOnSelect className="[&>div:first-child]:h-9" placeholder="Cari/Pilih Akun untuk menambah baris..." emptyText="Akun tidak ditemukan atau sudah dipakai" />
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                    {section === 'catatan' && (
                        <div className="space-y-2 p-5 text-[15px] text-slate-600">
                            <h2 className="text-xl text-slate-800">Catatan</h2>
                            <p>Keterangan jurnal diisi pada kolom Keterangan di bagian atas form, dan keterangan per baris pada tabel rincian.</p>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex shrink-0 justify-end bg-slate-50 px-3 py-3">
                <div className="flex w-full max-w-3xl flex-wrap rounded border border-slate-300 bg-white">
                    <TotalBox label="Total Debit">{formatNumber(totalDebits, 0)}</TotalBox>
                    <TotalBox label="Total Kredit">{formatNumber(totalCredits, 0)}</TotalBox>
                    <TotalBox label="Selisih" strong>
                        <span className={isBalanced ? 'text-emerald-700' : 'text-red-600'}>{formatNumber(Math.abs(difference), 0)}</span>
                    </TotalBox>
                </div>
            </div>
        </div>
    )
}
