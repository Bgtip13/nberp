'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { AccDocFrame, RelatedLinks } from '@/components/erp/accurate-ui'
import { PermissionGuard } from '@/components/permission-guard'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusText } from '@/components/erp/accurate-list'
import { useVendor } from '@/lib/queries/vendors'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <>
            <dt className="text-slate-500">{label}</dt>
            <dd className="font-medium text-slate-800">{children || '-'}</dd>
        </>
    )
}

export default function VendorDetailPage() {
    return (
        <PermissionGuard permission="procurement.vendors.read">
            <VendorDetailContent />
        </PermissionGuard>
    )
}

function VendorDetailContent() {
    const { id } = useParams<{ id: string }>()
    const { data: vendor, isLoading } = useVendor(id)
    const v: any = vendor

    return (
        <AccDocFrame listHref="/dashboard/vendors" title="Rincian">
            {isLoading ? (
                <Skeleton className="h-64 w-full" />
            ) : !v ? (
                <div className="p-8 text-center text-slate-500">Pemasok tidak ditemukan.</div>
            ) : (
                <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-3">
                    <div className="space-y-4 lg:col-span-2">
                        <div className="rounded border border-slate-300 bg-white">
                            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
                                <h1 className="text-lg font-semibold text-slate-800">{v.name}</h1>
                                <div className="flex items-center gap-4">
                                    <StatusText tone={v.is_active ? 'good' : 'muted'}>{v.is_active ? 'Aktif' : 'Nonaktif'}</StatusText>
                                    <Link href={`/dashboard/vendors/${v.id}/edit`} className="text-sm text-sky-700 hover:underline">Ubah</Link>
                                </div>
                            </div>
                            <dl className="grid grid-cols-[10rem_1fr] gap-x-4 gap-y-2 p-4 text-[15px]">
                                <Row label="Kode">{v.vendor_code || v.code}</Row>
                                <Row label="Narahubung">{v.contact_person}</Row>
                                <Row label="Telepon">{v.phone}</Row>
                                <Row label="Email">{v.email}</Row>
                                <Row label="Alamat">{[v.address, v.city].filter(Boolean).join(', ')}</Row>
                                <Row label="NPWP">{v.npwp}</Row>
                                <Row label="Termin Pembayaran">{v.payment_terms_days != null ? `${v.payment_terms_days} hari` : ''}</Row>
                                <Row label="Kategori">{v.vendor_category}</Row>
                                <Row label="Catatan">{v.notes}</Row>
                            </dl>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <RelatedLinks
                            title="Transaksi Pemasok"
                            items={[
                                { label: 'Pesanan pembelian', href: `/dashboard/purchases/orders?q=${encodeURIComponent(v.name)}` },
                                { label: 'Penerimaan barang (GRN)', href: `/dashboard/purchases/grn?q=${encodeURIComponent(v.name)}` },
                                { label: 'Faktur pembelian', href: `/dashboard/accounting/vendor-bills?q=${encodeURIComponent(v.name)}` },
                                { label: 'Bukti pembayaran', href: `/dashboard/accounting/payment-vouchers?q=${encodeURIComponent(v.name)}` },
                            ]}
                        />
                        <RelatedLinks
                            title="Buat Transaksi"
                            items={[
                                { label: 'Pesanan pembelian baru', href: `/dashboard/purchases/orders/new?vendor=${v.id}` },
                                { label: 'Catat pembayaran ke pemasok', href: `/dashboard/accounting/payment-vouchers?new=1&vendor=${v.id}` },
                            ]}
                        />
                    </div>
                </div>
            )}
        </AccDocFrame>
    )
}
