import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  FolderTree,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminCategoryRow,
  AdminLocationRow,
  AdminProductRow,
  AdminServiceRow,
  apiCreateAdminCategory,
  apiCreateAdminLocation,
  apiDeleteAdminCategory,
  apiDeleteAdminProduct,
  apiDeleteAdminService,
  apiUpdateAdminCategory,
  apiUpdateAdminLocation,
  apiUpdateAdminProductDetails,
  apiUpdateAdminProductStatus,
  apiUpdateAdminServiceDetails,
  apiUpdateAdminServiceStatus,
} from '../../services/adminControlApi';

interface AdminCatalogGovernanceTabProps {
  mode: 'products' | 'services' | 'taxonomy';
  products: AdminProductRow[];
  services: AdminServiceRow[];
  categories: AdminCategoryRow[];
  locations: AdminLocationRow[];
  canDelete: boolean;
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

const statusTone = (status: string, mod?: string) => {
  if (mod === 'FLAGGED' || status === 'REMOVED') return 'bg-red-50 text-red-800 border-red-200';
  if (mod === 'UNDER_REVIEW' || status === 'PAUSED')
    return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-emerald-50 text-emerald-800 border-emerald-200';
};

export const AdminCatalogGovernanceTab: React.FC<AdminCatalogGovernanceTabProps> = ({
  mode,
  products,
  services,
  categories,
  locations,
  canDelete,
  onRefresh,
  onNotify,
  onConfirmAction,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [catTypeFilter, setCatTypeFilter] = useState<'ALL' | 'PRODUCT' | 'SERVICE'>('ALL');
  const [productPage, setProductPage] = useState(1);
  const [refreshingProducts, setRefreshingProducts] = useState(false);
  const [inspectProduct, setInspectProduct] = useState<AdminProductRow | null>(null);

  useEffect(() => {
    setStatusFilter('ALL');
    setProductPage(1);
  }, [mode]);

  useEffect(() => {
    setProductPage(1);
  }, [search, statusFilter]);

  // Product edit modal
  const [editProduct, setEditProduct] = useState<{
    id: string;
    title: string;
    price: string;
    stock: string;
    condition: 'NEW' | 'USED';
    badge: string;
    city: string;
    area: string;
    reason: string;
  } | null>(null);

  // Service edit modal
  const [editService, setEditService] = useState<{
    id: string;
    title: string;
    startingPrice: string;
    availability: 'AVAILABLE_TODAY' | 'SAME_DAY_VISIT' | 'WEEKEND_AVAILABLE';
    workingHours: string;
    city: string;
    primaryArea: string;
    reason: string;
  } | null>(null);

  // Rejection reason modal
  const [rejectTarget, setRejectTarget] = useState<{
    kind: 'product' | 'service';
    id: string;
    title: string;
    reason: string;
  } | null>(null);

  // Category & location creation
  const [newCat, setNewCat] = useState({
    name: '',
    type: 'PRODUCT' as 'PRODUCT' | 'SERVICE',
    groupName: '',
    description: '',
  });
  const [editingCat, setEditingCat] = useState<{
    id: string;
    name: string;
    groupName: string;
    sortOrder: string;
  } | null>(null);
  const [newLoc, setNewLoc] = useState({ province: 'Punjab', city: '', areaName: '' });
  const [saving, setSaving] = useState(false);

  const productCounts = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let flagged = 0;
    let active = 0;
    for (const p of products) {
      if (p.moderationStatus === 'APPROVED') approved += 1;
      if (p.moderationStatus === 'UNDER_REVIEW') pending += 1;
      if (p.moderationStatus === 'FLAGGED') flagged += 1;
      if (p.status === 'ACTIVE') active += 1;
    }
    return { total: products.length, approved, pending, flagged, active };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === 'APPROVED' && p.moderationStatus !== 'APPROVED') return false;
      if (statusFilter === 'PENDING' && p.moderationStatus !== 'UNDER_REVIEW') return false;
      if (statusFilter === 'FLAGGED' && p.moderationStatus !== 'FLAGGED') return false;
      if (
        ['ACTIVE', 'PAUSED', 'SOLD', 'REMOVED'].includes(statusFilter) &&
        p.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.owner.fullName.toLowerCase().includes(q) ||
        p.owner.email.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.area.toLowerCase().includes(q) ||
        p.category.name.toLowerCase().includes(q)
      );
    });
  }, [products, search, statusFilter]);

  const PRODUCTS_PER_PAGE = 20;
  const totalProductPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const safeProductPage = Math.min(productPage, totalProductPages);
  const paginatedProducts = useMemo(() => {
    const start = (safeProductPage - 1) * PRODUCTS_PER_PAGE;
    return filteredProducts.slice(start, start + PRODUCTS_PER_PAGE);
  }, [filteredProducts, safeProductPage]);

  const handleManualProductRefresh = async () => {
    setRefreshingProducts(true);
    try {
      await onRefresh();
    } finally {
      setRefreshingProducts(false);
    }
  };

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (statusFilter === 'PENDING' && s.moderationStatus !== 'UNDER_REVIEW') return false;
      if (statusFilter === 'FLAGGED' && s.moderationStatus !== 'FLAGGED') return false;
      if (['ACTIVE', 'PAUSED', 'REMOVED'].includes(statusFilter) && s.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.provider.fullName.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.category.name.toLowerCase().includes(q)
      );
    });
  }, [services, search, statusFilter]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter((c) => {
      if (catTypeFilter !== 'ALL' && c.type !== catTypeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.groupName.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
      );
    });
  }, [categories, search, catTypeFilter]);

  const runProductAction = async (id: string, payload: Record<string, unknown>) => {
    try {
      const msg = await apiUpdateAdminProductStatus(id, payload);
      onNotify('success', msg);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update product.');
    }
  };

  const runServiceAction = async (id: string, payload: Record<string, unknown>) => {
    try {
      const msg = await apiUpdateAdminServiceStatus(id, payload);
      onNotify('success', msg);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update service.');
    }
  };

  const handleSaveProductEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProduct) return;
    setSaving(true);
    try {
      const msg = await apiUpdateAdminProductDetails(editProduct.id, {
        title: editProduct.title.trim(),
        price: Number(editProduct.price),
        stock: Number(editProduct.stock),
        condition: editProduct.condition,
        badge: editProduct.badge ? editProduct.badge : null,
        city: editProduct.city.trim(),
        area: editProduct.area.trim(),
        reason: editProduct.reason.trim() || 'Admin product update',
      });
      onNotify('success', msg);
      setEditProduct(null);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to edit product.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveServiceEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editService) return;
    setSaving(true);
    try {
      const msg = await apiUpdateAdminServiceDetails(editService.id, {
        title: editService.title.trim(),
        startingPrice: Number(editService.startingPrice),
        availability: editService.availability,
        workingHours: editService.workingHours.trim(),
        city: editService.city.trim(),
        primaryArea: editService.primaryArea.trim(),
        reason: editService.reason.trim() || 'Admin service update',
      });
      onNotify('success', msg);
      setEditService(null);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to edit service.');
    } finally {
      setSaving(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setSaving(true);
    try {
      const msg =
        rejectTarget.kind === 'product'
          ? await apiUpdateAdminProductStatus(rejectTarget.id, {
              status: 'PAUSED',
              moderationStatus: 'FLAGGED',
              reason: rejectTarget.reason.trim(),
            })
          : await apiUpdateAdminServiceStatus(rejectTarget.id, {
              status: 'PAUSED',
              moderationStatus: 'FLAGGED',
              reason: rejectTarget.reason.trim(),
            });
      onNotify('success', msg);
      setRejectTarget(null);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const msg = await apiCreateAdminCategory({
        name: newCat.name.trim(),
        type: newCat.type,
        groupName: newCat.groupName.trim(),
        description: newCat.description.trim() || undefined,
      });
      onNotify('success', msg);
      setNewCat({ name: '', type: 'PRODUCT', groupName: '', description: '' });
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCategoryEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    setSaving(true);
    try {
      const msg = await apiUpdateAdminCategory(editingCat.id, {
        name: editingCat.name.trim(),
        groupName: editingCat.groupName.trim(),
        sortOrder: Number(editingCat.sortOrder) || 0,
        reason: 'Updated category details/order',
      });
      onNotify('success', msg);
      setEditingCat(null);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update category.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const msg = await apiCreateAdminLocation({
        province: newLoc.province.trim(),
        city: newLoc.city.trim(),
        areaName: newLoc.areaName.trim(),
      });
      onNotify('success', msg);
      setNewLoc({ province: 'Punjab', city: '', areaName: '' });
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to add location.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search / Filter Bar */}
      <div className="bg-white rounded-xl border border-[#EADBC2] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8C7055] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              mode === 'products'
                ? 'Search products by title, seller, category, or city...'
                : mode === 'services'
                ? 'Search services by title, provider, category, or city...'
                : 'Search categories by name, group, or slug...'
            }
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D8C5A5] bg-[#FFFDF8] text-xs"
          />
        </div>

        {mode !== 'taxonomy' ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white text-xs font-semibold"
            >
              <option value="ALL">All {mode === 'products' ? 'Products' : 'Statuses'}</option>
              {mode === 'products' && <option value="APPROVED">Approved</option>}
              <option value="PENDING">Pending Approval</option>
              <option value="ACTIVE">Active</option>
              <option value="FLAGGED">Flagged / Rejected</option>
              <option value="PAUSED">Paused / Suspended</option>
              {mode === 'products' && <option value="SOLD">Sold</option>}
              <option value="REMOVED">Removed</option>
            </select>
            {mode === 'products' && (
              <button
                type="button"
                onClick={handleManualProductRefresh}
                disabled={refreshingProducts}
                className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-[#FFF9ED] hover:bg-[#FFF2D4] text-[#593B2A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshingProducts ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            )}
          </div>
        ) : (
          <div className="inline-flex rounded-lg border border-[#EADBC2] bg-[#FFF9ED] p-0.5 text-xs">
            {(['ALL', 'PRODUCT', 'SERVICE'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setCatTypeFilter(t)}
                className={`px-3 py-1 rounded-md font-bold cursor-pointer ${
                  catTypeFilter === t ? 'bg-[#593B2A] text-[#F5B82E]' : 'text-[#593B2A]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* PRODUCTS MANAGEMENT */}
      {mode === 'products' && (
        <div className="bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F0E3CC] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
              <Package className="w-4 h-4 text-[#593B2A]" />
              <span>Product Listings ({filteredProducts.length})</span>
            </h3>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              {[
                { key: 'ALL', label: `All (${productCounts.total})` },
                { key: 'APPROVED', label: `Approved (${productCounts.approved})` },
                { key: 'PENDING', label: `Pending (${productCounts.pending})` },
                { key: 'FLAGGED', label: `Flagged (${productCounts.flagged})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                    statusFilter === tab.key
                      ? 'bg-[#593B2A] text-[#F5B82E] border-[#593B2A]'
                      : 'bg-[#FFF9ED] text-[#593B2A] border-[#EADBC2] hover:bg-[#FFF2D4]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#6F5643]">
              No product listings match your filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-3">Seller</th>
                    <th className="py-2.5 px-3 text-right">Price / Stock</th>
                    <th className="py-2.5 px-3">Status &amp; Moderation</th>
                    <th className="py-2.5 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E3CC]">
                  {paginatedProducts.map((p) => {
                    const thumb = p.primaryImage ?? p.primaryImageUrl ?? null;
                    return (
                    <tr key={p.id} className="hover:bg-[#FFFDF8]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={p.title}
                              className="w-10 h-10 rounded-lg object-cover border border-[#EADBC2] shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-[#FFF4D6] flex items-center justify-center shrink-0">
                              <Package className="w-4 h-4 text-[#593B2A]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-[#382619] truncate max-w-[230px]">
                              {p.title}
                            </p>
                            <p className="text-[11px] text-[#6F5643]">
                              {p.category.name} · {p.city}, {p.area}
                              {p.badge && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#F5B82E] text-[#382619] text-[9px] font-extrabold">
                                  {p.badge}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#382619]">{p.owner.fullName}</p>
                        <p className="text-[11px] text-[#6F5643]">{p.owner.email}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <p className="font-extrabold text-[#382619]">
                          PKR {p.price.toLocaleString('en-PK')}
                        </p>
                        <p className="text-[11px] text-[#6F5643]">
                          Stock: {p.stock} · {p.condition}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded border text-[10px] font-extrabold ${statusTone(
                            p.status,
                            p.moderationStatus
                          )}`}
                        >
                          {p.status} · {p.moderationStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setInspectProduct(p)}
                            title="Inspect product details"
                            className="p-1.5 rounded-lg border border-[#EADBC2] hover:bg-[#FFF9ED] text-[#593B2A] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runProductAction(p.id, {
                                status: 'ACTIVE',
                                moderationStatus: 'APPROVED',
                                reason: 'Approved by administrator',
                              })
                            }
                            title="Approve / Activate"
                            className="p-1.5 rounded-lg border border-emerald-200 hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRejectTarget({
                                kind: 'product',
                                id: p.id,
                                title: p.title,
                                reason: '',
                              })
                            }
                            title="Reject / Flag with reason"
                            className="p-1.5 rounded-lg border border-amber-200 hover:bg-amber-50 text-amber-800 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              apiUpdateAdminProductDetails(p.id, {
                                badge: p.badge ? null : 'HOT',
                                reason: p.badge ? 'Unfeatured product' : 'Featured product as HOT',
                              })
                                .then((msg) => {
                                  onNotify('success', msg);
                                  return onRefresh();
                                })
                                .catch((err) =>
                                  onNotify(
                                    'error',
                                    err instanceof Error ? err.message : 'Failed to toggle feature.'
                                  )
                                )
                            }
                            title={p.badge ? 'Unfeature listing' : 'Feature listing'}
                            className={`p-1.5 rounded-lg border cursor-pointer ${
                              p.badge
                                ? 'bg-[#FFF4D6] border-[#F5B82E] text-[#593B2A]'
                                : 'border-[#EADBC2] hover:bg-[#FFF9ED] text-[#6F5643]'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditProduct({
                                id: p.id,
                                title: p.title,
                                price: String(p.price),
                                stock: String(p.stock),
                                condition: p.condition,
                                badge: p.badge ?? '',
                                city: p.city,
                                area: p.area,
                                reason: '',
                              })
                            }
                            title="Edit permitted fields"
                            className="p-1.5 rounded-lg border border-[#EADBC2] hover:bg-[#FFF4D6] text-[#593B2A] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                onConfirmAction({
                                  title: `Permanently Delete Product?`,
                                  message: `Permanently remove "${p.title}" from PostgreSQL? This cannot be undone and will be logged in AdminAuditLog.`,
                                  confirmLabel: 'Delete Product',
                                  destructive: true,
                                  onConfirm: async () => {
                                    const msg = await apiDeleteAdminProduct(p.id);
                                    onNotify('success', msg);
                                    await onRefresh();
                                  },
                                })
                              }
                              title="Permanently delete"
                              className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>

              {totalProductPages > 1 && (
                <div className="px-4 py-3 border-t border-[#F0E3CC] bg-[#FFFDF8] flex items-center justify-between text-xs">
                  <span className="text-[#6F5643]">
                    Page <strong>{safeProductPage}</strong> of <strong>{totalProductPages}</strong> ·{' '}
                    Showing {paginatedProducts.length} of {filteredProducts.length} products
                  </span>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeProductPage <= 1}
                      onClick={() => setProductPage((prev) => Math.max(1, prev - 1))}
                      className="px-3 py-1 rounded-lg border border-[#D8C5A5] bg-white hover:bg-[#FFF9ED] disabled:opacity-50 font-bold text-[#593B2A] cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safeProductPage >= totalProductPages}
                      onClick={() => setProductPage((prev) => Math.min(totalProductPages, prev + 1))}
                      className="px-3 py-1 rounded-lg border border-[#D8C5A5] bg-white hover:bg-[#FFF9ED] disabled:opacity-50 font-bold text-[#593B2A] cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SERVICES MANAGEMENT */}
      {mode === 'services' && (
        <div className="bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#593B2A]" />
              <span>Service Listings ({filteredServices.length})</span>
            </h3>
            <span className="text-[11px] text-[#6F5643]">
              Approve, feature, edit permitted fields, or suspend provider services.
            </span>
          </div>

          {filteredServices.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#6F5643]">
              No service listings match your filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                    <th className="py-2.5 px-4">Service</th>
                    <th className="py-2.5 px-3">Provider</th>
                    <th className="py-2.5 px-3 text-right">Starting Price</th>
                    <th className="py-2.5 px-3">Status &amp; Availability</th>
                    <th className="py-2.5 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E3CC]">
                  {filteredServices.map((s) => (
                    <tr key={s.id} className="hover:bg-[#FFFDF8]">
                      <td className="py-3 px-4">
                        <p className="font-bold text-[#382619]">
                          {s.title}
                          {s.isFeatured && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#F5B82E] text-[#382619] text-[9px] font-extrabold">
                              FEATURED
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#6F5643]">
                          {s.category.name} · {s.primaryArea}, {s.city}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#382619]">{s.provider.fullName}</p>
                        <p className="text-[11px] text-[#6F5643]">{s.provider.email}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-extrabold text-[#382619] tabular-nums">
                        PKR {s.startingPrice.toLocaleString('en-PK')}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded border text-[10px] font-extrabold ${statusTone(
                            s.status,
                            s.moderationStatus
                          )}`}
                        >
                          {s.status} · {s.moderationStatus}
                        </span>
                        <p className="text-[10px] text-[#6F5643] mt-0.5">
                          {s.availability.replace(/_/g, ' ')}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              runServiceAction(s.id, {
                                action: 'APPROVE',
                                reason: 'Service approved by admin',
                              })
                            }
                            title="Approve / Activate"
                            className="p-1.5 rounded-lg border border-emerald-200 hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRejectTarget({
                                kind: 'service',
                                id: s.id,
                                title: s.title,
                                reason: '',
                              })
                            }
                            title="Reject / Flag with reason"
                            className="p-1.5 rounded-lg border border-amber-200 hover:bg-amber-50 text-amber-800 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runServiceAction(s.id, {
                                action: s.isFeatured ? 'UNFEATURE' : 'FEATURE',
                                reason: s.isFeatured ? 'Unfeatured service' : 'Featured service',
                              })
                            }
                            title={s.isFeatured ? 'Unfeature' : 'Feature'}
                            className={`p-1.5 rounded-lg border cursor-pointer ${
                              s.isFeatured
                                ? 'bg-[#FFF4D6] border-[#F5B82E] text-[#593B2A]'
                                : 'border-[#EADBC2] hover:bg-[#FFF9ED] text-[#6F5643]'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditService({
                                id: s.id,
                                title: s.title,
                                startingPrice: String(s.startingPrice),
                                availability: s.availability,
                                workingHours: s.workingHours,
                                city: s.city,
                                primaryArea: s.primaryArea,
                                reason: '',
                              })
                            }
                            title="Edit permitted service fields"
                            className="p-1.5 rounded-lg border border-[#EADBC2] hover:bg-[#FFF4D6] text-[#593B2A] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                onConfirmAction({
                                  title: 'Permanently Delete Service?',
                                  message: `Permanently delete service "${s.title}" from PostgreSQL? This action is audited and irreversible.`,
                                  confirmLabel: 'Delete Service',
                                  destructive: true,
                                  onConfirm: async () => {
                                    const msg = await apiDeleteAdminService(s.id);
                                    onNotify('success', msg);
                                    await onRefresh();
                                  },
                                })
                              }
                              title="Permanently delete"
                              className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

      {/* CATEGORIES & LOCATIONS TAXONOMY */}
      {mode === 'taxonomy' && (
        <div className="space-y-5">
          {/* Categories Section */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {canDelete && (
              <form
                onSubmit={handleCreateCategory}
                className="lg:col-span-4 bg-white rounded-xl border border-[#EADBC2] p-4 space-y-3 text-xs h-fit"
              >
                <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#593B2A]" />
                  <span>Add Marketplace Category</span>
                </h3>
                <input
                  type="text"
                  required
                  value={newCat.name}
                  onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                  placeholder="Category name (e.g. Solar Panels)"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newCat.type}
                    onChange={(e) =>
                      setNewCat({ ...newCat, type: e.target.value as 'PRODUCT' | 'SERVICE' })
                    }
                    className="px-2.5 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
                  >
                    <option value="PRODUCT">Product</option>
                    <option value="SERVICE">Service</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={newCat.groupName}
                    onChange={(e) => setNewCat({ ...newCat, groupName: e.target.value })}
                    placeholder="Group (e.g. Electronics)"
                    className="px-2.5 py-2 rounded-lg border border-[#D8C5A5]"
                  />
                </div>
                <input
                  type="text"
                  value={newCat.description}
                  onChange={(e) => setNewCat({ ...newCat, description: e.target.value })}
                  placeholder="Optional description..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2 rounded-lg bg-[#593B2A] text-[#F5B82E] font-extrabold cursor-pointer disabled:opacity-60"
                >
                  Create Category
                </button>
              </form>
            )}

            <div
              className={`${
                canDelete ? 'lg:col-span-8' : 'lg:col-span-12'
              } bg-white rounded-xl border border-[#EADBC2] overflow-hidden`}
            >
              <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
                  <FolderTree className="w-4 h-4 text-[#593B2A]" />
                  <span>Categories ({filteredCategories.length})</span>
                </h3>
                <span className="text-[11px] text-[#6F5643]">
                  Categories linked to products/services cannot be deleted.
                </span>
              </div>
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                    <tr>
                      <th className="py-2 px-4">Name / Group</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3 text-right">Order</th>
                      <th className="py-2 px-3 text-right">Listings</th>
                      <th className="py-2 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E3CC]">
                    {filteredCategories.map((c) => {
                      const usageCount = c._count.products + c._count.services;
                      return (
                        <tr key={c.id} className="hover:bg-[#FFFDF8]">
                          <td className="py-2.5 px-4">
                            <p className="font-bold text-[#382619]">{c.name}</p>
                            <p className="text-[11px] text-[#6F5643]">{c.groupName}</p>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded bg-[#FFF4D6] text-[#593B2A] text-[10px] font-bold">
                              {c.type}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {c.sortOrder}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {usageCount}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {canDelete && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingCat({
                                      id: c.id,
                                      name: c.name,
                                      groupName: c.groupName,
                                      sortOrder: String(c.sortOrder),
                                    })
                                  }
                                  className="px-2 py-1 rounded border border-[#EADBC2] hover:bg-[#FFF4D6] text-[#593B2A] font-bold cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    apiUpdateAdminCategory(c.id, { isActive: !c.isActive })
                                      .then((msg) => {
                                        onNotify('success', msg);
                                        return onRefresh();
                                      })
                                      .catch((err) =>
                                        onNotify(
                                          'error',
                                          err instanceof Error ? err.message : 'Update failed.'
                                        )
                                      )
                                  }
                                  className={`px-2 py-1 rounded font-bold cursor-pointer ${
                                    c.isActive
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : 'bg-stone-100 text-stone-700 border border-stone-300'
                                  }`}
                                >
                                  {c.isActive ? 'Active' : 'Disabled'}
                                </button>
                                <button
                                  type="button"
                                  disabled={usageCount > 0}
                                  title={
                                    usageCount > 0
                                      ? 'Cannot delete category with active listings'
                                      : 'Safe delete unused category'
                                  }
                                  onClick={() =>
                                    onConfirmAction({
                                      title: `Delete Category "${c.name}"?`,
                                      message: `This unused category will be permanently deleted from PostgreSQL and recorded in AdminAuditLog.`,
                                      confirmLabel: 'Delete Category',
                                      destructive: true,
                                      onConfirm: async () => {
                                        const msg = await apiDeleteAdminCategory(c.id);
                                        onNotify('success', msg);
                                        await onRefresh();
                                      },
                                    })
                                  }
                                  className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Supported Locations Section */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {canDelete && (
              <form
                onSubmit={handleCreateLocation}
                className="lg:col-span-4 bg-white rounded-xl border border-[#EADBC2] p-4 space-y-3 text-xs h-fit"
              >
                <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#593B2A]" />
                  <span>Add Supported Location</span>
                </h3>
                <input
                  type="text"
                  required
                  value={newLoc.province}
                  onChange={(e) => setNewLoc({ ...newLoc, province: e.target.value })}
                  placeholder="Province (e.g. Punjab)"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
                <input
                  type="text"
                  required
                  value={newLoc.city}
                  onChange={(e) => setNewLoc({ ...newLoc, city: e.target.value })}
                  placeholder="City (e.g. Lahore)"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
                <input
                  type="text"
                  required
                  value={newLoc.areaName}
                  onChange={(e) => setNewLoc({ ...newLoc, areaName: e.target.value })}
                  placeholder="Area / Neighborhood"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2 rounded-lg bg-[#593B2A] text-[#F5B82E] font-extrabold cursor-pointer disabled:opacity-60"
                >
                  Add Location
                </button>
              </form>
            )}

            <div
              className={`${
                canDelete ? 'lg:col-span-8' : 'lg:col-span-12'
              } bg-white rounded-xl border border-[#EADBC2] overflow-hidden`}
            >
              <div className="px-4 py-3 border-b border-[#F0E3CC]">
                <h3 className="text-sm font-extrabold text-[#382619]">
                  Supported Locations ({locations.length})
                </h3>
              </div>
              <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                    <tr>
                      <th className="py-2 px-4">Province</th>
                      <th className="py-2 px-3">City</th>
                      <th className="py-2 px-3">Area</th>
                      <th className="py-2 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E3CC]">
                    {locations.map((loc) => (
                      <tr key={loc.id} className="hover:bg-[#FFFDF8]">
                        <td className="py-2 px-4 text-[#6F5643]">{loc.province}</td>
                        <td className="py-2 px-3 font-bold text-[#382619]">{loc.city}</td>
                        <td className="py-2 px-3 text-[#382619]">{loc.areaName}</td>
                        <td className="py-2 px-4 text-right">
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() =>
                                apiUpdateAdminLocation(loc.id, { isEnabled: !loc.isEnabled })
                                  .then((msg) => {
                                    onNotify('success', msg);
                                    return onRefresh();
                                  })
                                  .catch((err) =>
                                    onNotify(
                                      'error',
                                      err instanceof Error ? err.message : 'Location update failed.'
                                    )
                                  )
                              }
                              className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                loc.isEnabled
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-stone-100 text-stone-700 border border-stone-300'
                              }`}
                            >
                              {loc.isEnabled ? 'Enabled' : 'Disabled'}
                            </button>
                          ) : (
                            <span>{loc.isEnabled ? 'Enabled' : 'Disabled'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {editProduct && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProductEdit}
            className="bg-white rounded-2xl border border-[#EADBC2] w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Edit Permitted Product Info</h3>
              <button
                type="button"
                onClick={() => setEditProduct(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <input
                type="text"
                required
                value={editProduct.title}
                onChange={(e) => setEditProduct({ ...editProduct, title: e.target.value })}
                placeholder="Product Title"
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  value={editProduct.price}
                  onChange={(e) => setEditProduct({ ...editProduct, price: e.target.value })}
                  placeholder="Price (PKR)"
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5] font-mono"
                />
                <input
                  type="number"
                  required
                  min={0}
                  value={editProduct.stock}
                  onChange={(e) => setEditProduct({ ...editProduct, stock: e.target.value })}
                  placeholder="Stock"
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5] font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={editProduct.condition}
                  onChange={(e) =>
                    setEditProduct({ ...editProduct, condition: e.target.value as 'NEW' | 'USED' })
                  }
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white"
                >
                  <option value="NEW">NEW</option>
                  <option value="USED">USED</option>
                </select>
                <select
                  value={editProduct.badge}
                  onChange={(e) => setEditProduct({ ...editProduct, badge: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white"
                >
                  <option value="">No Feature Badge</option>
                  <option value="HOT">HOT</option>
                  <option value="BEST_DEAL">BEST DEAL</option>
                  <option value="DISCOUNT_20">20% OFF</option>
                  <option value="NEW">NEW</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={editProduct.city}
                  onChange={(e) => setEditProduct({ ...editProduct, city: e.target.value })}
                  placeholder="City"
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
                <input
                  type="text"
                  required
                  value={editProduct.area}
                  onChange={(e) => setEditProduct({ ...editProduct, area: e.target.value })}
                  placeholder="Area"
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
              </div>
              <input
                type="text"
                required
                value={editProduct.reason}
                onChange={(e) => setEditProduct({ ...editProduct, reason: e.target.value })}
                placeholder="Audit reason for edit..."
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditProduct(null)}
                  className="px-4 py-2 rounded-lg border border-[#EADBC2] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#593B2A] text-[#F5B82E] font-extrabold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Edit Service Modal */}
      {editService && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveServiceEdit}
            className="bg-white rounded-2xl border border-[#EADBC2] w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Edit Permitted Service Info</h3>
              <button
                type="button"
                onClick={() => setEditService(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <input
                type="text"
                required
                value={editService.title}
                onChange={(e) => setEditService({ ...editService, title: e.target.value })}
                placeholder="Service Title"
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  value={editService.startingPrice}
                  onChange={(e) =>
                    setEditService({ ...editService, startingPrice: e.target.value })
                  }
                  placeholder="Starting Price (PKR)"
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5] font-mono"
                />
                <select
                  value={editService.availability}
                  onChange={(e) =>
                    setEditService({
                      ...editService,
                      availability: e.target.value as
                        | 'AVAILABLE_TODAY'
                        | 'SAME_DAY_VISIT'
                        | 'WEEKEND_AVAILABLE',
                    })
                  }
                  className="px-2.5 py-2 rounded-lg border border-[#D8C5A5] bg-white"
                >
                  <option value="AVAILABLE_TODAY">Available Today</option>
                  <option value="SAME_DAY_VISIT">Same Day Visit</option>
                  <option value="WEEKEND_AVAILABLE">Weekend Available</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={editService.workingHours}
                onChange={(e) => setEditService({ ...editService, workingHours: e.target.value })}
                placeholder="Working Hours"
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={editService.city}
                  onChange={(e) => setEditService({ ...editService, city: e.target.value })}
                  placeholder="City"
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
                <input
                  type="text"
                  required
                  value={editService.primaryArea}
                  onChange={(e) => setEditService({ ...editService, primaryArea: e.target.value })}
                  placeholder="Primary Area"
                  className="px-3 py-2 rounded-lg border border-[#D8C5A5]"
                />
              </div>
              <input
                type="text"
                required
                value={editService.reason}
                onChange={(e) => setEditService({ ...editService, reason: e.target.value })}
                placeholder="Audit reason for edit..."
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditService(null)}
                  className="px-4 py-2 rounded-lg border border-[#EADBC2] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#593B2A] text-[#F5B82E] font-extrabold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Service'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Reject Listing With Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleRejectSubmit}
            className="bg-white rounded-2xl border border-[#EADBC2] w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Reject / Flag Listing</h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-[#382619]">
                Listing: <strong>{rejectTarget.title}</strong>
              </p>
              <textarea
                required
                minLength={5}
                rows={3}
                value={rejectTarget.reason}
                onChange={(e) => setRejectTarget({ ...rejectTarget, reason: e.target.value })}
                placeholder="Enter clear moderation rejection reason..."
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 rounded-lg border border-[#EADBC2] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-red-700 text-white font-extrabold cursor-pointer"
                >
                  {saving ? 'Flagging...' : 'Confirm Rejection'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Edit Category Modal */}
      {editingCat && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCategoryEdit}
            className="bg-white rounded-2xl border border-[#EADBC2] w-full max-w-sm overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Edit Category &amp; Sort Order</h3>
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <input
                type="text"
                required
                value={editingCat.name}
                onChange={(e) => setEditingCat({ ...editingCat, name: e.target.value })}
                placeholder="Category name"
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
              />
              <input
                type="text"
                required
                value={editingCat.groupName}
                onChange={(e) => setEditingCat({ ...editingCat, groupName: e.target.value })}
                placeholder="Group name"
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5]"
              />
              <div>
                <label className="block font-bold text-[#382619] mb-1">Display Sort Order</label>
                <input
                  type="number"
                  min={0}
                  value={editingCat.sortOrder}
                  onChange={(e) => setEditingCat({ ...editingCat, sortOrder: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCat(null)}
                  className="px-4 py-2 rounded-lg border border-[#EADBC2] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#593B2A] text-[#F5B82E] font-extrabold cursor-pointer"
                >
                  Save Category
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* PRODUCT DETAILS INSPECTION MODAL */}
      {inspectProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setInspectProduct(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#EADBC2] max-w-lg w-full shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Package className="w-4 h-4 text-[#F5B82E] shrink-0" />
                <h4 className="font-bold text-sm truncate">Product Details</h4>
              </div>
              <button
                type="button"
                onClick={() => setInspectProduct(null)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="flex gap-3.5 items-start">
                {inspectProduct.primaryImage ?? inspectProduct.primaryImageUrl ? (
                  <img
                    src={(inspectProduct.primaryImage ?? inspectProduct.primaryImageUrl)!}
                    alt={inspectProduct.title}
                    className="w-20 h-20 rounded-xl object-cover border border-[#EADBC2] shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-[#FFF4D6] flex items-center justify-center shrink-0">
                    <Package className="w-6 h-6 text-[#593B2A]" />
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <h5 className="font-extrabold text-sm text-[#382619]">{inspectProduct.title}</h5>
                  <p className="font-mono font-extrabold text-[#593B2A]">
                    PKR {inspectProduct.price.toLocaleString('en-PK')} · Stock: {inspectProduct.stock}{' '}
                    · {inspectProduct.condition}
                  </p>
                  <span
                    className={`inline-flex px-2 py-0.5 rounded border text-[10px] font-extrabold ${statusTone(
                      inspectProduct.status,
                      inspectProduct.moderationStatus
                    )}`}
                  >
                    {inspectProduct.status} · {inspectProduct.moderationStatus}
                  </span>
                </div>
              </div>

              {inspectProduct.description && (
                <div className="rounded-xl bg-[#FFF9ED] border border-[#EADBC2] p-3">
                  <p className="font-bold text-[#593B2A] mb-1">Description</p>
                  <p className="text-[#382619] leading-relaxed whitespace-pre-line">
                    {inspectProduct.description}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#F0E3CC] p-3">
                <div>
                  <p className="text-[11px] text-[#6F5643]">Seller</p>
                  <p className="font-bold text-[#382619]">{inspectProduct.owner.fullName}</p>
                  <p className="text-[11px] text-[#6F5643]">{inspectProduct.owner.email}</p>
                  {inspectProduct.owner.phone && (
                    <p className="text-[11px] text-[#6F5643]">{inspectProduct.owner.phone}</p>
                  )}
                </div>
                <div>
                  <p className="text-[11px] text-[#6F5643]">Category &amp; Location</p>
                  <p className="font-bold text-[#382619]">{inspectProduct.category.name}</p>
                  <p className="text-[11px] text-[#6F5643]">
                    {inspectProduct.area}, {inspectProduct.city}, {inspectProduct.province}
                  </p>
                  <p className="text-[10px] text-[#8C7055] mt-1">
                    Created: {new Date(inspectProduct.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#F0E3CC]">
                <button
                  type="button"
                  onClick={() => {
                    const targetId = inspectProduct.id;
                    setInspectProduct(null);
                    void runProductAction(targetId, {
                      status: 'ACTIVE',
                      moderationStatus: 'APPROVED',
                      reason: 'Approved by administrator',
                    });
                  }}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  Approve &amp; Activate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectProduct;
                    setInspectProduct(null);
                    setRejectTarget({
                      kind: 'product',
                      id: target.id,
                      title: target.title,
                      reason: '',
                    });
                  }}
                  className="px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold cursor-pointer"
                >
                  Flag / Reject
                </button>
                <button
                  type="button"
                  onClick={() => setInspectProduct(null)}
                  className="px-3.5 py-2 rounded-lg border border-[#EADBC2] font-bold text-[#593B2A] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
