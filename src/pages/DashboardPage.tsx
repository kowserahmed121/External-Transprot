import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Database,
  Phone,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDate, toBengaliDigits } from '../i18n/bn';
import { evaluateVehicleValidity, isOverCapacity } from '../lib/validity';
import { DashboardSkeleton } from '../components/Skeletons';
import { ValidityBadge, VehicleStatusBadge } from '../components/StatusBadge';
import type { VehicleType } from '../types';

export function DashboardPage() {
  const { canWrite } = useAuth();
  const {
    vehicles,
    people,
    students,
    feedback,
    incidents,
    publicApplications,
    settings,
    loading,
    loadDemoData,
    runExpirySweep,
  } = useTransportData();
  const { showToast } = useToast();
  const [seeding, setSeeding] = useState(false);

  const activeVehiclesList = useMemo(
    () => vehicles.filter((v) => !v.archived),
    [vehicles]
  );

  const activeStudentsList = useMemo(
    () => students.filter((s) => !s.archived),
    [students]
  );

  const studentCountsByVehicle = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of activeStudentsList) {
      if (s.vehicleId) {
        map[s.vehicleId] = (map[s.vehicleId] || 0) + 1;
      }
    }
    return map;
  }, [activeStudentsList]);

  const enriched = useMemo(() => {
    return activeVehiclesList.map((v) => {
      const driver = people.find((p) => p.id === v.driverId);
      const validity = evaluateVehicleValidity(v, driver, {
        thresholdDays: settings.warningThresholdDays,
      });
      const studentCount = studentCountsByVehicle[v.id] || 0;
      const overcap = isOverCapacity(v, studentCount);
      return { vehicle: v, driver, validity, studentCount, overcap };
    });
  }, [activeVehiclesList, people, settings.warningThresholdDays, studentCountsByVehicle]);

  const metrics = useMemo(() => {
    const total = enriched.length;
    const active = enriched.filter((e) => e.vehicle.status === 'active').length;
    const valid = enriched.filter((e) => e.validity.overallStatus === 'valid').length;
    const expiring = enriched.filter((e) => e.validity.overallStatus === 'expiring').length;
    const expired = enriched.filter((e) => e.validity.overallStatus === 'expired').length;
    const suspended = enriched.filter((e) => e.vehicle.status === 'suspended').length;
    const assignedStudents = activeStudentsList.filter((s) => Boolean(s.vehicleId)).length;
    return { total, active, valid, expiring, expired, suspended, assignedStudents };
  }, [enriched, activeStudentsList]);

  const needsAttention = useMemo(() => {
    return enriched
      .filter(
        (e) =>
          e.validity.overallStatus === 'expired' ||
          e.validity.overallStatus === 'expiring' ||
          e.vehicle.status === 'pending'
      )
      .sort((a, b) => a.validity.urgencyScore - b.validity.urgencyScore);
  }, [enriched]);

  const overcapacityVehicles = useMemo(
    () => enriched.filter((e) => e.overcap),
    [enriched]
  );

  const typeCounts = useMemo(() => {
    const counts: Record<VehicleType, number> = {
      microbus: 0,
      cng: 0,
      auto: 0,
      van: 0,
      bus: 0,
      other: 0,
    };
    for (const item of enriched) {
      counts[item.vehicle.type] = (counts[item.vehicle.type] || 0) + 1;
    }
    return counts;
  }, [enriched]);

  const maxTypeCount = Math.max(1, ...Object.values(typeCounts));

  const handleLoadDemo = async () => {
    setSeeding(true);
    try {
      await loadDemoData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ডেমো ডেটা লোড ব্যর্থ', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleSweep = async () => {
    const count = await runExpirySweep();
    showToast(
      count > 0
        ? `${toBengaliDigits(count)}টি নতুন মেয়াদ সতর্কতা তৈরি হয়েছে`
        : 'সব সতর্কতা হালনাগাদ রয়েছে'
    );
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {bn.dashboard.title}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            {bn.dashboard.subtitle}
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSweep}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>মেয়াদ যাচাই ও সতর্কতা</span>
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={handleLoadDemo}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{seeding ? 'লোড হচ্ছে...' : bn.app.loadDemoBtn}</span>
            </button>
          </div>
        )}
      </div>

      {/* Pending Online Applications Banner */}
      {publicApplications.filter((a) => a.status === 'pending').length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5 text-sm dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <div className="text-emerald-950 dark:text-emerald-200">
            <span className="font-semibold">
              {toBengaliDigits(publicApplications.filter((a) => a.status === 'pending').length)}টি নতুন অনলাইন গেট পাস আবেদন
            </span>{' '}
            যাচাই ও অনুমোদনের অপেক্ষায় রয়েছে।
          </div>
          <Link
            to="/gate-pass"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <span>আবেদনসমূহ দেখুন</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Empty state if zero vehicles */}
      {activeVehiclesList.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
            এখনো কোনো বহিরাগত গাড়ি যুক্ত করা হয়নি
          </p>
          <p className="mt-1 text-sm text-slate-500">
            শুরু করতে "নতুন গাড়ি যোগ করুন" অথবা উপরের "ডেমো ডেটা লোড করুন" বাটনে ক্লিক করুন।
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              to="/vehicles"
              className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              গাড়ি তালিকা দেখুন
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {[
              { label: bn.dashboard.totalVehicles, val: metrics.total, tone: 'text-slate-900 dark:text-white' },
              { label: bn.dashboard.activeVehicles, val: metrics.active, tone: 'text-emerald-700 dark:text-emerald-400' },
              { label: bn.dashboard.validDocs, val: metrics.valid, tone: 'text-emerald-700 dark:text-emerald-400' },
              { label: bn.dashboard.expiringSoon, val: metrics.expiring, tone: 'text-amber-700 dark:text-amber-400' },
              { label: bn.dashboard.expiredDocs, val: metrics.expired, tone: 'text-red-700 dark:text-red-400' },
              { label: bn.dashboard.suspendedVehicles, val: metrics.suspended, tone: 'text-slate-700 dark:text-slate-300' },
              { label: bn.dashboard.totalStudents, val: metrics.assignedStudents, tone: 'text-emerald-800 dark:text-emerald-300' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                <p className={`tabular-nums mt-1.5 text-2xl font-bold ${kpi.tone}`}>
                  {toBengaliDigits(kpi.val)}
                </p>
              </div>
            ))}
          </div>

          {/* Needs Attention + Overcapacity */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {bn.dashboard.needsAttentionTitle}
                </h2>
                <span className="tabular-nums text-xs font-medium text-slate-500">
                  {toBengaliDigits(needsAttention.length)}টি গাড়ি
                </span>
              </div>
              {needsAttention.length === 0 ? (
                <p className="p-6 text-sm text-emerald-700 dark:text-emerald-400">
                  {bn.dashboard.needsAttentionEmpty}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {needsAttention.slice(0, 6).map(({ vehicle, driver, validity }) => (
                    <div
                      key={vehicle.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/vehicles/${vehicle.id}`}
                            className="font-semibold text-slate-900 hover:text-emerald-800 hover:underline dark:text-white dark:hover:text-emerald-400"
                          >
                            {vehicle.plateNumber}
                          </Link>
                          <span className="text-xs text-slate-500">
                            · {vehicle.gatePassNo} · {vehicle.routeArea}
                            {driver && (
                              <>
                                {' '}
                                ·{' '}
                                <Link
                                  to={`/drivers/${driver.id}`}
                                  className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                                >
                                  {driver.fullName}
                                </Link>
                              </>
                            )}
                          </span>
                        </div>
                        <p className="text-xs text-red-700 dark:text-red-400">
                          {validity.issues.length > 0
                            ? validity.issues.join(' | ')
                            : 'গেট পাস অনুমোদনের অপেক্ষায় রয়েছে'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <ValidityBadge status={validity.overallStatus} />
                        {driver?.mobile && (
                          <a
                            href={`tel:${driver.mobile}`}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            <span>{bn.dashboard.callDriver}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Overcapacity Box */}
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {bn.dashboard.overcapacityTitle}
                </h2>
                <Users className="h-4 w-4 text-slate-400" />
              </div>
              {overcapacityVehicles.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">{bn.dashboard.overcapacityEmpty}</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overcapacityVehicles.map(({ vehicle, studentCount }) => (
                    <Link
                      key={vehicle.id}
                      to={`/vehicles/${vehicle.id}`}
                      className="block px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {vehicle.plateNumber}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {toBengaliDigits(studentCount)}/{toBengaliDigits(vehicle.capacity)} জন
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {bn.vehicleTypes[vehicle.type]} · {vehicle.routeArea}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Simple Bar Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {bn.dashboard.vehiclesByType}
              </h2>
              <div className="mt-4 space-y-3">
                {(Object.keys(typeCounts) as VehicleType[]).map((t) => {
                  const cnt = typeCounts[t];
                  const pct = Math.round((cnt / maxTypeCount) * 100);
                  return (
                    <div key={t} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {bn.vehicleTypes[t]}
                        </span>
                        <span className="tabular-nums font-semibold text-slate-900 dark:text-white">
                          {toBengaliDigits(cnt)} টি
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-emerald-700 dark:bg-emerald-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {bn.dashboard.studentsPerVehicle}
              </h2>
              <div className="mt-4 space-y-3">
                {enriched.slice(0, 7).map(({ vehicle, studentCount, overcap }) => {
                  const pct = Math.min(
                    100,
                    Math.round((studentCount / Math.max(1, vehicle.capacity)) * 100)
                  );
                  return (
                    <div key={vehicle.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <Link
                          to={`/vehicles/${vehicle.id}`}
                          className="truncate font-medium text-slate-700 hover:underline dark:text-slate-300"
                        >
                          {vehicle.plateNumber}
                        </Link>
                        <span
                          className={`tabular-nums font-semibold ${
                            overcap
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {toBengaliDigits(studentCount)} / {toBengaliDigits(vehicle.capacity)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            overcap
                              ? 'bg-red-600'
                              : pct >= 85
                              ? 'bg-amber-600'
                              : 'bg-emerald-700 dark:bg-emerald-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recent Feedback & Incidents */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {bn.dashboard.recentFeedback}
                </h2>
                <Link
                  to="/feedback"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  <span>সব দেখুন</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {feedback.slice(0, 4).map((fb) => {
                  const veh = vehicles.find((v) => v.id === fb.vehicleId);
                  return (
                    <div key={fb.id} className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {fb.authorName} · {bn.feedbackCategories[fb.category]}
                        </span>
                        <span
                          className={
                            fb.resolved
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'font-medium text-amber-700 dark:text-amber-400'
                          }
                        >
                          {fb.resolved ? 'সমাধান হয়েছে' : 'অমীমাংসিত'}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{fb.text}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {veh?.plateNumber || fb.vehicleId} · {formatBnDate(fb.createdAt)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {bn.dashboard.recentIncidents}
                </h2>
              </div>
              {incidents.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">{bn.app.noData}</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {incidents.slice(0, 4).map((inc) => {
                    const veh = vehicles.find((v) => v.id === inc.vehicleId);
                    return (
                      <div key={inc.id} className="px-5 py-3.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-red-700 dark:text-red-400">
                            {bn.incidentTypes[inc.type]} · {veh?.plateNumber || inc.vehicleId}
                          </span>
                          <span className="text-slate-500">{formatBnDate(inc.date)}</span>
                        </div>
                        <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                          {inc.description}
                        </p>
                        {inc.actionTaken && (
                          <p className="mt-1 text-xs text-slate-500">
                            পদক্ষেপ: {inc.actionTaken}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
