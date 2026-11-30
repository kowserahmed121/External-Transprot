import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileText,
  PauseCircle,
  Phone,
  PlayCircle,
  Printer,
  RefreshCw,
  Star,
  Upload,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDate, formatBnDateTime, toBengaliDigits } from '../i18n/bn';
import { generateSafeId } from '../lib/utils';
import { evaluateVehicleValidity, isOverCapacity } from '../lib/validity';
import { feedbackSchema, incidentSchema, sanitizeText } from '../lib/validation';
import { uploadTransportDocument } from '../services/storageService';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GatePassPrintModal } from '../components/GatePassPrintModal';
import { ValidityBadge, VehicleStatusBadge } from '../components/StatusBadge';
import { VehicleFormModal } from '../components/VehicleFormModal';
import type {
  FeedbackAuthorType,
  FeedbackCategory,
  IncidentType,
  VehicleDocUrls,
} from '../types';

type TabKey = 'overview' | 'documents' | 'students' | 'feedback' | 'incidents' | 'history';

export function VehicleProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { canWrite, isAdmin, isDemoMode, account } = useAuth();
  const {
    vehicles,
    people,
    students,
    feedback,
    incidents,
    auditLog,
    settings,
    saveVehicle,
    saveStudent,
    saveFeedback,
    saveIncident,
  } = useTransportData();
  const { showToast } = useToast();

  const [tab, setTab] = useState<TabKey>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    null | { type: 'suspend' | 'reactivate' | 'archive' | 'approve' }
  >(null);

  // Student assignment state
  const [studentSearch, setStudentSearch] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [showOverridePrompt, setShowOverridePrompt] = useState<string | null>(null);

  // Feedback state
  const [fbAuthor, setFbAuthor] = useState('');
  const [fbAuthorType, setFbAuthorType] = useState<FeedbackAuthorType>('guardian');
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>('punctuality');
  const [fbRating, setFbRating] = useState<number>(5);
  const [fbText, setFbText] = useState('');
  const [resolveNoteById, setResolveNoteById] = useState<Record<string, string>>({});

  // Incident state
  const [incDate, setIncDate] = useState(new Date().toISOString().slice(0, 10));
  const [incType, setIncType] = useState<IncidentType>('violation');
  const [incDesc, setIncDesc] = useState('');
  const [incAction, setIncAction] = useState('');
  const [incAttachments, setIncAttachments] = useState<string[]>([]);

  const vehicle = vehicles.find((v) => v.id === id);
  const driver = vehicle ? people.find((p) => p.id === vehicle.driverId) : undefined;
  const owner = vehicle ? people.find((p) => p.id === vehicle.ownerId) : undefined;

  const assignedStudents = useMemo(
    () => (vehicle ? students.filter((s) => !s.archived && s.vehicleId === vehicle.id) : []),
    [students, vehicle]
  );

  const vehicleFeedback = useMemo(
    () => (vehicle ? feedback.filter((f) => f.vehicleId === vehicle.id) : []),
    [feedback, vehicle]
  );

  const vehicleIncidents = useMemo(
    () => (vehicle ? incidents.filter((i) => i.vehicleId === vehicle.id) : []),
    [incidents, vehicle]
  );

  const vehicleAudit = useMemo(
    () => (vehicle ? auditLog.filter((a) => a.entityId === vehicle.id) : []),
    [auditLog, vehicle]
  );

  if (!vehicle) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-base font-semibold">গাড়ির প্রোফাইল পাওয়া যায়নি</p>
        <Link
          to="/vehicles"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          তালিকায় ফিরে যান
        </Link>
      </div>
    );
  }

  const validity = evaluateVehicleValidity(vehicle, driver, {
    thresholdDays: settings.warningThresholdDays,
  });
  const overcap = isOverCapacity(vehicle, assignedStudents.length);

  const unresolvedCount = vehicleFeedback.filter((f) => !f.resolved).length;
  const ratedFeedback = vehicleFeedback.filter((f) => typeof f.rating === 'number');
  const avgRating =
    ratedFeedback.length > 0
      ? (
          ratedFeedback.reduce((acc, cur) => acc + (cur.rating || 0), 0) / ratedFeedback.length
        ).toFixed(1)
      : null;

  const matchingUnassignedStudents = students
    .filter((s) => !s.archived && s.vehicleId !== vehicle.id)
    .filter((s) => {
      if (!studentSearch.trim()) return true;
      const q = studentSearch.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q) ||
        s.guardianMobile.includes(q)
      );
    })
    .slice(0, 8);

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    const nowIso = new Date().toISOString();
    try {
      if (confirmAction.type === 'suspend') {
        await saveVehicle({ ...vehicle, status: 'suspended', updatedAt: nowIso }, false, 'suspend');
        showToast(bn.toasts.suspended, 'warning');
      } else if (confirmAction.type === 'reactivate' || confirmAction.type === 'approve') {
        const nextYear = new Date();
        nextYear.setFullYear(nextYear.getFullYear() + 1);
        await saveVehicle(
          {
            ...vehicle,
            status: 'active',
            validFrom: vehicle.validFrom || nowIso.slice(0, 10),
            validUntil: vehicle.validUntil || nextYear.toISOString().slice(0, 10),
            approvedBy: account?.displayName || 'অ্যাডমিন',
            approvedAt: nowIso,
            updatedAt: nowIso,
          },
          false,
          confirmAction.type === 'approve' ? 'approve' : 'reactivate'
        );
        showToast(bn.toasts.approved);
      } else if (confirmAction.type === 'archive') {
        await saveVehicle({ ...vehicle, archived: true, updatedAt: nowIso }, false, 'archive');
        showToast(bn.toasts.archived);
        navigate('/vehicles');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'অপারেশন ব্যর্থ', 'error');
    } finally {
      setConfirmAction(null);
    }
  };

  const handleDocUpload = async (
    key: keyof VehicleDocUrls,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadTransportDocument(file, 'vehicles', vehicle.id, !isDemoMode);
      await saveVehicle(
        {
          ...vehicle,
          docUrls: { ...(vehicle.docUrls || {}), [key]: url },
          updatedAt: new Date().toISOString(),
        },
        false
      );
      showToast('ডকুমেন্ট সফলভাবে আপলোড হয়েছে');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'আপলোড ব্যর্থ', 'error');
    }
  };

  const handleAssignStudent = async (studentId: string, forceOverride = false) => {
    const stu = students.find((s) => s.id === studentId);
    if (!stu) return;

    if (assignedStudents.length >= vehicle.capacity && !forceOverride) {
      if (isAdmin) {
        setShowOverridePrompt(studentId);
      } else {
        showToast(bn.errors.overCapacityBlocked, 'error');
      }
      return;
    }

    const nowIso = new Date().toISOString();
    const prevHistory = stu.assignmentHistory || [];
    const updatedHistory = [
      ...prevHistory.map((h) => (!h.removedAt ? { ...h, removedAt: nowIso.slice(0, 10) } : h)),
      {
        vehicleId: vehicle.id,
        vehiclePlate: vehicle.plateNumber,
        assignedAt: nowIso.slice(0, 10),
        reason: forceOverride
          ? `অ্যাডমিন ওভাররাইড: ${overrideReason || 'জরুরি প্রয়োজনে'}`
          : 'নিয়মিত বরাদ্দ',
      },
    ];

    await saveStudent(
      {
        ...stu,
        vehicleId: vehicle.id,
        assignmentHistory: updatedHistory,
        updatedAt: nowIso,
      },
      false,
      'assign_student'
    );
    setShowOverridePrompt(null);
    setOverrideReason('');
    showToast(bn.toasts.studentAssigned);
  };

  const handleRemoveStudent = async (studentId: string) => {
    const stu = students.find((s) => s.id === studentId);
    if (!stu) return;
    const nowIso = new Date().toISOString();
    await saveStudent(
      {
        ...stu,
        vehicleId: null,
        assignmentHistory: (stu.assignmentHistory || []).map((h) =>
          !h.removedAt ? { ...h, removedAt: nowIso.slice(0, 10), reason: 'গাড়ি থেকে অপসারণ' } : h
        ),
        updatedAt: nowIso,
      },
      false,
      'remove_student'
    );
    showToast(bn.toasts.studentRemoved);
  };

  const handleAddFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = feedbackSchema.safeParse({
      vehicleId: vehicle.id,
      authorName: fbAuthor,
      authorType: fbAuthorType,
      rating: fbRating,
      category: fbCategory,
      text: fbText,
    });
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message || bn.errors.requiredField, 'error');
      return;
    }
    await saveFeedback(
      {
        id: generateSafeId('fb'),
        vehicleId: vehicle.id,
        authorName: sanitizeText(fbAuthor),
        authorType: fbAuthorType,
        rating: fbRating,
        category: fbCategory,
        text: sanitizeText(fbText),
        createdAt: new Date().toISOString(),
        createdBy: account?.uid || 'staff',
        resolved: false,
      },
      true
    );
    setFbAuthor('');
    setFbText('');
    showToast(bn.toasts.feedbackAdded);
  };

  const handleResolveFeedback = async (fbId: string) => {
    const target = vehicleFeedback.find((f) => f.id === fbId);
    if (!target) return;
    await saveFeedback(
      {
        ...target,
        resolved: true,
        resolutionNote: sanitizeText(resolveNoteById[fbId] || 'সমাধান করা হয়েছে'),
        resolvedAt: new Date().toISOString(),
        resolvedBy: account?.displayName || 'স্টাফ',
      },
      false
    );
    showToast(bn.toasts.feedbackResolved);
  };

  const handleAddIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = incidentSchema.safeParse({
      vehicleId: vehicle.id,
      date: incDate,
      type: incType,
      description: incDesc,
      actionTaken: incAction,
    });
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message || bn.errors.requiredField, 'error');
      return;
    }
    await saveIncident({
      id: generateSafeId('inc'),
      vehicleId: vehicle.id,
      date: incDate,
      type: incType,
      description: sanitizeText(incDesc),
      actionTaken: sanitizeText(incAction),
      attachments: incAttachments,
      createdAt: new Date().toISOString(),
      createdBy: account?.uid || 'staff',
    });
    setIncDesc('');
    setIncAction('');
    setIncAttachments([]);
    showToast(bn.toasts.incidentAdded);
  };

  const handleIncidentAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadTransportDocument(file, 'incidents', vehicle.id, !isDemoMode);
      setIncAttachments((prev) => [...prev, url]);
      showToast('সংযুক্তি যোগ হয়েছে');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'আপলোড ব্যর্থ', 'error');
    }
  };

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'overview', label: 'সার্বিক তথ্য' },
    { key: 'documents', label: 'ডকুমেন্ট ও সনদ' },
    { key: 'students', label: `শিক্ষার্থী (${toBengaliDigits(assignedStudents.length)})` },
    { key: 'feedback', label: `মতামত (${toBengaliDigits(vehicleFeedback.length)})` },
    { key: 'incidents', label: `ঘটনা (${toBengaliDigits(vehicleIncidents.length)})` },
    { key: 'history', label: 'পরিবর্তনের ইতিহাস' },
  ];

  return (
    <div className="space-y-6">
      <div className="no-print">
        <Link
          to="/vehicles"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-emerald-800 dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          সকল গাড়ির তালিকায় ফিরুন
        </Link>
      </div>

      {/* Header Card */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {driver?.photoUrl ? (
              <img
                src={driver.photoUrl}
                alt={driver.fullName}
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-emerald-100 text-lg font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {vehicle.plateNumber.slice(0, 2)}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                  {vehicle.plateNumber}
                </h1>
                <VehicleStatusBadge status={vehicle.status} />
                <ValidityBadge status={validity.overallStatus} />
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {bn.vehicleTypes[vehicle.type]} · গেট পাস:{' '}
                <span className="font-mono-tabular font-semibold">{vehicle.gatePassNo}</span> · রুট:{' '}
                {vehicle.routeArea}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {driver && (
              <Link
                to={`/drivers/${driver.id}`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                চালকের প্রোফাইল দেখুন →
              </Link>
            )}
            {driver?.mobile && (
              <a
                href={`tel:${driver.mobile}`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Phone className="h-3.5 w-3.5" />
                চালককে কল
              </a>
            )}
            {owner?.mobile && owner.id !== driver?.id && (
              <a
                href={`tel:${owner.mobile}`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Phone className="h-3.5 w-3.5" />
                মালিককে কল
              </a>
            )}
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Printer className="h-3.5 w-3.5" />
              গেট পাস প্রিন্ট
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {bn.app.edit}
              </button>
            )}
            {isAdmin && vehicle.status === 'pending' && (
              <button
                type="button"
                onClick={() => setConfirmAction({ type: 'approve' })}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-600"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                অনুমোদন করুন
              </button>
            )}
            {isAdmin && vehicle.status === 'active' && (
              <button
                type="button"
                onClick={() => setConfirmAction({ type: 'suspend' })}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
              >
                <PauseCircle className="h-3.5 w-3.5" />
                স্থগিত করুন
              </button>
            )}
            {isAdmin && vehicle.status === 'suspended' && (
              <button
                type="button"
                onClick={() => setConfirmAction({ type: 'reactivate' })}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-600"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                পুনরায় সক্রিয় করুন
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setConfirmAction({ type: 'archive' })}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              >
                <Archive className="h-3.5 w-3.5" />
                আর্কাইভ
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Validation Banner */}
      {(validity.issues.length > 0 || overcap || vehicle.status === 'suspended') && (
        <div
          className={`no-print rounded-xl border p-4 ${
            validity.overallStatus === 'expired' || vehicle.status === 'suspended' || overcap
              ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200'
              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">সতর্কতা ও যাচাই ফলাফল:</p>
              <ul className="list-disc space-y-0.5 pl-5 text-xs sm:text-sm">
                {vehicle.status === 'suspended' && (
                  <li>এই গাড়ির গেট পাস বর্তমানে স্থগিত রয়েছে।</li>
                )}
                {overcap && (
                  <li>
                    নির্ধারিত {toBengaliDigits(vehicle.capacity)}টি আসনের বিপরীতে{' '}
                    {toBengaliDigits(assignedStudents.length)} জন শিক্ষার্থী নির্ধারিত রয়েছে।
                  </li>
                )}
                {validity.issues.map((issue, idx) => (
                  <li key={idx}>{issue}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="no-print flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === t.key
                ? 'border-emerald-700 text-emerald-800 dark:border-emerald-400 dark:text-emerald-300'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Driver Card */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h2 className="border-b border-slate-100 pb-2.5 text-sm font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
                চালকের ব্যক্তিগত তথ্য
              </h2>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">পূর্ণ নাম</dt>
                  <dd className="text-right font-semibold">
                    {driver ? (
                      <Link
                        to={`/drivers/${driver.id}`}
                        className="text-emerald-800 hover:underline dark:text-emerald-400"
                      >
                        {driver.fullName}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">মোবাইল</dt>
                  <dd className="font-mono-tabular font-medium">
                    {toBengaliDigits(driver?.mobile)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">এনআইডি (NID)</dt>
                  <dd className="font-mono-tabular">{toBengaliDigits(driver?.nid)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">লাইসেন্স নং</dt>
                  <dd>{driver?.licenseNo || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">লাইসেন্স মেয়াদ</dt>
                  <dd>{formatBnDate(driver?.licenseExpiry)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">ঠিকানা</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {driver?.address || '—'}
                  </dd>
                </div>
                {driver?.emergencyContactName && (
                  <div>
                    <dt className="text-slate-500">জরুরি যোগাযোগ</dt>
                    <dd className="mt-0.5 text-xs">
                      {driver.emergencyContactName} ({toBengaliDigits(driver.emergencyContactMobile)})
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            {driver && (
              <Link
                to={`/drivers/${driver.id}`}
                className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
              >
                চালকের ৩৬০° পূর্ণ প্রোফাইল দেখুন →
              </Link>
            )}
          </div>

          {/* Owner & Vehicle Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="border-b border-slate-100 pb-2.5 text-sm font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
              মালিক ও গাড়ির তথ্য
            </h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">মালিকের নাম</dt>
                <dd className="text-right font-semibold">
                  {owner ? (
                    <Link
                      to={`/drivers/${owner.id}`}
                      className="text-emerald-800 hover:underline dark:text-emerald-400"
                    >
                      {owner.fullName}
                    </Link>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">মালিকের মোবাইল</dt>
                <dd className="font-mono-tabular">{toBengaliDigits(owner?.mobile)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">রেজিস্ট্রেশন নং</dt>
                <dd>{vehicle.registrationNo}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">ফিটনেস সনদ নং</dt>
                <dd>{vehicle.fitnessCertNo || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">আসন ও শিক্ষার্থী</dt>
                <dd className="tabular-nums font-semibold">
                  {toBengaliDigits(assignedStudents.length)} / {toBengaliDigits(vehicle.capacity)} জন
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">গেট পাস মেয়াদ</dt>
                <dd>{formatBnDate(vehicle.validUntil)}</dd>
              </div>
              {vehicle.notes && (
                <div>
                  <dt className="text-slate-500">অফিস নোট</dt>
                  <dd className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                    {vehicle.notes}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* QR Code Verification Card */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-5 text-center dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              পাবলিক যাচাইকরণ QR কোড
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              গেট গার্ড বা অভিভাবক স্ক্যান করে গাড়ির বৈধতা দেখতে পারবেন
            </p>
            <div className="my-4 rounded-xl border border-slate-200 bg-white p-3">
              <QRCodeSVG value={`${window.location.origin}/verify/${vehicle.id}`} size={140} />
            </div>
            <Link
              to={`/verify/${vehicle.id}`}
              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              পাবলিক যাচাইকরণ পেজ দেখুন →
            </Link>
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {validity.documents.map((docItem) => (
              <div
                key={docItem.kind}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {docItem.label}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  মেয়াদ: {formatBnDate(docItem.expiryDate)}
                </p>
                <div className="mt-3">
                  <ValidityBadge
                    status={docItem.status === 'missing' ? 'expired' : docItem.status}
                  />
                </div>
                {docItem.message && (
                  <p className="mt-2 text-xs text-red-700 dark:text-red-400">{docItem.message}</p>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              সংযুক্ত কাগজপত্র ও স্ক্যান কপি (JPG, PNG, PDF)
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  ['nidCopy', 'জাতীয় পরিচয়পত্র (NID) কপি'],
                  ['licenseCopy', 'ড্রাইভিং লাইসেন্স কপি'],
                  ['registrationCopy', 'রেজিস্ট্রেশন সনদ কপি'],
                  ['fitnessCopy', 'ফিটনেস সনদ কপি'],
                  ['insuranceCopy', 'ইন্সুরেন্স কপি'],
                ] as Array<[keyof VehicleDocUrls, string]>
              ).map(([key, label]) => {
                const url = vehicle.docUrls?.[key];
                return (
                  <div
                    key={key}
                    className="flex flex-col justify-between rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {label}
                      </p>
                      {url ? (
                        <div className="mt-2">
                          {url.startsWith('data:application/pdf') || url.includes('.pdf') ? (
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline"
                            >
                              <FileText className="h-4 w-4" />
                              PDF দেখুন
                            </a>
                          ) : (
                            <img
                              src={url}
                              alt={label}
                              className="mt-1 h-28 w-full rounded border border-slate-200 object-cover dark:border-slate-700"
                            />
                          )}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-slate-400">এখনো আপলোড করা হয়নি</p>
                      )}
                    </div>
                    {canWrite && (
                      <label className="mt-3 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{url ? 'পরিবর্তন করুন' : 'আপলোড করুন'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,application/pdf"
                          onChange={(e) => handleDocUpload(key, e)}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'students' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <p className="text-sm font-semibold">
                এই গাড়ির নির্ধারিত শিক্ষার্থী: {toBengaliDigits(assignedStudents.length)} /{' '}
                {toBengaliDigits(vehicle.capacity)} জন
              </p>
              {overcap && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  আসন সংখ্যার চেয়ে অতিরিক্ত শিক্ষার্থী রয়েছে!
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
            >
              <Printer className="h-3.5 w-3.5" />
              শিক্ষার্থী তালিকা প্রিন্ট
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {assignedStudents.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                এই গাড়িতে এখনো কোনো শিক্ষার্থী যুক্ত করা হয়নি।
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <th className="px-4 py-3">আইডি</th>
                    <th className="px-4 py-3">শিক্ষার্থীর নাম</th>
                    <th className="px-4 py-3">শ্রেণি / বিভাগ</th>
                    <th className="px-4 py-3">অভিভাবক ও মোবাইল</th>
                    <th className="px-4 py-3">পিকআপ পয়েন্ট</th>
                    {canWrite && <th className="no-print px-4 py-3 text-right">পদক্ষেপ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {assignedStudents.map((stu) => (
                    <tr key={stu.id}>
                      <td className="font-mono-tabular px-4 py-2.5 text-xs">{stu.studentId}</td>
                      <td className="px-4 py-2.5 font-medium">{stu.name}</td>
                      <td className="px-4 py-2.5">{stu.class}</td>
                      <td className="px-4 py-2.5">
                        {stu.guardianName} ·{' '}
                        <span className="font-mono-tabular text-xs">
                          {toBengaliDigits(stu.guardianMobile)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        {stu.pickupPoint || '—'}
                      </td>
                      {canWrite && (
                        <td className="no-print px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveStudent(stu.id)}
                            className="text-xs font-medium text-red-700 hover:underline dark:text-red-400"
                          >
                            সরান
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {canWrite && (
            <div className="no-print rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold">শিক্ষার্থী খুঁজুন এবং এই গাড়িতে যুক্ত করুন</h3>
              <input
                type="search"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="নাম, আইডি বা অভিভাবকের মোবাইল দিয়ে খুঁজুন..."
                className="mt-3 w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {showOverridePrompt && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs dark:border-amber-800 dark:bg-amber-950/40">
                  <p className="font-semibold text-amber-900 dark:text-amber-200">
                    গাড়ির আসন পূর্ণ! অ্যাডমিন হিসেবে অতিরিক্ত শিক্ষার্থী যোগ করতে কারণ উল্লেখ করুন:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="ওভাররাইডের কারণ..."
                      className="flex-1 rounded border border-amber-300 bg-white px-2.5 py-1.5 text-xs dark:border-amber-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleAssignStudent(showOverridePrompt, true)}
                      className="rounded bg-amber-700 px-3 py-1.5 font-medium text-white"
                    >
                      অনুমতি দিয়ে যুক্ত করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOverridePrompt(null)}
                      className="rounded border border-slate-300 px-3 py-1.5"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {matchingUnassignedStudents.map((stu) => (
                  <div key={stu.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-medium">{stu.name}</span>{' '}
                      <span className="text-xs text-slate-500">
                        ({stu.studentId} · {stu.class})
                      </span>
                      {stu.vehicleId && (
                        <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
                          · বর্তমানে অন্য গাড়িতে আছে (স্থানান্তর হবে)
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAssignStudent(stu.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      যুক্ত করুন
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'feedback' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5">
                <Star className="h-4 w-4 text-amber-500" />
                <span className="font-semibold">
                  গড় রেটিং: {avgRating ? toBengaliDigits(avgRating) : '—'} / ৫
                </span>
              </div>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="font-medium text-amber-700 dark:text-amber-400">
                অমীমাংসিত অভিযোগ: {toBengaliDigits(unresolvedCount)} টি
              </span>
            </div>

            {vehicleFeedback.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                এই গাড়ি সম্পর্কে এখনো কোনো মতামত বা অভিযোগ নোট করা হয়নি।
              </div>
            ) : (
              <div className="space-y-3">
                {vehicleFeedback.map((fb) => (
                  <div
                    key={fb.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {fb.authorName} · {bn.feedbackAuthors[fb.authorType]} ·{' '}
                        {bn.feedbackCategories[fb.category]}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          fb.resolved
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {fb.resolved ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        {fb.resolved ? 'সমাধান হয়েছে' : 'অমীমাংসিত'}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{fb.text}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {formatBnDateTime(fb.createdAt)}
                      {fb.rating ? ` · রেটিং: ${toBengaliDigits(fb.rating)}/৫` : ''}
                    </p>
                    {fb.resolved && fb.resolutionNote && (
                      <p className="mt-2 rounded bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                        সমাধান নোট: {fb.resolutionNote}
                      </p>
                    )}
                    {!fb.resolved && canWrite && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={resolveNoteById[fb.id] || ''}
                          onChange={(e) =>
                            setResolveNoteById((prev) => ({ ...prev, [fb.id]: e.target.value }))
                          }
                          placeholder="সমাধানের নোট লিখুন..."
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => handleResolveFeedback(fb.id)}
                          className="rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          সমাধান চিহ্নিত করুন
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {canWrite && (
            <form
              onSubmit={handleAddFeedback}
              className="h-fit space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-sm font-semibold">নতুন মতামত / অভিযোগ নোট করুন</h3>
              <input
                type="text"
                required
                placeholder="মন্তব্যকারীর নাম (যেমন: অভিভাবক)"
                value={fbAuthor}
                onChange={(e) => setFbAuthor(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={fbAuthorType}
                  onChange={(e) => setFbAuthorType(e.target.value as FeedbackAuthorType)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {Object.entries(bn.feedbackAuthors).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  value={fbCategory}
                  onChange={(e) => setFbCategory(e.target.value as FeedbackCategory)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {Object.entries(bn.feedbackCategories).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">রেটিং (১ থেকে ৫)</label>
                <select
                  value={fbRating}
                  onChange={(e) => setFbRating(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {toBengaliDigits(n)} স্টার
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                required
                placeholder="বিস্তারিত মন্তব্য লিখুন..."
                value={fbText}
                onChange={(e) => setFbText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                className="min-h-[40px] w-full rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                মতামত সংরক্ষণ করুন
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'incidents' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-3">
            {vehicleIncidents.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                এই গাড়ির কোনো দুর্ঘটনা বা নিয়ম ভঙ্গের রেকর্ড নেই।
              </div>
            ) : (
              vehicleIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-red-700 dark:text-red-400">
                      {bn.incidentTypes[inc.type]}
                    </span>
                    <span className="text-slate-500">{formatBnDate(inc.date)}</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-800 dark:text-slate-200">
                    {inc.description}
                  </p>
                  {inc.actionTaken && (
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                      গৃহীত পদক্ষেপ: {inc.actionTaken}
                    </p>
                  )}
                  {inc.attachments && inc.attachments.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {inc.attachments.map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-emerald-700 underline"
                        >
                          সংযুক্তি #{toBengaliDigits(idx + 1)}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {canWrite && (
            <form
              onSubmit={handleAddIncident}
              className="h-fit space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-sm font-semibold">নতুন ঘটনা / অভিযোগ লগ</h3>
              <input
                type="date"
                required
                value={incDate}
                onChange={(e) => setIncDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <select
                value={incType}
                onChange={(e) => setIncType(e.target.value as IncidentType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {Object.entries(bn.incidentTypes).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                required
                placeholder="ঘটনার বিবরণ..."
                value={incDesc}
                onChange={(e) => setIncDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <textarea
                rows={2}
                placeholder="গৃহীত পদক্ষেপ (ঐচ্ছিক)"
                value={incAction}
                onChange={(e) => setIncAction(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700">
                <Upload className="h-3.5 w-3.5" />
                <span>ছবি/ডকুমেন্ট সংযুক্ত ({toBengaliDigits(incAttachments.length)})</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={handleIncidentAttachment}
                  className="sr-only"
                />
              </label>
              <button
                type="submit"
                className="min-h-[40px] w-full rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                ঘটনা সংরক্ষণ করুন
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold">এই গাড়ির পরিবর্তনের অডিট ইতিহাস</h3>
          {vehicleAudit.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              কোনো পরিবর্তনের ইতিহাস এখনো রেকর্ড হয়নি (শুধুমাত্র অ্যাডমিন সম্পূর্ণ লগ দেখতে পান)।
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {vehicleAudit.map((entry) => (
                <div key={entry.id} className="flex flex-wrap justify-between gap-2 py-3 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {entry.action}
                    </span>{' '}
                    · পরিবর্তনকারী: {entry.actorName || entry.actorUid}
                  </div>
                  <span className="text-slate-500">{formatBnDateTime(entry.timestamp)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <VehicleFormModal
        open={editOpen}
        existingVehicle={vehicle}
        onClose={() => setEditOpen(false)}
      />

      <GatePassPrintModal
        open={printOpen}
        vehicle={vehicle}
        driver={driver}
        owner={owner}
        studentCount={assignedStudents.length}
        onClose={() => setPrintOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmAction)}
        destructive={confirmAction?.type === 'suspend' || confirmAction?.type === 'archive'}
        message={
          confirmAction?.type === 'suspend'
            ? 'আপনি কি নিশ্চিতভাবে এই গাড়ির গেট পাস সাময়িকভাবে স্থগিত করতে চান?'
            : confirmAction?.type === 'archive'
            ? 'আপনি কি এই গাড়িটি আর্কাইভ করতে চান? আর্কাইভ করলে এটি সক্রিয় তালিকা থেকে সরে যাবে।'
            : 'আপনি কি এই গাড়ির গেট পাস অনুমোদন ও সক্রিয় করতে চান?'
        }
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
