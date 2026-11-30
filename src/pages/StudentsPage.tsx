import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Download, Plus, Search, Upload, Users, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTransportData } from '../hooks/useTransportData';
import { bn, toBengaliDigits } from '../i18n/bn';
import { exportRowsToCsv, generateSafeId, parseStudentsCsv } from '../lib/utils';
import { evaluateVehicleValidity } from '../lib/validity';
import { normalizePlate, sanitizeText, studentSchema } from '../lib/validation';
import { TableSkeleton } from '../components/Skeletons';
import type { Student } from '../types';

export function StudentsPage() {
  const { canWrite, isAdmin } = useAuth();
  const { students, vehicles, people, settings, loading, saveStudent } = useTransportData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkVehicleId, setBulkVehicleId] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [historyStudent, setHistoryStudent] = useState<Student | null>(null);

  // Add student fields
  const [stuName, setStuName] = useState('');
  const [stuCode, setStuCode] = useState('');
  const [stuClass, setStuClass] = useState('নাজেরা');
  const [stuGuardian, setStuGuardian] = useState('');
  const [stuMobile, setStuMobile] = useState('');
  const [stuPickup, setStuPickup] = useState('');
  const [stuVehicleId, setStuVehicleId] = useState('');

  const activeStudents = useMemo(() => students.filter((s) => !s.archived), [students]);
  const activeVehicles = useMemo(() => vehicles.filter((v) => !v.archived), [vehicles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeStudents;
    return activeStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q) ||
        s.class.toLowerCase().includes(q) ||
        s.guardianName.toLowerCase().includes(q) ||
        s.guardianMobile.includes(q)
    );
  }, [activeStudents, search]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkAssign = async () => {
    if (!bulkVehicleId || selectedIds.length === 0) return;
    const targetVehicle = activeVehicles.find((v) => v.id === bulkVehicleId);
    if (!targetVehicle) return;

    const currentCount = activeStudents.filter((s) => s.vehicleId === targetVehicle.id).length;
    const toAddCount = selectedIds.filter((id) => {
      const s = activeStudents.find((x) => x.id === id);
      return s && s.vehicleId !== targetVehicle.id;
    }).length;

    if (currentCount + toAddCount > targetVehicle.capacity && !isAdmin) {
      showToast(bn.errors.overCapacityBlocked, 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    for (const id of selectedIds) {
      const stu = activeStudents.find((s) => s.id === id);
      if (!stu) continue;
      await saveStudent(
        {
          ...stu,
          vehicleId: targetVehicle.id,
          assignmentHistory: [
            ...(stu.assignmentHistory || []).map((h) =>
              !h.removedAt ? { ...h, removedAt: nowIso.slice(0, 10) } : h
            ),
            {
              vehicleId: targetVehicle.id,
              vehiclePlate: targetVehicle.plateNumber,
              assignedAt: nowIso.slice(0, 10),
              reason: 'বাল্ক অ্যাসাইনমেন্ট',
            },
          ],
          updatedAt: nowIso,
        },
        false,
        'assign_student'
      );
    }
    setSelectedIds([]);
    showToast(`${toBengaliDigits(selectedIds.length)} জন শিক্ষার্থীকে গাড়িতে যুক্ত করা হয়েছে`);
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = parseStudentsCsv(text);
    if (rows.length === 0) {
      showToast('CSV ফাইলে কোনো সঠিক তথ্য পাওয়া যায়নি', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    let imported = 0;
    for (const r of rows) {
      const matchedVehicle = r.vehiclePlate
        ? activeVehicles.find(
            (v) => normalizePlate(v.plateNumber) === normalizePlate(r.vehiclePlate || '')
          )
        : undefined;

      const stu: Student = {
        id: generateSafeId('stu'),
        name: sanitizeText(r.name),
        studentId: sanitizeText(r.studentId),
        class: sanitizeText(r.class),
        guardianName: sanitizeText(r.guardianName),
        guardianMobile: /^01\d{9}$/.test(r.guardianMobile) ? r.guardianMobile : '01700000000',
        vehicleId: matchedVehicle?.id || null,
        pickupPoint: sanitizeText(r.pickupPoint || ''),
        assignmentHistory: matchedVehicle
          ? [
              {
                vehicleId: matchedVehicle.id,
                vehiclePlate: matchedVehicle.plateNumber,
                assignedAt: nowIso.slice(0, 10),
                reason: 'CSV ইম্পোর্ট',
              },
            ]
          : [],
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveStudent(stu, true);
      imported++;
    }
    showToast(`${bn.toasts.csvImported} (${toBengaliDigits(imported)} জন)`);
    e.target.value = '';
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = studentSchema.safeParse({
      name: stuName,
      studentId: stuCode,
      class: stuClass,
      guardianName: stuGuardian,
      guardianMobile: stuMobile,
      pickupPoint: stuPickup,
    });
    if (!check.success) {
      showToast(check.error.issues[0]?.message || bn.errors.requiredField, 'error');
      return;
    }

    const targetVeh = stuVehicleId ? activeVehicles.find((v) => v.id === stuVehicleId) : undefined;
    if (targetVeh) {
      const count = activeStudents.filter((s) => s.vehicleId === targetVeh.id).length;
      if (count >= targetVeh.capacity && !isAdmin) {
        showToast(bn.errors.overCapacityBlocked, 'error');
        return;
      }
    }

    const nowIso = new Date().toISOString();
    await saveStudent(
      {
        id: generateSafeId('stu'),
        name: sanitizeText(stuName),
        studentId: sanitizeText(stuCode),
        class: sanitizeText(stuClass),
        guardianName: sanitizeText(stuGuardian),
        guardianMobile: stuMobile.trim(),
        vehicleId: targetVeh?.id || null,
        pickupPoint: sanitizeText(stuPickup),
        assignmentHistory: targetVeh
          ? [
              {
                vehicleId: targetVeh.id,
                vehiclePlate: targetVeh.plateNumber,
                assignedAt: nowIso.slice(0, 10),
                reason: 'নতুন নিবন্ধন',
              },
            ]
          : [],
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      true
    );

    setAddModalOpen(false);
    setStuName('');
    setStuCode('');
    setStuGuardian('');
    setStuMobile('');
    setStuPickup('');
    setStuVehicleId('');
    showToast(bn.toasts.saved);
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      'madrasa-students-transport.csv',
      ['name', 'studentId', 'class', 'guardianName', 'guardianMobile', 'vehiclePlate', 'pickupPoint'],
      filtered.map((s) => {
        const v = activeVehicles.find((veh) => veh.id === s.vehicleId);
        return [
          s.name,
          s.studentId,
          s.class,
          s.guardianName,
          s.guardianMobile,
          v?.plateNumber || '',
          s.pickupPoint || '',
        ];
      })
    );
  };

  if (loading) return <TableSkeleton rows={8} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {bn.nav.students}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            মোট {toBengaliDigits(filtered.length)} জন শিক্ষার্থী
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{bn.app.exportCsv}</span>
          </button>
          {canWrite && (
            <>
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <Upload className="h-3.5 w-3.5" />
                <span>CSV ইম্পোর্ট</span>
                <input type="file" accept=".csv,text/csv" onChange={handleCsvImport} className="sr-only" />
              </label>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                <span>নতুন শিক্ষার্থী</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search & Bulk Assign Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, আইডি, শ্রেণি বা অভিভাবকের মোবাইল..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        {canWrite && selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <Users className="mr-1 inline h-3.5 w-3.5" />
              {toBengaliDigits(selectedIds.length)} জন নির্বাচিত:
            </span>
            <select
              value={bulkVehicleId}
              onChange={(e) => setBulkVehicleId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">গাড়ি নির্বাচন করুন</option>
              {activeVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plateNumber} ({bn.vehicleTypes[v.type]})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleBulkAssign}
              className="rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              যুক্ত করুন
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              {canWrite && <th className="w-10 px-4 py-3">নির্বাচন</th>}
              <th className="px-4 py-3">আইডি ও নাম</th>
              <th className="px-4 py-3">শ্রেণি</th>
              <th className="px-4 py-3">অভিভাবক ও মোবাইল</th>
              <th className="px-4 py-3">নির্ধারিত গাড়ি ও চালক</th>
              <th className="px-4 py-3 text-right">ইতিহাস</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((stu) => {
              const veh = stu.vehicleId
                ? activeVehicles.find((v) => v.id === stu.vehicleId)
                : undefined;
              const drv = veh ? people.find((p) => p.id === veh.driverId) : undefined;
              const validity = veh
                ? evaluateVehicleValidity(veh, drv, {
                    thresholdDays: settings.warningThresholdDays,
                  })
                : null;
              const vehicleWarning =
                veh &&
                (veh.status === 'suspended' || validity?.overallStatus === 'expired');

              return (
                <tr key={stu.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  {canWrite && (
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(stu.id)}
                        onChange={() => toggleSelect(stu.id)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                      />
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{stu.name}</p>
                    <p className="font-mono-tabular text-xs text-slate-500">
                      আইডি: {stu.studentId} {stu.pickupPoint ? `· ${stu.pickupPoint}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3">{stu.class}</td>
                  <td className="px-4 py-3">
                    <p>{stu.guardianName}</p>
                    <p className="font-mono-tabular text-xs text-slate-500">
                      {toBengaliDigits(stu.guardianMobile)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {veh ? (
                      <div>
                        <Link
                          to={`/vehicles/${veh.id}`}
                          className="font-semibold text-emerald-800 hover:underline dark:text-emerald-400"
                        >
                          {veh.plateNumber}
                        </Link>
                        <p className="text-xs text-slate-500">
                          চালক:{' '}
                          {drv ? (
                            <Link
                              to={`/drivers/${drv.id}`}
                              className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                            >
                              {drv.fullName}
                            </Link>
                          ) : (
                            '—'
                          )}{' '}
                          ({toBengaliDigits(drv?.mobile)})
                        </p>
                        {vehicleWarning && (
                          <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            সতর্কতা: গাড়ির কাগজপত্র মেয়াদোত্তীর্ণ বা স্থগিত!
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">কোনো গাড়িতে যুক্ত নয়</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setHistoryStudent(stu)}
                      className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      ইতিহাস ({toBengaliDigits(stu.assignmentHistory?.length || 0)})
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add Student Modal */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-base font-semibold">নতুন শিক্ষার্থী নিবন্ধন</h2>
              <button type="button" onClick={() => setAddModalOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddStudent} className="mt-4 space-y-3">
              <input
                type="text"
                required
                placeholder="শিক্ষার্থীর নাম *"
                value={stuName}
                onChange={(e) => setStuName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="শিক্ষার্থী আইডি *"
                  value={stuCode}
                  onChange={(e) => setStuCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="text"
                  required
                  placeholder="শ্রেণি / বিভাগ *"
                  value={stuClass}
                  onChange={(e) => setStuClass(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="অভিভাবকের নাম *"
                  value={stuGuardian}
                  onChange={(e) => setStuGuardian(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="tel"
                  required
                  placeholder="অভিভাবকের মোবাইল (01XXXXXXXXX) *"
                  value={stuMobile}
                  onChange={(e) => setStuMobile(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <input
                type="text"
                placeholder="পিকআপ পয়েন্ট (যেমন: তারাবো বাজার)"
                value={stuPickup}
                onChange={(e) => setStuPickup(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <select
                value={stuVehicleId}
                onChange={(e) => setStuVehicleId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">গাড়ি নির্ধারণ করুন (ঐচ্ছিক)</option>
                {activeVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plateNumber} ({bn.vehicleTypes[v.type]})
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
                >
                  {bn.app.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                >
                  {bn.app.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal */}
      {historyStudent && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-base font-semibold">
                {historyStudent.name} — পরিবহন পরিবর্তনের ইতিহাস
              </h2>
              <button type="button" onClick={() => setHistoryStudent(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              {(historyStudent.assignmentHistory || []).length === 0 ? (
                <p className="text-slate-500">কোনো ইতিহাস নেই।</p>
              ) : (
                historyStudent.assignmentHistory?.map((h, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                  >
                    <p className="font-semibold">{h.vehiclePlate || h.vehicleId}</p>
                    <p className="mt-0.5 text-slate-500">
                      শুরু: {h.assignedAt} {h.removedAt ? `· শেষ: ${h.removedAt}` : '· বর্তমান'}
                    </p>
                    {h.reason && <p className="mt-0.5 text-slate-600">কারণ: {h.reason}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
