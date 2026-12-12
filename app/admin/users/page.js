'use client';

import { useEffect, useState } from 'react';
import { Users, UserPlus, KeyRound, ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { FilterBar } from '@/components/shared/FilterBar';
import { Spinner, EmptyState, ErrorState } from '@/components/shared/States';
import { adminApi } from '@/lib/api/client';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { ROLES, ROLE_LABELS } from '@/lib/constants';

const ROLE_OPTIONS = Object.values(ROLES).map((r) => ({ value: r, label: ROLE_LABELS[r] }));

function AddUserModal({ open, onOpenChange, onCreate, busy }) {
  const [form, setForm] = useState({ name: '', email: '', role: ROLES.COLLEGE });

  useEffect(() => {
    if (open) setForm({ name: '', email: '', role: ROLES.COLLEGE });
  }, [open]);

  const submit = (e) => {
    e.preventDefault();
    onCreate(form);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Add user</DialogTitle>
          <DialogDescription>Create an account and assign a role.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="nu-name">Full name</Label>
            <Input id="nu-name" required minLength={3} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nu-email">Email</Label>
            <Input id="nu-email" type="email" required value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nu-role">Role</Label>
            <select
              id="nu-role"
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="min-h-[44px]">Cancel</Button>
            <Button type="submit" disabled={busy} className="min-h-[44px]">{busy ? 'Adding…' : 'Add user'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ChangeRoleModal({ open, onOpenChange, target, onSave, busy }) {
  const [role, setRole] = useState(ROLES.COLLEGE);

  useEffect(() => {
    if (open && target) setRole(target.role);
  }, [open, target]);

  if (!target) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Change role</DialogTitle>
          <DialogDescription>{target.name} currently holds the {ROLE_LABELS[target.role]} role.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="cr-role">New role</Label>
          <select
            id="cr-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="min-h-[44px]">Cancel</Button>
          <Button onClick={() => onSave(role)} disabled={busy} className="min-h-[44px]">{busy ? 'Saving…' : 'Save role'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function UserManagement() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [roleTarget, setRoleTarget] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getUsers(user)
      .then((res) => (res.ok ? setRows(res.data) : setError(res.error)))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = (rows || []).filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (search) {
      const s = search.toLowerCase();
      if (!u.name.toLowerCase().includes(s) && !u.email.toLowerCase().includes(s)) return false;
    }
    return true;
  });

  const createUser = async (payload) => {
    setBusy(true);
    const res = await adminApi.createUser(user, payload);
    setBusy(false);
    if (res.ok) {
      setAddOpen(false);
      toast({ title: 'User added', description: `${payload.name} can sign in with the ${ROLE_LABELS[payload.role]} role.` });
      load();
    } else {
      toast({ title: 'Could not add user', description: res.error, variant: 'destructive' });
    }
  };

  const saveRole = async (role) => {
    if (!roleTarget) return;
    setBusy(true);
    const res = await adminApi.updateUser(user, roleTarget.id, { role });
    setBusy(false);
    if (res.ok) {
      setRoleTarget(null);
      toast({ title: 'Role updated', description: `${res.data.name} is now ${ROLE_LABELS[role]}.` });
      load();
    } else {
      toast({ title: 'Could not update role', description: res.error, variant: 'destructive' });
    }
  };

  const toggleActive = async () => {
    if (!deactivateTarget) return;
    const next = deactivateTarget.status === 'Active' ? 'Inactive' : 'Active';
    setBusy(true);
    const res = await adminApi.updateUser(user, deactivateTarget.id, { status: next });
    setBusy(false);
    if (res.ok) {
      setDeactivateTarget(null);
      toast({ title: next === 'Inactive' ? 'User deactivated' : 'User reactivated', description: res.data.name });
      load();
    } else {
      toast({ title: 'Could not update status', description: res.error, variant: 'destructive' });
    }
  };

  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      <Breadcrumbs />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">User Management</h1>
          <p className="text-sm text-muted-foreground">Accounts, roles and access status.</p>
        </div>
        <Button className="min-h-[44px]" onClick={() => setAddOpen(true)}>
          <UserPlus className="mr-1 h-4 w-4" aria-hidden /> Add user
        </Button>
      </div>

      <FilterBar
        search={search}
        onSearch={setSearch}
        searchLabel="Search name or email…"
        filters={[
          {
            key: 'role',
            label: 'Role',
            value: roleFilter,
            onChange: setRoleFilter,
            options: [{ value: 'all', label: 'All roles' }, ...ROLE_OPTIONS],
          },
        ]}
      />

      {loading ? (
        <div className="flex justify-center py-12"><Spinner className="h-6 w-6" /></div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Users} title="No users match" description="Adjust the search or role filter." />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">User</th>
                  <th className="p-3 font-medium">Role</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Last login</th>
                  <th className="p-3 font-medium sr-only">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.id} className="border-t border-border">
                    <td className="p-3">
                      <p className="font-medium">{u.name}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </td>
                    <td className="p-3"><Badge variant="outline">{ROLE_LABELS[u.role]}</Badge></td>
                    <td className="p-3">
                      <Badge className={u.status === 'Active' ? 'bg-success/15 text-success border-success/40' : 'bg-muted text-muted-foreground border-border'} variant="outline">
                        {u.status}
                      </Badge>
                    </td>
                    <td className="p-3 font-mono text-xs">
                      {u.lastLogin ? new Date(u.lastLogin).toLocaleDateString('en-IN') : 'Never'}
                    </td>
                    <td className="p-3">
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" className="min-h-[40px]" onClick={() => setRoleTarget(u)} aria-label={`Change role for ${u.name}`}>
                          <KeyRound className="mr-1 h-4 w-4" aria-hidden /> Role
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className={`min-h-[40px] ${u.status === 'Active' ? 'text-destructive' : 'text-success'}`}
                          onClick={() => setDeactivateTarget(u)}
                          aria-label={u.status === 'Active' ? `Deactivate ${u.name}` : `Reactivate ${u.name}`}
                        >
                          <ShieldOff className="mr-1 h-4 w-4" aria-hidden />
                          {u.status === 'Active' ? 'Deactivate' : 'Reactivate'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((u) => (
              <div key={u.id} className="rounded-xl border border-border bg-card p-4">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{u.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  <Badge className={u.status === 'Active' ? 'bg-success/15 text-success border-success/40' : 'bg-muted text-muted-foreground border-border'} variant="outline">
                    {u.status}
                  </Badge>
                </div>
                <p className="mb-3 text-xs text-muted-foreground">Role: <span className="font-medium text-foreground">{ROLE_LABELS[u.role]}</span> · Last login: {u.lastLogin ? new Date(u.lastLogin).toLocaleDateString('en-IN') : 'Never'}</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="min-h-[44px] flex-1" onClick={() => setRoleTarget(u)}>
                    <KeyRound className="mr-1 h-4 w-4" aria-hidden /> Change role
                  </Button>
                  <Button
                    variant={u.status === 'Active' ? 'destructive' : 'outline'}
                    size="sm"
                    className="min-h-[44px] flex-1"
                    onClick={() => setDeactivateTarget(u)}
                  >
                    <ShieldOff className="mr-1 h-4 w-4" aria-hidden />
                    {u.status === 'Active' ? 'Deactivate' : 'Reactivate'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <AddUserModal open={addOpen} onOpenChange={setAddOpen} onCreate={createUser} busy={busy} />
      <ChangeRoleModal open={!!roleTarget} onOpenChange={(o) => !o && setRoleTarget(null)} target={roleTarget} onSave={saveRole} busy={busy} />
      <ConfirmDialog
        open={!!deactivateTarget}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
        title={deactivateTarget?.status === 'Active' ? 'Deactivate user?' : 'Reactivate user?'}
        description={
          deactivateTarget?.status === 'Active'
            ? `${deactivateTarget?.name} will lose access until reactivated.`
            : `${deactivateTarget?.name} will regain access.`
        }
        confirmLabel={deactivateTarget?.status === 'Active' ? 'Deactivate' : 'Reactivate'}
        destructive={deactivateTarget?.status === 'Active'}
        busy={busy}
        onConfirm={toggleActive}
      />
    </div>
  );
}
