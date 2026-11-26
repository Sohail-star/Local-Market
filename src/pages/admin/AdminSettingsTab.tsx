import React, { useEffect, useState } from 'react';
import { Lock, Save, Settings, ShieldCheck } from 'lucide-react';
import {
  PlatformSettingsData,
  apiSavePlatformSettings,
} from '../../services/adminControlApi';

interface AdminSettingsTabProps {
  initialSettings: PlatformSettingsData | null;
  lastUpdatedAt: string | null;
  lastUpdatedBy: { id: string; fullName: string; email: string } | null;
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

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  initialSettings,
  lastUpdatedAt,
  lastUpdatedBy,
  isSuperAdmin,
  onRefresh,
  onNotify,
  onConfirmAction,
}) => {
  const [form, setForm] = useState<PlatformSettingsData | null>(initialSettings);

  useEffect(() => {
    if (initialSettings) {
      setForm(initialSettings);
    }
  }, [initialSettings]);

  if (!form) {
    return (
      <div className="bg-white rounded-xl border border-[#EADBC2] p-8 text-center text-xs text-[#6F5643]">
        Loading platform settings from PostgreSQL...
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    onConfirmAction({
      title: 'Save Platform Settings?',
      message:
        'These global marketplace configuration settings will be persisted to PostgreSQL and recorded in the Admin Audit Log.',
      confirmLabel: 'Confirm & Save Settings',
      destructive: form.maintenanceMode || !form.userRegistrationEnabled,
      onConfirm: async () => {
        const msg = await apiSavePlatformSettings(form);
        onNotify('success', msg);
        await onRefresh();
      },
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="bg-white rounded-xl border border-[#EADBC2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#593B2A] text-[#F5B82E] flex items-center justify-center">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#382619]">
              Global Platform Settings
            </h3>
            <p className="text-[11px] text-[#6F5643]">
              Persisted in PostgreSQL (`platform_settings`). Server secrets and database credentials
              are never exposed here.
            </p>
          </div>
        </div>
        {!isSuperAdmin ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
            <Lock className="w-3.5 h-3.5" />
            <span>Read-Only (SUPER_ADMIN required to save)</span>
          </span>
        ) : (
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#593B2A] hover:bg-[#3B2518] text-[#F5B82E] text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Platform Settings</span>
          </button>
        )}
      </div>

      {lastUpdatedAt && (
        <p className="text-[11px] text-[#6F5643] font-mono">
          Last updated {new Date(lastUpdatedAt).toLocaleString()}
          {lastUpdatedBy ? ` by ${lastUpdatedBy.fullName} (${lastUpdatedBy.email})` : ''}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        {/* Brand & Contact */}
        <div className="bg-white rounded-xl border border-[#EADBC2] p-5 space-y-3.5">
          <h4 className="font-extrabold text-[#382619] text-sm border-b border-[#F0E3CC] pb-2">
            Brand &amp; Contact Information
          </h4>
          <div>
            <label className="block font-bold text-[#382619] mb-1">Website Name</label>
            <input
              type="text"
              required
              disabled={!isSuperAdmin}
              value={form.websiteName}
              onChange={(e) => setForm({ ...form, websiteName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] disabled:bg-[#FAF6EE]"
            />
          </div>
          <div>
            <label className="block font-bold text-[#382619] mb-1">Platform Tagline</label>
            <input
              type="text"
              required
              disabled={!isSuperAdmin}
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] disabled:bg-[#FAF6EE]"
            />
          </div>
          <div>
            <label className="block font-bold text-[#382619] mb-1">
              Logo URL (optional https:// or /path)
            </label>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={form.logoUrl}
              onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
              placeholder="Leave blank to use default LocalMarket emblem"
              className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] disabled:bg-[#FAF6EE]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#382619] mb-1">Support Email</label>
              <input
                type="email"
                required
                disabled={!isSuperAdmin}
                value={form.supportEmail}
                onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] disabled:bg-[#FAF6EE]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#382619] mb-1">Contact Phone</label>
              <input
                type="text"
                required
                disabled={!isSuperAdmin}
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] disabled:bg-[#FAF6EE]"
              />
            </div>
          </div>
        </div>

        {/* Moderation, Registration & Maintenance */}
        <div className="bg-white rounded-xl border border-[#EADBC2] p-5 space-y-3.5">
          <h4 className="font-extrabold text-[#382619] text-sm border-b border-[#F0E3CC] pb-2 inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#593B2A]" />
            <span>Moderation, Access &amp; Maintenance</span>
          </h4>

          {[
            {
              key: 'productModerationRequired' as const,
              title: 'Require Product Moderation Approval',
              desc: 'Hold new product listings for administrator moderation review before publishing.',
            },
            {
              key: 'serviceModerationRequired' as const,
              title: 'Require Service Moderation Approval',
              desc: 'Hold new service provider listings for administrator approval before publishing.',
            },
            {
              key: 'userRegistrationEnabled' as const,
              title: 'Enable Public User Registration',
              desc: 'Allow new marketplace buyers, sellers, and service providers to sign up.',
            },
            {
              key: 'inAppNotificationsEnabled' as const,
              title: 'Enable In-App Notifications',
              desc: 'Allow order, booking, and administrative announcements inside user dashboards.',
            },
            {
              key: 'maintenanceMode' as const,
              title: 'Platform Maintenance Mode',
              desc: 'Flag maintenance status for planned operational windows.',
            },
          ].map((toggle) => (
            <label
              key={toggle.key}
              className="flex items-start justify-between gap-3 rounded-lg border border-[#EADBC2] bg-[#FFFDF8] p-3 cursor-pointer"
            >
              <div>
                <p className="font-bold text-[#382619]">{toggle.title}</p>
                <p className="text-[11px] text-[#6F5643] mt-0.5">{toggle.desc}</p>
              </div>
              <input
                type="checkbox"
                disabled={!isSuperAdmin}
                checked={form[toggle.key]}
                onChange={(e) => setForm({ ...form, [toggle.key]: e.target.checked })}
                className="w-4 h-4 accent-[#593B2A] mt-0.5 shrink-0"
              />
            </label>
          ))}
        </div>

        {/* Maintenance Message & Marketplace Policies */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-[#EADBC2] p-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-[#382619] mb-1">
              Maintenance Notice Message
            </label>
            <textarea
              rows={3}
              required
              disabled={!isSuperAdmin}
              value={form.maintenanceMessage}
              onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] disabled:bg-[#FAF6EE]"
            />
          </div>
          <div>
            <label className="block font-bold text-[#382619] mb-1">
              Marketplace Policies Summary
            </label>
            <textarea
              rows={3}
              required
              disabled={!isSuperAdmin}
              value={form.marketplacePolicySummary}
              onChange={(e) => setForm({ ...form, marketplacePolicySummary: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#D8C5A5] disabled:bg-[#FAF6EE]"
            />
          </div>
        </div>
      </div>
    </form>
  );
};
