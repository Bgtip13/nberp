import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'

export const PROOF_BUCKET = 'delivery-proofs'
export const MAX_PROOF_PHOTOS = 3

export type TaskType = 'DELIVERY' | 'INSTALLATION'
export type DeliveryMethod = 'INTERNAL' | 'EXTERNAL'

export type DeliveryTask = {
    id: string
    delivery_note_id: string
    task_type: TaskType
    assignee_id: string | null
    status: 'pending' | 'posted' | 'cancelled'
    condition_notes: string | null
    received_by: string | null
    posted_at: string | null
    created_at: string
    delivery_notes: {
        id: string
        delivery_note_number: string
        status: string
        delivery_address: string | null
        notes: string | null
        sales_order_id: string | null
        customers: { name: string; phone: string | null; address: string | null } | null
        sales_orders: { order_number: string; delivery_address: string | null } | null
        delivery_note_items: {
            id: string
            quantity_delivered: number
            products: { name: string; sku: string; item_type: string } | null
        }[]
    } | null
    assignee: { full_name: string } | null
}

export type TaskPhoto = { id: string; task_id: string; storage_path: string; created_at: string; url?: string }

function friendlyError(error: unknown, fallback: string): string {
    const msg = (error as { message?: string })?.message
    return msg ? msg : fallback
}

/* ------------------------------------------------------------------ */
/* Pengguna yang dapat ditugaskan (Pengirim / Mekanik)                  */
/* ------------------------------------------------------------------ */
export type AssignableRole = 'DELIVERY_DRIVER' | 'FLEET_DRIVER' | 'MECHANIC'

/** Peran yang dapat menerima tugas pengiriman: Pengirim dan Driver (aplikasi mobile). */
export const DRIVER_ROLE_CODES: AssignableRole[] = ['DELIVERY_DRIVER', 'FLEET_DRIVER']
export const MECHANIC_ROLE_CODES: AssignableRole[] = ['MECHANIC']

export function useUsersByRole(roleCodes: AssignableRole | AssignableRole[]) {
    const codes = Array.isArray(roleCodes) ? roleCodes : [roleCodes]
    return useQuery({
        queryKey: ['users-by-role', ...codes],
        queryFn: async () => {
            const supabase = createClient()
            const { data, error } = await supabase
                .from('user_roles')
                .select('user_id, roles!inner(role_code), user_profiles:user_id(id, full_name, is_active)')
                .in('roles.role_code', codes)
            if (error) throw error
            const seen = new Set<string>()
            return (data || [])
                .map((r: any) => (Array.isArray(r.user_profiles) ? r.user_profiles[0] : r.user_profiles))
                .filter((u: any) => u && u.is_active !== false && !seen.has(u.id) && seen.add(u.id))
                .map((u: any) => ({ id: u.id as string, full_name: u.full_name as string }))
        },
    })
}

/* ------------------------------------------------------------------ */
/* Konfirmasi DO -> membuat tugas pengirim                              */
/* ------------------------------------------------------------------ */
export function useConfirmDeliveryNote() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (input: { deliveryNoteId: string; driverId: string; mechanicId?: string | null
            method?: DeliveryMethod; courierName?: string; trackingNumber?: string; needsInstallation?: boolean }) => {
            const supabase = createClient()
            const { data, error } = await supabase.rpc('confirm_delivery_note', {
                p_delivery_note_id: input.deliveryNoteId,
                p_driver_user_id: input.driverId,
                p_mechanic_user_id: input.mechanicId || null,
                p_method: input.method ?? 'INTERNAL',
                p_courier_name: input.courierName || null,
                p_tracking_number: input.trackingNumber || null,
                p_needs_installation: input.needsInstallation ?? true,
            })
            if (error) throw error
            return data as string
        },
        onSuccess: () => {
            ;['delivery-notes', 'delivery-note', 'sales-orders', 'sales-order', 'delivery-tasks', 'inventory-stock', 'inventory-transactions']
                .forEach(k => qc.invalidateQueries({ queryKey: [k] }))
            toast.success('DO dikonfirmasi.')
        },
        onError: (e) => toast.error(friendlyError(e, 'Gagal mengonfirmasi DO')),
    })
}

