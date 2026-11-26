import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Edit3,
  Eye,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserCheck,
  UserX,
  Wrench,
  X,
} from 'lucide-react';
import {
  AdminProviderRow,
  AdminUserDetail,
  MarketplaceUserRow,
  apiGetAdminUserDetail,
  apiUpdateAdminUserProfile,
  apiUpdateMarketplaceUserStatus,
  apiUpdateUserVerification,
} from '../../services/adminControlApi';

interface AdminUsersProvidersTabProps {
  mode: 'users' | 'providers';
  users: MarketplaceUserRow[];
  providers: AdminProviderRow[];
  currentAdminId: string;
  canEditStatus: boolean;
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

const statusBadgeClass = (status: string) => {
  switch (status) {
    case 'ACTIVE':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'SUSPENDED':
      return 'bg-red-50 text-red-800 border-red-200';
    case 'DEACTIVATED':
      return 'bg-stone-100 text-stone-700 border-stone-300';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
};

export const AdminUsersProvidersTab: React.FC<AdminUsersProvidersTabProps> = ({
  mode,
  users,
  providers,
  currentAdminId,
  canEditStatus,
  onRefresh,
  onNotify,
  onConfirmAction,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [capFilter, setCapFilter] = useState('ALL');
  const [verifiedFilter, setVerifiedFilter] = useState('ALL');

  const [detailUser, setDetailUser] = useState<AdminUserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [editingUser, setEditingUser] = useState<{
    id: string;
    fullName: string;
    phone: string;
    province: string;
    city: string;
    area: string;
    reason: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'ALL' && u.accountStatus !== statusFilter) return false;
      if (capFilter !== 'ALL') {
        if (capFilter === 'ADMIN') {
          if (u.adminRoles.length === 0) return false;
        } else {
          const hasCap = u.capabilities.some((c) => c.capability === capFilter && c.isEnabled);
          if (!hasCap) return false;
        }
      }
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        u.area.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter, capFilter]);

  const filteredProviders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter((p) => {
      if (statusFilter !== 'ALL' && p.accountStatus !== statusFilter) return false;
      if (verifiedFilter === 'VERIFIED' && !p.providerVerified) return false;
      if (verifiedFilter === 'UNVERIFIED' && p.providerVerified) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.phone ?? '').toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.serviceGroups.some((g) => g.toLowerCase().includes(q))
      );
    });
  }, [providers, search, statusFilter, verifiedFilter]);

  const openUserDetail = async (userId: string) => {
    setLoadingDetail(true);
    try {
      const detail = await apiGetAdminUserDetail(userId);
      setDetailUser(detail);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load user details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    try {
      const msg = await apiUpdateAdminUserProfile(editingUser.id, {
        fullName: editingUser.fullName,
        phone: editingUser.phone.trim() || null,
        province: editingUser.province,
        city: editingUser.city,
        area: editingUser.area,
        reason: editingUser.reason.trim() || 'Administrative profile update',
      });
      onNotify('success', msg);
      setEditingUser(null);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingEdit(false);
    }
  };

  const promptStatusChange = (
    userId: string,
    fullName: string,
    nextStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'
  ) => {
    const labelMap = {
      ACTIVE: 'Restore / Activate Account',
      SUSPENDED: 'Suspend Account',
      DEACTIVATED: 'Deactivate Account',
    };
    onConfirmAction({
      title: `${labelMap[nextStatus]}: ${fullName}`,
      message:
        nextStatus === 'ACTIVE'
          ? `Restore full marketplace access for ${fullName}? This action will be recorded in the Admin Audit Log.`
          : `Change ${fullName}'s account status to ${nextStatus}? Active sessions will be revoked immediately and logged in the Admin Audit Log.`,
      confirmLabel: labelMap[nextStatus],
      destructive: nextStatus !== 'ACTIVE',
      onConfirm: async () => {
        const msg = await apiUpdateMarketplaceUserStatus(
          userId,
          nextStatus,
          `Admin set account status to ${nextStatus}`
        );
        onNotify('success', msg);
        await onRefresh();
      },
    });
  };

  const toggleVerification = async (
    userId: string,
    field: 'sellerVerified' | 'providerVerified',
    nextVal: boolean
  ) => {
    try {
      const msg = await apiUpdateUserVerification(userId, {
        [field]: nextVal,
        reason: `${field === 'sellerVerified' ? 'Seller' : 'Service Provider'} verification ${
          nextVal ? 'approved' : 'revoked'
        }`,
      });
      onNotify('success', msg);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Verification update failed.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Bar */}
      <div className="bg-white rounded-xl border border-[#EADBC2] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8C7055] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              mode === 'providers'
                ? 'Search service providers by name, email, city, or trade...'
                : 'Search users by name, email, phone, or city...'
            }
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D8C5A5] bg-[#FFFDF8] text-xs text-[#382619] focus:outline-none focus:border-[#593B2A]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white text-xs font-semibold text-[#382619]"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PENDING_VERIFICATION">Pending Verification</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="DEACTIVATED">Deactivated</option>
          </select>

          {mode === 'users' ? (
            <select
              value={capFilter}
              onChange={(e) => setCapFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white text-xs font-semibold text-[#382619]"
            >
              <option value="ALL">All Roles / Capabilities</option>
              <option value="BUY">Buyers</option>
              <option value="SELL">Sellers</option>
              <option value="OFFER_SERVICES">Service Providers</option>
              <option value="HIRE_PROVIDERS">Service Clients</option>
              <option value="ADMIN">Admin Accounts</option>
            </select>
          ) : (
            <select
              value={verifiedFilter}
              onChange={(e) => setVerifiedFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white text-xs font-semibold text-[#382619]"
            >
              <option value="ALL">All Verification</option>
              <option value="VERIFIED">Verified Providers</option>
              <option value="UNVERIFIED">Unverified / Pending</option>
            </select>
          )}
        </div>
      </div>

      {/* USERS VIEW */}
      {mode === 'users' && (
        <div className="bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#382619]">
              Registered Platform Users ({filteredUsers.length})
            </h3>
            <span className="text-[11px] text-[#6F5643]">
              Password hashes and private credentials are never exposed.
            </span>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6F5643]">
              No users match the selected search or filter criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                    <th className="py-2.5 px-4">User</th>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">Capabilities / Admin Roles</th>
                    <th className="py-2.5 px-3">Verification</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E3CC]">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentAdminId;
                    const enabledCaps = u.capabilities
                      .filter((c) => c.isEnabled)
                      .map((c) => c.capability);
                    return (
                      <tr key={u.id} className="hover:bg-[#FFFDF8]">
                        <td className="py-3 px-4">
                          <p className="font-bold text-[#382619]">{u.fullName}</p>
                          <p className="text-[11px] text-[#6F5643]">{u.email}</p>
                          {u.phone && (
                            <p className="text-[11px] font-mono text-[#8C7055]">{u.phone}</p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-[#6F5643]">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#8C7055]" />
                            {u.city}, {u.area}
                          </span>
                          <p className="text-[10px] text-[#8C7055] font-mono mt-0.5">
                            Joined {new Date(u.createdAt).toLocaleDateString()}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1">
                            {u.adminRoles.map((r) => (
                              <span
                                key={r}
                                className="px-1.5 py-0.5 rounded bg-[#593B2A] text-[#F5B82E] text-[10px] font-extrabold"
                              >
                                {r}
                              </span>
                            ))}
                            {enabledCaps.length === 0 && u.adminRoles.length > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                                Admin-Only (Clean)
                              </span>
                            ) : (
                              enabledCaps.map((cap) => (
                                <span
                                  key={cap}
                                  className="px-1.5 py-0.5 rounded bg-[#FFF4D6] text-[#593B2A] text-[10px] font-semibold"
                                >
                                  {cap.replace('_', ' ')}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-col gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                toggleVerification(u.id, 'sellerVerified', !u.sellerVerified)
                              }
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border w-fit cursor-pointer ${
                                u.sellerVerified
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-white text-[#6F5643] border-[#EADBC2] hover:bg-[#FFF9ED]'
                              }`}
                            >
                              <BadgeCheck className="w-3 h-3" />
                              <span>{u.sellerVerified ? 'Seller Verified' : 'Verify Seller'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                toggleVerification(u.id, 'providerVerified', !u.providerVerified)
                              }
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border w-fit cursor-pointer ${
                                u.providerVerified
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-white text-[#6F5643] border-[#EADBC2] hover:bg-[#FFF9ED]'
                              }`}
                            >
                              <Wrench className="w-3 h-3" />
                              <span>
                                {u.providerVerified ? 'Provider Verified' : 'Verify Provider'}
                              </span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${statusBadgeClass(
                              u.accountStatus
                            )}`}
                          >
                            {u.accountStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openUserDetail(u.id)}
                              title="Inspect full user profile"
                              className="p-1.5 rounded-lg border border-[#EADBC2] hover:bg-[#FFF4D6] text-[#593B2A] cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {canEditStatus && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingUser({
                                      id: u.id,
                                      fullName: u.fullName,
                                      phone: u.phone ?? '',
                                      province: u.province,
                                      city: u.city,
                                      area: u.area,
                                      reason: '',
                                    })
                                  }
                                  title="Edit permitted profile info"
                                  className="p-1.5 rounded-lg border border-[#EADBC2] hover:bg-[#FFF4D6] text-[#593B2A] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {!isSelf && u.accountStatus === 'ACTIVE' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      promptStatusChange(u.id, u.fullName, 'SUSPENDED')
                                    }
                                    title="Suspend user"
                                    className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 cursor-pointer"
                                  >
                                    <UserX className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {!isSelf && u.accountStatus !== 'ACTIVE' && (
                                  <button
                                    type="button"
                                    onClick={() => promptStatusChange(u.id, u.fullName, 'ACTIVE')}
                                    title="Restore / Activate user"
                                    className="p-1.5 rounded-lg border border-emerald-200 hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SERVICE PROVIDERS VIEW */}
      {mode === 'providers' && (
        <div className="bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#382619]">
              Service Providers Directory ({filteredProviders.length})
            </h3>
            <span className="text-[11px] text-[#6F5643]">
              Verify, approve, suspend, and audit provider coverage &amp; ratings.
            </span>
          </div>

          {filteredProviders.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6F5643]">
              No service providers match your filter criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                    <th className="py-2.5 px-4">Provider</th>
                    <th className="py-2.5 px-3">Experience &amp; Areas</th>
                    <th className="py-2.5 px-3">Services &amp; Bookings</th>
                    <th className="py-2.5 px-3">Rating / Reports</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Governance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E3CC]">
                  {filteredProviders.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FFFDF8]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-[#382619]">{p.fullName}</span>
                          {p.providerVerified && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#6F5643]">{p.email}</p>
                        {p.phone && (
                          <p className="text-[11px] font-mono text-[#8C7055]">{p.phone}</p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#382619] tabular-nums">
                          {p.maxExperienceYears > 0
                            ? `${p.maxExperienceYears} yr(s) exp.`
                            : 'Experience not listed'}
                        </p>
                        <p className="text-[11px] text-[#6F5643] truncate max-w-[200px]">
                          {p.serviceAreas.length > 0
                            ? p.serviceAreas.join(' · ')
                            : `${p.area}, ${p.city}`}
                        </p>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <p className="font-bold text-[#382619]">{p.servicesCount} service(s)</p>
                        <p className="text-[11px] text-[#6F5643]">{p.bookingsCount} booking(s)</p>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <div className="inline-flex items-center gap-1 font-bold text-[#382619]">
                          <Star className="w-3.5 h-3.5 text-[#F5B82E] fill-[#F5B82E]" />
                          <span>{p.averageRating.toFixed(1)}</span>
                          <span className="text-[#6F5643] font-normal">({p.totalReviews})</span>
                        </div>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            p.complaintsCount > 0 ? 'text-red-700 font-bold' : 'text-[#6F5643]'
                          }`}
                        >
                          {p.complaintsCount} complaint(s)
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${statusBadgeClass(
                            p.accountStatus
                          )}`}
                        >
                          {p.accountStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openUserDetail(p.id)}
                            className="px-2 py-1 rounded-lg border border-[#EADBC2] hover:bg-[#FFF4D6] text-[#593B2A] font-bold cursor-pointer"
                          >
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              toggleVerification(p.id, 'providerVerified', !p.providerVerified)
                            }
                            className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                              p.providerVerified
                                ? 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {p.providerVerified ? 'Revoke Verify' : 'Verify'}
                          </button>
                          {canEditStatus && p.id !== currentAdminId && (
                            <button
                              type="button"
                              onClick={() =>
                                promptStatusChange(
                                  p.id,
                                  p.fullName,
                                  p.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'
                                )
                              }
                              className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                                p.accountStatus === 'ACTIVE'
                                  ? 'border border-red-200 text-red-700 hover:bg-red-50'
                                  : 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {p.accountStatus === 'ACTIVE' ? 'Suspend' : 'Activate'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* User Detail Modal / Drawer */}
      {(detailUser || loadingDetail) && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-end p-0 sm:p-4">
          <div className="bg-white w-full max-w-2xl h-full sm:h-auto sm:max-h-[90vh] sm:rounded-2xl border border-[#EADBC2] overflow-hidden flex flex-col">
            <div className="px-5 py-4 bg-[#593B2A] text-white flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-extrabold">
                  {loadingDetail ? 'Loading Account Profile...' : detailUser?.fullName}
                </h3>
                {detailUser && (
                  <p className="text-xs text-[#EADBC2]">{detailUser.email}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingDetail || !detailUser ? (
              <div className="p-8 text-center text-xs text-[#6F5643]">Loading profile data...</div>
            ) : (
              <div className="p-5 overflow-y-auto space-y-5 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-lg bg-[#FFF9ED] border border-[#EADBC2] p-2.5">
                    <p className="text-[10px] text-[#6F5643] font-bold">Products</p>
                    <p className="text-lg font-extrabold text-[#382619] tabular-nums">
                      {detailUser._count.products}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#FFF9ED] border border-[#EADBC2] p-2.5">
                    <p className="text-[10px] text-[#6F5643] font-bold">Services</p>
                    <p className="text-lg font-extrabold text-[#382619] tabular-nums">
                      {detailUser._count.services}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#FFF9ED] border border-[#EADBC2] p-2.5">
                    <p className="text-[10px] text-[#6F5643] font-bold">Orders</p>
                    <p className="text-lg font-extrabold text-[#382619] tabular-nums">
                      {detailUser._count.orders}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#FFF9ED] border border-[#EADBC2] p-2.5">
                    <p className="text-[10px] text-[#6F5643] font-bold">Reports Against</p>
                    <p className="text-lg font-extrabold text-[#382619] tabular-nums">
                      {detailUser._count.reportsAgainst}
                    </p>
                  </div>
                </div>

                {detailUser.adminRoles.length > 0 &&
                  detailUser.capabilities.some((c) => c.isEnabled) && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 flex items-start gap-2.5 text-amber-900">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Administrative &amp; Marketplace Separation Notice</p>
                        <p className="mt-0.5 text-[11px]">
                          This account holds administrative roles ({detailUser.adminRoles.join(', ')})
                          and also has marketplace capabilities enabled. No existing data was
                          auto-deleted; newly created admin accounts remain strictly admin-only.
                        </p>
                      </div>
                    </div>
                  )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#EADBC2] p-3.5 bg-[#FFFDF8]">
                  <div>
                    <span className="text-[#6F5643]">Phone:</span>{' '}
                    <strong className="font-mono">{detailUser.phone || 'Not provided'}</strong>
                  </div>
                  <div>
                    <span className="text-[#6F5643]">Status:</span>{' '}
                    <strong>{detailUser.accountStatus}</strong>
                  </div>
                  <div>
                    <span className="text-[#6F5643]">Location:</span>{' '}
                    <strong>
                      {detailUser.area}, {detailUser.city}, {detailUser.province}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#6F5643]">Registered:</span>{' '}
                    <strong className="font-mono">
                      {new Date(detailUser.createdAt).toLocaleString()}
                    </strong>
                  </div>
                </div>

                {detailUser.products.length > 0 && (
                  <div>
                    <h4 className="font-extrabold text-[#382619] mb-2">
                      Recent Product Listings ({detailUser.products.length})
                    </h4>
                    <div className="space-y-1.5">
                      {detailUser.products.slice(0, 6).map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-lg border border-[#EADBC2] px-3 py-2"
                        >
                          <div>
                            <p className="font-bold text-[#382619]">{p.title}</p>
                            <p className="text-[11px] text-[#6F5643]">
                              {p.categoryName} · {p.city}
                            </p>
                          </div>
                          <div className="text-right font-mono">
                            <p className="font-bold text-[#382619]">
                              PKR {p.price.toLocaleString('en-PK')}
                            </p>
                            <p className="text-[10px] text-[#6F5643]">
                              {p.status} / {p.moderationStatus}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detailUser.services.length > 0 && (
                  <div>
                    <h4 className="font-extrabold text-[#382619] mb-2">
                      Recent Services ({detailUser.services.length})
                    </h4>
                    <div className="space-y-1.5">
                      {detailUser.services.slice(0, 6).map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between rounded-lg border border-[#EADBC2] px-3 py-2"
                        >
                          <div>
                            <p className="font-bold text-[#382619]">{s.title}</p>
                            <p className="text-[11px] text-[#6F5643]">
                              {s.categoryName} · {s.city}
                            </p>
                          </div>
                          <div className="text-right font-mono">
                            <p className="font-bold text-[#382619]">
                              PKR {s.startingPrice.toLocaleString('en-PK')}
                            </p>
                            <p className="text-[10px] text-[#6F5643]">
                              {s.status} / {s.moderationStatus}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detailUser.reportsAgainst.length > 0 && (
                  <div>
                    <h4 className="font-extrabold text-red-800 mb-2">
                      Complaints / Reports Against User ({detailUser.reportsAgainst.length})
                    </h4>
                    <div className="space-y-1.5">
                      {detailUser.reportsAgainst.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-lg border border-red-200 bg-red-50/50 px-3 py-2 flex justify-between gap-2"
                        >
                          <span>
                            <strong>{r.reportNumber}:</strong> {r.reason}
                          </span>
                          <span className="font-bold text-red-800">{r.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Permitted User Profile Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProfileEdit}
            className="bg-white rounded-2xl border border-[#EADBC2] w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#F5B82E]" />
                <h3 className="text-sm font-extrabold">Edit Permitted User Info</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#382619] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editingUser.fullName}
                  onChange={(e) => setEditingUser({ ...editingUser, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#382619] mb-1">Phone Number</label>
                <input
                  type="text"
                  value={editingUser.phone}
                  onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-[#382619] mb-1">Province</label>
                  <input
                    type="text"
                    required
                    value={editingUser.province}
                    onChange={(e) => setEditingUser({ ...editingUser, province: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D8C5A5]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#382619] mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={editingUser.city}
                    onChange={(e) => setEditingUser({ ...editingUser, city: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D8C5A5]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#382619] mb-1">Area</label>
                  <input
                    type="text"
                    required
                    value={editingUser.area}
                    onChange={(e) => setEditingUser({ ...editingUser, area: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D8C5A5]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-[#382619] mb-1">Audit Reason</label>
                <input
                  type="text"
                  required
                  placeholder="Reason for administrative edit..."
                  value={editingUser.reason}
                  onChange={(e) => setEditingUser({ ...editingUser, reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-lg border border-[#EADBC2] font-bold text-[#593B2A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg bg-[#593B2A] text-[#F5B82E] font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
