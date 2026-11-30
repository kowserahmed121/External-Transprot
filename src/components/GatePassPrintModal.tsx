import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDate, toBengaliDigits } from '../i18n/bn';
import { evaluateVehicleValidity } from '../lib/validity';
import { MadrasaCrest } from './MadrasaCrest';
import type { Person, Vehicle } from '../types';

interface GatePassPrintModalProps {
  open: boolean;
  vehicle: Vehicle;
  driver?: Person;
  owner?: Person;
  studentCount: number;
  onClose: () => void;
}

export function GatePassPrintModal({
  open,
  vehicle,
  driver,
  owner,
  studentCount,
  onClose,
}: GatePassPrintModalProps) {
  const { settings } = useTransportData();
  const [formatMode, setFormatMode] = useState<'a4' | 'card'>('a4');

  if (!open) return null;

  const verifyUrl = `${window.location.origin}/verify/${vehicle.id}`;
  const validity = evaluateVehicleValidity(vehicle, driver, {
    thresholdDays: settings.warningThresholdDays,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 print:static print:bg-white print:p-0"
    >
      <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl print:max-h-none print:border-0 print:shadow-none">
        {/* Toolbar (hidden on print) */}
        <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFormatMode('a4')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                formatMode === 'a4'
                  ? 'bg-emerald-800 text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              A4 গেট পাস ফর্ম
            </button>
            <button
              type="button"
              onClick={() => setFormatMode('card')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                formatMode === 'card'
                  ? 'bg-emerald-800 text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              পকেট আইডি কার্ড সাইজ
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" />
              {bn.app.print} / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100"
              aria-label={bn.app.close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        {formatMode === 'a4' ? (
          <div className="p-8 sm:p-10">
            <div className="flex items-center justify-between border-b-2 border-emerald-800 pb-4">
              <div className="flex items-center gap-3">
                <MadrasaCrest className="h-14 w-14 shrink-0" />
                <div>
                  <h1 className="text-xl font-bold text-emerald-900">
                    {settings.madrasaName || 'মাদরাসাতুস সুন্নাহ'}
                  </h1>
                  <p className="text-xs text-slate-600">{settings.madrasaAddress}</p>
                  <p className="text-xs text-slate-600">
                    ফোন: {toBengaliDigits(settings.madrasaPhone)} · শিক্ষাবর্ষ: {settings.academicYear}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="inline-block rounded border border-emerald-800 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900">
                  বহিরাগত পরিবহন গেট পাস
                </span>
                <p className="font-mono-tabular mt-1.5 text-sm font-bold text-slate-900">
                  নং: {vehicle.gatePassNo}
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
              <div className="sm:col-span-2 space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">গাড়ির নম্বর প্লেট</p>
                    <p className="font-semibold">{vehicle.plateNumber}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">গাড়ির ধরন ও আসন</p>
                    <p className="font-semibold">
                      {bn.vehicleTypes[vehicle.type]} ({toBengaliDigits(vehicle.capacity)} আসন /{' '}
                      {toBengaliDigits(studentCount)} শিক্ষার্থী)
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">রুট / এলাকা</p>
                    <p className="font-semibold">{vehicle.routeArea}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">অবস্থা ও কাগজপত্র</p>
                    <p className="font-semibold">
                      {bn.vehicleStatus[vehicle.status]} ({bn.validity[validity.overallStatus]})
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">পাস শুরুর তারিখ</p>
                    <p className="font-medium">{formatBnDate(vehicle.validFrom)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">মেয়াদ শেষের তারিখ</p>
                    <p className="font-medium">{formatBnDate(vehicle.validUntil)}</p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 p-4 text-sm space-y-2">
                  <p className="text-xs font-semibold text-emerald-800">চালক ও মালিকের বিবরণ</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-slate-500">চালকের নাম</p>
                      <p className="font-semibold">{driver?.fullName || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">চালকের মোবাইল</p>
                      <p className="font-mono-tabular font-medium">
                        {toBengaliDigits(driver?.mobile)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">ড্রাইভিং লাইসেন্স নং</p>
                      <p className="font-medium">{driver?.licenseNo || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">মালিকের নাম ও মোবাইল</p>
                      <p className="font-medium">
                        {owner?.fullName || '—'} ({toBengaliDigits(owner?.mobile)})
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-between rounded-lg border border-slate-200 p-4 text-center">
                {driver?.photoUrl ? (
                  <img
                    src={driver.photoUrl}
                    alt={driver.fullName}
                    referrerPolicy="no-referrer"
                    className="h-32 w-28 rounded-lg border border-slate-300 object-cover"
                  />
                ) : (
                  <div className="flex h-32 w-28 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-400">
                    চালকের ছবি
                  </div>
                )}

                <div className="mt-4 flex flex-col items-center">
                  <QRCodeSVG value={verifyUrl} size={108} level="M" />
                  <p className="mt-2 text-[11px] text-slate-600">
                    গেটে যাচাইয়ের জন্য স্ক্যান করুন
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              <strong>শর্তাবলী ও অঙ্গীকার:</strong> {bn.gatePass.declarationText}
            </div>

            <div className="mt-12 grid grid-cols-3 gap-6 pt-4 text-center text-xs text-slate-700">
              <div className="border-t border-slate-400 pt-2">চালকের স্বাক্ষর</div>
              <div className="border-t border-slate-400 pt-2">ট্রান্সপোর্ট দায়িত্বশীল</div>
              <div className="border-t border-slate-400 pt-2">অনুমোদনকারী (প্রিন্সিপাল)</div>
            </div>
          </div>
        ) : (
          /* Compact ID Card Size */
          <div className="flex justify-center p-10">
            <div className="w-[340px] rounded-xl border-2 border-emerald-800 bg-white p-4 text-slate-900">
              <div className="flex items-center gap-2.5 border-b border-emerald-700 pb-2.5">
                <MadrasaCrest className="h-9 w-9 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-emerald-900">
                    {settings.madrasaName}
                  </p>
                  <p className="text-[11px] font-medium text-slate-600">
                    বহিরাগত গাড়ি গেট পাস · {vehicle.gatePassNo}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-3">
                {driver?.photoUrl ? (
                  <img
                    src={driver.photoUrl}
                    alt={driver.fullName}
                    referrerPolicy="no-referrer"
                    className="h-20 w-16 shrink-0 rounded border border-slate-300 object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded border border-dashed border-slate-300 text-[10px] text-slate-400">
                    ছবি
                  </div>
                )}
                <div className="min-w-0 text-xs space-y-1">
                  <p className="truncate font-bold text-slate-900">{driver?.fullName || '—'}</p>
                  <p className="truncate font-semibold text-emerald-800">{vehicle.plateNumber}</p>
                  <p className="text-slate-600">
                    {bn.vehicleTypes[vehicle.type]} · রুট: {vehicle.routeArea}
                  </p>
                  <p className="font-mono-tabular text-slate-700">
                    মোবাইল: {toBengaliDigits(driver?.mobile)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5">
                <div className="text-[11px] text-slate-600">
                  <p>মেয়াদ: {formatBnDate(vehicle.validUntil)}</p>
                  <p className="font-semibold text-slate-800">
                    অবস্থা: {bn.vehicleStatus[vehicle.status]}
                  </p>
                </div>
                <QRCodeSVG value={verifyUrl} size={62} level="M" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