/* ------------------------------------------------------------------ */
/* Tugas                                                                */
/* ------------------------------------------------------------------ */
const TASK_SELECT = `
    id, delivery_note_id, task_type, assignee_id, status, condition_notes, received_by, posted_at, created_at,
    assignee:assignee_id ( full_name ),
    delivery_notes (
        id, delivery_note_number, status, delivery_address, notes, sales_order_id,
        customers ( name, phone, address ),
        sales_orders ( order_number, delivery_address ),
        delivery_note_items ( id, quantity_delivered, products ( name, sku, item_type ) )
    )
`

/**
 * Tugas dibuat oleh orang kantor (konfirmasi DO / posting POD), bukan oleh pemegang ponsel.
 * Default global (data dianggap segar 5 menit, tanpa refetch saat fokus) membuat tugas baru tidak
 * muncul di aplikasi mobile. Daftar tugas karena itu selalu diambil ulang saat dibuka, saat aplikasi
 * kembali difokuskan, dan berkala.
 */
const FRESH_TASKS = {
    staleTime: 0,
    refetchOnMount: 'always' as const,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: 30_000,
}

export function useDeliveryTasks(type: TaskType, scope: 'mine' | 'all') {
    return useQuery({
        queryKey: ['delivery-tasks', type, scope],
        ...FRESH_TASKS,
        queryFn: async () => {
            const supabase = createClient()
            let q = supabase.from('delivery_tasks').select(TASK_SELECT).eq('task_type', type)
                .order('created_at', { ascending: false })
            if (scope === 'mine') {
                const { data: { user } } = await supabase.auth.getUser()
                if (!user) return []
                q = q.eq('assignee_id', user.id)
            }
            const { data, error } = await q
            if (error) throw error
            return (data || []) as unknown as DeliveryTask[]
        },
    })
}

/** Jumlah tugas "menunggu" milik pengguna login, per jenis tugas (untuk beranda mobile). */
export function useMyPendingTaskCounts(enabled: { delivery: boolean; installation: boolean }) {
    return useQuery({
        queryKey: ['delivery-tasks', 'my-pending-counts', enabled.delivery, enabled.installation],
        ...FRESH_TASKS,
        enabled: enabled.delivery || enabled.installation,
        queryFn: async () => {
            const supabase = createClient()
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) return { DELIVERY: 0, INSTALLATION: 0 }
            const { data, error } = await supabase.from('delivery_tasks')
                .select('task_type')
                .eq('assignee_id', user.id).eq('status', 'pending')
            if (error) throw error
            const counts = { DELIVERY: 0, INSTALLATION: 0 }
            for (const t of data || []) counts[(t as { task_type: TaskType }).task_type]++
            return counts
        },
    })
}

export function useDeliveryTask(id: string) {
    return useQuery({
        queryKey: ['delivery-tasks', 'detail', id],
        enabled: !!id,
        staleTime: 0,
        refetchOnMount: 'always',
        queryFn: async () => {
            const supabase = createClient()
            const { data, error } = await supabase.from('delivery_tasks').select(TASK_SELECT).eq('id', id).single()
            if (error) throw error
            return data as unknown as DeliveryTask
        },
    })
}

export function useTaskPhotos(taskId: string) {
    return useQuery({
        queryKey: ['delivery-task-photos', taskId],
        enabled: !!taskId,
        queryFn: async () => {
            const supabase = createClient()
            const { data, error } = await supabase
                .from('delivery_task_photos').select('id, task_id, storage_path, created_at')
                .eq('task_id', taskId).order('created_at')
            if (error) throw error
            const photos = (data || []) as TaskPhoto[]
            const isCloud = (p: TaskPhoto) => p.storage_path.includes('/cld:')
            const old = photos.filter(p => !isCloud(p)).map(p => p.storage_path)
            const signed = old.length ? (await supabase.storage.from(PROOF_BUCKET).createSignedUrls(old, 3600)).data : null
            return photos.map(p => ({
                ...p, url: isCloud(p) ? `/api/proof-photos?id=${p.id}` : signed?.find(x => x.path === p.storage_path)?.signedUrl,
            }))
        },
    })
}

/** Kecilkan foto (maks 1600px, JPEG) agar unggahan cepat dan di bawah batas 5 MB. */
async function compressImage(file: File): Promise<Blob> {
    if (!file.type.startsWith('image/')) throw new Error('Berkas harus berupa gambar (JPG/PNG/WebP)')
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob: Blob | null = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.82))
    if (!blob) throw new Error('Gagal memproses foto')
    return blob
}

