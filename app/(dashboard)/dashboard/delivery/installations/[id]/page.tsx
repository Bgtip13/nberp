'use client'

import { AccDocFrame } from '@/components/erp/accurate-ui'
import { useParams } from 'next/navigation'
import { PermissionGuard } from '@/components/permission-guard'
import { TaskDetail } from '@/components/delivery/task-detail'

export default function Page() {
    const params = useParams<{ id: string }>()
    return (
        <AccDocFrame listHref="/dashboard/delivery/installations" title="Rincian">
        <PermissionGuard permission="delivery.installations.view">
            <TaskDetail type="INSTALLATION" taskId={params?.id || ''} backHref="/dashboard/delivery/installations" />
        </PermissionGuard>
        </AccDocFrame>
    )
}
