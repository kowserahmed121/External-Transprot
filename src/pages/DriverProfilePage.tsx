import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Car,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  GraduationCap,
  MapPin,
  MessageSquareWarning,
  Phone,
  Printer,
  ShieldAlert,
  Star,
  Upload,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDate, formatBnDateTime, toBengaliDigits } from '../i18n/bn';
import { exportRowsToCsv } from '../lib/utils';
import { evaluateDocumentExpiry, evaluateVehicleValidity, isOverCapacity } from '../lib/validity';
import { personSchema, sanitizeText } from '../lib/validation';
import { uploadTransportDocument } from '../services/storageService';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GatePassPrintModal } from '../components/GatePassPrintModal';
import { ValidityBadge, VehicleStatusBadge } from '../components/StatusBadge';
import type { Person, Vehicle } from '../types';

const ROLE_LABELS: Record<Person['role'], string> = {
  both: 'গাড়ির মালিক ও চালক',
  driver: 'নিয়োজিত চালক',
  owner: 'গাড়ির মালিক',
};

export function DriverProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { canWrite, isAdmin, isDemoMode } = useAuth();
  const {
    people,
    vehicles,
    students,
    feedback,
    incidents,
    settings,
    savePerson,
  } = useTransportData();
  const { showToast } = useToast();

  const person = people.find((p) => p.id === id);

  const [printTarget, setPrintTarget] = useState<Vehicle | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [archiveConfirm, setArchiveConfirm] = useState(false);

  // Edit form state
  const [editRole, setEditRole] = useState<Person['role']>(person?.role || 'both');
  const [editName, setEditName] = useState(person?.fullName || '');
  const [editNid, setEditNid] = useState(person?.nid || '');
  const [editMobile, setEditMobile] = useState(person?.mobile || '');
  const [editAltMobile, setEditAltMobile] = useState(person?.altMobile || '');
  const [editAddress, setEditAddress] = useState(person?.address || '');
  const [editPhoto, setEditPhoto] = useState(person?.photoUrl || '');
  const [editLicNo, setEditLicNo] = useState(person?.licenseNo || '');
  const [editLicType, setEditLicType] = useState(person?.licenseType || 'পেশাদার (হালকা)');
  const [editLicExpiry, setEditLicExpiry] = useState(person?.licenseExpiry || '');
  const [editEmgName, setEditEmgName] = useState(person?.emergencyContactName || '');
  const [editEmgMobile, setEditEmgMobile] = useState(person?.emergencyContactMobile || '');
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openEditModal = () => {
    if (!person) return;
    setEditRole(person.role);
    setEditName(person.fullName);
    setEditNid(person.nid);
    setEditMobile(person.mobile);
    setEditAltMobile(person.altMobile || '');
    setEditAddress(person.address);
    setEditPhoto(person.photoUrl || '');
    setEditLicNo(person.licenseNo || '');
    setEditLicType(person.licenseType || 'পেশাদার (হালকা)');
    setEditLicExpiry(person.licenseExpiry || '');
    setEditEmgName(person.emergencyContactName || '');
    setEditEmgMobile(person.emergencyContactMobile || '');
    setEditError(null);
    setEditOpen(true);
  };

  const linkedVehicles = useMemo(() => {
    if (!person) return [];
    return vehicles.filter(
      (v) => !v.archived && (v.driverId === person.id || v.ownerId === person.id)
    );
  }, [vehicles, person]);

  const linkedVehicleIds = useMemo(
    () => new Set(linkedVehicles.map((v) => v.id)),
    [linkedVehicles]
  );

  const rosterStudents = useMemo(() => {
    return students.filter(
      (s) => !s.archived && s.vehicleId && linkedVehicleIds.has(s.vehicleId)
    );
  }, [students, linkedVehicleIds]);

  const personFeedback = useMemo(() => {
    return feedback.filter((f) => linkedVehicleIds.has(f.vehicleId));
  }, [feedback, linkedVehicleIds]);

  const personIncidents = useMemo(() => {
    return incidents.filter((i) => linkedVehicleIds.has(i.vehicleId));
  }, [incidents, linkedVehicleIds]);

  if (!person) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-base font-semibold">চালক বা মালিকের প্রোফাইল পাওয়া যায়নি</p>
        <Link
          to="/drivers"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
        >
          <ArrowLeft className="h-4 w-4" />
          চালক ও মালিক তালিকায় ফিরে যান
        </Link>
      </div>
    );
  }

  const licenseEval = evaluateDocumentExpiry(
    'license',
    'ড্রাইভিং লাইসেন্স',
    person.licenseExpiry,
    settings.warningThresholdDays
  );
  const licenseBadgeStatus = licenseEval.status === 'missing' ? 'expired' : licenseEval.status;

  const ratedFeedback = personFeedback.filter((f) => typeof f.rating === 'number');
  const avgRating =
    ratedFeedback.length > 0
      ? (
          ratedFeedback.reduce((sum, f) => sum + (f.rating || 0), 0) / ratedFeedback.length
        ).toFixed(1)
      : null;
  const unresolvedFeedbackCount = personFeedback.filter((f) => !f.resolved).length;

  const vehicleValidityAlerts = linkedVehicles
    .map((v) => {
      const vDriver = people.find((p) => p.id === v.driverId);
      const val = evaluateVehicleValidity(v, vDriver, {
        thresholdDays: settings.warningThresholdDays,
      });
      const count = rosterStudents.filter((s) => s.vehicleId === v.id).length;
      const overcap = isOverCapacity(v, count);
      return { vehicle: v, validity: val, count, overcap };
    })
    .filter(
      (item) =>
        item.validity.issues.length > 0 || item.overcap || item.vehicle.status === 'suspended'
    );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadTransportDocument(file, 'people', person.id, !isDemoMode);
      setEditPhoto(url);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ হয়েছে');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    const parsed = personSchema.safeParse({
      fullName: editName,
      nid: editNid,
      mobile: editMobile,
      altMobile: editAltMobile,
      address: editAddress,
      licenseNo: editLicNo,
      licenseType: editLicType,
      licenseExpiry: editLicExpiry,
      emergencyContactName: editEmgName,
      emergencyContactMobile: editEmgMobile,
    });
    if (!parsed.success) {
      setEditError(parsed.error.issues[0]?.message || bn.errors.requiredField);
      return;
    }

    setSaving(true);
    try {
      await savePerson(
        {
          ...person,
          role: editRole,
          fullName: sanitizeText(editName),
          nid: editNid.trim(),
          mobile: editMobile.trim(),
          altMobile: editAltMobile.trim() || undefined,
          address: sanitizeText(editAddress),
          photoUrl: editPhoto || undefined,
          licenseNo: sanitizeText(editLicNo) || undefined,
          licenseType: sanitizeText(editLicType) || undefined,
          licenseExpiry: editLicExpiry || undefined,
          emergencyContactName: sanitizeText(editEmgName) || undefined,
          emergencyContactMobile: editEmgMobile.trim() || undefined,
          updatedAt: new Date().toISOString(),
        },
        false
      );
      showToast(bn.toasts.saved);
      setEditOpen(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'সংরক্ষণে সমস্যা হয়েছে');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    await savePerson({ ...person, archived: true, updatedAt: new Date().toISOString() }, false);
    showToast(bn.toasts.archived);
    navigate('/drivers');
  };

  const handleExportStudentsCsv = () => {
    exportRowsToCsv(
      `driver-${person.id}-students.csv`,
      ['শিক্ষার্থী আইডি', 'নাম', 'শ্রেণি', 'গাড়ির নম্বর', 'পিকআপ পয়েন্ট', 'অভিভাবক', 'মোবাইল'],
      rosterStudents.map((s) => {
        const v = linkedVehicles.find((veh) => veh.id === s.vehicleId);
        return [
          s.studentId,
          s.name,
          s.class,
          v?.plateNumber || '',
          s.pickupPoint || '',
          s.guardianName,
          s.guardianMobile,
        ];
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/drivers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-emerald-800 dark:text-slate-400 dark:hover:text-emerald-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          সকল চালক ও মালিক তালিকায় ফিরুন
        </Link>
        <Link
          to="/vehicles"
          className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
        >
          সব গাড়ির তালিকা →
        </Link>
      </div>

      {/* Executive Driver Hero Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex flex-wrap items-center gap-5">
            {person.photoUrl ? (
              <img
                src={person.photoUrl}
                alt={person.fullName}
                referrerPolicy="no-referrer"
                className="h-24 w-24 shrink-0 rounded-2xl border border-slate-200 object-cover dark:border-slate-700"
              />
            ) : (
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                <User className="h-10 w-10" />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {person.fullName}
                </h1>
                {person.role !== 'owner' && <ValidityBadge status={licenseBadgeStatus} />}
              </div>
              <p className="text-sm font-medium text-emerald-800 dark:text-emerald-400">
                {ROLE_LABELS[person.role]}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-mono-tabular">
                  মোবাইল: <strong className="text-slate-900 dark:text-slate-200">{toBengaliDigits(person.mobile)}</strong>
                </span>
                <span className="font-mono-tabular">
                  NID: <strong className="text-slate-900 dark:text-slate-200">{toBengaliDigits(person.nid)}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {person.address}
                </span>
              </div>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <a
              href={`tel:${person.mobile}`}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>কল করুন</span>
            </a>
            {person.emergencyContactMobile && (
              <a
                href={`tel:${person.emergencyContactMobile}`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>জরুরি কল</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>প্রিন্ট</span>
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{bn.app.edit}</span>
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setArchiveConfirm(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>আর্কাইভ</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Warning Banner if License or Vehicle issues */}
      {(licenseEval.message || vehicleValidityAlerts.length > 0) && person.role !== 'owner' && (
        <div
          className={`no-print rounded-xl border p-4 ${
            licenseEval.status === 'expired' || licenseEval.status === 'missing'
              ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200'
              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="space-y-1 text-xs sm:text-sm">
              <p className="font-semibold">সতর্কতা ও ডকুমেন্ট যাচাই:</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {licenseEval.message && <li>{licenseEval.message}</li>}
                {vehicleValidityAlerts.map((item) => (
                  <li key={item.vehicle.id}>
                    <strong>{item.vehicle.plateNumber}:</strong>{' '}
                    {item.vehicle.status === 'suspended'
                      ? 'গাড়িটি স্থগিত অবস্থায় রয়েছে।'
                      : item.overcap
                      ? `আসন সংখ্যার চেয়ে বেশি শিক্ষার্থী (${toBengaliDigits(item.count)}/${toBengaliDigits(item.vehicle.capacity)})।`
                      : item.validity.issues[0]}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* 4-KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Car className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>সংযুক্ত গাড়ি</span>
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {toBengaliDigits(linkedVehicles.length)} টি
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <GraduationCap className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>মোট শিক্ষার্থী</span>
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-800 dark:text-emerald-300">
            {toBengaliDigits(rosterStudents.length)} জন
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <FileText className="h-3.5 w-3.5 text-slate-500" />
            <span>লাইসেন্সের মেয়াদ</span>
          </p>
          <p className="tabular-nums mt-1 text-lg font-bold text-slate-900 dark:text-white">
            {person.role === 'owner'
              ? 'প্রযোজ্য নয়'
              : licenseEval.daysRemaining !== null
              ? licenseEval.daysRemaining >= 0
                ? `${toBengaliDigits(licenseEval.daysRemaining)} দিন বাকি`
                : `${toBengaliDigits(Math.abs(licenseEval.daysRemaining))} দিন আগে শেষ`
              : 'তথ্য নেই'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Star className="h-3.5 w-3.5 text-amber-500" />
            <span>অভিভাবক রেটিং ও অভিযোগ</span>
          </p>
          <p className="tabular-nums mt-1 text-lg font-bold text-slate-900 dark:text-white">
            {avgRating ? `${toBengaliDigits(avgRating)} / ৫` : '—'}
            {unresolvedFeedbackCount > 0 && (
              <span className="ml-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                ({toBengaliDigits(unresolvedFeedbackCount)} অমীমাংসিত)
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Personal Details + Assigned Vehicles */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Identity & License Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="border-b border-slate-100 pb-2.5 text-sm font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
            ব্যক্তিগত ও লাইসেন্সের বিস্তারিত তথ্য
          </h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">পূর্ণ নাম</dt>
              <dd className="text-right font-semibold">{person.fullName}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">ভূমিকা</dt>
              <dd className="text-right">{ROLE_LABELS[person.role]}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">মোবাইল</dt>
              <dd className="font-mono-tabular font-medium">{toBengaliDigits(person.mobile)}</dd>
            </div>
            {person.altMobile && (
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">বিকল্প মোবাইল</dt>
                <dd className="font-mono-tabular">{toBengaliDigits(person.altMobile)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">এনআইডি (NID)</dt>
              <dd className="font-mono-tabular">{toBengaliDigits(person.nid)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">লাইসেন্স নম্বর</dt>
              <dd className="font-mono-tabular">{person.licenseNo || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">লাইসেন্স ধরন</dt>
              <dd>{person.licenseType || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">লাইসেন্স মেয়াদ</dt>
              <dd>{formatBnDate(person.licenseExpiry)}</dd>
            </div>
            <div className="border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <dt className="text-xs text-slate-500">স্থায়ী / বর্তমান ঠিকানা</dt>
              <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{person.address}</dd>
            </div>
            {(person.emergencyContactName || person.emergencyContactMobile) && (
              <div className="border-t border-slate-100 pt-2.5 dark:border-slate-800">
                <dt className="text-xs text-slate-500">জরুরি যোগাযোগ</dt>
                <dd className="mt-0.5 text-xs font-medium">
                  {person.emergencyContactName || 'পরিবার'}{' '}
                  {person.emergencyContactMobile
                    ? `(${toBengaliDigits(person.emergencyContactMobile)})`
                    : ''}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {/* Vehicles Owned/Driven */}
        <section className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              পরিচালিত ও মালিকানাধীন গাড়িসমূহ ({toBengaliDigits(linkedVehicles.length)})
            </h2>
          </div>

          {linkedVehicles.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              এই ব্যক্তির অধীনে এখনো কোনো গাড়ি নিবন্ধিত নেই।
            </div>
          ) : (
            <div className="space-y-4">
              {linkedVehicles.map((v) => {
                const vDriver = people.find((p) => p.id === v.driverId);
                const vOwner = people.find((p) => p.id === v.ownerId);
                const validity = evaluateVehicleValidity(v, vDriver, {
                  thresholdDays: settings.warningThresholdDays,
                });
                const stuCount = rosterStudents.filter((s) => s.vehicleId === v.id).length;
                const overcap = isOverCapacity(v, stuCount);
                const occupancyPct = Math.min(
                  100,
                  Math.round((stuCount / Math.max(1, v.capacity)) * 100)
                );

                return (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/vehicles/${v.id}`}
                            className="text-lg font-bold text-emerald-800 hover:underline dark:text-emerald-400"
                          >
                            {v.plateNumber}
                          </Link>
                          <VehicleStatusBadge status={v.status} />
                          <ValidityBadge status={validity.overallStatus} />
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                          {bn.vehicleTypes[v.type]} · গেট পাস:{' '}
                          <span className="font-mono-tabular font-semibold">{v.gatePassNo}</span> · রুট:{' '}
                          {v.routeArea}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          ভূমিকা:{' '}
                          {v.driverId === person.id && v.ownerId === person.id
                            ? 'মালিক ও চালক'
                            : v.driverId === person.id
                            ? `চালক (মালিক: ${vOwner?.fullName || '—'})`
                            : `মালিক (চালক: ${vDriver?.fullName || '—'})`}
                        </p>
                      </div>

                      <div className="no-print flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setPrintTarget(v)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>গেট পাস প্রিন্ট</span>
                        </button>
                        <Link
                          to={`/vehicles/${v.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <span>গাড়ির প্রোফাইল</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>

                    {/* Capacity Bar */}
                    <div className="mt-4">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600 dark:text-slate-400">
                          শিক্ষার্থী ধারণক্ষমতা
                        </span>
                        <span
                          className={`tabular-nums font-semibold ${
                            overcap
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {toBengaliDigits(stuCount)} / {toBengaliDigits(v.capacity)} জন
                          {overcap ? ' (অতিরিক্ত!)' : ''}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            overcap
                              ? 'bg-red-600'
                              : occupancyPct >= 85
                              ? 'bg-amber-600'
                              : 'bg-emerald-700 dark:bg-emerald-500'
                          }`}
                          style={{ width: `${occupancyPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Document Quick Grid */}
                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4 dark:border-slate-800">
                      <div>
                        <span className="text-slate-500">রেজিস্ট্রেশন</span>
                        <p className="mt-0.5 font-medium">{v.registrationNo}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">ফিটনেস মেয়াদ</span>
                        <p className="mt-0.5 font-medium">{formatBnDate(v.fitnessExpiry)}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">ইন্সুরেন্স মেয়াদ</span>
                        <p className="mt-0.5 font-medium">{formatBnDate(v.insuranceExpiry)}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">গেট পাস মেয়াদ</span>
                        <p className="mt-0.5 font-medium">{formatBnDate(v.validUntil)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Complete Student Roster Under This Driver */}
      <section className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              এই চালকের অধীনে যাতায়াতকারী শিক্ষার্থীদের তালিকা ({toBengaliDigits(rosterStudents.length)} জন)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              সকল নির্ধারিত গাড়ির শিক্ষার্থীদের সম্মিলিত তালিকা ও অভিভাবকের যোগাযোগ নম্বর
            </p>
          </div>
          {rosterStudents.length > 0 && (
            <div className="no-print flex gap-2">
              <button
                type="button"
                onClick={handleExportStudentsCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{bn.app.exportCsv}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>তালিকা প্রিন্ট</span>
              </button>
            </div>
          )}
        </div>

        {rosterStudents.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            এই চালকের গাড়িতে এখনো কোনো শিক্ষার্থী যুক্ত করা হয়নি।
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th className="px-4 py-3">আইডি</th>
                  <th className="px-4 py-3">শিক্ষার্থীর নাম</th>
                  <th className="px-4 py-3">শ্রেণি</th>
                  <th className="px-4 py-3">গাড়ির নম্বর</th>
                  <th className="px-4 py-3">পিকআপ পয়েন্ট</th>
                  <th className="px-4 py-3">অভিভাবক ও কল</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rosterStudents.map((stu) => {
                  const veh = linkedVehicles.find((v) => v.id === stu.vehicleId);
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="font-mono-tabular px-4 py-2.5 text-xs">{stu.studentId}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                        {stu.name}
                      </td>
                      <td className="px-4 py-2.5">{stu.class}</td>
                      <td className="px-4 py-2.5">
                        {veh ? (
                          <Link
                            to={`/vehicles/${veh.id}`}
                            className="text-xs font-medium text-emerald-800 hover:underline dark:text-emerald-400"
                          >
                            {veh.plateNumber}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                        {stu.pickupPoint || '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="text-xs">{stu.guardianName} · </span>
                        <a
                          href={`tel:${stu.guardianMobile}`}
                          className="font-mono-tabular text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                        >
                          {toBengaliDigits(stu.guardianMobile)}
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Feedback & Incidents across this driver's vehicles */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <MessageSquareWarning className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              <span>অভিভাবক ও স্টাফদের মতামত ({toBengaliDigits(personFeedback.length)})</span>
            </h2>
          </div>
          {personFeedback.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              এখনো কোনো মতামত বা অভিযোগ রেকর্ড হয়নি।
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {personFeedback.map((fb) => {
                const veh = linkedVehicles.find((v) => v.id === fb.vehicleId);
                return (
                  <div key={fb.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {fb.authorName} ({bn.feedbackAuthors[fb.authorType]}) ·{' '}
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
                    <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{fb.text}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {veh?.plateNumber} · {formatBnDateTime(fb.createdAt)}
                      {fb.rating ? ` · রেটিং: ${toBengaliDigits(fb.rating)}/৫` : ''}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <ShieldAlert className="h-4 w-4 text-red-700 dark:text-red-400" />
              <span>ঘটনা ও নিয়ম ভঙ্গের ইতিহাস ({toBengaliDigits(personIncidents.length)})</span>
            </h2>
          </div>
          {personIncidents.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              আলহামদুলিল্লাহ, কোনো দুর্ঘটনা বা নিয়ম ভঙ্গের রেকর্ড নেই।
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {personIncidents.map((inc) => {
                const veh = linkedVehicles.find((v) => v.id === inc.vehicleId);
                return (
                  <div key={inc.id} className="py-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-red-700 dark:text-red-400">
                        {bn.incidentTypes[inc.type]} · {veh?.plateNumber}
                      </span>
                      <span className="text-slate-500">{formatBnDate(inc.date)}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                      {inc.description}
                    </p>
                    {inc.actionTaken && (
                      <p className="mt-1 text-xs text-slate-500">পদক্ষেপ: {inc.actionTaken}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Edit Driver Modal */}
      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-base font-bold">চালক / মালিকের তথ্য সম্পাদনা</h2>
              <button type="button" onClick={() => setEditOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              {editError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                  {editError}
                </div>
              )}

              <div className="flex items-center gap-4">
                {editPhoto ? (
                  <img
                    src={editPhoto}
                    alt={editName}
                    className="h-14 w-14 rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400">
                    ছবি
                  </div>
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700">
                  <Upload className="h-3.5 w-3.5" />
                  <span>ছবি পরিবর্তন করুন</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">ভূমিকা *</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as Person['role'])}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="both">গাড়ির মালিক ও চালক</option>
                    <option value="driver">শুধুমাত্র চালক</option>
                    <option value="owner">শুধুমাত্র মালিক</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">পূর্ণ নাম *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">মোবাইল নম্বর *</label>
                  <input
                    type="tel"
                    required
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">বিকল্প মোবাইল</label>
                  <input
                    type="tel"
                    value={editAltMobile}
                    onChange={(e) => setEditAltMobile(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">NID *</label>
                  <input
                    type="text"
                    required
                    value={editNid}
                    onChange={(e) => setEditNid(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">ঠিকানা *</label>
                  <input
                    type="text"
                    required
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">ড্রাইভিং লাইসেন্স নম্বর</label>
                  <input
                    type="text"
                    value={editLicNo}
                    onChange={(e) => setEditLicNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">লাইসেন্স ধরন</label>
                  <input
                    type="text"
                    value={editLicType}
                    onChange={(e) => setEditLicType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">লাইসেন্স মেয়াদ</label>
                  <input
                    type="date"
                    value={editLicExpiry}
                    onChange={(e) => setEditLicExpiry(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">জরুরি যোগাযোগ ব্যক্তি</label>
                  <input
                    type="text"
                    value={editEmgName}
                    onChange={(e) => setEditEmgName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium">জরুরি মোবাইল</label>
                  <input
                    type="tel"
                    value={editEmgMobile}
                    onChange={(e) => setEditEmgMobile(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
                >
                  {bn.app.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving ? 'সংরক্ষণ হচ্ছে...' : bn.app.save}
                </button>
              </div>
            </form>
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

      <ConfirmDialog
        open={archiveConfirm}
        destructive
        message="আপনি কি নিশ্চিতভাবে এই চালক/মালিকের প্রোফাইলটি আর্কাইভ করতে চান?"
        onConfirm={handleArchive}
        onCancel={() => setArchiveConfirm(false)}
      />
    </div>
  );
}
