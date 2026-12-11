'use client'

import { useParams } from 'next/navigation'
import { PermissionGuard } from '@/components/permission-guard'
import { TaskDetail } from '@/components/delivery/task-detail'

export default function Page() {
    const params = useParams<{ id: string }>()
    return (
        <PermissionGuard permission="delivery.tasks.view">
            <TaskDetail type="DELIVERY" taskId={params?.id || ''} backHref="/dashboard/delivery/pod" />
        </PermissionGuard>
    )
}
