import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { DeliveryNote, SalesOrder } from '@/lib/types/database'
import { toast } from 'sonner'

export type CreateDeliveryNoteInput = {
    sales_order_id: string
    customer_id: string
    delivery_date: string
    vehicle_number?: string
    tracking_number?: string
    driver_name?: string
    notes?: string
    status?: DeliveryNote['status']
    delivery_method?: 'INTERNAL' | 'EXTERNAL'
    courier_name?: string | null
    needs_installation?: boolean
    items: {
        sales_order_item_id: string
        product_id: string
        quantity_delivered: number
        notes?: string
    }[]
}

export function useDeliveryNotes() {
    return useQuery({
        queryKey: ['delivery-notes'],
        queryFn: async () => {
            const supabase = createClient()
            const { data, error } = await supabase
                .from('delivery_notes')
                .select(`
                    *,
                    customers (
                        id,
                        name,
                        customer_code
                    ),
                    sales_orders (
                        order_number
                    )
                `)
                .order('created_at', { ascending: false })

            if (error) throw error
            return data as (DeliveryNote & {
                customers: { name: string, customer_code: string },
                sales_orders: { order_number: string }
            })[]
        }
    })
}

export function useDeliveryNote(id: string) {
    return useQuery({
        queryKey: ['delivery-note', id],
        queryFn: async () => {
            const supabase = createClient()
            const { data, error } = await supabase
                .from('delivery_notes')
                .select(`
                    *,
                    customers (*),
                    sales_orders (order_number),
                    delivery_note_items (
                        *,
                        products (
                            id,
                            name,
                            sku,
                            uom_id
                        )
                    )
                `)
                .eq('id', id)
                .single()

            if (error) throw error
            return data
        },
        enabled: !!id
    })
}

export function useCreateDeliveryNote() {
    const queryClient = useQueryClient()

    return useMutation({
        // DO selalu dibuat sebagai draft. Stok, jurnal, dan tugas pengirim baru dibuat
        // saat DO dikonfirmasi (confirm_delivery_note) agar draft tidak mengubah stok.
        mutationFn: async (input: CreateDeliveryNoteInput) => {
            const supabase = createClient()
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) throw new Error('Pengguna belum login')

            const { data: order, error: orderError } = await supabase
                .from('sales_orders').select('status, delivery_address').eq('id', input.sales_order_id).single()
            if (orderError) throw orderError
            if (!['confirmed', 'processing', 'shipped'].includes(order.status)) {
                throw new Error('Hanya pesanan yang sudah dikonfirmasi yang dapat dikirim')
            }

            const { data: note, error: noteError } = await supabase
                .from('delivery_notes')
                .insert({
                    sales_order_id: input.sales_order_id,
                    customer_id: input.customer_id,
                    delivery_date: input.delivery_date,
                    status: 'draft',
                    vehicle_number: input.vehicle_number || null,
                    tracking_number: input.tracking_number || null,
                    driver_name: input.driver_name || null,
                    delivery_address: order.delivery_address,
                    delivery_method: input.delivery_method ?? 'INTERNAL',
                    courier_name: input.courier_name || null,
                    needs_installation: input.needs_installation ?? true,
                    notes: input.notes || null,
                    created_by: user.id
                })
                .select()
                .single()
            if (noteError) throw noteError

            const { error: itemsError } = await supabase.from('delivery_note_items').insert(
                input.items.map(item => ({
                    delivery_note_id: note.id,
                    sales_order_item_id: item.sales_order_item_id,
                    product_id: item.product_id,
                    quantity_delivered: item.quantity_delivered,
                    notes: item.notes
                }))
            )
            if (itemsError) {
                await supabase.from('delivery_notes').delete().eq('id', note.id)
                throw itemsError
            }
            return note
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['delivery-notes'] })
            queryClient.invalidateQueries({ queryKey: ['sales-orders'] })
            toast.success('Perintah pengiriman (DO) dibuat sebagai draft')
        },
        onError: (error) => {
            console.error('Error creating delivery note:', error)
            toast.error((error as any)?.message || 'Gagal membuat perintah pengiriman')
        }
    })
}
