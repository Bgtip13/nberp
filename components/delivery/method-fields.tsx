'use client'

import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { DeliveryMethod } from '@/lib/queries/sales-workflow'

export type Shipping = { method: DeliveryMethod; courierName: string; needsInstallation: boolean }

export function MethodFields({ value, onChange }: { value: Shipping; onChange: (v: Shipping) => void }) {
    return (
        <div className="space-y-3">
            <div className="space-y-1">
                <Label>Metode pengiriman</Label>
                <Select value={value.method} onValueChange={v => onChange({ ...value, method: v as DeliveryMethod, needsInstallation: v === 'INTERNAL' })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="INTERNAL">Pengirim sendiri</SelectItem>
                        <SelectItem value="EXTERNAL">Ekspedisi luar (diisi admin)</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            {value.method === 'EXTERNAL' && (
                <div className="space-y-1">
                    <Label>Nama ekspedisi *</Label>
                    <Input value={value.courierName} placeholder="Mis. JNE Trucking, Dakota"
                        onChange={e => onChange({ ...value, courierName: e.target.value })} />
                </div>
            )}
            <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={value.needsInstallation} onCheckedChange={c => onChange({ ...value, needsInstallation: c === true })} />
                Perlu instalasi
            </label>
        </div>
    )
}
