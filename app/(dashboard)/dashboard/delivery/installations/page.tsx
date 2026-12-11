'use client'

import { PermissionGuard } from '@/components/permission-guard'
import { TaskList } from '@/components/delivery/task-list'

export default function Page() {
    return (
        <PermissionGuard permission="delivery.installations.view">
            <TaskList type="INSTALLATION" />
        </PermissionGuard>
    )
}
