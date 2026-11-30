import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Printer,
  RefreshCw,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDate, formatBnDateTime, toBengaliDigits } from '../i18n/bn';
import { generateNextGatePassNo, generateSafeId } from '../lib/utils';
import {
  isGatePassUnique,
  isPlateUnique,
  personSchema,
  sanitizeText,
  vehicleSchema,
} from '../lib/validation';
import { GatePassPrintModal } from '../components/GatePassPrintModal';
import { VehicleStatusBadge } from '../components/StatusBadge';
import type { GatePassChecklist, Person, PublicApplication, Vehicle, VehicleType } from '../types';

export function GatePassPage() {
  const { canWrite, isAdmin, account } = useAuth();
  const {
    vehicles,
    people,
    students,
    publicApplications,
    settings,
    savePerson,
    saveVehicle,
    approvePublicApplication,
    rejectPublicApplication,
  } = useTransportData();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'publicApps' | 'queue' | 'apply' | 'renew'>('publicApps');
  const [inspectApp, setInspectApp] = useState<PublicApplication | null>(null);
  const [rejectPublicTarget, setRejectPublicTarget] = useState<PublicApplication | null>(null);
  const [rejectPublicReason, setRejectPublicReason] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [printTarget, setPrintTarget] = useState<Vehicle | null>(null);
  const [renewVehicleId, setRenewVehicleId] = useState('');
  const [renewValidUntil, setRenewValidUntil] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
  });

  // Application form mirroring paper Gate Pass
  const [applicantName, setApplicantName] = useState('');
  const [applicantNid, setApplicantNid] = useState('');
  const [applicantMobile, setApplicantMobile] = useState('');
  const [applicantAddress, setApplicantAddress] = useState('');
  const [licenseNo, setLicenseNo] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('cng');
  const [plateNumber, setPlateNumber] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [fitnessCertNo, setFitnessCertNo] = useState('');
  const [fitnessExpiry, setFitnessExpiry] = useState('');
  const [routeArea, setRouteArea] = useState('');
  const [capacity, setCapacity] = useState(4);
  const [checklist, setChecklist] = useState<GatePassChecklist>({
    nidCopy: false,
    licenseCopy: false,
    registrationCopy: false,
    fitnessCopy: false,
    studentList: false,
    declarationSigned: false,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeVehicles = useMemo(() => vehicles.filter((v) => !v.archived), [vehicles]);
  const pendingVehicles = useMemo(
    () => activeVehicles.filter((v) => v.status === 'pending'),
    [activeVehicles]
  );
  const pendingPublicApps = useMemo(
    () => publicApplications.filter((a) => a.status === 'pending'),
    [publicApplications]
  );

  const applyPortalUrl = `${window.location.origin}/apply`;

  const handleCopyApplyLink = async () => {
    try {
      await navigator.clipboard.writeText(applyPortalUrl);
      showToast('অনলাইন আবেদন পোর্টালের লিংক কপি হয়েছে');
    } catch {
      showToast(applyPortalUrl);
    }
  };

  const handleApprovePublicApp = async (app: PublicApplication) => {
    setActionBusyId(app.id);
    try {
      const { vehicle, gatePassNo } = await approvePublicApplication(app);
      showToast(`আবেদন অনুমোদিত ও গেট পাস (${gatePassNo}) তৈরি হয়েছে`);
      setInspectApp(null);
      setPrintTarget(vehicle);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'অনুমোদন ব্যর্থ হয়েছে', 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectPublicApp = async () => {
    if (!rejectPublicTarget || !rejectPublicReason.trim()) {
      showToast('বাতিলের কারণ লিখুন', 'error');
      return;
    }
    setActionBusyId(rejectPublicTarget.id);
    try {
      await rejectPublicApplication(rejectPublicTarget, rejectPublicReason);
      showToast(bn.toasts.rejected, 'warning');
      setRejectPublicTarget(null);
      setRejectPublicReason('');
      setInspectApp(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'বাতিল করতে সমস্যা হয়েছে', 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!checklist.declarationSigned) {
      setFormError('মাদরাসার নিয়ম-কানুন মানার অঙ্গীকারনামায় সম্মতি (টিক) দেওয়া আবশ্যক।');
      return;
    }

    const pCheck = personSchema.safeParse({
      fullName: applicantName,
      nid: applicantNid,
      mobile: applicantMobile,
      address: applicantAddress,
      licenseNo,
      licenseExpiry,
    });
    if (!pCheck.success) {
      setFormError(pCheck.error.issues[0]?.message || bn.errors.requiredField);
      return;
    }

    const gatePassNo = generateNextGatePassNo(vehicles);
    const vCheck = vehicleSchema.safeParse({
      gatePassNo,
      type: vehicleType,
      plateNumber,
      registrationNo,
      fitnessCertNo,
      fitnessExpiry,
      capacity,
      routeArea,
    });
    if (!vCheck.success) {
      setFormError(vCheck.error.issues[0]?.message || bn.errors.requiredField);
      return;
    }
    if (!isPlateUnique(plateNumber, vehicles)) {
      setFormError(bn.errors.duplicatePlate);
      return;
    }
    if (!isGatePassUnique(gatePassNo, vehicles)) {
      setFormError(bn.errors.duplicateGatePass);
      return;
    }

    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const personId = generateSafeId('drv');
      const person: Person = {
        id: personId,
        role: 'both',
        fullName: sanitizeText(applicantName),
        nid: applicantNid.trim(),
        mobile: applicantMobile.trim(),
        address: sanitizeText(applicantAddress),
        licenseNo: sanitizeText(licenseNo),
        licenseExpiry: licenseExpiry || '',
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await savePerson(person, true);

      const vehicleId = generateSafeId('veh');
      const vehicle: Vehicle = {
        id: vehicleId,
        gatePassNo,
        type: vehicleType,
        plateNumber: sanitizeText(plateNumber),
        registrationNo: sanitizeText(registrationNo),
        fitnessCertNo: sanitizeText(fitnessCertNo),
        fitnessExpiry: fitnessExpiry || '',
        capacity: Number(capacity),
        routeArea: sanitizeText(routeArea),
        status: 'pending',
        ownerId: personId,
        driverId: personId,
        checklist,
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveVehicle(vehicle, true, 'create');

      showToast('গেট পাস আবেদন সফলভাবে জমা হয়েছে (অনুমোদনের অপেক্ষায়)');
      setApplicantName('');
      setApplicantNid('');
      setApplicantMobile('');
      setApplicantAddress('');
      setPlateNumber('');
      setRegistrationNo('');
      setTab('queue');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'জমা দিতে সমস্যা হয়েছে');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (v: Vehicle) => {
    const nowIso = new Date().toISOString();
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    await saveVehicle(
      {
        ...v,
        status: 'active',
        validFrom: nowIso.slice(0, 10),
        validUntil: nextYear.toISOString().slice(0, 10),
        approvedBy: account?.displayName || 'প্রিন্সিপাল',
        approvedAt: nowIso,
        updatedAt: nowIso,
      },
      false,
      'approve'
    );
    showToast(bn.toasts.approved);
  };

  const handleReject = async (v: Vehicle) => {
    if (!rejectReason.trim()) {
      showToast('বাতিলের কারণ লিখুন', 'error');
      return;
    }
    await saveVehicle(
      {
        ...v,
        status: 'rejected',
        rejectionReason: sanitizeText(rejectReason),
        updatedAt: new Date().toISOString(),
      },
      false,
      'reject'
    );
    setRejectTarget(null);
    setRejectReason('');
    showToast(bn.toasts.rejected, 'warning');
  };

  const handleRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = activeVehicles.find((x) => x.id === renewVehicleId);
    if (!v) return;
    await saveVehicle(
      {
        ...v,
        status: 'active',
        validFrom: new Date().toISOString().slice(0, 10),
        validUntil: renewValidUntil,
        updatedAt: new Date().toISOString(),
      },
      false,
      'approve'
    );
    showToast(bn.toasts.renewed);
    setRenewVehicleId('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {bn.nav.gatePass} ও নবায়ন
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            অনলাইন থেকে প্রাপ্ত আবেদন যাচাই, নতুন গাড়ি অনুমোদন ও গেট পাস প্রিন্ট
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyApplyLink}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>আবেদন লিংক কপি</span>
          </button>
          <Link
            to="/apply"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>অনলাইন আবেদন পোর্টাল</span>
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setTab('publicApps')}
          className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === 'publicApps'
              ? 'border-emerald-700 text-emerald-800 dark:border-emerald-400 dark:text-emerald-300'
              : 'border-transparent text-slate-600 dark:text-slate-400'
          }`}
        >
          অনলাইন আবেদনসমূহ ({toBengaliDigits(pendingPublicApps.length)} অপেক্ষমাণ)
        </button>
        <button
          type="button"
          onClick={() => setTab('queue')}
          className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === 'queue'
              ? 'border-emerald-700 text-emerald-800 dark:border-emerald-400 dark:text-emerald-300'
              : 'border-transparent text-slate-600 dark:text-slate-400'
          }`}
        >
          গাড়ি ও গেট পাস তালিকা ({toBengaliDigits(pendingVehicles.length)} অপেক্ষমাণ)
        </button>
        {canWrite && (
          <button
            type="button"
            onClick={() => setTab('apply')}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === 'apply'
                ? 'border-emerald-700 text-emerald-800 dark:border-emerald-400 dark:text-emerald-300'
                : 'border-transparent text-slate-600 dark:text-slate-400'
            }`}
          >
            অফিস ফর্ম (সরাসরি এন্ট্রি)
          </button>
        )}
        {isAdmin && (
          <button
            type="button"
            onClick={() => setTab('renew')}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === 'renew'
                ? 'border-emerald-700 text-emerald-800 dark:border-emerald-400 dark:text-emerald-300'
                : 'border-transparent text-slate-600 dark:text-slate-400'
            }`}
          >
            মেয়াদ নবায়ন
          </button>
        )}
      </div>

      {tab === 'publicApps' && (
        <div className="space-y-4">
          {publicApplications.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              এখনো কোনো অনলাইন আবেদন জমা পড়েনি। চালকদের সাথে{' '}
              <span className="font-mono-tabular font-semibold">/apply</span> লিংকটি শেয়ার করুন।
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <th className="px-4 py-3">ট্র্যাকিং কোড</th>
                    <th className="px-4 py-3">আবেদনকারী ও চালক</th>
                    <th className="px-4 py-3">গাড়ি ও রুট</th>
                    <th className="px-4 py-3">তারিখ</th>
                    <th className="px-4 py-3">অবস্থা</th>
                    <th className="px-4 py-3 text-right">পদক্ষেপ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {publicApplications.map((app) => {
                    const assignedVeh = app.assignedVehicleId
                      ? vehicles.find((v) => v.id === app.assignedVehicleId)
                      : undefined;
                    return (
                      <tr key={app.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                            {app.trackingCode}
                          </span>
                          {app.assignedGatePassNo && (
                            <p className="font-mono-tabular text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              {app.assignedGatePassNo}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {app.driverPhotoUrl ? (
                              <img
                                src={app.driverPhotoUrl}
                                alt={app.driverName}
                                className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                              />
                            ) : (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800">
                                <User className="h-4 w-4" />
                              </div>
                            )}
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {app.driverName}
                              </p>
                              <p className="font-mono-tabular text-xs text-slate-500">
                                {toBengaliDigits(app.driverMobile)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-white">
                            {app.plateNumber}
                          </p>
                          <p className="text-xs text-slate-500">
                            {bn.vehicleTypes[app.vehicleType]} · {app.routeArea} (
                            {toBengaliDigits(app.capacity)} আসন)
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                          {formatBnDate(app.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          {app.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              অপেক্ষমাণ
                            </span>
                          )}
                          {app.status === 'approved' && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              অনুমোদিত
                            </span>
                          )}
                          {app.status === 'rejected' && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300">
                              <XCircle className="h-3 w-3" />
                              বাতিলকৃত
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectApp(app)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              বিস্তারিত
                            </button>
                            {isAdmin && app.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={actionBusyId === app.id}
                                  onClick={() => handleApprovePublicApp(app)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  অনুমোদন
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusyId === app.id}
                                  onClick={() => setRejectPublicTarget(app)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  বাতিল
                                </button>
                              </>
                            )}
                            {assignedVeh && (
                              <button
                                type="button"
                                onClick={() => setPrintTarget(assignedVeh)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                প্রিন্ট
                              </button>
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

          {rejectPublicTarget && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
              <p className="text-sm font-semibold text-red-900 dark:text-red-200">
                অনলাইন আবেদন ({rejectPublicTarget.trackingCode}) বাতিলের কারণ:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={rejectPublicReason}
                  onChange={(e) => setRejectPublicReason(e.target.value)}
                  placeholder="যেমন: বৈধ ফিটনেস বা ড্রাইভিং লাইসেন্সের মেয়াদ নেই"
                  className="flex-1 rounded-lg border border-red-300 bg-white px-3 py-2 text-sm dark:border-red-800 dark:bg-slate-900"
                />
                <button
                  type="button"
                  disabled={actionBusyId === rejectPublicTarget.id}
                  onClick={handleRejectPublicApp}
                  className="rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white"
                >
                  বাতিল নিশ্চিত করুন
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectPublicTarget(null);
                    setRejectPublicReason('');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  ফিরুন
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'queue' && (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th className="px-4 py-3">গেট পাস নং</th>
                  <th className="px-4 py-3">গাড়ি ও ধরন</th>
                  <th className="px-4 py-3">আবেদনকারী / চালক</th>
                  <th className="px-4 py-3">মেয়াদ শেষ</th>
                  <th className="px-4 py-3">অবস্থা</th>
                  <th className="px-4 py-3 text-right">পদক্ষেপ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeVehicles.map((v) => {
                  const drv = people.find((p) => p.id === v.driverId);
                  return (
                    <tr key={v.id}>
                      <td className="font-mono-tabular px-4 py-3 font-semibold">
                        {v.gatePassNo}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/vehicles/${v.id}`}
                          className="font-semibold text-emerald-800 hover:underline dark:text-emerald-400"
                        >
                          {v.plateNumber}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {bn.vehicleTypes[v.type]} · {v.routeArea}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {drv ? (
                          <Link
                            to={`/drivers/${drv.id}`}
                            className="font-medium text-slate-900 hover:text-emerald-800 hover:underline dark:text-white dark:hover:text-emerald-400"
                          >
                            {drv.fullName}
                          </Link>
                        ) : (
                          <p>—</p>
                        )}
                        <p className="font-mono-tabular text-xs text-slate-500">
                          {toBengaliDigits(drv?.mobile)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">{formatBnDate(v.validUntil)}</td>
                      <td className="px-4 py-3">
                        <VehicleStatusBadge status={v.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPrintTarget(v)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            প্রিন্ট
                          </button>
                          {isAdmin && v.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(v)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                অনুমোদন
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectTarget(v.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-800"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                বাতিল
                              </button>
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

          {rejectTarget && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
              <p className="text-sm font-semibold text-red-900 dark:text-red-200">
                আবেদন বাতিলের কারণ উল্লেখ করুন:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="যেমন: বৈধ লাইসেন্সের কপি জমা দেওয়া হয়নি"
                  className="flex-1 rounded-lg border border-red-300 bg-white px-3 py-2 text-sm dark:border-red-800 dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    const target = activeVehicles.find((v) => v.id === rejectTarget);
                    if (target) handleReject(target);
                  }}
                  className="rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white"
                >
                  বাতিল নিশ্চিত করুন
                </button>
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                >
                  ফিরুন
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'apply' && (
        <form
          onSubmit={handleSubmitApplication}
          className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <ClipboardCheck className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-semibold">
              {settings.madrasaName} — বহিরাগত পরিবহন গেট পাস আবেদন ফর্ম
            </h2>
          </div>

          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">আবেদনকারীর / চালকের নাম *</label>
              <input
                type="text"
                required
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">মোবাইল নম্বর *</label>
              <input
                type="tel"
                required
                placeholder="01XXXXXXXXX"
                value={applicantMobile}
                onChange={(e) => setApplicantMobile(e.target.value)}
                className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">জাতীয় পরিচয়পত্র (NID) *</label>
              <input
                type="text"
                required
                placeholder="১০, ১৩ বা ১৭ সংখ্যা"
                value={applicantNid}
                onChange={(e) => setApplicantNid(e.target.value)}
                className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">পূর্ণ ঠিকানা *</label>
              <input
                type="text"
                required
                value={applicantAddress}
                onChange={(e) => setApplicantAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">ড্রাইভিং লাইসেন্স নম্বর</label>
              <input
                type="text"
                value={licenseNo}
                onChange={(e) => setLicenseNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">লাইসেন্স মেয়াদ</label>
              <input
                type="date"
                value={licenseExpiry}
                onChange={(e) => setLicenseExpiry(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">গাড়ির ধরন *</label>
              <select
                value={vehicleType}
                onChange={(e) => {
                  const t = e.target.value as VehicleType;
                  setVehicleType(t);
                  setCapacity(settings.defaultCapacities[t] || 6);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {Object.entries(bn.vehicleTypes).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">গাড়ির নম্বর প্লেট *</label>
              <input
                type="text"
                required
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">রেজিস্ট্রেশন নম্বর *</label>
              <input
                type="text"
                required
                value={registrationNo}
                onChange={(e) => setRegistrationNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">ফিটনেস সনদ নম্বর</label>
              <input
                type="text"
                value={fitnessCertNo}
                onChange={(e) => setFitnessCertNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">ফিটনেস মেয়াদ</label>
              <input
                type="date"
                value={fitnessExpiry}
                onChange={(e) => setFitnessExpiry(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">রুট / এলাকা *</label>
              <input
                type="text"
                required
                value={routeArea}
                onChange={(e) => setRouteArea(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">আসন সংখ্যা *</label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {/* Attachments Checklist */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <p className="mb-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
              কাগজপত্র সংযুক্তি চেকলিস্ট (মূল ফর্ম অনুযায়ী):
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {(Object.keys(bn.gatePass.checklistLabels) as Array<keyof GatePassChecklist>).map(
                (key) => (
                  <label key={key} className="flex cursor-pointer items-start gap-2.5 text-xs">
                    <input
                      type="checkbox"
                      checked={checklist[key]}
                      onChange={(e) =>
                        setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700"
                    />
                    <span>{bn.gatePass.checklistLabels[key]}</span>
                  </label>
                )
              )}
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs leading-relaxed text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            <strong>অঙ্গীকারনামা:</strong> {bn.gatePass.declarationText}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-lg bg-emerald-800 px-6 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? 'জমা হচ্ছে...' : 'আবেদন জমা দিন'}
            </button>
          </div>
        </form>
      )}

      {tab === 'renew' && isAdmin && (
        <form
          onSubmit={handleRenew}
          className="max-w-lg space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2 text-base font-semibold">
            <RefreshCw className="h-4 w-4 text-emerald-700" />
            <span>গেট পাস নবায়ন (এক শিক্ষাবর্ষ বা নির্ধারিত তারিখ পর্যন্ত)</span>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">গাড়ি নির্বাচন করুন *</label>
            <select
              required
              value={renewVehicleId}
              onChange={(e) => setRenewVehicleId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">— নির্বাচন করুন —</option>
              {activeVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.gatePassNo} · {v.plateNumber} ({bn.vehicleStatus[v.status]})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">নতুন মেয়াদ শেষের তারিখ *</label>
            <input
              type="date"
              required
              value={renewValidUntil}
              onChange={(e) => setRenewValidUntil(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            className="min-h-[42px] rounded-lg bg-emerald-800 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            গেট পাস নবায়ন করুন
          </button>
        </form>
      )}

      {/* Inspect Public Application Modal */}
      {inspectApp && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  আবেদন বিস্তারিত — {inspectApp.trackingCode}
                </h2>
                <p className="text-xs text-slate-500">
                  জমা: {formatBnDateTime(inspectApp.createdAt)}
                </p>
              </div>
              <button type="button" onClick={() => setInspectApp(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-5 text-sm">
              <div className="flex items-center gap-4">
                {inspectApp.driverPhotoUrl ? (
                  <img
                    src={inspectApp.driverPhotoUrl}
                    alt={inspectApp.driverName}
                    className="h-16 w-16 rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800">
                    <User className="h-7 w-7" />
                  </div>
                )}
                <div>
                  <p className="text-base font-bold">{inspectApp.driverName}</p>
                  <p className="text-xs text-slate-500">
                    {inspectApp.applicantRole === 'both' ? 'গাড়ির মালিক ও চালক' : 'নিয়োজিত চালক'}
                  </p>
                  <p className="font-mono-tabular text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {toBengaliDigits(inspectApp.driverMobile)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-400">
                    চালকের তথ্য
                  </p>
                  <p className="mt-1.5">NID: {toBengaliDigits(inspectApp.driverNid)}</p>
                  <p className="mt-1">ঠিকানা: {inspectApp.driverAddress}</p>
                  <p className="mt-1">লাইসেন্স: {inspectApp.licenseNo || '—'}</p>
                  <p className="mt-1">লাইসেন্স মেয়াদ: {formatBnDate(inspectApp.licenseExpiry)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-400">
                    গাড়ির তথ্য
                  </p>
                  <p className="mt-1.5">
                    নম্বর প্লেট: <strong>{inspectApp.plateNumber}</strong>
                  </p>
                  <p className="mt-1">
                    ধরন: {bn.vehicleTypes[inspectApp.vehicleType]} · আসন:{' '}
                    {toBengaliDigits(inspectApp.capacity)}
                  </p>
                  <p className="mt-1">রেজিস্ট্রেশন: {inspectApp.registrationNo}</p>
                  <p className="mt-1">ফিটনেস মেয়াদ: {formatBnDate(inspectApp.fitnessExpiry)}</p>
                  <p className="mt-1">রুট: {inspectApp.routeArea}</p>
                </div>
              </div>

              {inspectApp.applicantRole === 'driver' && inspectApp.ownerName && (
                <div className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    গাড়ির মালিকের তথ্য
                  </p>
                  <p className="mt-1">
                    নাম: {inspectApp.ownerName} · মোবাইল: {toBengaliDigits(inspectApp.ownerMobile)} ·
                    NID: {toBengaliDigits(inspectApp.ownerNid)}
                  </p>
                  <p className="mt-1">ঠিকানা: {inspectApp.ownerAddress}</p>
                </div>
              )}

              {inspectApp.expectedStudentsNote && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="font-semibold">সম্ভাব্য শিক্ষার্থী ও রুট নোট:</p>
                  <p className="mt-1">{inspectApp.expectedStudentsNote}</p>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800">
                <p className="mb-2 font-semibold">কাগজপত্র চেকলিস্ট:</p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {(Object.keys(bn.gatePass.checklistLabels) as Array<keyof GatePassChecklist>).map(
                    (k) => (
                      <div key={k} className="flex items-center gap-1.5">
                        {inspectApp.checklist[k] ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-slate-400" />
                        )}
                        <span>{bn.gatePass.checklistLabels[k]}</span>
                      </div>
                    )
                  )}
                </div>
              </div>

              {inspectApp.docUrls && Object.keys(inspectApp.docUrls).length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {Object.entries(inspectApp.docUrls).map(([key, url]) =>
                    url ? (
                      <div key={key} className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                        <p className="mb-1 text-[11px] font-medium text-slate-500">{key}</p>
                        <img src={url} alt={key} className="h-20 w-full rounded object-cover" />
                      </div>
                    ) : null
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              {isAdmin && inspectApp.status === 'pending' && (
                <>
                  <button
                    type="button"
                    disabled={actionBusyId === inspectApp.id}
                    onClick={() => setRejectPublicTarget(inspectApp)}
                    className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-800 hover:bg-red-100"
                  >
                    আবেদন বাতিল
                  </button>
                  <button
                    type="button"
                    disabled={actionBusyId === inspectApp.id}
                    onClick={() => handleApprovePublicApp(inspectApp)}
                    className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    অনুমোদন ও গেট পাস তৈরি করুন
                  </button>
                </>
              )}
              {inspectApp.assignedVehicleId && (
                <Link
                  to={`/vehicles/${inspectApp.assignedVehicleId}`}
                  className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  গাড়ির প্রোফাইলে যান →
                </Link>
              )}
              <button
                type="button"
                onClick={() => setInspectApp(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
              >
                {bn.app.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {printTarget && (
        <GatePassPrintModal
          open={Boolean(printTarget)}
          vehicle={printTarget}
          driver={people.find((p) => p.id === printTarget.driverId)}
          owner={people.find((p) => p.id === printTarget.ownerId)}
          studentCount={
            students.filter((s) => !s.archived && s.vehicleId === printTarget.id).length
          }
          onClose={() => setPrintTarget(null)}
        />
      )}
    </div>
  );
}
