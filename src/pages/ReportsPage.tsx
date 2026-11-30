import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDate, toBengaliDigits } from '../i18n/bn';
import { exportRowsToCsv } from '../lib/utils';
import { evaluateVehicleValidity } from '../lib/validity';
import { MadrasaCrest } from '../components/MadrasaCrest';

export function ReportsPage() {
  const { vehicles, people, students, feedback, incidents, settings } = useTransportData();
  const [selectedVehicleId, setSelectedVehicleId] = useState('all');

  const activeVehicles = useMemo(() => vehicles.filter((v) => !v.archived), [vehicles]);

  const expiredList = useMemo(() => {
    return activeVehicles
      .map((v) => {
        const drv = people.find((p) => p.id === v.driverId);
        const val = evaluateVehicleValidity(v, drv, {
          thresholdDays: settings.warningThresholdDays,
        });
        return { vehicle: v, driver: drv, validity: val };
      })
      .filter((x) => x.validity.overallStatus !== 'valid');
  }, [activeVehicles, people, settings.warningThresholdDays]);

  const statusBreakdown = useMemo(() => {
    return {
      active: activeVehicles.filter((v) => v.status === 'active').length,
      pending: activeVehicles.filter((v) => v.status === 'pending').length,
      suspended: activeVehicles.filter((v) => v.status === 'suspended').length,
      rejected: activeVehicles.filter((v) => v.status === 'rejected').length,
    };
  }, [activeVehicles]);

  const selectedVehicle = activeVehicles.find((v) => v.id === selectedVehicleId);
  const selectedDriver = selectedVehicle
    ? people.find((p) => p.id === selectedVehicle.driverId)
    : undefined;
  const selectedStudents = selectedVehicle
    ? students.filter((s) => !s.archived && s.vehicleId === selectedVehicle.id)
    : [];

  const handleExportMonthlyCsv = () => {
    exportRowsToCsv(
      'madrasa-monthly-transport-report.csv',
      ['গেট পাস', 'নম্বর প্লেট', 'অবস্থা', 'কাগজপত্রের অবস্থা', 'সমস্যাসমূহ'],
      activeVehicles.map((v) => {
        const drv = people.find((p) => p.id === v.driverId);
        const val = evaluateVehicleValidity(v, drv, {
          thresholdDays: settings.warningThresholdDays,
        });
        return [
          v.gatePassNo,
          v.plateNumber,
          bn.vehicleStatus[v.status],
          bn.validity[val.overallStatus],
          val.issues.join(' | '),
        ];
      })
    );
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            মাসিক ও গাড়িভিত্তিক রিপোর্ট
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            কাগজপত্রের অবস্থা, অভিযোগের সারসংক্ষেপ এবং প্রিন্টযোগ্য PDF রিপোর্ট
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedVehicleId}
            onChange={(e) => setSelectedVehicleId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">সকল গাড়ির মাসিক সারসংক্ষেপ</option>
            {activeVehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.gatePassNo} · {v.plateNumber}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExportMonthlyCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
          >
            <Download className="h-3.5 w-3.5" />
            CSV ডাউনলোড
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <Printer className="h-3.5 w-3.5" />
            রিপোর্ট প্রিন্ট / PDF
          </button>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 print:border-0 print:p-0">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <MadrasaCrest className="h-11 w-11" />
            <div>
              <h2 className="text-lg font-bold">{settings.madrasaName}</h2>
              <p className="text-xs text-slate-500">
                {selectedVehicle
                  ? `গাড়িভিত্তিক পরিবহন প্রতিবেদন — ${selectedVehicle.plateNumber}`
                  : 'বহিরাগত পরিবহন মাসিক প্রতিবেদন'}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            প্রস্তুতির তারিখ: {formatBnDate(new Date().toISOString().slice(0, 10))}
          </p>
        </div>

        {selectedVehicle ? (
          <div className="mt-6 space-y-5 text-sm">
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">গেট পাস নং</p>
                <p className="font-mono-tabular font-semibold">{selectedVehicle.gatePassNo}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">চালক</p>
                <p className="font-semibold">{selectedDriver?.fullName || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">রুট / এলাকা</p>
                <p className="font-semibold">{selectedVehicle.routeArea}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">শিক্ষার্থী / আসন</p>
                <p className="tabular-nums font-semibold">
                  {toBengaliDigits(selectedStudents.length)} /{' '}
                  {toBengaliDigits(selectedVehicle.capacity)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 font-semibold">যাতায়াতকারী শিক্ষার্থীবৃন্দ</h3>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                    <th className="px-3 py-2">আইডি</th>
                    <th className="px-3 py-2">নাম</th>
                    <th className="px-3 py-2">শ্রেণি</th>
                    <th className="px-3 py-2">অভিভাবকের মোবাইল</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedStudents.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2">{s.studentId}</td>
                      <td className="px-3 py-2 font-medium">{s.name}</td>
                      <td className="px-3 py-2">{s.class}</td>
                      <td className="px-3 py-2">{toBengaliDigits(s.guardianMobile)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Status Breakdown */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs text-slate-500">সক্রিয় গাড়ি</p>
                <p className="tabular-nums mt-1 text-xl font-bold text-emerald-700">
                  {toBengaliDigits(statusBreakdown.active)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs text-slate-500">অনুমোদনের অপেক্ষায়</p>
                <p className="tabular-nums mt-1 text-xl font-bold text-amber-700">
                  {toBengaliDigits(statusBreakdown.pending)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs text-slate-500">স্থগিত গাড়ি</p>
                <p className="tabular-nums mt-1 text-xl font-bold">
                  {toBengaliDigits(statusBreakdown.suspended)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs text-slate-500">মোট অভিযোগ / ঘটনা</p>
                <p className="tabular-nums mt-1 text-xl font-bold text-red-700">
                  {toBengaliDigits(feedback.filter((f) => !f.resolved).length)} /{' '}
                  {toBengaliDigits(incidents.length)}
                </p>
              </div>
            </div>

            {/* Expired / Expiring Documents Table */}
            <div>
              <h3 className="mb-2 text-sm font-semibold">
                মেয়াদ উত্তীর্ণ ও সতর্কতাপূর্ণ কাগজপত্রের তালিকা
              </h3>
              {expiredList.length === 0 ? (
                <p className="text-sm text-slate-500">কোনো সমস্যা পাওয়া যায়নি।</p>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                      <th className="px-3 py-2">গেট পাস ও প্লেট</th>
                      <th className="px-3 py-2">চালক ও মোবাইল</th>
                      <th className="px-3 py-2">অবস্থা</th>
                      <th className="px-3 py-2">বিস্তারিত সতর্কতা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {expiredList.map(({ vehicle, driver, validity }) => (
                      <tr key={vehicle.id}>
                        <td className="px-3 py-2 font-medium">
                          {vehicle.plateNumber} ({vehicle.gatePassNo})
                        </td>
                        <td className="px-3 py-2">
                          {driver?.fullName} · {toBengaliDigits(driver?.mobile)}
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          {bn.validity[validity.overallStatus]}
                        </td>
                        <td className="px-3 py-2 text-red-700 dark:text-red-400">
                          {validity.issues.join(' | ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
