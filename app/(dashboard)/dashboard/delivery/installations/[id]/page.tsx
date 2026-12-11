'use client'

import { useParams } from 'next/navigation'
import { PermissionGuard } from '@/components/permission-guard'
import { TaskDetail } from '@/components/delivery/task-detail'

export default function Page() {
    const params = useParams<{ id: string }>()
    return (
        <PermissionGuard permission="delivery.installations.view">
            <TaskDetail type="INSTALLATION" taskId={params?.id || ''} backHref="/dashboard/delivery/installations" />
        </PermissionGuard>
    )
}
