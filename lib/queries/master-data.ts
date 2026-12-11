import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'

export type CategoryInput = { code: string; name: string; costing_method: 'AVCO' | 'FIFO'; description?: string | null }
export type UnitInput = { code: string; name: string; description?: string | null }

/** Ubah galat Postgres menjadi pesan yang dimengerti pengguna. */
export function dbErrorMessage(error: any, what: string): string {
    const code = error?.code as string | undefined
    if (code === '23505') return `${what} dengan kode tersebut sudah ada`
    if (code === '23503') return `${what} masih dipakai data lain sehingga tidak dapat dihapus`
    if (code === '42501' || /permission denied|row-level security/i.test(error?.message || '')) {
        return `Anda tidak memiliki izin untuk mengubah ${what.toLowerCase()}. Hubungi administrator.`
    }
    return error?.message || `Gagal menyimpan ${what.toLowerCase()}`
}

export function useSaveCategory() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async ({ id, ...input }: CategoryInput & { id?: string }) => {
            const supabase = createClient()
            const payload = { ...input, code: input.code.trim().toUpperCase(), name: input.name.trim(), is_active: true }
            const q = id
                ? supabase.from('product_categories').update(payload).eq('id', id)
                : supabase.from('product_categories').insert(payload)
            const { data, error } = await q.select().single()
            if (error) throw error
            return data
        },
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['categories'] }); toast.success('Kategori disimpan') },
        onError: (e) => toast.error(dbErrorMessage(e, 'Kategori')),
    })
}

export function useDeleteCategory() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (id: string) => {
            const { error } = await createClient().from('product_categories').delete().eq('id', id)
            if (error) throw error
        },
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['categories'] }); toast.success('Kategori dihapus') },
        onError: (e) => toast.error(dbErrorMessage(e, 'Kategori')),
    })
}

export function useSaveUnit() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async ({ id, ...input }: UnitInput & { id?: string }) => {
            const supabase = createClient()
            const payload = { ...input, code: input.code.trim().toUpperCase(), name: input.name.trim() }
            const q = id
                ? supabase.from('units_of_measure').update(payload).eq('id', id)
                : supabase.from('units_of_measure').insert(payload)
            const { data, error } = await q.select().single()
            if (error) throw error
            return data
        },
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['uoms'] }); toast.success('Satuan disimpan') },
        onError: (e) => toast.error(dbErrorMessage(e, 'Satuan')),
    })
}

export function useDeleteUnit() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (id: string) => {
            const { error } = await createClient().from('units_of_measure').delete().eq('id', id)
            if (error) throw error
        },
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['uoms'] }); toast.success('Satuan dihapus') },
        onError: (e) => toast.error(dbErrorMessage(e, 'Satuan')),
    })
}
