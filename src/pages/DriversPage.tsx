import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Car,
  CheckCircle2,
  GraduationCap,
  Phone,
  Plus,
  Search,
  Star,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDate, toBengaliDigits } from '../i18n/bn';
import { generateSafeId } from '../lib/utils';
import { evaluateDocumentExpiry } from '../lib/validity';
import { personSchema, sanitizeText } from '../lib/validation';
import { uploadTransportDocument } from '../services/storageService';
import { TableSkeleton } from '../components/Skeletons';
import { ValidityBadge } from '../components/StatusBadge';
import type { Person } from '../types';

const ROLE_LABELS: Record<Person['role'], string> = {
  both: 'গাড়ির মালিক ও চালক',
  driver: 'নিয়োজিত চালক',
  owner: 'গাড়ির মালিক',
};

export function DriversPage() {
  const { canWrite, isDemoMode } = useAuth();
  const { people, vehicles, students, feedback, settings, loading, savePerson } =
    useTransportData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | Person['role']>('all');
  const [licenseFilter, setLicenseFilter] = useState<'all' | 'valid' | 'expiring' | 'expired'>(
    'all'
  );
  const [addOpen, setAddOpen] = useState(false);

  // Add person modal state
  const [role, setRole] = useState<Person['role']>('both');
  const [fullName, setFullName] = useState('');
  const [nid, setNid] = useState('');
  const [mobile, setMobile] = useState('');
  const [altMobile, setAltMobile] = useState('');
  const [address, setAddress] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [licenseNo, setLicenseNo] = useState('');
  const [licenseType, setLicenseType] = useState('পেশাদার (হালকা)');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactMobile, setEmergencyContactMobile] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeVehicles = useMemo(() => vehicles.filter((v) => !v.archived), [vehicles]);
  const activeStudents = useMemo(() => students.filter((s) => !s.archived), [students]);

  const enriched = useMemo(() => {
    return people
      .filter((p) => !p.archived)
      .map((person) => {
        const linkedVehicles = activeVehicles.filter(
          (v) => v.driverId === person.id || v.ownerId === person.id
        );
        const vehicleIds = new Set(linkedVehicles.map((v) => v.id));
        const studentCount = activeStudents.filter(
          (s) => s.vehicleId && vehicleIds.has(s.vehicleId)
        ).length;
        const personFeedback = feedback.filter((f) => vehicleIds.has(f.vehicleId));
        const rated = personFeedback.filter((f) => typeof f.rating === 'number');
        const avgRating =
          rated.length > 0
            ? (rated.reduce((sum, f) => sum + (f.rating || 0), 0) / rated.length).toFixed(1)
            : null;
        const licenseEval = evaluateDocumentExpiry(
          'license',
          'ড্রাইভিং লাইসেন্স',
          person.licenseExpiry,
          settings.warningThresholdDays
        );
        const effectiveValidity =
          licenseEval.status === 'missing' ? 'expired' : licenseEval.status;
        return {
          person,
          linkedVehicles,
          studentCount,
          avgRating,
          licenseEval,
          effectiveValidity,
        };
      });
  }, [people, activeVehicles, activeStudents, feedback, settings.warningThresholdDays]);

  const summary = useMemo(() => {
    const total = enriched.length;
    const validLic = enriched.filter((e) => e.licenseEval.status === 'valid').length;
    const expiringLic = enriched.filter((e) => e.licenseEval.status === 'expiring').length;
    const expiredOrMissingLic = enriched.filter(
      (e) => e.licenseEval.status === 'expired' || e.licenseEval.status === 'missing'
    ).length;
    return { total, validLic, expiringLic, expiredOrMissingLic };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((row) => {
      if (roleFilter !== 'all' && row.person.role !== roleFilter) return false;
      if (licenseFilter !== 'all' && row.effectiveValidity !== licenseFilter) return false;
      if (!q) return true;
      return (
        row.person.fullName.toLowerCase().includes(q) ||
        row.person.mobile.includes(q) ||
        row.person.nid.includes(q) ||
        (row.person.licenseNo || '').toLowerCase().includes(q) ||
        row.linkedVehicles.some(
          (v) =>
            v.plateNumber.toLowerCase().includes(q) || v.gatePassNo.toLowerCase().includes(q)
        )
      );
    });
  }, [enriched, search, roleFilter, licenseFilter]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadTransportDocument(file, 'people', 'new_person', !isDemoMode);
      setPhotoUrl(url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি');
    }
  };

  const handleAddPerson = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = personSchema.safeParse({
      fullName,
      nid,
      mobile,
      altMobile,
      address,
      licenseNo,
      licenseType,
      licenseExpiry,
      emergencyContactName,
      emergencyContactMobile,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || bn.errors.requiredField);
      return;
    }

    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const newPerson: Person = {
        id: generateSafeId(role === 'owner' ? 'own' : 'drv'),
        role,
        fullName: sanitizeText(fullName),
        nid: nid.trim(),
        mobile: mobile.trim(),
        altMobile: altMobile.trim() || undefined,
        address: sanitizeText(address),
        photoUrl: photoUrl || undefined,
        licenseNo: sanitizeText(licenseNo) || undefined,
        licenseType: sanitizeText(licenseType) || undefined,
        licenseExpiry: licenseExpiry || undefined,
        emergencyContactName: sanitizeText(emergencyContactName) || undefined,
        emergencyContactMobile: emergencyContactMobile.trim() || undefined,
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await savePerson(newPerson, true);
      showToast(bn.toasts.saved);
      setAddOpen(false);
      setFullName('');
      setNid('');
      setMobile('');
      setAltMobile('');
      setAddress('');
      setPhotoUrl('');
      setLicenseNo('');
      setLicenseExpiry('');
      setEmergencyContactName('');
      setEmergencyContactMobile('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'সংরক্ষণে সমস্যা হয়েছে');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <TableSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {bn.nav.drivers} প্রোফাইল ডিরেক্টরি
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            যেকোনো চালক বা মালিকের উপর ক্লিক করে তার গাড়ি, কাগজপত্র ও শিক্ষার্থীদের পূর্ণ প্রোফাইল দেখুন
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন চালক / মালিক যোগ</span>
          </button>
        )}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">মোট নিবন্ধিত ব্যক্তি</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {toBengaliDigits(summary.total)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>বৈধ লাইসেন্স</span>
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {toBengaliDigits(summary.validLic)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>শীঘ্রই মেয়াদ শেষ</span>
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400">
            {toBengaliDigits(summary.expiringLic)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1.5 text-xs text-red-700 dark:text-red-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>মেয়াদোত্তীর্ণ / তথ্য নেই</span>
          </p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-red-700 dark:text-red-400">
            {toBengaliDigits(summary.expiredOrMissingLic)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, মোবাইল, NID, লাইসেন্স বা গাড়ির নম্বর দিয়ে খুঁজুন..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | Person['role'])}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">সকল ভূমিকা</option>
          <option value="both">গাড়ির মালিক ও চালক</option>
          <option value="driver">শুধুমাত্র চালক</option>
          <option value="owner">শুধুমাত্র মালিক</option>
        </select>
        <select
          value={licenseFilter}
          onChange={(e) =>
            setLicenseFilter(e.target.value as 'all' | 'valid' | 'expiring' | 'expired')
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">সকল লাইসেন্স অবস্থা</option>
          <option value="valid">{bn.validity.valid}</option>
          <option value="expiring">{bn.validity.expiring}</option>
          <option value="expired">মেয়াদোত্তীর্ণ / তথ্য নেই</option>
        </select>
      </div>

      {/* Driver Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          ফিল্টার অনুযায়ী কোনো চালক বা মালিক পাওয়া যায়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(({ person, linkedVehicles, studentCount, avgRating, effectiveValidity }) => (
            <div
              key={person.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-800"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/drivers/${person.id}`} className="flex items-center gap-3.5 group">
                    {person.photoUrl ? (
                      <img
                        src={person.photoUrl}
                        alt={person.fullName}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        <User className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-slate-900 group-hover:text-emerald-800 group-hover:underline dark:text-white dark:group-hover:text-emerald-400">
                        {person.fullName}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {ROLE_LABELS[person.role]}
                      </p>
                      <p className="font-mono-tabular mt-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                        {toBengaliDigits(person.mobile)}
                      </p>
                    </div>
                  </Link>
                  {person.role !== 'owner' && <ValidityBadge status={effectiveValidity} />}
                </div>

                {/* Details */}
                <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                  <div>
                    <span className="text-slate-500">লাইসেন্স নং</span>
                    <p className="font-mono-tabular mt-0.5 truncate font-medium text-slate-800 dark:text-slate-200">
                      {person.licenseNo || 'তথ্য নেই'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">লাইসেন্স মেয়াদ</span>
                    <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                      {formatBnDate(person.licenseExpiry)}
                    </p>
                  </div>
                </div>

                {/* Linked Vehicles */}
                <div className="mt-3 space-y-1.5">
                  <p className="text-xs font-medium text-slate-500">
                    সংযুক্ত গাড়ি ({toBengaliDigits(linkedVehicles.length)} টি):
                  </p>
                  {linkedVehicles.length === 0 ? (
                    <p className="text-xs text-slate-400">কোনো গাড়ি সংযুক্ত নেই</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedVehicles.map((v) => (
                        <Link
                          key={v.id}
                          to={`/vehicles/${v.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800 hover:border-emerald-400 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Car className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                          <span>{v.plateNumber}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <GraduationCap className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span className="tabular-nums">{toBengaliDigits(studentCount)}</span> শিক্ষার্থী
                  </span>
                  {avgRating && (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Star className="h-3.5 w-3.5 text-amber-500" />
                      <span className="tabular-nums">{toBengaliDigits(avgRating)}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${person.mobile}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="কল করুন"
                  >
                    <Phone className="h-3 w-3" />
                    <span>কল</span>
                  </a>
                  <Link
                    to={`/drivers/${person.id}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3 py-1.5 font-medium text-white hover:bg-emerald-700"
                  >
                    <span>প্রোফাইল</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Person Modal */}
      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-base font-bold">নতুন চালক বা মালিক নিবন্ধন</h2>
              <button type="button" onClick={() => setAddOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddPerson} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                  {formError}
                </div>
              )}

              <div className="flex items-center gap-4">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt="প্রিভিউ"
                    className="h-14 w-14 rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400">
                    ছবি
                  </div>
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700">
                  <Upload className="h-3.5 w-3.5" />
                  <span>ছবি আপলোড (ঐচ্ছিক)</span>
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
                    value={role}
                    onChange={(e) => setRole(e.target.value as Person['role'])}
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
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">মোবাইল নম্বর *</label>
                  <input
                    type="tel"
                    required
                    placeholder="01XXXXXXXXX"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">বিকল্প মোবাইল</label>
                  <input
                    type="tel"
                    placeholder="01XXXXXXXXX"
                    value={altMobile}
                    onChange={(e) => setAltMobile(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">জাতীয় পরিচয়পত্র (NID) *</label>
                  <input
                    type="text"
                    required
                    placeholder="১০, ১৩ বা ১৭ সংখ্যা"
                    value={nid}
                    onChange={(e) => setNid(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">ঠিকানা *</label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                {role !== 'owner' && (
                  <>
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
                  </>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium">জরুরি যোগাযোগ ব্যক্তি</label>
                  <input
                    type="text"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">জরুরি মোবাইল</label>
                  <input
                    type="tel"
                    placeholder="01XXXXXXXXX"
                    value={emergencyContactMobile}
                    onChange={(e) => setEmergencyContactMobile(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
                >
                  {bn.app.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busy ? 'সংরক্ষণ হচ্ছে...' : bn.app.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
