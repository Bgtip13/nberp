'use client'

import { AccDocFrame } from '@/components/erp/accurate-ui'
import { useParams } from 'next/navigation'
import { PermissionGuard } from '@/components/permission-guard'
import { TaskDetail } from '@/components/delivery/task-detail'

export default function Page() {
    const params = useParams<{ id: string }>()
    return (
        <AccDocFrame listHref="/dashboard/delivery/pod" title="Rincian">
        <PermissionGuard permission="delivery.tasks.view">
            <TaskDetail type="DELIVERY" taskId={params?.id || ''} backHref="/dashboard/delivery/pod" />
        </PermissionGuard>
        </AccDocFrame>
    )
}
