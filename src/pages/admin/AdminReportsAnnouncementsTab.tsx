import React, { useMemo, useState } from 'react';
import {
  Bell,
  Flag,
  Info,
  Megaphone,
  Search,
  Send,
  UserCheck,
} from 'lucide-react';
import {
  AdminAccountRow,
  AdminReportRow,
  PlatformAnnouncementRow,
  apiCreateAnnouncement,
  apiUpdateAdminReport,
} from '../../services/adminControlApi';

interface AdminReportsAnnouncementsTabProps {
  mode: 'reports' | 'announcements';
  reports: AdminReportRow[];
  adminAccounts: AdminAccountRow[];
  announcements: PlatformAnnouncementRow[];
  canBroadcast: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

const reportBadge = (status: AdminReportRow['status']) => {
  switch (status) {
    case 'RESOLVED':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'INVESTIGATING':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'DISMISSED':
      return 'bg-stone-100 text-stone-700 border-stone-300';
    default:
      return 'bg-red-50 text-red-800 border-red-200';
  }
};

export const AdminReportsAnnouncementsTab: React.FC<AdminReportsAnnouncementsTabProps> = ({
  mode,
  reports,
  adminAccounts,
  announcements,
  canBroadcast,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [targetFilter, setTargetFilter] = useState('ALL');

  const [draftStatus, setDraftStatus] = useState<Record<string, AdminReportRow['status']>>({});
  const [draftAssignee, setDraftAssignee] = useState<Record<string, string>>({});
  const [draftNote, setDraftNote] = useState<Record<string, string>>({});
  const [savingReportId, setSavingReportId] = useState<string | null>(null);

  // Announcement composer state
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<PlatformAnnouncementRow['audience']>('ALL');
  const [targetUserId, setTargetUserId] = useState('');
  const [category, setCategory] = useState<
    'GENERAL' | 'POLICY' | 'MAINTENANCE' | 'SAFETY' | 'UPDATE'
  >('GENERAL');
  const [sending, setSending] = useState(false);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (targetFilter !== 'ALL' && r.targetType !== targetFilter) return false;
      if (!q) return true;
      return (
        r.reportNumber.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        (r.details ?? '').toLowerCase().includes(q) ||
        r.reporter.fullName.toLowerCase().includes(q)
      );
    });
  }, [reports, search, statusFilter, targetFilter]);

  const handleSaveReport = async (report: AdminReportRow) => {
    const nextStatus = draftStatus[report.id] ?? report.status;
    const nextAssignee =
      draftAssignee[report.id] !== undefined
        ? draftAssignee[report.id] || null
        : report.assignedAdmin?.id ?? null;
    const nextNote = draftNote[report.id] ?? report.resolutionNote ?? '';

    setSavingReportId(report.id);
    try {
      const msg = await apiUpdateAdminReport(report.id, {
        status: nextStatus,
        assignedAdminId: nextAssignee,
        resolutionNote: nextNote.trim() || undefined,
      });
      onNotify('success', msg);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update report.');
    } finally {
      setSavingReportId(null);
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canBroadcast) return;
    setSending(true);
    try {
      const msg = await apiCreateAnnouncement({
        title: title.trim(),
        message: message.trim(),
        audience,
        targetUserId: audience === 'SPECIFIC_USER' ? targetUserId.trim() : undefined,
        category,
      });
      onNotify('success', msg);
      setTitle('');
      setMessage('');
      setTargetUserId('');
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to broadcast announcement.');
    } finally {
      setSending(false);
    }
  };

  if (mode === 'reports') {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-[#EADBC2] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#8C7055] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reports by ID, reason, details, or reporter..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D8C5A5] bg-[#FFFDF8] text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="INVESTIGATING">Investigating</option>
              <option value="RESOLVED">Resolved</option>
              <option value="DISMISSED">Dismissed</option>
            </select>
            <select
              value={targetFilter}
              onChange={(e) => setTargetFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
            >
              <option value="ALL">All Targets</option>
              <option value="PRODUCT">Products</option>
              <option value="SERVICE">Services</option>
              <option value="USER">Users</option>
            </select>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
              <Flag className="w-4 h-4 text-red-600" />
              <span>Reports &amp; Complaints Queue ({filteredReports.length})</span>
            </h3>
            <span className="text-[11px] text-[#6F5643]">
              Assign investigators, record notes, and resolve flagged items.
            </span>
          </div>

          {filteredReports.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <Flag className="w-8 h-8 text-[#C8B290] mx-auto" />
              <p className="text-xs font-bold text-[#382619]">No reports in this queue</p>
              <p className="text-[11px] text-[#6F5643]">
                User-submitted listing or account abuse reports will appear here for moderation review.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0E3CC]">
              {filteredReports.map((r) => {
                const targetLabel =
                  r.targetType === 'PRODUCT'
                    ? r.targetProduct?.title ?? r.targetProductId ?? 'Deleted Product'
                    : r.targetType === 'SERVICE'
                    ? r.targetService?.title ?? r.targetServiceId ?? 'Deleted Service'
                    : r.targetUser?.fullName ?? r.targetUserId ?? 'Account';

                return (
                  <div key={r.id} className="p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-extrabold text-[#382619]">
                            {r.reportNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${reportBadge(
                              r.status
                            )}`}
                          >
                            {r.status}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#FFF4D6] text-[#593B2A] text-[10px] font-bold">
                            {r.targetType}: {targetLabel}
                          </span>
                        </div>
                        <p className="font-bold text-[#382619] mt-1.5">Reason: {r.reason}</p>
                        {r.details && <p className="text-[#6F5643] mt-0.5">{r.details}</p>}
                        <p className="text-[11px] text-[#8C7055] mt-1">
                          Reported by {r.reporter.fullName} ({r.reporter.email}) ·{' '}
                          {new Date(r.createdAt).toLocaleString()}
                        </p>
                      </div>
                      {r.assignedAdmin && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#593B2A] bg-[#FFF9ED] border border-[#EADBC2] px-2.5 py-1 rounded-lg">
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Assigned: {r.assignedAdmin.fullName}</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-2 border-t border-[#F7EEDD]">
                      <select
                        value={draftStatus[r.id] ?? r.status}
                        onChange={(e) =>
                          setDraftStatus((prev) => ({
                            ...prev,
                            [r.id]: e.target.value as AdminReportRow['status'],
                          }))
                        }
                        className="md:col-span-2 px-2.5 py-1.5 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="INVESTIGATING">INVESTIGATING</option>
                        <option value="RESOLVED">RESOLVED</option>
                        <option value="DISMISSED">DISMISSED</option>
                      </select>

                      <select
                        value={
                          draftAssignee[r.id] !== undefined
                            ? draftAssignee[r.id]
                            : r.assignedAdmin?.id ?? ''
                        }
                        onChange={(e) =>
                          setDraftAssignee((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        className="md:col-span-3 px-2.5 py-1.5 rounded-lg border border-[#D8C5A5] bg-white"
                      >
                        <option value="">Assign Staff (Auto-Self)</option>
                        {adminAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.fullName} ({acc.roles[0] ?? 'ADMIN'})
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={draftNote[r.id] ?? r.resolutionNote ?? ''}
                        onChange={(e) =>
                          setDraftNote((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="Investigation / resolution notes..."
                        className="md:col-span-5 px-3 py-1.5 rounded-lg border border-[#D8C5A5] bg-white"
                      />

                      <button
                        type="button"
                        disabled={savingReportId === r.id}
                        onClick={() => handleSaveReport(r)}
                        className="md:col-span-2 px-3 py-1.5 rounded-lg bg-[#593B2A] hover:bg-[#3B2518] text-[#F5B82E] font-extrabold cursor-pointer disabled:opacity-60"
                      >
                        {savingReportId === r.id ? 'Saving...' : 'Update Report'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ANNOUNCEMENTS & IN-APP NOTIFICATIONS MODE
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 bg-white rounded-xl border border-[#EADBC2] p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#FFF4D6] text-[#593B2A] flex items-center justify-center">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#382619]">
              Send Platform Announcement
            </h3>
            <p className="text-[11px] text-[#6F5643]">
              Broadcast real in-app notifications stored in PostgreSQL.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-[#EADBC2] bg-[#FFF9ED] p-3 flex items-start gap-2 text-[11px] text-[#593B2A]">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Delivery channel: <strong>In-App Notifications</strong> inside user dashboards.
            External SMS and email broadcast providers are not configured.
          </span>
        </div>

        <form onSubmit={handleSendAnnouncement} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-[#382619] mb-1">Announcement Title</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={140}
              disabled={!canBroadcast}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Verified Seller Safety Reminder"
              className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-bold text-[#382619] mb-1">Target Audience</label>
              <select
                disabled={!canBroadcast}
                value={audience}
                onChange={(e) =>
                  setAudience(e.target.value as PlatformAnnouncementRow['audience'])
                }
                className="w-full px-2.5 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
              >
                <option value="ALL">All Active Users</option>
                <option value="BUYERS">Buyers Only</option>
                <option value="SELLERS">Sellers Only</option>
                <option value="PROVIDERS">Service Providers Only</option>
                <option value="SPECIFIC_USER">Specific User ID</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#382619] mb-1">Category</label>
              <select
                disabled={!canBroadcast}
                value={category}
                onChange={(e) =>
                  setCategory(
                    e.target.value as 'GENERAL' | 'POLICY' | 'MAINTENANCE' | 'SAFETY' | 'UPDATE'
                  )
                }
                className="w-full px-2.5 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
              >
                <option value="GENERAL">General</option>
                <option value="POLICY">Policy Update</option>
                <option value="SAFETY">Safety Advisory</option>
                <option value="MAINTENANCE">Maintenance Notice</option>
                <option value="UPDATE">Feature Update</option>
              </select>
            </div>
          </div>

          {audience === 'SPECIFIC_USER' && (
            <div>
              <label className="block font-bold text-[#382619] mb-1">Target User ID</label>
              <input
                type="text"
                required
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                placeholder="Paste exact User ID"
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] font-mono"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-[#382619] mb-1">Message Body</label>
            <textarea
              required
              minLength={5}
              maxLength={1000}
              rows={4}
              disabled={!canBroadcast}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write the platform announcement message..."
              className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={!canBroadcast || sending}
            className="w-full py-2.5 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] disabled:opacity-50 text-[#F5B82E] font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Sending In-App Notification...' : 'Publish Announcement'}</span>
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#593B2A]" />
            <span>Announcement History ({announcements.length})</span>
          </h3>
        </div>

        {announcements.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#6F5643]">
            No platform announcements have been published yet.
          </div>
        ) : (
          <div className="divide-y divide-[#F0E3CC] max-h-[520px] overflow-y-auto">
            {announcements.map((a) => (
              <div key={a.id} className="p-4 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-extrabold text-[#382619]">{a.title}</h4>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-[#FFF4D6] text-[#593B2A] text-[10px] font-bold">
                      {a.audience}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold tabular-nums">
                      Delivered to {a.deliveredCount}
                    </span>
                  </div>
                </div>
                <p className="text-[#593B2A] leading-relaxed">{a.message}</p>
                <p className="text-[11px] text-[#8C7055]">
                  Sent by {a.createdBy.fullName} · {a.category} ·{' '}
                  {new Date(a.createdAt).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
