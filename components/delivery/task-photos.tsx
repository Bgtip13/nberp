'use client'

import { useRef } from 'react'
import { Camera, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
    MAX_PROOF_PHOTOS, useRemoveTaskPhoto, useTaskPhotos, useUploadTaskPhoto,
} from '@/lib/queries/sales-workflow'

/**
 * Unggah bukti foto (maks 3). Di ponsel membuka kamera belakang langsung.
 * `readOnly` dipakai untuk menampilkan bukti yang sudah diposting.
 */
export function TaskPhotos({ taskId, readOnly = false, optional = false }: { taskId: string; readOnly?: boolean; optional?: boolean }) {
    const { data: photos = [], isLoading } = useTaskPhotos(taskId)
    const upload = useUploadTaskPhoto(taskId)
    const remove = useRemoveTaskPhoto(taskId)
    const input = useRef<HTMLInputElement>(null)
    const full = photos.length >= MAX_PROOF_PHOTOS

    const onPick = async (files: FileList | null) => {
        if (!files) return
        const room = MAX_PROOF_PHOTOS - photos.length
        for (const f of Array.from(files).slice(0, room)) {
            try { await upload.mutateAsync(f) } catch { break }
        }
        if (input.current) input.current.value = ''
    }

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Foto bukti ({photos.length}/{MAX_PROOF_PHOTOS})</span>
                {!readOnly && (
                    <>
                        <input
                            ref={input} type="file" accept="image/*" capture={optional ? undefined : 'environment'} multiple hidden
                            onChange={e => onPick(e.target.files)}
                        />
                        <Button type="button" size="sm" variant="outline" disabled={full || upload.isPending}
                            onClick={() => input.current?.click()}>
                            {upload.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
                            {full ? 'Batas 3 foto tercapai' : 'Ambil / Pilih Foto'}
                        </Button>
                    </>
                )}
            </div>
            <div className="grid grid-cols-3 gap-2">
                {isLoading && <div className="col-span-3 py-6 text-center text-xs text-muted-foreground">Memuat foto...</div>}
                {photos.map(p => (
                    <div key={p.id} className="group relative aspect-square overflow-hidden rounded-md border bg-slate-100">
                        {p.url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.url} alt="Bukti" className="h-full w-full object-cover" />
                        ) : <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Tidak tersedia</div>}
                        {!readOnly && (
                            <button type="button" aria-label="Hapus foto" disabled={remove.isPending}
                                onClick={() => remove.mutate(p)}
                                className="absolute right-1 top-1 rounded bg-white/90 p-1 text-red-600 shadow hover:bg-white">
                                <Trash2 className="h-4 w-4" />
                            </button>
                        )}
                    </div>
                ))}
                {!isLoading && photos.length === 0 && (
                    <div className="col-span-3 flex flex-col items-center gap-1 rounded-md border border-dashed py-6 text-xs text-muted-foreground">
                        <ImagePlus className="h-6 w-6" /> {readOnly ? 'Tidak ada foto.' : optional ? 'Belum ada foto (opsional).' : 'Belum ada foto. Minimal 1 foto wajib diunggah.'}
                    </div>
                )}
            </div>
        </div>
    )
}