async function checkResponse(res: Response) {
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `Gagal (${res.status})`)
}

export function useUploadTaskPhoto(taskId: string) {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (file: File) => {
            const supabase = createClient()
            const { count } = await supabase.from('delivery_task_photos')
                .select('id', { count: 'exact', head: true }).eq('task_id', taskId)
            if ((count ?? 0) >= MAX_PROOF_PHOTOS) throw new Error(`Maksimal ${MAX_PROOF_PHOTOS} foto`)

            const form = new FormData()
            form.set('taskId', taskId)
            form.set('file', await compressImage(file), 'foto.jpg')
            await checkResponse(await fetch('/api/proof-photos', { method: 'POST', body: form }))
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['delivery-task-photos', taskId] }),
        onError: (e) => toast.error(friendlyError(e, 'Gagal mengunggah foto')),
    })
}

export function useRemoveTaskPhoto(taskId: string) {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (photo: TaskPhoto) => {
            if (photo.storage_path.includes('/cld:')) {
                return checkResponse(await fetch(`/api/proof-photos?id=${photo.id}`, { method: 'DELETE' }))
            }
            const supabase = createClient()
            const { error } = await supabase.rpc('remove_task_photo', { p_photo_id: photo.id })
            if (error) throw error
            await supabase.storage.from(PROOF_BUCKET).remove([photo.storage_path])
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['delivery-task-photos', taskId] }),
        onError: (e) => toast.error(friendlyError(e, 'Gagal menghapus foto')),
    })
}

export function usePostDeliveryProof() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (i: { taskId: string; condition: string; receivedBy: string }) => {
            const { error } = await createClient().rpc('post_delivery_proof', {
                p_task_id: i.taskId, p_condition: i.condition, p_received_by: i.receivedBy,
            })
            if (error) throw error
        },
        onSuccess: () => {
            ;['delivery-tasks', 'delivery-notes', 'delivery-note', 'sales-orders', 'sales-order']
                .forEach(k => qc.invalidateQueries({ queryKey: [k] }))
            toast.success('POD diposting. Tugas instalasi diteruskan ke mekanik.')
        },
        onError: (e) => toast.error(friendlyError(e, 'Gagal memposting POD')),
    })
}

export function usePostInstallation() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (i: { taskId: string; result: string }) => {
            const { error } = await createClient().rpc('post_installation_result', {
                p_task_id: i.taskId, p_result: i.result,
            })
            if (error) throw error
        },
        onSuccess: () => {
            ;['delivery-tasks', 'delivery-notes', 'delivery-note', 'sales-orders', 'sales-order', 'invoiceable-deliveries']
                .forEach(k => qc.invalidateQueries({ queryKey: [k] }))
            toast.success('Hasil pengerjaan diposting. Transaksi selesai dan faktur dapat diterbitkan.')
        },
        onError: (e) => toast.error(friendlyError(e, 'Gagal memposting hasil pengerjaan')),
    })
}

/* ------------------------------------------------------------------ */
/* DO siap difakturkan                                                  */
/* ------------------------------------------------------------------ */
export type InvoiceableDelivery = {
    delivery_note_id: string
    delivery_note_number: string
    sales_order_id: string
    order_number: string
    customer_id: string
    customer_name: string | null
    delivery_date: string | null
}

export function useInvoiceableDeliveries() {
    return useQuery({
        queryKey: ['invoiceable-deliveries'],
        queryFn: async () => {
            const { data, error } = await createClient().from('v_invoiceable_deliveries').select('*')
                .order('delivery_date', { ascending: false })
            if (error) throw error
            return (data || []) as InvoiceableDelivery[]
        },
    })
}

/** Barang dari DO beserta harga dari pesanan, untuk membentuk faktur. */
export function useDeliveryInvoiceLines(deliveryNoteId: string) {
    return useQuery({
        queryKey: ['delivery-invoice-lines', deliveryNoteId],
        enabled: !!deliveryNoteId,
        queryFn: async () => {
            const supabase = createClient()
            const { data: dn, error } = await supabase.from('delivery_notes').select(`
                id, sales_order_id, customer_id,
                sales_orders ( shipping_charges, warehouse_id, location_id ),
                delivery_note_items (
                    quantity_delivered, sales_order_item_id, product_id,
                    products ( name, sku, units_of_measure ( code ) ),
                    sales_order_items ( unit_price, discount_percentage )
                )`).eq('id', deliveryNoteId).single()
            if (error) throw error
            return dn as any
        },
    })
}

