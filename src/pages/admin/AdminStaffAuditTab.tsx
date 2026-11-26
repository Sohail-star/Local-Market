import React, { useMemo, useState } from 'react';
import {
  History,
  KeyRound,
  Search,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AdminAccountRow,
  AdminAuditLogRow,
  AdminSessionRecord,
  apiCreateOrPromoteAdmin,
  apiGetAdminAccountSessions,
  apiUpdateAdminAccountStatus,
  apiUpdateAdminRole,
} from '../../services/adminControlApi';

interface AdminStaffAuditTabProps {
  mode: 'admins' | 'audit';
  accounts: AdminAccountRow[];
  auditLogs: AdminAuditLogRow[];
  currentAdminId: string;
  isSuperAdmin: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', msg: string) => void;
  onConfirmAction: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => Promise<void>;
  }) => void;
}

const ASSIGNABLE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT'] as const;

export const AdminStaffAuditTab: React.FC<AdminStaffAuditTabProps> = ({
  mode,
  accounts,
  auditLogs,
  currentAdminId,
  isSuperAdmin,
  onRefresh,
  onNotify,
  onConfirmAction,
}) => {
  // Create/promote form
  const [formMode, setFormMode] = useState<'create' | 'promote'>('create');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [roleCode, setRoleCode] = useState<'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR' | 'SUPPORT'>(
    'MODERATOR'
  );
  const [submitting, setSubmitting] = useState(false);

  // Session history modal
  const [sessionModal, setSessionModal] = useState<{
    account: AdminAccountRow;
    sessions: AdminSessionRecord[];
    recentActions: Array<{
      id: string;
      action: string;
      targetType: string;
      targetId: string;
      reason: string | null;
      createdAt: string;
    }>;
  } | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(false);

  // Audit filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditTargetFilter, setAuditTargetFilter] = useState('ALL');
  const [auditRoleFilter, setAuditRoleFilter] = useState('ALL');

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (auditTargetFilter !== 'ALL' && l.targetType !== auditTargetFilter) return false;
      if (auditRoleFilter !== 'ALL' && l.actorRoleCode !== auditRoleFilter) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.targetType.toLowerCase().includes(q) ||
        l.targetId.toLowerCase().includes(q) ||
        (l.reason ?? '').toLowerCase().includes(q) ||
        l.actor.fullName.toLowerCase().includes(q) ||
        l.actor.email.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditTargetFilter, auditRoleFilter]);

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSubmitting(true);
    try {
      const msg = await apiCreateOrPromoteAdmin({
        mode: formMode,
        email: email.trim(),
        roleCode,
        ...(formMode === 'create'
          ? {
              fullName: fullName.trim(),
              password,
              phone: phone.trim() || undefined,
            }
          : {}),
        reason: `${formMode === 'create' ? 'Created' : 'Promoted'} ${roleCode} via Admin Portal`,
      });
      onNotify('success', msg);
      setEmail('');
      setFullName('');
      setPassword('');
      setPhone('');
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save administrator.');
    } finally {
      setSubmitting(false);
    }
  };

  const openSessionHistory = async (account: AdminAccountRow) => {
    setLoadingSessions(true);
    try {
      const data = await apiGetAdminAccountSessions(account.id);
      setSessionModal({ account, ...data });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load session history.');
    } finally {
      setLoadingSessions(false);
    }
  };

  if (mode === 'admins') {
    return (
      <div className="space-y-5">
        {isSuperAdmin && (
          <form
            onSubmit={handleCreateAdmin}
            className="bg-white rounded-xl border border-[#EADBC2] p-5 space-y-4 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#593B2A]" />
                <h3 className="text-sm font-extrabold text-[#382619]">
                  Provision or Assign Platform Administrator
                </h3>
              </div>
              <div className="inline-flex rounded-lg border border-[#EADBC2] bg-[#FFF9ED] p-0.5">
                <button
                  type="button"
                  onClick={() => setFormMode('create')}
                  className={`px-3 py-1 rounded-md font-bold cursor-pointer ${
                    formMode === 'create' ? 'bg-[#593B2A] text-[#F5B82E]' : 'text-[#593B2A]'
                  }`}
                >
                  Create New Admin
                </button>
                <button
                  type="button"
                  onClick={() => setFormMode('promote')}
                  className={`px-3 py-1 rounded-md font-bold cursor-pointer ${
                    formMode === 'promote' ? 'bg-[#593B2A] text-[#F5B82E]' : 'text-[#593B2A]'
                  }`}
                >
                  Assign Existing User
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[#6F5643]">
              Newly created admin accounts are strictly admin-only and do not automatically receive
              buyer, seller, or service provider marketplace capabilities.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Admin Email"
                className="px-3 py-2 rounded-lg border border-[#D8C5A5]"
              />
              <select
                value={roleCode}
                onChange={(e) =>
                  setRoleCode(
                    e.target.value as 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR' | 'SUPPORT'
                  )
                }
                className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white font-bold"
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              {formMode === 'create' && (
                <>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name"
                    className="px-3 py-2 rounded-lg border border-[#D8C5A5]"
                  />
                  <input
                    type="password"
                    required
                    minLength={12}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Strong Password (12+ chars)"
                    className="px-3 py-2 rounded-lg border border-[#D8C5A5]"
                  />
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {formMode === 'create' ? (
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Optional Pakistani Phone (0300-1234567)"
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5] w-full sm:w-72"
                />
              ) : (
                <span className="text-[11px] text-[#6F5643]">
                  Existing user will be granted the selected role (requires SUPER_ADMIN approval).
                </span>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-[#F5B82E] font-extrabold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Saving...' : formMode === 'create' ? 'Create Admin Account' : 'Assign Admin Role'}
              </button>
            </div>
          </form>
        )}

        <div className="bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#593B2A]" />
              <span>Administrators &amp; Staff ({accounts.length})</span>
            </h3>
            <span className="text-[11px] text-[#6F5643]">
              Role changes and account status updates require confirmation and are logged.
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                  <th className="py-2.5 px-4">Administrator</th>
                  <th className="py-2.5 px-3">Assigned Roles</th>
                  <th className="py-2.5 px-3">Last Login</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Governance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E3CC]">
                {accounts.map((acc) => {
                  const isSelf = acc.id === currentAdminId;
                  return (
                    <tr key={acc.id} className="hover:bg-[#FFFDF8]">
                      <td className="py-3 px-4">
                        <p className="font-bold text-[#382619]">
                          {acc.fullName}
                          {isSelf && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#FFF4D6] text-[#593B2A] text-[10px] font-bold">
                              You
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#6F5643]">{acc.email}</p>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1.5">
                          {ASSIGNABLE_ROLES.map((r) => {
                            const hasRole = acc.roles.includes(r);
                            if (!isSuperAdmin && !hasRole) return null;
                            return (
                              <button
                                key={r}
                                type="button"
                                disabled={!isSuperAdmin || (isSelf && r === 'SUPER_ADMIN')}
                                onClick={() =>
                                  onConfirmAction({
                                    title: `${hasRole ? 'Revoke' : 'Assign'} ${r}?`,
                                    message: `${
                                      hasRole ? 'Revoke' : 'Assign'
                                    } the ${r} role for ${acc.fullName} (${acc.email})? This privilege change will be logged in AdminAuditLog.`,
                                    confirmLabel: hasRole ? `Revoke ${r}` : `Assign ${r}`,
                                    destructive: hasRole || r === 'SUPER_ADMIN',
                                    onConfirm: async () => {
                                      const msg = await apiUpdateAdminRole(
                                        acc.id,
                                        r,
                                        hasRole ? 'revoke' : 'assign',
                                        `Super Admin ${hasRole ? 'revoked' : 'assigned'} ${r}`
                                      );
                                      onNotify('success', msg);
                                      await onRefresh();
                                    },
                                  })
                                }
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold border transition-colors ${
                                  hasRole
                                    ? 'bg-[#593B2A] text-[#F5B82E] border-[#593B2A]'
                                    : 'bg-white text-[#8C7055] border-[#EADBC2] hover:bg-[#FFF9ED]'
                                } ${
                                  !isSuperAdmin || (isSelf && r === 'SUPER_ADMIN')
                                    ? 'opacity-70 cursor-default'
                                    : 'cursor-pointer'
                                }`}
                              >
                                {hasRole ? `✓ ${r}` : `+ ${r}`}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#6F5643]">
                        {acc.lastLoginAt
                          ? new Date(acc.lastLoginAt).toLocaleString()
                          : 'Never signed in'}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded border text-[10px] font-extrabold ${
                            acc.accountStatus === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-red-50 text-red-800 border-red-200'
                          }`}
                        >
                          {acc.accountStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openSessionHistory(acc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#EADBC2] hover:bg-[#FFF4D6] text-[#593B2A] font-bold cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Sessions</span>
                          </button>
                          {isSuperAdmin && !isSelf && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextStatus =
                                  acc.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
                                onConfirmAction({
                                  title: `${
                                    nextStatus === 'ACTIVE' ? 'Reactivate' : 'Suspend'
                                  } Admin ${acc.fullName}?`,
                                  message:
                                    nextStatus === 'ACTIVE'
                                      ? `Restore active status for ${acc.fullName}?`
                                      : `Suspend ${acc.fullName}? All active admin sessions for this account will be revoked immediately.`,
                                  confirmLabel:
                                    nextStatus === 'ACTIVE' ? 'Activate Admin' : 'Suspend Admin',
                                  destructive: nextStatus !== 'ACTIVE',
                                  onConfirm: async () => {
                                    const msg = await apiUpdateAdminAccountStatus(
                                      acc.id,
                                      nextStatus,
                                      `Super Admin set staff status to ${nextStatus}`
                                    );
                                    onNotify('success', msg);
                                    await onRefresh();
                                  },
                                });
                              }}
                              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                                acc.accountStatus === 'ACTIVE'
                                  ? 'border border-red-200 text-red-700 hover:bg-red-50'
                                  : 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {acc.accountStatus === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Session & Activity History Modal */}
        {(sessionModal || loadingSessions) && (
          <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#EADBC2] w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold">
                    {loadingSessions
                      ? 'Loading Session History...'
                      : `Login Sessions & Activity — ${sessionModal?.account.fullName}`}
                  </h3>
                  {sessionModal && (
                    <p className="text-[11px] text-[#EADBC2]">{sessionModal.account.email}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSessionModal(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {loadingSessions || !sessionModal ? (
                <div className="p-8 text-center text-xs text-[#6F5643]">Loading...</div>
              ) : (
                <div className="p-5 overflow-y-auto space-y-5 text-xs">
                  <div>
                    <h4 className="font-extrabold text-[#382619] mb-2">
                      Admin Login Sessions ({sessionModal.sessions.length})
                    </h4>
                    {sessionModal.sessions.length === 0 ? (
                      <p className="text-[#6F5643]">No recorded login sessions yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {sessionModal.sessions.map((s) => (
                          <div
                            key={s.id}
                            className="rounded-lg border border-[#EADBC2] p-2.5 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-bold text-[#593B2A]">{s.activeRoleCode}</span>
                              <span className="text-[#6F5643] ml-2 font-mono">
                                IP: {s.ipAddress ?? 'local'}
                              </span>
                              <p className="text-[10px] text-[#8C7055] truncate max-w-md mt-0.5">
                                {s.userAgent ?? 'Unknown client'}
                              </p>
                            </div>
                            <div className="text-right font-mono text-[10px]">
                              <p>Signed in: {new Date(s.createdAt).toLocaleString()}</p>
                              <p className={s.revokedAt ? 'text-red-700' : 'text-emerald-700'}>
                                {s.revokedAt
                                  ? `Revoked ${new Date(s.revokedAt).toLocaleString()}`
                                  : `Active until ${new Date(s.expiresAt).toLocaleDateString()}`}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="font-extrabold text-[#382619] mb-2">
                      Recent Audited Actions ({sessionModal.recentActions.length})
                    </h4>
                    {sessionModal.recentActions.length === 0 ? (
                      <p className="text-[#6F5643]">No recorded admin actions yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {sessionModal.recentActions.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-lg border border-[#EADBC2] p-2.5 flex justify-between gap-2"
                          >
                            <div>
                              <p className="font-bold text-[#382619]">{a.action}</p>
                              <p className="text-[11px] text-[#6F5643]">
                                {a.targetType} · {a.reason ?? '—'}
                              </p>
                            </div>
                            <span className="font-mono text-[10px] text-[#8C7055] whitespace-nowrap">
                              {new Date(a.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // IMMUTABLE AUDIT LOGS VIEW
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-[#EADBC2] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8C7055] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={auditSearch}
            onChange={(e) => setAuditSearch(e.target.value)}
            placeholder="Search audit logs by action, actor, target ID, or reason..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D8C5A5] bg-[#FFFDF8]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={auditTargetFilter}
            onChange={(e) => setAuditTargetFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
          >
            <option value="ALL">All Target Types</option>
            <option value="User">User</option>
            <option value="Product">Product</option>
            <option value="Service">Service</option>
            <option value="Order">Order</option>
            <option value="ServiceBooking">ServiceBooking</option>
            <option value="Category">Category</option>
            <option value="Advertisement">Advertisement</option>
            <option value="AbuseReport">AbuseReport</option>
            <option value="PlatformSetting">PlatformSetting</option>
            <option value="PlatformAnnouncement">PlatformAnnouncement</option>
          </select>

          <select
            value={auditRoleFilter}
            onChange={(e) => setAuditRoleFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
          >
            <option value="ALL">All Actor Roles</option>
            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            <option value="ADMIN">ADMIN</option>
            <option value="MODERATOR">MODERATOR</option>
            <option value="SUPPORT">SUPPORT</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
            <History className="w-4 h-4 text-[#593B2A]" />
            <span>Immutable Admin Audit Trail ({filteredLogs.length})</span>
          </h3>
          <span className="text-[11px] text-[#6F5643]">
            Read-only PostgreSQL security &amp; governance history.
          </span>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6F5643]">
            No audit log entries match your search filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-3">Actor &amp; Role</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Target</th>
                  <th className="py-2.5 px-4">Reason / Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E3CC]">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FFFDF8]">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#6F5643] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-bold text-[#382619]">{log.actor.fullName}</p>
                      <span className="px-1.5 py-0.5 rounded bg-[#593B2A] text-[#F5B82E] text-[9px] font-extrabold">
                        {log.actorRoleCode}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#382619]">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-[#FFF4D6] text-[#593B2A] text-[10px] font-bold">
                        {log.targetType}
                      </span>
                      <p className="text-[10px] font-mono text-[#8C7055] mt-0.5 truncate max-w-[140px]">
                        {log.targetId}
                      </p>
                    </td>
                    <td className="py-2.5 px-4 text-[#593B2A] max-w-xs">
                      {log.reason || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
