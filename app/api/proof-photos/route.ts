import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { deletePhoto, downloadPhoto, uploadPhoto } from '@/lib/server/cloudinary'

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

async function session() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    return user ? supabase : null
}

/** storage_path foto Cloudinary: "<taskId>/cld:<publicId>" */
async function findPhoto(supabase: NonNullable<Awaited<ReturnType<typeof session>>>, req: Request) {
    const id = new URL(req.url).searchParams.get('id') ?? ''
    const { data } = await supabase.from('delivery_task_photos').select('storage_path').eq('id', id).maybeSingle()
    return { id, fileId: data?.storage_path.split('/cld:')[1] as string | undefined }
}

export async function POST(req: Request) {
    const supabase = await session()
    if (!supabase) return fail('Silakan login', 401)
    const form = await req.formData()
    const taskId = String(form.get('taskId') ?? '')
    const file = form.get('file')
    if (!/^[0-9a-f-]{36}$/i.test(taskId) || !(file instanceof Blob)) return fail('Data foto tidak lengkap')
    if (file.type !== 'image/jpeg' || file.size > 4_000_000) return fail('Foto harus JPEG, maksimal 4 MB')
    try {
        const fileId = await uploadPhoto(file)
        // add_task_photo memeriksa hak akses, status tugas, dan batas 3 foto
        const { error } = await supabase.rpc('add_task_photo', { p_task_id: taskId, p_storage_path: `${taskId}/cld:${fileId}` })
        if (error) {
            await deletePhoto(fileId).catch(console.error)
            return fail(error.message, 403)
        }
        return NextResponse.json({ ok: true })
    } catch (e) {
        console.error(e)
        return fail((e as Error).message, 502)
    }
}

export async function GET(req: Request) {
    const supabase = await session()
    if (!supabase) return fail('Silakan login', 401)
    const { fileId } = await findPhoto(supabase, req)
    if (!fileId) return fail('Foto tidak ditemukan', 404)
    try {
        const res = await downloadPhoto(fileId)
        return new Response(res.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } })
    } catch (e) {
        console.error(e)
        return fail((e as Error).message, 502)
    }
}

export async function DELETE(req: Request) {
    const supabase = await session()
    if (!supabase) return fail('Silakan login', 401)
    const { id, fileId } = await findPhoto(supabase, req)
    if (!fileId) return fail('Foto tidak ditemukan', 404)
    const { error } = await supabase.rpc('remove_task_photo', { p_photo_id: id })
    if (error) return fail(error.message, 403)
    await deletePhoto(fileId).catch(console.error)
    return NextResponse.json({ ok: true })
}