/** Tugas (POD & instalasi) milik satu DO, untuk panel progres di detail DO. */
export function useDeliveryNoteTasks(deliveryNoteId: string) {
    return useQuery({
        queryKey: ['delivery-tasks', 'by-note', deliveryNoteId],
        enabled: !!deliveryNoteId,
        queryFn: async () => {
            const { data, error } = await createClient().from('delivery_tasks')
                .select('id, task_type, status, posted_at, condition_notes, received_by, is_manual, performed_at, performed_by_name, assignee:assignee_id ( full_name )')
                .eq('delivery_note_id', deliveryNoteId)
            if (error) throw error
            return (data || []) as unknown as {
                id: string; task_type: TaskType; status: string; posted_at: string | null
                condition_notes: string | null; received_by: string | null; assignee: { full_name: string } | null
                is_manual: boolean; performed_at: string | null; performed_by_name: string | null
            }[]
        },
    })
}

/* ------------------------------------------------------------------ */
/* Pembatalan DO & penggantian petugas                                  */
/* ------------------------------------------------------------------ */
export function useCancelDeliveryNote() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (i: { deliveryNoteId: string; reason: string }) => {
            const { error } = await createClient().rpc('cancel_delivery_note', {
                p_delivery_note_id: i.deliveryNoteId, p_reason: i.reason,
            })
            if (error) throw error
        },
        onSuccess: () => {
            ;['delivery-notes', 'delivery-note', 'sales-orders', 'sales-order', 'delivery-tasks', 'inventory-stock', 'inventory-transactions', 'sales-pipeline']
                .forEach(k => qc.invalidateQueries({ queryKey: [k] }))
            toast.success('DO dibatalkan. Stok dikembalikan dan tugas dibatalkan.')
        },
        onError: (e) => toast.error(friendlyError(e, 'Gagal membatalkan DO')),
    })
}

export function useReassignTask() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (i: { taskId: string; assigneeId: string }) => {
            const { error } = await createClient().rpc('reassign_delivery_task', {
                p_task_id: i.taskId, p_new_assignee: i.assigneeId,
            })
            if (error) throw error
        },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['delivery-tasks'] })
            toast.success('Petugas diganti')
        },
        onError: (e) => toast.error(friendlyError(e, 'Gagal mengganti petugas')),
    })
}

export function useSetDeliveryMechanic() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (i: { deliveryNoteId: string; mechanicId: string }) => {
            const { error } = await createClient().rpc('set_delivery_mechanic', {
                p_delivery_note_id: i.deliveryNoteId, p_mechanic: i.mechanicId,
            })
            if (error) throw error
        },
        onSuccess: () => {
            ;['delivery-tasks', 'delivery-note'].forEach(k => qc.invalidateQueries({ queryKey: [k] }))
            toast.success('Mekanik diganti')
        },
        onError: (e) => toast.error(friendlyError(e, 'Gagal mengganti mekanik')),
    })
}

/** Admin mengisi bukti kirim / hasil instalasi tanpa aplikasi mobile. */
export function usePostTaskManual() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (i: { taskId: string; date: string; notes: string; person: string; courierName?: string; trackingNumber?: string }) => {
            const { error } = await createClient().rpc('post_task_manual', {
                p_task_id: i.taskId, p_date: i.date, p_notes: i.notes, p_person: i.person,
                p_courier_name: i.courierName || null, p_tracking_number: i.trackingNumber || null,
            })
            if (error) throw error
        },
        onSuccess: () => {
            ;['delivery-tasks', 'delivery-notes', 'delivery-note', 'sales-orders', 'sales-order', 'invoiceable-deliveries', 'sales-pipeline']
                .forEach(k => qc.invalidateQueries({ queryKey: [k] }))
            toast.success('Bukti berhasil disimpan')
        },
        onError: (e) => toast.error(friendlyError(e, 'Gagal menyimpan bukti')),
    })
}
