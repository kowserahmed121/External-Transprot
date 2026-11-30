import React, { useState } from 'react';
import { Upload, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTransportData } from '../hooks/useTransportData';
import { bn } from '../i18n/bn';
import { generateNextGatePassNo, generateSafeId } from '../lib/utils';
import {
  isGatePassUnique,
  isPlateUnique,
  personSchema,
  sanitizeText,
  vehicleSchema,
} from '../lib/validation';
import { uploadTransportDocument } from '../services/storageService';
import type { Person, Vehicle, VehicleType } from '../types';

interface VehicleFormModalProps {
  open: boolean;
  existingVehicle?: Vehicle | null;
  onClose: () => void;
  onSaved?: (vehicleId: string) => void;
}

export function VehicleFormModal({
  open,
  existingVehicle,
  onClose,
  onSaved,
}: VehicleFormModalProps) {
  const { isDemoMode, isAdmin } = useAuth();
  const { vehicles, people, settings, savePerson, saveVehicle } = useTransportData();
  const { showToast } = useToast();

  const existingDriver = existingVehicle
    ? people.find((p) => p.id === existingVehicle.driverId)
    : undefined;
  const existingOwner = existingVehicle
    ? people.find((p) => p.id === existingVehicle.ownerId)
    : undefined;
  const initiallySamePerson = Boolean(
    existingVehicle && existingVehicle.ownerId === existingVehicle.driverId
  );

  const [sameOwnerDriver, setSameOwnerDriver] = useState(
    existingVehicle ? initiallySamePerson : true
  );

  const [gatePassNo, setGatePassNo] = useState(
    existingVehicle?.gatePassNo || generateNextGatePassNo(vehicles)
  );
  const [type, setType] = useState<VehicleType>(existingVehicle?.type || 'microbus');
  const [plateNumber, setPlateNumber] = useState(existingVehicle?.plateNumber || '');
  const [registrationNo, setRegistrationNo] = useState(existingVehicle?.registrationNo || '');
  const [registrationExpiry, setRegistrationExpiry] = useState(
    existingVehicle?.registrationExpiry || ''
  );
  const [fitnessCertNo, setFitnessCertNo] = useState(existingVehicle?.fitnessCertNo || '');
  const [fitnessExpiry, setFitnessExpiry] = useState(existingVehicle?.fitnessExpiry || '');
  const [insuranceNo, setInsuranceNo] = useState(existingVehicle?.insuranceNo || '');
  const [insuranceExpiry, setInsuranceExpiry] = useState(existingVehicle?.insuranceExpiry || '');
  const [capacity, setCapacity] = useState<number>(
    existingVehicle?.capacity || settings.defaultCapacities.microbus || 12
  );
  const [routeArea, setRouteArea] = useState(existingVehicle?.routeArea || '');
  const [notes, setNotes] = useState(existingVehicle?.notes || '');

  // Driver fields
  const [drvName, setDrvName] = useState(existingDriver?.fullName || '');
  const [drvNid, setDrvNid] = useState(existingDriver?.nid || '');
  const [drvMobile, setDrvMobile] = useState(existingDriver?.mobile || '');
  const [drvAddress, setDrvAddress] = useState(existingDriver?.address || '');
  const [drvPhotoUrl, setDrvPhotoUrl] = useState(existingDriver?.photoUrl || '');
  const [licenseNo, setLicenseNo] = useState(existingDriver?.licenseNo || '');
  const [licenseType, setLicenseType] = useState(existingDriver?.licenseType || 'পেশাদার (হালকা)');
  const [licenseExpiry, setLicenseExpiry] = useState(existingDriver?.licenseExpiry || '');
  const [emergencyName, setEmergencyName] = useState(
    existingDriver?.emergencyContactName || ''
  );
  const [emergencyMobile, setEmergencyMobile] = useState(
    existingDriver?.emergencyContactMobile || ''
  );

  // Owner fields (when different from driver)
  const [ownName, setOwnName] = useState(
    !initiallySamePerson ? existingOwner?.fullName || '' : ''
  );
  const [ownNid, setOwnNid] = useState(!initiallySamePerson ? existingOwner?.nid || '' : '');
  const [ownMobile, setOwnMobile] = useState(
    !initiallySamePerson ? existingOwner?.mobile || '' : ''
  );
  const [ownAddress, setOwnAddress] = useState(
    !initiallySamePerson ? existingOwner?.address || '' : ''
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleTypeChange = (nextType: VehicleType) => {
    setType(nextType);
    if (!existingVehicle && settings.defaultCapacities[nextType]) {
      setCapacity(settings.defaultCapacities[nextType]);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const targetId = existingDriver?.id || 'new_driver';
      const url = await uploadTransportDocument(file, 'people', targetId, !isDemoMode);
      setDrvPhotoUrl(url);
      showToast('চালকের ছবি আপলোড হয়েছে');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'আপলোড ব্যর্থ হয়েছে', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const vehCheck = vehicleSchema.safeParse({
      gatePassNo,
      type,
      plateNumber,
      registrationNo,
      registrationExpiry,
      fitnessCertNo,
      fitnessExpiry,
      insuranceNo,
      insuranceExpiry,
      capacity,
      routeArea,
      notes,
    });
    if (!vehCheck.success) {
      setErrorMsg(vehCheck.error.issues[0]?.message || bn.errors.requiredField);
      return;
    }

    if (!isPlateUnique(plateNumber, vehicles, existingVehicle?.id)) {
      setErrorMsg(bn.errors.duplicatePlate);
      return;
    }
    if (!isGatePassUnique(gatePassNo, vehicles, existingVehicle?.id)) {
      setErrorMsg(bn.errors.duplicateGatePass);
      return;
    }

    const drvCheck = personSchema.safeParse({
      fullName: drvName,
      nid: drvNid,
      mobile: drvMobile,
      address: drvAddress,
      licenseNo,
      licenseType,
      licenseExpiry,
      emergencyContactName: emergencyName,
      emergencyContactMobile: emergencyMobile,
    });
    if (!drvCheck.success) {
      setErrorMsg(`চালকের তথ্য: ${drvCheck.error.issues[0]?.message}`);
      return;
    }

    if (!sameOwnerDriver) {
      const ownCheck = personSchema.safeParse({
        fullName: ownName,
        nid: ownNid,
        mobile: ownMobile,
        address: ownAddress,
      });
      if (!ownCheck.success) {
        setErrorMsg(`মালিকের তথ্য: ${ownCheck.error.issues[0]?.message}`);
        return;
      }
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const driverId = existingDriver?.id || generateSafeId('drv');
      const driverPayload: Person = {
        id: driverId,
        role: sameOwnerDriver ? 'both' : 'driver',
        fullName: sanitizeText(drvName),
        nid: drvNid.trim(),
        mobile: drvMobile.trim(),
        address: sanitizeText(drvAddress),
        photoUrl: drvPhotoUrl || '',
        licenseNo: sanitizeText(licenseNo),
        licenseType: sanitizeText(licenseType),
        licenseExpiry: licenseExpiry || '',
        emergencyContactName: sanitizeText(emergencyName),
        emergencyContactMobile: emergencyMobile.trim(),
        archived: false,
        createdAt: existingDriver?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await savePerson(driverPayload, !existingDriver);

      let ownerId = driverId;
      if (!sameOwnerDriver) {
        ownerId =
          existingOwner && existingOwner.id !== driverId ? existingOwner.id : generateSafeId('own');
        const ownerPayload: Person = {
          id: ownerId,
          role: 'owner',
          fullName: sanitizeText(ownName),
          nid: ownNid.trim(),
          mobile: ownMobile.trim(),
          address: sanitizeText(ownAddress),
          archived: false,
          createdAt: existingOwner?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        await savePerson(ownerPayload, !(existingOwner && existingOwner.id !== driverId));
      }

      const vehicleId = existingVehicle?.id || generateSafeId('veh');
      const vehiclePayload: Vehicle = {
        id: vehicleId,
        gatePassNo: sanitizeText(gatePassNo),
        type,
        plateNumber: sanitizeText(plateNumber),
        registrationNo: sanitizeText(registrationNo),
        registrationExpiry: registrationExpiry || '',
        fitnessCertNo: sanitizeText(fitnessCertNo),
        fitnessExpiry: fitnessExpiry || '',
        insuranceNo: sanitizeText(insuranceNo),
        insuranceExpiry: insuranceExpiry || '',
        capacity: Number(capacity),
        routeArea: sanitizeText(routeArea),
        status: existingVehicle ? existingVehicle.status : isAdmin ? 'active' : 'pending',
        validFrom: existingVehicle?.validFrom || nowIso.slice(0, 10),
        validUntil: existingVehicle?.validUntil || '',
        ownerId,
        driverId,
        photoUrls: existingVehicle?.photoUrls || [],
        docUrls: existingVehicle?.docUrls || {},
        checklist: existingVehicle?.checklist || {
          nidCopy: Boolean(drvNid),
          licenseCopy: Boolean(licenseNo),
          registrationCopy: Boolean(registrationNo),
          fitnessCopy: Boolean(fitnessCertNo),
          studentList: false,
          declarationSigned: true,
        },
        notes: sanitizeText(notes),
        archived: false,
        createdAt: existingVehicle?.createdAt || nowIso,
        updatedAt: nowIso,
        approvedBy: existingVehicle?.approvedBy,
        approvedAt: existingVehicle?.approvedAt,
      };

      await saveVehicle(vehiclePayload, !existingVehicle);
      showToast(bn.toasts.saved);
      onSaved?.(vehicleId);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'সংরক্ষণে সমস্যা হয়েছে');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {existingVehicle ? 'গাড়ি ও চালকের তথ্য সম্পাদনা' : 'নতুন বহিরাগত গাড়ি নিবন্ধন'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={bn.app.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Section 1: Vehicle Info */}
          <section className="space-y-4">
            <h3 className="border-b border-slate-200 pb-2 text-sm font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
              ১. গাড়ির বিবরণ ও কাগজপত্র
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  গেট পাস নম্বর *
                </label>
                <input
                  type="text"
                  required
                  value={gatePassNo}
                  onChange={(e) => setGatePassNo(e.target.value)}
                  className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  গাড়ির ধরন *
                </label>
                <select
                  value={type}
                  onChange={(e) => handleTypeChange(e.target.value as VehicleType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {Object.entries(bn.vehicleTypes).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  আসন সংখ্যা (ধারণক্ষমতা) *
                </label>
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

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  গাড়ির নম্বর প্লেট *
                </label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: ঢাকা মেট্রো-চ ১৫-৪৮১২"
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  এলাকা / রুট *
                </label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: তারাবো / বাড্ডা / সাতারকুল"
                  value={routeArea}
                  onChange={(e) => setRouteArea(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  রেজিস্ট্রেশন নম্বর *
                </label>
                <input
                  type="text"
                  required
                  value={registrationNo}
                  onChange={(e) => setRegistrationNo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  রেজিস্ট্রেশন মেয়াদ
                </label>
                <input
                  type="date"
                  value={registrationExpiry}
                  onChange={(e) => setRegistrationExpiry(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  ফিটনেস সনদ নম্বর
                </label>
                <input
                  type="text"
                  value={fitnessCertNo}
                  onChange={(e) => setFitnessCertNo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  ফিটনেস মেয়াদ শেষ
                </label>
                <input
                  type="date"
                  value={fitnessExpiry}
                  onChange={(e) => setFitnessExpiry(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  ইন্সুরেন্স নম্বর (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={insuranceNo}
                  onChange={(e) => setInsuranceNo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  ইন্সুরেন্স মেয়াদ
                </label>
                <input
                  type="date"
                  value={insuranceExpiry}
                  onChange={(e) => setInsuranceExpiry(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Driver Info */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-emerald-800 dark:text-emerald-400">
                ২. চালকের ব্যক্তিগত ও লাইসেন্স তথ্য
              </h3>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={sameOwnerDriver}
                  onChange={(e) => setSameOwnerDriver(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                />
                চালক নিজেই গাড়ির মালিক
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {drvPhotoUrl ? (
                <img
                  src={drvPhotoUrl}
                  alt="চালকের ছবি"
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800">
                  ছবি নেই
                </div>
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Upload className="h-3.5 w-3.5" />
                <span>চালকের ছবি আপলোড (সর্বোচ্চ ৫ মেগাবাইট)</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  চালকের পূর্ণ নাম *
                </label>
                <input
                  type="text"
                  required
                  value={drvName}
                  onChange={(e) => setDrvName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  এনআইডি (NID) নম্বর *
                </label>
                <input
                  type="text"
                  required
                  placeholder="১০, ১৩ বা ১৭ সংখ্যা"
                  value={drvNid}
                  onChange={(e) => setDrvNid(e.target.value)}
                  className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  মোবাইল নম্বর *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="01XXXXXXXXX"
                  value={drvMobile}
                  onChange={(e) => setDrvMobile(e.target.value)}
                  className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  বর্তমান ঠিকানা *
                </label>
                <input
                  type="text"
                  required
                  value={drvAddress}
                  onChange={(e) => setDrvAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  ড্রাইভিং লাইসেন্স নম্বর
                </label>
                <input
                  type="text"
                  value={licenseNo}
                  onChange={(e) => setLicenseNo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  লাইসেন্সের ধরন
                </label>
                <input
                  type="text"
                  value={licenseType}
                  onChange={(e) => setLicenseType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  লাইসেন্স মেয়াদ শেষ
                </label>
                <input
                  type="date"
                  value={licenseExpiry}
                  onChange={(e) => setLicenseExpiry(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  জরুরি যোগাযোগের নাম
                </label>
                <input
                  type="text"
                  value={emergencyName}
                  onChange={(e) => setEmergencyName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  জরুরি যোগাযোগ মোবাইল
                </label>
                <input
                  type="tel"
                  placeholder="01XXXXXXXXX"
                  value={emergencyMobile}
                  onChange={(e) => setEmergencyMobile(e.target.value)}
                  className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          </section>

          {/* Section 3: Owner Info if different */}
          {!sameOwnerDriver && (
            <section className="space-y-4">
              <h3 className="border-b border-slate-200 pb-2 text-sm font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">
                ৩. গাড়ির মালিকের তথ্য
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    মালিকের নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownName}
                    onChange={(e) => setOwnName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    মালিকের এনআইডি *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownNid}
                    onChange={(e) => setOwnNid(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    মালিকের মোবাইল *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="01XXXXXXXXX"
                    value={ownMobile}
                    onChange={(e) => setOwnMobile(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    মালিকের ঠিকানা *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownAddress}
                    onChange={(e) => setOwnAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            </section>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              অতিরিক্ত মন্তব্য / নোট
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {bn.app.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-lg bg-emerald-800 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : bn.app.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
