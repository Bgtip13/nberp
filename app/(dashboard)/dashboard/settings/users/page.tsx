'use client';

import { AccurateList, StatusText, type AccAction } from '@/components/erp/accurate-list'
import React, { useState, useEffect } from 'react';
import { formatDate } from '@/lib/utils';
import { Users, Plus, Edit, Shield, Clock, MapPin, Mail, Phone, Key, UserPlus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import { useAuth, usePermission } from '@/components/providers/auth-provider';
import { PermissionGuard } from '@/components/permission-guard';
import { emitSoftRefresh } from '@/lib/soft-refresh';
import { UserWithRoles, Role } from '@/lib/types/rbac';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"

import { createUser } from '@/app/actions/users';
import { Label } from '@/components/ui/label';

const supabase = createClient();

export default function UserManagementPage() {
    return (
        <PermissionGuard permission="settings.users.read">
            <UserManagementContent />
        </PermissionGuard>
    )
}

function UserManagementContent() {
    const { user: currentUser, logAction } = useAuth();
    // ... existing ...

    const handleCreateUserSubmit = async (formData: FormData) => {
        try {
            const result = await createUser(null, formData);
            if (result.success) {
                toast.success(result.message);
                setShowCreateDialog(false);
                setSelectedEmployeeId(""); // Reset selection
                setLoading(true);
                // Slight delay to ensure DB propagation
                setTimeout(() => {
                    loadData();
                }, 1000);
                emitSoftRefresh();
            } else {
                toast.error(result.message);
            }
        } catch (error) {
            toast.error('Terjadi kesalahan yang tidak terduga');
        } finally {
            setLoading(false);
        }
    };
    const [users, setUsers] = useState<UserWithRoles[]>([]);
    const [roles, setRoles] = useState<Role[]>([]);
    const [locations, setLocations] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showCreateDialog, setShowCreateDialog] = useState(false);
    const [showRolesDialog, setShowRolesDialog] = useState(false);
    const [showLocationsDialog, setShowLocationsDialog] = useState(false);
    const [selectedUser, setSelectedUser] = useState<UserWithRoles | null>(null);

    const [employees, setEmployees] = useState<any[]>([]);
    const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [usersRes, rolesRes, locationsRes, employeesRes] = await Promise.all([
                supabase.rpc('get_all_users_with_roles'),
                supabase.from('roles').select('*').eq('is_active', true).order('role_name'),
                supabase.from('locations').select('*').order('name'),
                supabase.from('employees').select('id, employee_code, full_name, email')
                    .eq('employment_status', 'ACTIVE')
                    .order('full_name') // Fetch active employees
            ]);

            if (usersRes.data) setUsers(usersRes.data);
            if (rolesRes.data) setRoles(rolesRes.data);
            if (locationsRes.data) setLocations(locationsRes.data);
            if (employeesRes.data) setEmployees(employeesRes.data);
            return usersRes.data as UserWithRoles[];
        } catch (error) {
            console.error('Error loading data:', error);
            toast.error('Gagal memuat data');
            return [];
        } finally {
            setLoading(false);
        }
    };

    const handleEmployeeSelect = (empId: string) => {
        setSelectedEmployeeId(empId);
        const emp = employees.find(e => e.id === empId);
        if (emp) {
            // Auto-fill hidden inputs logic handled by keeping values in form hidden fields
        }
    }

    const handleToggleStatus = async (userId: string, currentStatus: boolean) => {
        try {
            const { error } = await supabase.rpc('update_user_status', {
                p_user_id: userId,
                p_is_active: !currentStatus,
                p_updated_by: currentUser?.id
            });

            if (error) throw error;

            toast.success(`Pengguna berhasil ${!currentStatus ? 'diaktifkan' : 'dinonaktifkan'}`);
            await loadData();
            emitSoftRefresh();
            await logAction(
                !currentStatus ? 'activate_user' : 'deactivate_user',
                'settings',
                'users',
                userId
            );
        } catch (error) {
            console.error('Error updating user status:', error);
            toast.error('Gagal memperbarui status pengguna');
        }
    };

    const { hasPermission: canCreate } = usePermission('settings.users.create');
    const { hasPermission: canManageRoles } = usePermission('settings.roles.manage');
    const { hasPermission: canUpdate } = usePermission('settings.users.update');
    const rows = users.map(u => ({ ...u, id: u.user_id }));
    type Row = (typeof rows)[number];

    return (
        <>
            <AccurateList<Row>
                title="Manajemen Pengguna"
                rows={rows}
                loading={loading}
                onNew={canCreate ? () => setShowCreateDialog(true) : undefined}
                newLabel="Tambah pengguna"
                onRefresh={async () => { await loadData() }}
                exportName="Pengguna"
                emptyText="Pengguna tidak ditemukan."
                search={u => `${u.full_name || ''} ${u.email || ''} ${u.employee_code || ''} ${(u.roles || []).map(r => r.role_name).join(' ')}`}
                defaultSort={{ key: 'name', order: 'asc' }}
                filters={[
                    {
                        key: 'status', label: 'Status',
                        options: [{ value: 'all', label: 'Semua' }, { value: 'active', label: 'Aktif' }, { value: 'inactive', label: 'Nonaktif' }],
                        test: (u, v) => (v === 'active' ? !!u.is_active : !u.is_active),
                    },
                ]}
                columns={[
                    { key: 'name', label: 'Pengguna', render: u => (<div className="flex flex-col"><span>{u.full_name}</span><span className="text-xs text-slate-500">{u.email}</span></div>), sort: u => (u.full_name || '').toLowerCase(), csv: u => `${u.full_name} <${u.email}>` },
                    { key: 'code', label: 'Kode Karyawan', width: 'w-40', optional: true, render: u => u.employee_code || '-', sort: u => u.employee_code || '' },
                    { key: 'roles', label: 'Peran', width: 'w-64', render: u => ((u.roles && u.roles.length) ? u.roles.map(r => r.role_name).join(', ') : <span className="text-slate-400">Tidak ada</span>), sort: u => (u.roles || []).map(r => r.role_name).join(', '), csv: u => (u.roles || []).map(r => r.role_name).join(', ') },
                    { key: 'status', label: 'Status', width: 'w-32', render: u => <StatusText tone={u.is_active ? 'good' : 'bad'}>{u.is_active ? 'Aktif' : 'Nonaktif'}</StatusText>, sort: u => (u.is_active ? 1 : 0), csv: u => (u.is_active ? 'Aktif' : 'Nonaktif') },
                    { key: 'last_login', label: 'Login Terakhir', width: 'w-44', optional: true, render: u => (u.last_login ? formatDate(u.last_login) : <span className="text-slate-400">Belum pernah</span>), sort: u => (u.last_login ? new Date(u.last_login).getTime() : 0), csv: u => (u.last_login ? formatDate(u.last_login) : '') },
                ]}
                rowActions={u => {
                    const items: AccAction[] = [];
                    if (canManageRoles) items.push({ label: 'Atur peran', icon: <Shield className="h-4 w-4" />, onClick: () => { setSelectedUser(u); setShowRolesDialog(true); } });
                    if (canUpdate) items.push({ label: u.is_active ? 'Nonaktifkan' : 'Aktifkan', icon: <Key className="h-4 w-4" />, danger: u.is_active, onClick: () => handleToggleStatus(u.user_id, u.is_active) });
                    return items;
                }}
            />

            {/* Create User Dialog */}
            <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Tambah Pengguna Baru</DialogTitle>
                        <DialogDescription>Buat akun pengguna baru dengan akses ke sistem.</DialogDescription>
                    </DialogHeader>
                    <form action={async (formData) => {
                        setLoading(true);
                        // Import dynamically to avoid client constraints if needed, but standard import is fine usually.
                        // We will add the import at the top.
                        // Assuming handleCreateUser wrapper or direct action usage.
                        // Let's use a wrapper function for cleaner async handling here.
                        handleCreateUserSubmit(formData);
                    }}>
                        <div className="grid gap-4 py-4">
                            <div className="grid gap-2">
                                <Label>Karyawan</Label>
                                <Select value={selectedEmployeeId} onValueChange={handleEmployeeSelect} required>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih karyawan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {employees.map((emp) => (
                                            <SelectItem key={emp.id} value={emp.id}>
                                                {emp.full_name} ({emp.employee_code})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {employees.length === 0 && (
                                    <p className="text-xs text-muted-foreground text-amber-600">
                                        Tidak ada karyawan aktif. Tambahkan karyawan di modul SDM terlebih dahulu.
                                    </p>
                                )}
                            </div>

                            {selectedEmployeeId && (() => {
                                const emp = employees.find(e => e.id === selectedEmployeeId);
                                if (!emp) return null;
                                return (
                                    <>
                                        <input type="hidden" name="fullName" value={emp.full_name} />
                                        <input type="hidden" name="employeeCode" value={emp.employee_code} />
                                        <div className="grid gap-2">
                                            <Label htmlFor="email">Email</Label>
                                            <Input
                                                id="email"
                                                name="email"
                                                type="email"
                                                defaultValue={emp.email || ''}
                                                required
                                                placeholder="john@example.com"
                                            />
                                            <p className="text-[10px] text-muted-foreground">
                                                Terisi otomatis dari data SDM. Dapat diubah bila perlu.
                                            </p>
                                        </div>
                                    </>
                                )
                            })()}

                            <div className="grid gap-2">
                                <Label htmlFor="password">Kata Sandi</Label>
                                <Input id="password" name="password" type="password" required />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="roleId">Peran Awal</Label>
                                <select
                                    id="roleId"
                                    name="roleId"
                                    className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <option value="">Pilih peran...</option>
                                    {roles.map(r => (
                                        <option key={r.id} value={r.id}>{r.role_name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setShowCreateDialog(false)}>Batal</Button>
                            <Button type="submit">Buat Pengguna</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Manage Roles Dialog */}
            <Dialog open={showRolesDialog} onOpenChange={setShowRolesDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Atur Peran: {selectedUser?.full_name}</DialogTitle>
                        <DialogDescription>Tetapkan atau cabut peran untuk pengguna ini.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="grid grid-cols-1 gap-2 border rounded-md p-4 max-h-[300px] overflow-y-auto">
                            {roles.map((role) => {
                                const isAssigned = selectedUser?.roles?.some(r => r.role_id === role.id);
                                return (
                                    <div key={role.id} className="flex items-center justify-between p-2 hover:bg-muted rounded-md transition-colors">
                                        <div>
                                            <div className="text-sm font-medium">{role.role_name}</div>
                                            <div className="text-xs text-muted-foreground">{role.description}</div>
                                        </div>
                                        <Button
                                            variant={isAssigned ? "destructive" : "default"}
                                            size="sm"
                                            onClick={async () => {
                                                if (isAssigned) {
                                                    await supabase.rpc('remove_role_from_user', {
                                                        p_user_id: selectedUser?.user_id,
                                                        p_role_id: role.id,
                                                        p_removed_by: currentUser?.id
                                                    });
                                                } else {
                                                    await supabase.rpc('assign_role_to_user', {
                                                        p_user_id: selectedUser?.user_id,
                                                        p_role_id: role.id,
                                                        p_assigned_by: currentUser?.id
                                                    });
                                                }
                                                const updatedUsers = await loadData();
                                                const updatedUser = updatedUsers.find(u => u.user_id === selectedUser?.user_id);
                                                if (updatedUser) setSelectedUser(updatedUser);
                                                emitSoftRefresh();
                                            }}
                                        >
                                            {isAssigned ? "Cabut" : "Tetapkan"}
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    )
}
