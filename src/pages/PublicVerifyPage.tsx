import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { bn, formatBnDate } from '../i18n/bn';
import { fetchPublicVehicleCard } from '../services/transportService';
import { MadrasaCrest } from '../components/MadrasaCrest';
import type { PublicVehicleCard } from '../types';

/**
 * Public read-only QR verification page.
 * Strictly exposes ONLY plateNumber, driverName, driverPhotoUrl, gatePassNo, and validity status.
 * Zero NID, address, mobile, or student data is ever queried or shown here.
 */
export function PublicVerifyPage() {
  const { vehicleId } = useParams<{ vehicleId: string }>();
  const [card, setCard] = useState<PublicVehicleCard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!vehicleId) {
        setLoading(false);
        return;
      }
      const data = await fetchPublicVehicleCard(vehicleId);
      if (active) {
        setCard(data);
        setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [vehicleId]);

  const isOverallValid =
    card && card.vehicleStatus === 'active' && card.validityStatus !== 'expired';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-center gap-2.5 border-b border-slate-100 pb-4 dark:border-slate-800">
          <MadrasaCrest className="h-10 w-10" />
          <div className="text-left">
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              {bn.app.madrasaDefault}
            </h1>
            <p className="text-xs text-slate-500">গেট পাস যাচাইকরণ</p>
          </div>
        </div>

        {loading ? (
          <p className="py-12 text-sm text-slate-500">{bn.app.loading}</p>
        ) : !card ? (
          <div className="py-10">
            <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
            <p className="mt-3 text-base font-semibold text-red-700 dark:text-red-400">
              অবৈধ বা অজানা গেট পাস
            </p>
            <p className="mt-1 text-xs text-slate-500">
              এই QR কোডের সাথে কোনো নিবন্ধিত গাড়ি পাওয়া যায়নি।
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {card.driverPhotoUrl ? (
              <img
                src={card.driverPhotoUrl}
                alt={card.driverName}
                referrerPolicy="no-referrer"
                className="mx-auto h-28 w-28 rounded-2xl border border-slate-200 object-cover dark:border-slate-700"
              />
            ) : (
              <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-2xl bg-slate-100 text-xs text-slate-400 dark:bg-slate-800">
                ছবি নেই
              </div>
            )}

            <div>
              <p className="text-xl font-bold text-slate-900 dark:text-white">
                {card.plateNumber}
              </p>
              <p className="font-mono-tabular mt-1 text-sm font-medium text-slate-600 dark:text-slate-400">
                গেট পাস: {card.gatePassNo}
              </p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                চালক: <strong>{card.driverName}</strong>
              </p>
              {card.validUntil && (
                <p className="mt-1 text-xs text-slate-500">
                  মেয়াদ: {formatBnDate(card.validUntil)}
                </p>
              )}
            </div>

            <div
              className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-base font-bold ${
                isOverallValid
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
              }`}
            >
              {isOverallValid ? (
                <>
                  <CheckCircle2 className="h-5 w-5" />
                  <span>বৈধ গেট পাস</span>
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5" />
                  <span>অবৈধ / মেয়াদোত্তীর্ণ</span>
                </>
              )}
            </div>
          </div>
        )}

        <div className="mt-6 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
          <Link to="/" className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
            পোর্টাল হোমে যান
          </Link>
        </div>
      </div>
    </div>
  );
}
