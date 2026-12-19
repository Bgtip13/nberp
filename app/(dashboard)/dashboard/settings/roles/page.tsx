'use client';

import { permissionDescription, permissionGroupTitle, permissionTitle } from '@/lib/permission-labels'
import { AccListFrame } from '@/components/erp/accurate-list'
import React, { useState, useEffect } from 'react';
import { Shield, Plus, Save, Trash2, Check, ChevronRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { PermissionGuard } from '@/components/permission-guard';
import { Role, PermissionCheck, PERMISSION_GROUPS, buildPermissionCode } from '@/lib/types/rbac';
import { emitSoftRefresh } from '@/lib/soft-refresh';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';

const supabase = createClient();

export default function RoleManagementPage() {
    return (
        <PermissionGuard permission="settings.roles.manage">
            <RoleManagementContent />
        </PermissionGuard>
    )
}

function RoleManagementContent() {
    const { user: currentUser, logAction, isAdmin } = useAuth();
    const [roles, setRoles] = useState<Role[]>([]);
    const [permissions, setPermissions] = useState<PermissionCheck[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedRole, setSelectedRole] = useState<Role | null>(null);
    const [rolePermissions, setRolePermissions] = useState<string[]>([]);
    const [showCreateDialog, setShowCreateDialog] = useState(false);
    const [newRole, setNewRole] = useState({ role_name: '', role_code: '', description: '' });
    const [syncingPermissions, setSyncingPermissions] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [rolesRes, permissionsRes] = await Promise.all([
                supabase.from('roles').select('*').order('role_name'),
                supabase.from('permissions').select('*').order('module, resource, action')
            ]);

            if (rolesRes.data) setRoles(rolesRes.data);
            if (permissionsRes.data) setPermissions(permissionsRes.data);

            if (rolesRes.data && rolesRes.data.length > 0 && !selectedRole) {
                handleSelectRole(rolesRes.data[0]);
            }
        } catch (error) {
            console.error('Error loading data:', error);
            toast.error('Gagal memuat data');
        } finally {
            setLoading(false);
        }
    };

    const handleSelectRole = async (role: Role) => {
        setLoading(true);
        setSelectedRole(role);
        try {
            // Fetch permissions directly from the join table since the RPC might be missing
            const { data, error } = await supabase
                .from('role_permissions')
                .select('permission_id')
                .eq('role_id', role.id);

            if (error) throw error;

            if (data) {
                setRolePermissions(data.map((rp: any) => rp.permission_id));
            } else {
                setRolePermissions([]);
            }
        } catch (error) {
            console.error('Error loading role permissions:', error);
            toast.error('Gagal memuat izin akses');
        } finally {
            setLoading(false);
        }
    };

    const handleCreateRole = async () => {
        try {
            const { data, error } = await supabase.from('roles').insert([
                { ...newRole, is_system_role: false, is_active: true }
            ]).select().single();

            if (error) throw error;

            toast.success('Peran berhasil dibuat');
            setShowCreateDialog(false);
            setNewRole({ role_name: '', role_code: '', description: '' });

            // Manually update local state to ensure immediate visibility
            if (data) {
                setRoles(prev => [...prev, data].sort((a, b) => a.role_name.localeCompare(b.role_name)));
                handleSelectRole(data);
            }

            // Background refresh to be safe
            loadData();
            emitSoftRefresh();
        } catch (error: any) {
            toast.error(error.message);
        }
    };

    const handleSavePermissions = async () => {
        if (!selectedRole) return;

        try {
            const { error } = await supabase.rpc('assign_permissions_to_role', {
                p_role_id: selectedRole.id,
                p_permission_ids: rolePermissions,
                p_assigned_by: currentUser?.id
            });

            if (error) throw error;

            toast.success('Izin akses berhasil disimpan');
            await logAction('update_role_permissions', 'settings', 'roles', selectedRole.id);
            emitSoftRefresh();
        } catch (error: any) {
            toast.error(error.message);
        }
    };

    const handleSyncPermissions = async () => {
        setSyncingPermissions(true);
        try {
            const response = await fetch('/api/permissions/sync', { method: 'POST' });
            const result = await response.json();

            if (!response.ok) {
                throw new Error(result?.error || 'Gagal menyinkronkan izin akses');
            }

            toast.success(`Izin akses tersinkron (${result?.inserted || 0} ditambahkan)`);
            await logAction('sync_permissions', 'settings', 'roles');
            await loadData();
        } catch (error: any) {
            toast.error(error.message || 'Gagal menyinkronkan izin akses');
        } finally {
            setSyncingPermissions(false);
        }
    };

    const [permQuery, setPermQuery] = useState('');

    const togglePermission = (id: string) => {
        setRolePermissions(prev =>
            prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
        );
    };

    const groupedPermissions = permissions.reduce((acc: any, p: any) => {
        const key = `${p.module} / ${p.resource}`;
        if (!acc[key]) acc[key] = [];
        acc[key].push(p);
        return acc;
    }, {});

    const setGroupSelected = (ids: string[], selected: boolean) => {
        setRolePermissions(prev => {
            const rest = prev.filter(id => !ids.includes(id));
            return selected ? [...rest, ...ids] : rest;
        });
    };

    const visibleGroups = Object.entries(groupedPermissions)
        .map(([title, perms]: [string, any]) => {
            const q = permQuery.trim().toLowerCase();
            const shown = q
                ? perms.filter((p: any) => `${permissionGroupTitle(p)} ${permissionTitle(p)} ${permissionDescription(p)} ${p.permission_code}`.toLowerCase().includes(q))
                : perms;
            return [title, perms, shown] as [string, any[], any[]];
        })
        .filter(([, , shown]) => shown.length > 0);

    const normalizePermissionCode = (code: string) => code.replace(/:/g, '.');

    const missingPermissionCount = (() => {
        const existing = new Set(permissions.map((p) => normalizePermissionCode(p.permission_code)));
        const desired = PERMISSION_GROUPS.flatMap((group) =>
            group.permissions.flatMap((permission) =>
                permission.actions.map((action) =>
                    normalizePermissionCode(buildPermissionCode(group.module, permission.resource, action.action))
                )
            )
        );
        return desired.filter((code) => !existing.has(code)).length;
    })();

    return (
        <AccListFrame title="Manajemen Peran" toolbarExtra={<><div className="flex items-center gap-2">
                    {isAdmin() && (
                        <Button
                            variant="outline"
                            onClick={handleSyncPermissions}
                            disabled={syncingPermissions || missingPermissionCount === 0}
                        >
                            <Shield className="mr-2 h-4 w-4" />
                            {syncingPermissions ? 'Menyinkronkan...' : missingPermissionCount === 0 ? 'Semua Tersinkron' : 'Sinkronkan Izin'}
                        </Button>
                    )}
                    <PermissionGuard permission="settings.roles.manage">
                        <Button onClick={() => setShowCreateDialog(true)}>
                            <Plus className="mr-2 h-4 w-4" />
                            Peran Baru
                        </Button>
                    </PermissionGuard>
                </div></>}>

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
                {/* Roles Side List */}
                <Card className="flex flex-col overflow-hidden lg:sticky lg:top-0 lg:col-span-4 lg:max-h-[calc(100vh-13rem)]">
                    <CardHeader>
                        <CardTitle className="text-lg">Peran</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1 overflow-y-auto p-0">
                        <div className="divide-y">
                            {roles.map((role) => (
                                <button
                                    key={role.id}
                                    onClick={() => handleSelectRole(role)}
                                    className={`w-full text-left p-4 hover:bg-muted transition-colors flex items-center justify-between ${selectedRole?.id === role.id ? 'bg-muted border-l-4 border-primary' : ''}`}
                                >
                                    <div>
                                        <div className="font-semibold text-sm">{role.role_name}</div>
                                        <div className="text-xs text-muted-foreground">{role.role_code}</div>
                                    </div>
                                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                </button>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                {/* Permissions Grid */}
                <Card className="flex flex-col lg:col-span-8">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-xl">
                                {selectedRole ? `Izin akses untuk ${selectedRole.role_name}` : 'Pilih Peran'}
                            </CardTitle>
                            <CardDescription>
                                {selectedRole?.description || 'Pilih peran di sebelah kiri untuk mengatur izin aksesnya.'}
                            </CardDescription>
                        </div>
                        {selectedRole && (
                            <Button onClick={handleSavePermissions}>
                                <Save className="mr-2 h-4 w-4" />
                                Simpan Perubahan
                            </Button>
                        )}
                    </CardHeader>
                    <CardContent className="pt-0">
                        {loading ? (
                            <div className="flex items-center justify-center py-20">Memuat izin akses...</div>
                        ) : (
                            <div className="space-y-6">
                                <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-3 bg-white px-1 py-2">
                                    <Input
                                        value={permQuery}
                                        onChange={(e) => setPermQuery(e.target.value)}
                                        placeholder="Cari izin akses (mis. faktur, jurnal, hapus)..."
                                        className="max-w-sm"
                                    />
                                    <span className="text-sm text-muted-foreground">
                                        {rolePermissions.length} dari {permissions.length} izin dipilih
                                    </span>
                                </div>
                                {visibleGroups.length === 0 && (
                                    <p className="py-10 text-center text-sm text-muted-foreground">Tidak ada izin yang cocok dengan pencarian.</p>
                                )}
                                {visibleGroups.map(([title, perms, shown]) => {
                                    const ids: string[] = perms.map((p: any) => p.id);
                                    const selectedCount = ids.filter(id => rolePermissions.includes(id)).length;
                                    const allSelected = selectedCount === ids.length;
                                    return (
                                        <div key={title} className="space-y-3">
                                            <div className="flex items-center justify-between border-b pb-1">
                                                <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                                                    {permissionGroupTitle(perms[0])}
                                                    <span className="ml-2 font-normal normal-case tracking-normal">({selectedCount}/{ids.length})</span>
                                                </h3>
                                                <button
                                                    type="button"
                                                    className="text-xs text-sky-700 hover:underline"
                                                    onClick={() => setGroupSelected(ids, !allSelected)}
                                                >
                                                    {allSelected ? 'Kosongkan semua' : 'Pilih semua'}
                                                </button>
                                            </div>
                                            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                                                {shown.map((p: any) => (
                                                    <label key={p.id} className="flex cursor-pointer items-start space-x-3 rounded-md border p-3 transition-colors hover:border-primary">
                                                        <Checkbox
                                                            checked={rolePermissions.includes(p.id)}
                                                            onCheckedChange={() => togglePermission(p.id)}
                                                        />
                                                        <div className="space-y-1 leading-none">
                                                            <div className="text-sm font-medium leading-none">{permissionTitle(p)}</div>
                                                            <p className="text-xs text-muted-foreground">{permissionDescription(p)}</p>
                                                        </div>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Create Role Dialog */}
            <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Buat Peran Baru</DialogTitle>
                        <DialogDescription>Tambahkan peran baru yang dapat ditetapkan ke pengguna.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label htmlFor="name">Nama Peran</Label>
                            <Input
                                id="name"
                                placeholder="mis. Manajer Penjualan"
                                value={newRole.role_name}
                                onChange={(e) => setNewRole({ ...newRole, role_name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="code">Kode Peran (Unik)</Label>
                            <Input
                                id="code"
                                placeholder="mis. SALES_MANAGER"
                                value={newRole.role_code}
                                onChange={(e) => setNewRole({ ...newRole, role_code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="desc">Deskripsi</Label>
                            <Input
                                id="desc"
                                placeholder="Jelaskan singkat fungsi peran ini"
                                value={newRole.description}
                                onChange={(e) => setNewRole({ ...newRole, description: e.target.value })}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Batal</Button>
                        <Button onClick={handleCreateRole}>Buat Peran</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AccListFrame>
    );
}
