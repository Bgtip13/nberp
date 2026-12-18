'use client'

import { AccurateList, StatusBy, dateFilter, fieldFilter, type AccAction } from '@/components/erp/accurate-list'
import { useJournalEntries, usePostJournalEntry } from '@/lib/queries/journal-entries'
import { PermissionGuard } from '@/components/permission-guard'
import { Eye, Send } from 'lucide-react'
import { formatDate, formatNumber } from '@/lib/utils'
import { statusLabel } from '@/lib/status-labels'

export default function JournalEntriesPage() {
    return (
        <PermissionGuard permission="accounting.journal_entries.read">
            <JournalEntriesContent />
        </PermissionGuard>
    )
}

function JournalEntriesContent() {
    const { data: entries, isLoading } = useJournalEntries()
    const postEntry = usePostJournalEntry()

    const getStatusBadge = (status: string) => {
        const colors: Record<string, string> = {
            'draft': 'bg-yellow-100 text-yellow-800',
            'posted': 'bg-green-100 text-green-800',
            'cancelled': 'bg-red-100 text-red-800'
        }
        return colors[status] || 'bg-gray-100 text-gray-800'
    }

    const getTypeLabel = (type: string) => {
        const labels: Record<string, string> = {
            'OPENING': 'Opening',
            'MANUAL': 'Manual',
            'AUTO': 'Automatic',
            'ADJUSTMENT': 'Adjustment',
            'CLOSING': 'Closing'
        }
        return labels[type] || type
    }

    type Row = NonNullable<typeof entries>[number]
    const rows = entries || []
    const posted = rows.filter(e => e.status === 'posted').length
    const drafts = rows.filter(e => e.status === 'draft').length

    return (
        <AccurateList<Row>
            title="Jurnal Umum"
            rows={rows}
            loading={isLoading}
            newHref="/dashboard/accounting/journal-entries/new"
            newLabel="Jurnal umum baru"
            queryKeys={[['journal-entries']]}
            exportName="Jurnal_Umum"
            emptyText="Jurnal tidak ditemukan"
            rowHref={e => `/dashboard/accounting/journal-entries/${e.id}`}
            search={e => `${e.journal_number} ${e.narration || ''}`}
            defaultSort={{ key: 'journal_date', order: 'desc' }}
            toolbarExtra={
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-600">
                    <span>Terposting: <b className="text-slate-900">{posted}</b></span>
                    <span>Draf: <b className="text-slate-900">{drafts}</b></span>
                </div>
            }
            filters={[
                dateFilter<Row>('Tanggal', e => e.journal_date),
                fieldFilter<Row>('type', 'Tipe', ['OPENING', 'MANUAL', 'AUTO', 'ADJUSTMENT', 'CLOSING'], e => e.journal_type),
                fieldFilter<Row>('status', 'Status', ['draft', 'posted', 'cancelled'], e => e.status),
            ]}
            columns={[
                { key: 'journal_number', label: 'Nomor #', width: 'w-44', render: e => e.journal_number, sort: e => String(e.journal_number || '') },
                { key: 'journal_date', label: 'Tanggal', width: 'w-32', render: e => formatDate(e.journal_date), sort: e => new Date(e.journal_date).getTime(), csv: e => formatDate(e.journal_date) },
                { key: 'journal_type', label: 'Tipe', width: 'w-36', render: e => getTypeLabel(e.journal_type), sort: e => String(e.journal_type || ''), csv: e => getTypeLabel(e.journal_type) },
                { key: 'narration', label: 'Keterangan', optional: true, render: e => e.narration, sort: e => String(e.narration || '').toLowerCase() },
                { key: 'status', label: 'Status', width: 'w-36', render: e => <StatusBy status={e.status} />, sort: e => statusLabel(e.status), csv: e => statusLabel(e.status) },
                { key: 'total_debit', label: 'Debit', width: 'w-40', align: 'right', render: e => formatNumber(e.total_debit, 0), sort: e => Number(e.total_debit || 0), csv: e => e.total_debit },
                { key: 'total_credit', label: 'Kredit', width: 'w-40', align: 'right', render: e => formatNumber(e.total_credit, 0), sort: e => Number(e.total_credit || 0), csv: e => e.total_credit },
            ]}
            rowActions={e => {
                const items: AccAction[] = [{ label: 'Lihat', icon: <Eye className="h-4 w-4" />, href: `/dashboard/accounting/journal-entries/${e.id}` }]
                if (e.status === 'draft') items.push({ label: 'Posting', icon: <Send className="h-4 w-4" />, disabled: postEntry.isPending, onClick: () => postEntry.mutate(e.id) })
                return items
            }}
        />
    )
}
