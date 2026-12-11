'use client'

import { useParams } from 'next/navigation'
import { TaskDetail } from '@/components/delivery/task-detail'
import { useDeliveryTask } from '@/lib/queries/sales-workflow'

/** Jenis tugas (POD / instalasi) dibaca dari tugasnya sendiri, sehingga satu rute melayani keduanya. */
export default function MobileTaskDetailPage() {
    const params = useParams<{ id: string }>()
    const id = params?.id || ''
    const { data: task, isLoading, error } = useDeliveryTask(id)

    if (isLoading) return <div className="p-8 text-center text-sm text-muted-foreground">Memuat tugas...</div>
    if (error || !task) {
        return <div className="p-8 text-center text-sm text-red-600">Tugas tidak ditemukan atau Anda tidak berhak melihatnya.</div>
    }

    return (
        <div className="p-4">
            <TaskDetail type={task.task_type} taskId={id} backHref="/mobile/tasks" />
        </div>
    )
}
