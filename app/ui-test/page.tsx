'use client'

import { useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export default function UiTestPage() {
    const [value, setValue] = useState('')
    return (
        <div className="p-10">
            <p>Nilai: {value || '(kosong)'}</p>
            <Select value={value} onValueChange={setValue}>
                <SelectTrigger className="w-64">
                    <SelectValue placeholder="Pilih..." />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="a">Pilihan A</SelectItem>
                    <SelectItem value="b">Pilihan B</SelectItem>
                </SelectContent>
            </Select>
        </div>
    )
}
