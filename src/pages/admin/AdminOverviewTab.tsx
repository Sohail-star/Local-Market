import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Briefcase,
  CalendarCheck,
  Clock,
  Download,
  Flag,
  FolderTree,
  Package,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import { AdminAnalyticsData, AdminOverviewData } from '../../services/adminControlApi';

interface AdminOverviewTabProps {
  overview: AdminOverviewData | null;
  analytics: AdminAnalyticsData | null;
  rangeDays: number;
  onRangeDaysChange: (days: number) => void;
  loading: boolean;
  onNavigateTab: (tab: string) => void;
}

const formatPkr = (value: number) => `PKR ${Math.round(value).toLocaleString('en-PK')}`;

const MiniTrendChart: React.FC<{
  title: string;
  subtitle: string;
  data: Array<{ label: string; value: number }>;
  barColor: string;
  accentBg: string;
  totalLabel: string;
}> = ({ title, subtitle, data, barColor, accentBg, totalLabel }) => {
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((sum, d) => sum + d.value, 0);
  // Compress to at most 18 visual bars for clean readability
  const bucketed = useMemo(() => {
    if (data.length <= 18) return data;
    const step = Math.ceil(data.length / 18);
    const result: Array<{ label: string; value: number }> = [];
    for (let i = 0; i < data.length; i += step) {
      const slice = data.slice(i, i + step);
      result.push({
        label: slice[0].label,
        value: slice.reduce((acc, item) => acc + item.value, 0),
      });
    }
    return result;
  }, [data]);
  const bucketMax = Math.max(1, ...bucketed.map((d) => d.value));

  return (
    <div className="bg-white rounded-xl border border-[#EADBC2] p-4 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h4 className="text-sm font-extrabold text-[#382619]">{title}</h4>
          <p className="text-[11px] text-[#6F5643] mt-0.5">{subtitle}</p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-lg text-xs font-extrabold tabular-nums shrink-0 ${accentBg}`}
        >
          {total.toLocaleString('en-PK')} {totalLabel}
        </span>
      </div>

      <div className="h-32 flex items-end gap-1 pt-2 border-b border-[#F0E3CC]">
        {bucketed.map((point) => {
          const pct = Math.max(point.value > 0 ? 10 : 3, Math.round((point.value / bucketMax) * 100));
          return (
            <div
              key={point.label}
              title={`${point.label}: ${point.value}`}
              className="flex-1 h-full flex items-end group relative"
            >
              <div
                className={`w-full rounded-t-sm transition-all ${barColor} ${
                  point.value === 0 ? 'opacity-20' : 'opacity-90 group-hover:opacity-100'
                }`}
                style={{ height: `${pct}%` }}
              />
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[10px] text-[#8C7055] mt-2 font-mono tabular-nums">
        <span>{bucketed[0]?.label ?? ''}</span>
        <span>Peak: {maxVal}/day</span>
        <span>{bucketed[bucketed.length - 1]?.label ?? ''}</span>
      </div>
    </div>
  );
};

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  overview,
  analytics,
  rangeDays,
  onRangeDaysChange,
  loading,
  onNavigateTab,
}) => {
  const kpis = overview?.kpis;

  const kpiCards = [
    {
      label: 'Total Registered Users',
      value: kpis?.totalUsers ?? 0,
      icon: Users,
      tone: 'bg-[#FFF4D6] text-[#593B2A]',
      tab: 'users',
    },
    {
      label: 'Total Buyers',
      value: kpis?.totalBuyers ?? 0,
      icon: ShoppingBag,
      tone: 'bg-[#FFF9ED] text-[#593B2A]',
      tab: 'users',
    },
    {
      label: 'Total Sellers',
      value: kpis?.totalSellers ?? 0,
      icon: Store,
      tone: 'bg-[#FFF4D6] text-[#593B2A]',
      tab: 'users',
    },
    {
      label: 'Total Service Providers',
      value: kpis?.totalServiceProviders ?? 0,
      icon: Wrench,
      tone: 'bg-[#FFF9ED] text-[#593B2A]',
      tab: 'providers',
    },
    {
      label: 'Total Products',
      value: kpis?.totalProducts ?? 0,
      icon: Package,
      tone: 'bg-[#FFF4D6] text-[#593B2A]',
      tab: 'products',
    },
    {
      label: 'Pending Product Approvals',
      value: kpis?.pendingProductApprovals ?? 0,
      icon: Clock,
      tone:
        (kpis?.pendingProductApprovals ?? 0) > 0
          ? 'bg-amber-100 text-amber-900'
          : 'bg-[#FFF9ED] text-[#593B2A]',
      tab: 'products',
    },
    {
      label: 'Total Services',
      value: kpis?.totalServices ?? 0,
      icon: Briefcase,
      tone: 'bg-[#FFF4D6] text-[#593B2A]',
      tab: 'services',
    },
    {
      label: 'Total Orders',
      value: kpis?.totalOrders ?? 0,
      icon: ShoppingCart,
      tone: 'bg-[#FFF9ED] text-[#593B2A]',
      tab: 'orders',
    },
    {
      label: 'Total Bookings',
      value: kpis?.totalBookings ?? 0,
      icon: CalendarCheck,
      tone: 'bg-[#FFF4D6] text-[#593B2A]',
      tab: 'bookings',
    },
    {
      label: 'Total Categories',
      value: kpis?.totalCategories ?? 0,
      icon: FolderTree,
      tone: 'bg-[#FFF9ED] text-[#593B2A]',
      tab: 'taxonomy',
    },
    {
      label: 'Active Administrators',
      value: kpis?.activeAdministrators ?? 0,
      icon: ShieldCheck,
      tone: 'bg-[#593B2A] text-[#F5B82E]',
      tab: 'admins',
    },
    {
      label: 'Reported Listings',
      value: kpis?.reportedListings ?? 0,
      icon: Flag,
      tone:
        (kpis?.reportedListings ?? 0) > 0
          ? 'bg-red-100 text-red-800'
          : 'bg-[#FFF9ED] text-[#593B2A]',
      tab: 'reports',
    },
  ];

  const handleExportCsv = () => {
    if (!analytics) return;
    const headers = ['Date', 'New Users', 'New Products', 'New Services', 'Orders', 'Order Value (PKR)', 'Service Bookings'];
    const rows = analytics.dailySeries.map((d) => [
      d.date,
      d.users,
      d.products,
      d.services,
      d.orders,
      d.orderValuePkr,
      d.bookings,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `localmarket-analytics-${rangeDays}d.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !overview) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
        {Array.from({ length: 12 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 rounded-xl bg-white border border-[#EADBC2] animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 12 Real-DB KPI Cards */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#382619]">
              Platform Live Overview
            </h2>
            <p className="text-xs text-[#6F5643]">
              Real-time metrics queried directly from LocalMarket PostgreSQL.
            </p>
          </div>
          {overview?.generatedAt && (
            <span className="text-[11px] font-mono text-[#6F5643] tabular-nums">
              Updated {new Date(overview.generatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => onNavigateTab(card.tab)}
                className="text-left bg-white rounded-xl border border-[#EADBC2] hover:border-[#F5B82E] p-4 transition-colors cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-bold text-[#6F5643] leading-snug">
                    {card.label}
                  </p>
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${card.tone}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                </div>
                <p className="mt-2.5 text-2xl font-extrabold text-[#382619] tabular-nums">
                  {card.value.toLocaleString('en-PK')}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Analytics Controls Header */}
      <div className="bg-white rounded-xl border border-[#EADBC2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#FFF4D6] text-[#593B2A] flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#382619]">
              Marketplace Growth &amp; Activity Analytics
            </h3>
            <p className="text-[11px] text-[#6F5643]">
              Verified PostgreSQL records across registrations, listings, orders, bookings, and reports.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#EADBC2] bg-[#FFF9ED] p-0.5">
            {[7, 14, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onRangeDaysChange(d)}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                  rangeDays === d
                    ? 'bg-[#593B2A] text-[#F5B82E]'
                    : 'text-[#593B2A] hover:bg-white'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!analytics}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5B82E] hover:bg-[#E5A71D] disabled:opacity-50 text-[#382619] text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Growth Charts */}
      {analytics && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <MiniTrendChart
              title="User Registration Growth"
              subtitle={`New accounts registered over the last ${rangeDays} days`}
              data={analytics.dailySeries.map((d) => ({ label: d.date, value: d.users }))}
              barColor="bg-[#593B2A]"
              accentBg="bg-[#FFF4D6] text-[#593B2A]"
              totalLabel="users"
            />
            <MiniTrendChart
              title="Product Listing Growth"
              subtitle={`New product listings published over the last ${rangeDays} days`}
              data={analytics.dailySeries.map((d) => ({ label: d.date, value: d.products }))}
              barColor="bg-[#F5B82E]"
              accentBg="bg-[#FFF4D6] text-[#593B2A]"
              totalLabel="products"
            />
            <MiniTrendChart
              title="Orders Overview"
              subtitle={`Marketplace product orders placed over the last ${rangeDays} days`}
              data={analytics.dailySeries.map((d) => ({ label: d.date, value: d.orders }))}
              barColor="bg-[#16A34A]"
              accentBg="bg-emerald-50 text-emerald-800"
              totalLabel="orders"
            />
            <MiniTrendChart
              title="Service Booking Trends"
              subtitle={`Service provider bookings scheduled over the last ${rangeDays} days`}
              data={analytics.dailySeries.map((d) => ({ label: d.date, value: d.bookings }))}
              barColor="bg-[#D97706]"
              accentBg="bg-amber-50 text-amber-800"
              totalLabel="bookings"
            />
          </div>

          {/* Verified Order Activity & Category Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Marketplace Order Volume & Communication Activity */}
            <div className="bg-white rounded-xl border border-[#EADBC2] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#593B2A]" />
                <h4 className="text-sm font-extrabold text-[#382619]">
                  Verified Order &amp; Chat Activity
                </h4>
              </div>

              <div className="rounded-lg bg-[#FFF9ED] border border-[#EADBC2] p-3">
                <p className="text-[11px] font-bold text-[#6F5643]">
                  Recorded Non-Cancelled Order Volume
                </p>
                <p className="text-xl font-extrabold text-[#382619] tabular-nums mt-0.5">
                  {formatPkr(analytics.marketplaceActivity.nonCancelledOrderVolumePkr)}
                </p>
                <p className="text-[11px] text-[#6F5643] mt-1">
                  Across{' '}
                  <strong className="tabular-nums">
                    {analytics.marketplaceActivity.nonCancelledOrdersCount}
                  </strong>{' '}
                  recorded order(s).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="rounded-lg border border-[#EADBC2] p-2.5">
                  <p className="text-[11px] text-[#6F5643] font-semibold">Conversations</p>
                  <p className="text-lg font-extrabold text-[#382619] tabular-nums">
                    {analytics.marketplaceActivity.totalConversations}
                  </p>
                </div>
                <div className="rounded-lg border border-[#EADBC2] p-2.5">
                  <p className="text-[11px] text-[#6F5643] font-semibold">Messages Sent</p>
                  <p className="text-lg font-extrabold text-[#382619] tabular-nums">
                    {analytics.marketplaceActivity.totalMessages}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#6F5643] leading-relaxed bg-[#FFFDF8] border border-[#F0E3CC] rounded-lg p-2.5">
                {analytics.marketplaceActivity.volumeNote}
              </p>
            </div>

            {/* Product Category Performance */}
            <div className="bg-white rounded-xl border border-[#EADBC2] p-4 space-y-3">
              <h4 className="text-sm font-extrabold text-[#382619]">
                Top Product Categories
              </h4>
              <div className="space-y-2">
                {analytics.categoryPerformance.products.slice(0, 6).map((cat) => {
                  const maxCat = Math.max(
                    1,
                    ...analytics.categoryPerformance.products.map((c) => c.count)
                  );
                  const pct = Math.round((cat.count / maxCat) * 100);
                  return (
                    <div key={cat.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#382619] truncate pr-2">
                          {cat.name}
                        </span>
                        <span className="font-mono font-bold text-[#593B2A] tabular-nums">
                          {cat.count}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#FFF4D6] overflow-hidden">
                        <div
                          className="h-full bg-[#F5B82E] rounded-full"
                          style={{ width: `${Math.max(cat.count > 0 ? 6 : 0, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Service Category Performance */}
            <div className="bg-white rounded-xl border border-[#EADBC2] p-4 space-y-3">
              <h4 className="text-sm font-extrabold text-[#382619]">
                Top Service Categories
              </h4>
              <div className="space-y-2">
                {analytics.categoryPerformance.services.slice(0, 6).map((cat) => {
                  const maxCat = Math.max(
                    1,
                    ...analytics.categoryPerformance.services.map((c) => c.count)
                  );
                  const pct = Math.round((cat.count / maxCat) * 100);
                  return (
                    <div key={cat.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#382619] truncate pr-2">
                          {cat.name}
                        </span>
                        <span className="font-mono font-bold text-[#593B2A] tabular-nums">
                          {cat.count}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#F3E8D4] overflow-hidden">
                        <div
                          className="h-full bg-[#593B2A] rounded-full"
                          style={{ width: `${Math.max(cat.count > 0 ? 6 : 0, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Report Statistics & Recent Admin Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-[#EADBC2] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                  <span>Reports &amp; Moderation Status</span>
                </h4>
                <button
                  type="button"
                  onClick={() => onNavigateTab('reports')}
                  className="text-xs font-bold text-[#593B2A] hover:underline cursor-pointer"
                >
                  Open Reports Queue
                </button>
              </div>
              {analytics.reportStats.byStatus.length === 0 ? (
                <p className="text-xs text-[#6F5643] bg-[#FFF9ED] rounded-lg p-3 border border-[#EADBC2]">
                  No abuse reports filed yet in PostgreSQL.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {analytics.reportStats.byStatus.map((r) => (
                    <div
                      key={r.status}
                      className="rounded-lg border border-[#EADBC2] bg-[#FFFDF8] p-2.5 text-center"
                    >
                      <p className="text-[10px] font-bold text-[#6F5643]">{r.status}</p>
                      <p className="text-lg font-extrabold text-[#382619] tabular-nums mt-0.5">
                        {r.count}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#F0E3CC] grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="font-bold text-[#382619] mb-1">Orders by Status</p>
                  {analytics.ordersBreakdown.length === 0 ? (
                    <p className="text-[#6F5643]">No orders recorded yet.</p>
                  ) : (
                    analytics.ordersBreakdown.map((o) => (
                      <div key={o.status} className="flex justify-between py-0.5">
                        <span className="text-[#6F5643] truncate pr-2">
                          {o.status.replace(/_/g, ' ')}
                        </span>
                        <span className="font-mono font-bold text-[#382619] tabular-nums">
                          {o.count}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div>
                  <p className="font-bold text-[#382619] mb-1">Bookings by Status</p>
                  {analytics.bookingsBreakdown.length === 0 ? (
                    <p className="text-[#6F5643]">No bookings recorded yet.</p>
                  ) : (
                    analytics.bookingsBreakdown.map((b) => (
                      <div key={b.status} className="flex justify-between py-0.5">
                        <span className="text-[#6F5643] truncate pr-2">{b.status}</span>
                        <span className="font-mono font-bold text-[#382619] tabular-nums">
                          {b.count}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#EADBC2] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#593B2A]" />
                  <span>Recent Administrative Actions</span>
                </h4>
                <button
                  type="button"
                  onClick={() => onNavigateTab('audit')}
                  className="text-xs font-bold text-[#593B2A] hover:underline cursor-pointer"
                >
                  Full Audit Log
                </button>
              </div>
              <div className="divide-y divide-[#F0E3CC] max-h-60 overflow-y-auto">
                {(overview?.recentActivity ?? []).length === 0 ? (
                  <p className="text-xs text-[#6F5643] py-4">No audit activity recorded yet.</p>
                ) : (
                  overview!.recentActivity.map((item) => (
                    <div key={item.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-[#382619] truncate">
                          {item.action.replace(/_/g, ' ')}
                        </p>
                        <p className="text-[11px] text-[#6F5643] truncate">
                          {item.actorName} ({item.actorRoleCode}) · {item.targetType}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-[#8C7055] whitespace-nowrap shrink-0 tabular-nums">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
