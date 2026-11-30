import React, { useMemo, useState } from 'react';
import { Download, History, Shield, Sliders } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDateTime, toBengaliDigits } from '../i18n/bn';
import { fetchAllCollectionsForBackup } from '../services/transportService';
import type { PortalSettings, UserRole, VehicleType } from '../types';

export function SettingsPage() {
  const { isAdmin, isDemoMode } = useAuth();
  const {
    settings,
    users,
    auditLog,
    people,
    vehicles,
    students,
    feedback,
    incidents,
    updateSettings,
    updateUserAccount,
  } = useTransportData();
  const { showToast } = useToast();

  const [form, setForm] = useState<PortalSettings>(settings);
  const [auditFilter, setAuditFilter] = useState('all');
  const [saving, setSaving] = useState(false);

  const filteredAudit = useMemo(() => {
    if (auditFilter === 'all') return auditLog;
    return auditLog.filter((a) => a.entityType === auditFilter);
  }, [auditLog, auditFilter]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateSettings({ ...form, updatedAt: new Date().toISOString() });
      showToast(bn.toasts.saved);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'সংরক্ষণে সমস্যা হয়েছে', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBackupJson = async () => {
    try {
      const payload = isDemoMode
        ? { people, vehicles, students, feedback, incidents, auditLog, settings }
        : await fetchAllCollectionsForBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `madrasa-transport-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('সম্পূর্ণ ডেটা JSON ব্যাকআপ ডাউনলোড হয়েছে');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ব্যাকআপ ব্যর্থ', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {bn.nav.settings}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            সিস্টেম কনফিগারেশন, ব্যবহারকারী ভূমিকা ও অডিট লগ
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={handleBackupJson}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-4 w-4" />
            <span>সম্পূর্ণ ডেটা ব্যাকআপ (JSON)</span>
          </button>
        )}
      </div>

      {/* Portal Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <Sliders className="h-4 w-4 text-emerald-700" />
          <h2 className="text-base font-semibold">মাদরাসা ও সতর্কতা সেটিংস</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium">মাদরাসার নাম (প্রিন্টে প্রদর্শিত)</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.madrasaName}
              onChange={(e) => setForm({ ...form, madrasaName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">ঠিকানা</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.madrasaAddress || ''}
              onChange={(e) => setForm({ ...form, madrasaAddress: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">অফিস ফোন</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.madrasaPhone || ''}
              onChange={(e) => setForm({ ...form, madrasaPhone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              কত দিন আগে মেয়াদ সতর্কতা দেখাবে (দিন)
            </label>
            <input
              type="number"
              min={1}
              max={180}
              disabled={!isAdmin}
              value={form.warningThresholdDays}
              onChange={(e) =>
                setForm({ ...form, warningThresholdDays: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">শিক্ষাবর্ষ</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.academicYear || ''}
              onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={form.autoSuspendOnExpiry}
                onChange={(e) =>
                  setForm({ ...form, autoSuspendOnExpiry: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-emerald-700"
              />
              <span>ফিটনেস বা লাইসেন্স মেয়াদোত্তীর্ণ হলে গেট পাস স্বয়ংক্রিয় স্থগিত করুন</span>
            </label>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
            গাড়ির ধরন অনুযায়ী ডিফল্ট আসন সংখ্যা:
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {(Object.keys(bn.vehicleTypes) as VehicleType[]).map((t) => (
              <div key={t}>
                <label className="mb-1 block text-[11px] text-slate-500">
                  {bn.vehicleTypes[t]}
                </label>
                <input
                  type="number"
                  min={1}
                  max={80}
                  disabled={!isAdmin}
                  value={form.defaultCapacities[t] ?? 6}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      defaultCapacities: {
                        ...form.defaultCapacities,
                        [t]: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            ))}
          </div>
        </div>

        {isAdmin && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] rounded-lg bg-emerald-800 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : bn.app.save}
            </button>
          </div>
        )}
      </form>

      {/* User Management (Admin only) */}
      {isAdmin && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <Shield className="h-4 w-4 text-emerald-700" />
            <h2 className="text-base font-semibold">ব্যবহারকারী ও ভূমিকা (Role) ব্যবস্থাপনা</h2>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            নতুন ব্যবহারকারী গুগল বা ইমেইল দিয়ে লগইন করলে স্বয়ংক্রিয়ভাবে তালিকায় যুক্ত হবেন এবং ডিফল্টভাবে "গেট গার্ড / দর্শক" ভূমিকা পাবেন। এখান থেকে আপনি ভূমিকা পরিবর্তন করতে পারবেন।
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold dark:border-slate-800 dark:bg-slate-800/50">
                  <th className="px-3 py-2.5">নাম</th>
                  <th className="px-3 py-2.5">ইমেইল</th>
                  <th className="px-3 py-2.5">ভূমিকা (Role)</th>
                  <th className="px-3 py-2.5">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="px-3 py-2.5 font-medium">{u.displayName}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{u.email}</td>
                    <td className="px-3 py-2.5">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          updateUserAccount({
                            ...u,
                            role: e.target.value as UserRole,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="admin">{bn.roles.admin}</option>
                        <option value="staff">{bn.roles.staff}</option>
                        <option value="viewer">{bn.roles.viewer}</option>
                      </select>
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateUserAccount({
                            ...u,
                            disabled: !u.disabled,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className={`rounded px-2.5 py-1 text-xs font-medium ${
                          u.disabled
                            ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                            : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        }`}
                      >
                        {u.disabled ? 'নিষ্ক্রিয় (সক্রিয় করুন)' : 'সক্রিয়'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Log Viewer */}
      {isAdmin && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-emerald-700" />
              <h2 className="text-base font-semibold">
                অডিট লগ ({toBengaliDigits(filteredAudit.length)}টি রেকর্ড)
              </h2>
            </div>
            <select
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="all">সকল ধরন</option>
              <option value="vehicle">গাড়ি</option>
              <option value="person">চালক/মালিক</option>
              <option value="student">শিক্ষার্থী</option>
              <option value="feedback">মতামত</option>
              <option value="incident">ঘটনা</option>
              <option value="settings">সেটিংস</option>
            </select>
          </div>
          <div className="mt-3 max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {filteredAudit.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">{bn.app.noData}</p>
            ) : (
              filteredAudit.slice(0, 50).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {log.actorName || log.actorUid}
                    </span>{' '}
                    · <span className="font-medium text-emerald-700">{log.action}</span> ·{' '}
                    <span className="text-slate-500">
                      {log.entityType} ({log.entityId})
                    </span>
                  </div>
                  <span className="text-slate-400">{formatBnDateTime(log.timestamp)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
