// Hanya untuk server. Foto diunggah bertipe "authenticated" (privat, URL harus bertanda tangan).
import { createHash } from 'node:crypto'

function config() {
    const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env
    if (!cloud || !key || !secret) throw new Error('Cloudinary belum diatur di server')
    return { cloud, key, secret }
}

async function call(action: 'upload' | 'destroy', publicId: string, file?: Blob) {
    const { cloud, key, secret } = config()
    const params = { public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)), type: 'authenticated' }
    // tanda tangan: parameter urut abjad + API secret
    const toSign = Object.entries(params).map(([k, v]) => `${k}=${v}`).join('&')
    const form = new FormData()
    Object.entries(params).forEach(([k, v]) => form.set(k, v))
    form.set('api_key', key)
    form.set('signature', createHash('sha1').update(toSign + secret).digest('hex'))
    if (file) form.set('file', file, 'foto.jpg')
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/${action}`, { method: 'POST', body: form })
    if (!res.ok) {
        const json = await res.json().catch(() => null)
        throw new Error(`Cloudinary gagal: ${json?.error?.message ?? res.status}`)
    }
}

export async function uploadPhoto(file: Blob): Promise<string> {
    const publicId = `bukti-erp/${crypto.randomUUID()}`
    await call('upload', publicId, file)
    return publicId
}

export const deletePhoto = (publicId: string) => call('destroy', publicId)

export async function downloadPhoto(publicId: string) {
    const { cloud, secret } = config()
    const path = `${publicId}.jpg`
    const sig = createHash('sha1').update(path + secret).digest('base64url').slice(0, 8)
    const res = await fetch(`https://res.cloudinary.com/${cloud}/image/authenticated/s--${sig}--/${path}`, { cache: 'no-store' })
    if (!res.ok) throw new Error(`Foto tidak dapat diambil dari Cloudinary (${res.status})`)
    return res
}
