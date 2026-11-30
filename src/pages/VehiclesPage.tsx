import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Plus, Printer, Search } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTransportData } from '../hooks/useTransportData';
import { bn, toBengaliDigits } from '../i18n/bn';
import { exportRowsToCsv } from '../lib/utils';
import { evaluateVehicleValidity, isOverCapacity } from '../lib/validity';
import { TableSkeleton } from '../components/Skeletons';
import { ValidityBadge, VehicleStatusBadge } from '../components/StatusBadge';
import { VehicleFormModal } from '../components/VehicleFormModal';

const PAGE_SIZE = 10;

export function VehiclesPage() {
  const { canWrite } = useAuth();
  const { vehicles, people, students, settings, loading } = useTransportData();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [validityFilter, setValidityFilter] = useState<string>('all');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'urgency' | 'plate' | 'students'>('urgency');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);

  const areas = useMemo(() => {
    const set = new Set<string>();
    vehicles.filter((v) => !v.archived).forEach((v) => set.add(v.routeArea));
    return Array.from(set);
  }, [vehicles]);

  const enriched = useMemo(() => {
    return vehicles
      .filter((v) => !v.archived)
      .map((v) => {
        const driver = people.find((p) => p.id === v.driverId);
        const owner = people.find((p) => p.id === v.ownerId);
        const assignedStudents = students.filter((s) => !s.archived && s.vehicleId === v.id);
        const validity = evaluateVehicleValidity(v, driver, {
          thresholdDays: settings.warningThresholdDays,
        });
        const overcap = isOverCapacity(v, assignedStudents.length);
        return {
          vehicle: v,
          driver,
          owner,
          assignedStudents,
          validity,
          overcap,
        };
      });
  }, [vehicles, people, students, settings.warningThresholdDays]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter((row) => {
        if (statusFilter !== 'all' && row.vehicle.status !== statusFilter) return false;
        if (typeFilter !== 'all' && row.vehicle.type !== typeFilter) return false;
        if (validityFilter !== 'all' && row.validity.overallStatus !== validityFilter)
          return false;
        if (areaFilter !== 'all' && row.vehicle.routeArea !== areaFilter) return false;

        if (!q) return true;
        const matchVehicle =
          row.vehicle.plateNumber.toLowerCase().includes(q) ||
          row.vehicle.gatePassNo.toLowerCase().includes(q) ||
          row.vehicle.routeArea.toLowerCase().includes(q);
        const matchPeople =
          row.driver?.fullName.toLowerCase().includes(q) ||
          row.driver?.mobile.includes(q) ||
          row.owner?.fullName.toLowerCase().includes(q) ||
          row.owner?.mobile.includes(q);
        const matchStudent = row.assignedStudents.some(
          (s) => s.name.toLowerCase().includes(q) || s.studentId.toLowerCase().includes(q)
        );
        return matchVehicle || matchPeople || matchStudent;
      })
      .sort((a, b) => {
        if (sortBy === 'urgency') return a.validity.urgencyScore - b.validity.urgencyScore;
        if (sortBy === 'students') return b.assignedStudents.length - a.assignedStudents.length;
        return a.vehicle.plateNumber.localeCompare(b.vehicle.plateNumber);
      });
  }, [enriched, search, statusFilter, typeFilter, validityFilter, areaFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleExportCsv = () => {
    exportRowsToCsv(
      'madrasa-vehicles.csv',
      ['গেট পাস', 'নম্বর প্লেট', 'ধরন', 'রুট/এলাকা', 'চালক', 'মোবাইল', 'শিক্ষার্থী', 'আসন', 'অবস্থা', 'কাগজপত্র'],
      filtered.map((r) => [
        r.vehicle.gatePassNo,
        r.vehicle.plateNumber,
        bn.vehicleTypes[r.vehicle.type],
        r.vehicle.routeArea,
        r.driver?.fullName || '',
        r.driver?.mobile || '',
        r.assignedStudents.length,
        r.vehicle.capacity,
        bn.vehicleStatus[r.vehicle.status],
        bn.validity[r.validity.overallStatus],
      ])
    );
  };

  if (loading) return <TableSkeleton rows={8} />;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {bn.nav.vehicles}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            মোট {toBengaliDigits(filtered.length)}টি গাড়ি প্রদর্শিত হচ্ছে
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{bn.app.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{bn.app.print}</span>
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন গাড়ি যোগ করুন</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="no-print grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="প্লেট, গেট পাস, চালক, মোবাইল বা শিক্ষার্থী..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">সকল অবস্থা</option>
          {Object.entries(bn.vehicleStatus).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">সকল ধরন</option>
          {Object.entries(bn.vehicleTypes).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>

        <select
          value={validityFilter}
          onChange={(e) => {
            setValidityFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">সব কাগজপত্র</option>
          <option value="valid">{bn.validity.valid}</option>
          <option value="expiring">{bn.validity.expiring}</option>
          <option value="expired">{bn.validity.expired}</option>
        </select>

        <select
          value={areaFilter}
          onChange={(e) => {
            setAreaFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">সকল এলাকা / রুট</option>
          {areas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      {/* Sort Row */}
      <div className="no-print flex items-center justify-end gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span>সাজান:</span>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'urgency' | 'plate' | 'students')}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="urgency">জরুরি সতর্কতা অনুসারে</option>
          <option value="plate">নম্বর প্লেট অনুসারে</option>
          <option value="students">শিক্ষার্থী সংখ্যা অনুসারে</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {pageItems.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            ফিল্টার অনুযায়ী কোনো গাড়ি পাওয়া যায়নি। ফিল্টার পরিবর্তন করে পুনরায় চেষ্টা করুন।
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <th className="px-4 py-3">গাড়ি ও গেট পাস</th>
                <th className="px-4 py-3">ধরন ও রুট</th>
                <th className="px-4 py-3">চালক</th>
                <th className="px-4 py-3 text-right">শিক্ষার্থী / আসন</th>
                <th className="px-4 py-3">অবস্থা</th>
                <th className="px-4 py-3">কাগজপত্রের মেয়াদ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pageItems.map(({ vehicle, driver, assignedStudents, validity, overcap }) => (
                <tr
                  key={vehicle.id}
                  className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {driver?.photoUrl ? (
                        <img
                          src={driver.photoUrl}
                          alt={driver.fullName}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          {vehicle.plateNumber.slice(0, 2)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <Link
                          to={`/vehicles/${vehicle.id}`}
                          className="font-semibold text-slate-900 hover:text-emerald-800 hover:underline dark:text-white dark:hover:text-emerald-400"
                        >
                          {vehicle.plateNumber}
                        </Link>
                        <p className="font-mono-tabular text-xs text-slate-500">
                          {vehicle.gatePassNo}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      {bn.vehicleTypes[vehicle.type]}
                    </p>
                    <p className="text-xs text-slate-500">{vehicle.routeArea}</p>
                  </td>
                  <td className="px-4 py-3">
                    {driver ? (
                      <Link
                        to={`/drivers/${driver.id}`}
                        className="font-medium text-slate-800 hover:text-emerald-800 hover:underline dark:text-slate-200 dark:hover:text-emerald-400"
                      >
                        {driver.fullName}
                      </Link>
                    ) : (
                      <p className="font-medium text-slate-800 dark:text-slate-200">—</p>
                    )}
                    <p className="font-mono-tabular text-xs text-slate-500">
                      {toBengaliDigits(driver?.mobile)}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`tabular-nums font-semibold ${
                        overcap
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {toBengaliDigits(assignedStudents.length)} / {toBengaliDigits(vehicle.capacity)}
                    </span>
                    {overcap && (
                      <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                        অতিরিক্ত!
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <VehicleStatusBadge status={vehicle.status} />
                  </td>
                  <td className="px-4 py-3">
                    <ValidityBadge status={validity.overallStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="no-print flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>
            পৃষ্ঠা {toBengaliDigits(currentPage)} / {toBengaliDigits(totalPages)}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
            >
              পূর্ববর্তী
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
            >
              পরবর্তী
            </button>
          </div>
        </div>
      )}

      <VehicleFormModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}
