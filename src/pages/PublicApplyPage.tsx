import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Printer,
  Search,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { bn, formatBnDateTime, toBengaliDigits } from '../i18n/bn';
import { generateSafeId } from '../lib/utils';
import {
  bdMobileRegex,
  bdNidRegex,
  personSchema,
  sanitizeText,
  vehicleSchema,
} from '../lib/validation';
import { uploadTransportDocument } from '../services/storageService';
import {
  checkPublicApplicationStatus,
  submitPublicApplication,
} from '../services/transportService';
import { MadrasaCrest } from '../components/MadrasaCrest';
import type {
  GatePassChecklist,
  PublicApplication,
  PublicApplicationStatusRecord,
  VehicleDocUrls,
  VehicleType,
} from '../types';

const DEFAULT_CAPACITIES: Record<VehicleType, number> = {
  microbus: 12,
  cng: 4,
  auto: 6,
  van: 10,
  bus: 30,
  other: 6,
};

export function PublicApplyPage() {
  const [tab, setTab] = useState<'apply' | 'status'>('apply');
  const [draftId] = useState(() => generateSafeId('pubapp'));

  // Form state
  const [applicantRole, setApplicantRole] = useState<'both' | 'driver'>('both');
  const [driverName, setDriverName] = useState('');
  const [driverNid, setDriverNid] = useState('');
  const [driverMobile, setDriverMobile] = useState('');
  const [driverAddress, setDriverAddress] = useState('');
  const [driverPhotoUrl, setDriverPhotoUrl] = useState('');
  const [licenseNo, setLicenseNo] = useState('');
  const [licenseType, setLicenseType] = useState('পেশাদার (হালকা)');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactMobile, setEmergencyContactMobile] = useState('');

  // Owner fields (when applicantRole === 'driver')
  const [ownerName, setOwnerName] = useState('');
  const [ownerNid, setOwnerNid] = useState('');
  const [ownerMobile, setOwnerMobile] = useState('');
  const [ownerAddress, setOwnerAddress] = useState('');

  // Vehicle fields
  const [vehicleType, setVehicleType] = useState<VehicleType>('cng');
  const [plateNumber, setPlateNumber] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [registrationExpiry, setRegistrationExpiry] = useState('');
  const [fitnessCertNo, setFitnessCertNo] = useState('');
  const [fitnessExpiry, setFitnessExpiry] = useState('');
  const [capacity, setCapacity] = useState(4);
  const [routeArea, setRouteArea] = useState('');
  const [expectedStudentsNote, setExpectedStudentsNote] = useState('');

  const [docUrls, setDocUrls] = useState<VehicleDocUrls>({});
  const [checklist, setChecklist] = useState<GatePassChecklist>({
    nidCopy: false,
    licenseCopy: false,
    registrationCopy: false,
    fitnessCopy: false,
    studentList: false,
    declarationSigned: false,
  });

  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<PublicApplication | null>(null);

  // Status check state
  const [trackCode, setTrackCode] = useState('');
  const [trackMobile, setTrackMobile] = useState('');
  const [trackBusy, setTrackBusy] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackResult, setTrackResult] = useState<PublicApplicationStatusRecord | null>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingKey('photo');
    try {
      const url = await uploadTransportDocument(file, 'people', draftId, false);
      setDriverPhotoUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleDocUpload = async (
    key: keyof VehicleDocUrls,
    checklistKey: keyof GatePassChecklist | null,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingKey(key);
    try {
      const url = await uploadTransportDocument(file, 'vehicles', draftId, false);
      setDocUrls((prev) => ({ ...prev, [key]: url }));
      if (checklistKey) {
        setChecklist((prev) => ({ ...prev, [checklistKey]: true }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ডকুমেন্ট আপলোড করা যায়নি');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!checklist.declarationSigned) {
      setError('মাদরাসার নিয়ম-কানুন মানার অঙ্গীকারনামায় সম্মতি (টিক) দেওয়া আবশ্যক।');
      return;
    }

    const driverCheck = personSchema.safeParse({
      fullName: driverName,
      nid: driverNid,
      mobile: driverMobile,
      address: driverAddress,
      licenseNo,
      licenseType,
      licenseExpiry,
      emergencyContactName,
      emergencyContactMobile,
    });
    if (!driverCheck.success) {
      setError(driverCheck.error.issues[0]?.message || bn.errors.requiredField);
      return;
    }

    if (applicantRole === 'driver') {
      if (ownerName.trim().length < 2 || ownerAddress.trim().length < 2) {
        setError('গাড়ির মালিকের নাম ও ঠিকানা সঠিকভাবে লিখুন।');
        return;
      }
      if (!bdNidRegex.test(ownerNid.trim())) {
        setError(`মালিকের ${bn.errors.invalidNid}`);
        return;
      }
      if (!bdMobileRegex.test(ownerMobile.trim())) {
        setError(`মালিকের ${bn.errors.invalidMobile}`);
        return;
      }
    }

    const vehCheck = vehicleSchema.safeParse({
      gatePassNo: 'APP-TEMP',
      type: vehicleType,
      plateNumber,
      registrationNo,
      registrationExpiry,
      fitnessCertNo,
      fitnessExpiry,
      capacity,
      routeArea,
    });
    if (!vehCheck.success) {
      setError(vehCheck.error.issues[0]?.message || bn.errors.requiredField);
      return;
    }

    const nowIso = new Date().toISOString();
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const trackingCode = `APP-2026-${randomDigits}`;

    const application: PublicApplication = {
      id: generateSafeId('pubapp'),
      trackingCode,
      applicantRole,
      driverName: sanitizeText(driverName),
      driverNid: driverNid.trim(),
      driverMobile: driverMobile.trim(),
      driverAddress: sanitizeText(driverAddress),
      driverPhotoUrl: driverPhotoUrl || undefined,
      licenseNo: sanitizeText(licenseNo) || undefined,
      licenseType: sanitizeText(licenseType) || undefined,
      licenseExpiry: licenseExpiry || undefined,
      emergencyContactName: sanitizeText(emergencyContactName) || undefined,
      emergencyContactMobile: emergencyContactMobile.trim() || undefined,
      ownerName: applicantRole === 'driver' ? sanitizeText(ownerName) : undefined,
      ownerNid: applicantRole === 'driver' ? ownerNid.trim() : undefined,
      ownerMobile: applicantRole === 'driver' ? ownerMobile.trim() : undefined,
      ownerAddress: applicantRole === 'driver' ? sanitizeText(ownerAddress) : undefined,
      vehicleType,
      plateNumber: sanitizeText(plateNumber),
      registrationNo: sanitizeText(registrationNo),
      registrationExpiry: registrationExpiry || undefined,
      fitnessCertNo: sanitizeText(fitnessCertNo) || undefined,
      fitnessExpiry: fitnessExpiry || undefined,
      capacity: Number(capacity),
      routeArea: sanitizeText(routeArea),
      expectedStudentsNote: sanitizeText(expectedStudentsNote) || undefined,
      docUrls: Object.keys(docUrls).length > 0 ? docUrls : undefined,
      checklist,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (JSON.stringify(application).length > 900_000) {
      setError('সংযুক্ত ফাইলগুলোর মোট আকার বেশি হয়ে গেছে। অনুগ্রহ করে ছোট ছবি ব্যবহার করুন।');
      return;
    }

    setBusy(true);
    try {
      await submitPublicApplication(application);
      setReceipt(application);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'আবেদন জমা দিতে সমস্যা হয়েছে');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackResult(null);
    if (!trackCode.trim() || !bdMobileRegex.test(trackMobile.trim())) {
      setTrackError('সঠিক ট্র্যাকিং কোড ও ১১ সংখ্যার মোবাইল নম্বর দিন।');
      return;
    }
    setTrackBusy(true);
    try {
      const res = await checkPublicApplicationStatus(trackCode, trackMobile);
      if (!res) {
        setTrackError('প্রদত্ত ট্র্যাকিং কোড ও মোবাইল নম্বরের কোনো আবেদন পাওয়া যায়নি।');
      } else {
        setTrackResult(res);
      }
    } finally {
      setTrackBusy(false);
    }
  };

  const resetFormForNew = () => {
    setReceipt(null);
    setDriverName('');
    setDriverNid('');
    setDriverMobile('');
    setDriverAddress('');
    setDriverPhotoUrl('');
    setLicenseNo('');
    setLicenseExpiry('');
    setPlateNumber('');
    setRegistrationNo('');
    setFitnessCertNo('');
    setFitnessExpiry('');
    setRouteArea('');
    setExpectedStudentsNote('');
    setDocUrls({});
    setChecklist({
      nidCopy: false,
      licenseCopy: false,
      registrationCopy: false,
      fitnessCopy: false,
      studentList: false,
      declarationSigned: false,
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Public Portal Header */}
        <header className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3.5">
            <MadrasaCrest className="h-12 w-12 shrink-0" />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                বহিরাগত পরিবহন অনলাইন গেট পাস আবেদন
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {bn.app.madrasaDefault} — গাড়ি ও চালকের নিবন্ধন এবং আবেদনের অবস্থা যাচাই পোর্টাল
              </p>
            </div>
          </div>
          <Link
            to="/"
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            অফিস পোর্টালে ফিরুন →
          </Link>
        </header>

        {/* Tabs */}
        <div className="no-print flex gap-2 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab('apply')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === 'apply'
                ? 'border-emerald-700 text-emerald-800 dark:border-emerald-400 dark:text-emerald-300'
                : 'border-transparent text-slate-600 dark:text-slate-400'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>অনলাইন আবেদন ফর্ম</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('status')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === 'status'
                ? 'border-emerald-700 text-emerald-800 dark:border-emerald-400 dark:text-emerald-300'
                : 'border-transparent text-slate-600 dark:text-slate-400'
            }`}
          >
            <Search className="h-4 w-4" />
            <span>আবেদনের অবস্থা যাচাই</span>
          </button>
        </div>

        {tab === 'apply' && receipt && (
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 dark:border-emerald-900/60 dark:bg-slate-900">
            <div className="flex flex-col items-center border-b border-slate-200 pb-5 text-center dark:border-slate-800">
              <CheckCircle2 className="h-12 w-12 text-emerald-700 dark:text-emerald-400" />
              <h2 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
                আপনার গেট পাস আবেদন সফলভাবে জমা হয়েছে!
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                অনুগ্রহ করে নিচের ট্র্যাকিং কোডটি সংরক্ষণ করুন। অফিস যাচাইয়ের পর গেট পাস ইস্যু করা হবে।
              </p>
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-6 py-3 dark:border-emerald-800 dark:bg-emerald-950/40">
                <p className="text-xs text-emerald-800 dark:text-emerald-300">আবেদন ট্র্যাকিং কোড</p>
                <p className="font-mono-tabular mt-0.5 text-2xl font-bold text-emerald-900 dark:text-emerald-200">
                  {receipt.trackingCode}
                </p>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <dt className="text-xs text-slate-500">চালকের নাম ও মোবাইল</dt>
                <dd className="mt-0.5 font-semibold">
                  {receipt.driverName} ·{' '}
                  <span className="font-mono-tabular">{toBengaliDigits(receipt.driverMobile)}</span>
                </dd>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <dt className="text-xs text-slate-500">গাড়ির নম্বর ও ধরন</dt>
                <dd className="mt-0.5 font-semibold">
                  {receipt.plateNumber} ({bn.vehicleTypes[receipt.vehicleType]})
                </dd>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <dt className="text-xs text-slate-500">রুট ও আসন</dt>
                <dd className="mt-0.5 font-semibold">
                  {receipt.routeArea} · {toBengaliDigits(receipt.capacity)} আসন
                </dd>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <dt className="text-xs text-slate-500">জমার সময়</dt>
                <dd className="mt-0.5 font-semibold">{formatBnDateTime(receipt.createdAt)}</dd>
              </div>
            </dl>

            <div className="no-print mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Printer className="h-4 w-4" />
                <span>রসিদ প্রিন্ট করুন</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTrackCode(receipt.trackingCode);
                  setTrackMobile(receipt.driverMobile);
                  setTab('status');
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <Search className="h-4 w-4" />
                <span>আবেদনের অবস্থা দেখুন</span>
              </button>
              <button
                type="button"
                onClick={resetFormForNew}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <span>নতুন আরেকটি আবেদন করুন</span>
              </button>
            </div>
          </div>
        )}

        {tab === 'apply' && !receipt && (
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                {error}
              </div>
            )}

            {/* 1. Role Selection */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                ১. আবেদনকারীর ধরন নির্বাচন করুন
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setApplicantRole('both')}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    applicantRole === 'both'
                      ? 'border-emerald-700 bg-emerald-50/70 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                  }`}
                >
                  <UserCheck className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <div>
                    <p className="text-sm font-semibold">আমি নিজেই গাড়ির মালিক ও চালক</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      মালিক ও চালকের তথ্য একই ব্যক্তির ক্ষেত্রে
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setApplicantRole('driver')}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    applicantRole === 'driver'
                      ? 'border-emerald-700 bg-emerald-50/70 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                  }`}
                >
                  <UserCheck className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <div>
                    <p className="text-sm font-semibold">আমি নিয়োজিত চালক (মালিক আলাদা)</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      গাড়ির মালিকের তথ্য আলাদাভাবে দিতে হবে
                    </p>
                  </div>
                </button>
              </div>
            </section>

            {/* 2. Driver Information */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="border-b border-slate-100 pb-2.5 text-sm font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
                ২. চালকের ব্যক্তিগত ও ড্রাইভিং লাইসেন্স তথ্য
              </h2>

              <div className="mt-4 flex flex-wrap items-center gap-4">
                {driverPhotoUrl ? (
                  <img
                    src={driverPhotoUrl}
                    alt="চালকের ছবি"
                    className="h-16 w-16 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400 dark:border-slate-700">
                    ছবি
                  </div>
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {uploadingKey === 'photo'
                      ? 'আপলোড হচ্ছে...'
                      : driverPhotoUrl
                      ? 'ছবি পরিবর্তন করুন'
                      : 'চালকের পাসপোর্ট সাইজ ছবি আপলোড'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">চালকের পূর্ণ নাম *</label>
                  <input
                    type="text"
                    required
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">মোবাইল নম্বর *</label>
                  <input
                    type="tel"
                    required
                    placeholder="01XXXXXXXXX"
                    value={driverMobile}
                    onChange={(e) => setDriverMobile(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">জাতীয় পরিচয়পত্র (NID) *</label>
                  <input
                    type="text"
                    required
                    placeholder="১০, ১৩ বা ১৭ সংখ্যা"
                    value={driverNid}
                    onChange={(e) => setDriverNid(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="mb-1 block text-xs font-medium">বর্তমান ঠিকানা *</label>
                  <input
                    type="text"
                    required
                    value={driverAddress}
                    onChange={(e) => setDriverAddress(e.target.value)}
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
                  <label className="mb-1 block text-xs font-medium">লাইসেন্সের ধরন</label>
                  <select
                    value={licenseType}
                    onChange={(e) => setLicenseType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="পেশাদার (হালকা)">পেশাদার (হালকা)</option>
                    <option value="পেশাদার (ভারী)">পেশাদার (ভারী)</option>
                    <option value="পেশাদার (সিএনজি)">পেশাদার (সিএনজি)</option>
                    <option value="অপেশাদার">অপেশাদার</option>
                    <option value="প্রযোজ্য নয় (অটো/ভ্যান)">প্রযোজ্য নয় (অটো/ভ্যান)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">লাইসেন্স মেয়াদ শেষের তারিখ</label>
                  <input
                    type="date"
                    value={licenseExpiry}
                    onChange={(e) => setLicenseExpiry(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">জরুরি যোগাযোগ ব্যক্তির নাম</label>
                  <input
                    type="text"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">জরুরি মোবাইল নম্বর</label>
                  <input
                    type="tel"
                    placeholder="01XXXXXXXXX"
                    value={emergencyContactMobile}
                    onChange={(e) => setEmergencyContactMobile(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            </section>

            {/* 3. Owner info if separate */}
            {applicantRole === 'driver' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="border-b border-slate-100 pb-2.5 text-sm font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
                  ৩. গাড়ির মালিকের তথ্য
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">মালিকের পূর্ণ নাম *</label>
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">মালিকের মোবাইল *</label>
                    <input
                      type="tel"
                      required
                      placeholder="01XXXXXXXXX"
                      value={ownerMobile}
                      onChange={(e) => setOwnerMobile(e.target.value)}
                      className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">মালিকের NID *</label>
                    <input
                      type="text"
                      required
                      placeholder="১০, ১৩ বা ১৭ সংখ্যা"
                      value={ownerNid}
                      onChange={(e) => setOwnerNid(e.target.value)}
                      className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">মালিকের ঠিকানা *</label>
                    <input
                      type="text"
                      required
                      value={ownerAddress}
                      onChange={(e) => setOwnerAddress(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              </section>
            )}

            {/* 4. Vehicle Info */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="border-b border-slate-100 pb-2.5 text-sm font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
                {applicantRole === 'driver' ? '৪.' : '৩.'} গাড়ির তথ্য ও ডকুমেন্ট
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">গাড়ির ধরন *</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => {
                      const t = e.target.value as VehicleType;
                      setVehicleType(t);
                      setCapacity(DEFAULT_CAPACITIES[t] || 6);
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
                  <label className="mb-1 block text-xs font-medium">নম্বর প্লেট *</label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: ঢাকা মেট্রো-চ ১৫-২৪১০"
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
                  <label className="mb-1 block text-xs font-medium">রেজিস্ট্রেশন মেয়াদ</label>
                  <input
                    type="date"
                    value={registrationExpiry}
                    onChange={(e) => setRegistrationExpiry(e.target.value)}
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
                    placeholder="যেমন: আফতাবনগর / নতুন বাজার"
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
                    className="tabular-nums w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="mb-1 block text-xs font-medium">
                    সম্ভাব্য শিক্ষার্থীদের বিবরণ / এলাকা নোট (ঐচ্ছিক)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="যেমন: রামপুরা ও বনশ্রী থেকে ৬ জন হিফয শিক্ষার্থী যাতায়াত করবে।"
                    value={expectedStudentsNote}
                    onChange={(e) => setExpectedStudentsNote(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {/* Optional scan uploads */}
              <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <p className="mb-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  কাগজপত্রের ছবি সংযুক্ত করুন (ঐচ্ছিক, JPG/PNG):
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {(
                    [
                      ['nidCopy', 'nidCopy', 'NID কপি'],
                      ['licenseCopy', 'licenseCopy', 'লাইসেন্স কপি'],
                      ['registrationCopy', 'registrationCopy', 'রেজিস্ট্রেশন কপি'],
                      ['fitnessCopy', 'fitnessCopy', 'ফিটনেস কপি'],
                    ] as Array<[keyof VehicleDocUrls, keyof GatePassChecklist, string]>
                  ).map(([docKey, checkKey, label]) => {
                    const uploaded = Boolean(docUrls[docKey]);
                    return (
                      <label
                        key={docKey}
                        className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors ${
                          uploaded
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          {uploaded ? (
                            <FileCheck2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                          ) : (
                            <Upload className="h-3.5 w-3.5 text-slate-400" />
                          )}
                          <span>{uploadingKey === docKey ? 'আপলোড হচ্ছে...' : label}</span>
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => handleDocUpload(docKey, checkKey, e)}
                          className="sr-only"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 5. Checklist & Declaration */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                সংযুক্তি চেকলিস্ট ও অঙ্গীকারনামা
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(Object.keys(bn.gatePass.checklistLabels) as Array<keyof GatePassChecklist>).map(
                  (key) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-100 p-2.5 text-xs dark:border-slate-800"
                    >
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

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs leading-relaxed text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                <strong>অঙ্গীকারনামা:</strong> {bn.gatePass.declarationText}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy || Boolean(uploadingKey)}
                  className="min-h-[44px] rounded-xl bg-emerald-800 px-6 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busy ? 'জমা হচ্ছে...' : 'অনলাইন গেট পাস আবেদন জমা দিন'}
                </button>
              </div>
            </section>
          </form>
        )}

        {tab === 'status' && (
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              আবেদনের বর্তমান অবস্থা যাচাই করুন
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              আবেদনের সময় প্রাপ্ত ট্র্যাকিং কোড এবং চালকের নিবন্ধিত মোবাইল নম্বর দিন।
            </p>

            <form onSubmit={handleCheckStatus} className="mt-4 space-y-4">
              {trackError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                  {trackError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">ট্র্যাকিং কোড *</label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: APP-2026-1042"
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">চালকের মোবাইল নম্বর *</label>
                <input
                  type="tel"
                  required
                  placeholder="01XXXXXXXXX"
                  value={trackMobile}
                  onChange={(e) => setTrackMobile(e.target.value)}
                  className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <button
                type="submit"
                disabled={trackBusy}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Search className="h-4 w-4" />
                <span>{trackBusy ? 'খোঁজা হচ্ছে...' : 'অবস্থা যাচাই করুন'}</span>
              </button>
            </form>

            <p className="mt-3 text-[11px] text-slate-400">
              ডেমো পরীক্ষা: কোড <span className="font-mono-tabular font-semibold">APP-2026-1042</span> ও মোবাইল{' '}
              <span className="font-mono-tabular font-semibold">01744556611</span>
            </p>

            {trackResult && (
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-xs font-semibold text-slate-600 dark:text-slate-300">
                    কোড: {trackResult.trackingCode}
                  </span>
                  {trackResult.status === 'approved' && (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      অনুমোদিত
                    </span>
                  )}
                  {trackResult.status === 'pending' && (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      <Clock className="h-3.5 w-3.5" />
                      যাচাই প্রক্রিয়াধীন
                    </span>
                  )}
                  {trackResult.status === 'rejected' && (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
                      <XCircle className="h-3.5 w-3.5" />
                      বাতিলকৃত
                    </span>
                  )}
                </div>

                {trackResult.status === 'approved' && trackResult.gatePassNo && (
                  <div className="mt-3 rounded-lg border border-emerald-200 bg-white p-3 dark:border-emerald-800 dark:bg-slate-900">
                    <p className="text-xs text-slate-500">ইস্যুকৃত গেট পাস নম্বর</p>
                    <p className="font-mono-tabular mt-0.5 text-lg font-bold text-emerald-800 dark:text-emerald-300">
                      {trackResult.gatePassNo}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      মাদরাসা পরিবহন অফিস থেকে প্রিন্টেড গেট পাস কার্ড সংগ্রহ করুন।
                    </p>
                  </div>
                )}

                {trackResult.status === 'rejected' && trackResult.rejectionReason && (
                  <p className="mt-3 text-xs text-red-700 dark:text-red-400">
                    বাতিলের কারণ: {trackResult.rejectionReason}
                  </p>
                )}

                <p className="mt-3 text-[11px] text-slate-500">
                  সর্বশেষ হালনাগাদ: {formatBnDateTime(trackResult.updatedAt)}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
