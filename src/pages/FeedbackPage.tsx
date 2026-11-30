import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Star, XCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDateTime, toBengaliDigits } from '../i18n/bn';
import { sanitizeText } from '../lib/validation';

export function FeedbackPage() {
  const { canWrite, account } = useAuth();
  const { feedback, vehicles, saveFeedback } = useTransportData();
  const { showToast } = useToast();

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [resolvedFilter, setResolvedFilter] = useState<'all' | 'unresolved' | 'resolved'>('all');
  const [minRating, setMinRating] = useState(0);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    return feedback.filter((fb) => {
      if (categoryFilter !== 'all' && fb.category !== categoryFilter) return false;
      if (resolvedFilter === 'unresolved' && fb.resolved) return false;
      if (resolvedFilter === 'resolved' && !fb.resolved) return false;
      if (minRating > 0 && (fb.rating || 0) < minRating) return false;
      return true;
    });
  }, [feedback, categoryFilter, resolvedFilter, minRating]);

  const handleResolve = async (fbId: string) => {
    const item = feedback.find((f) => f.id === fbId);
    if (!item) return;
    await saveFeedback(
      {
        ...item,
        resolved: true,
        resolutionNote: sanitizeText(notes[fbId] || 'অফিস কর্তৃক সমাধান করা হয়েছে'),
        resolvedAt: new Date().toISOString(),
        resolvedBy: account?.displayName || 'স্টাফ',
      },
      false
    );
    showToast(bn.toasts.feedbackResolved);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {bn.nav.feedback} ইনবক্স
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            মোট {toBengaliDigits(filtered.length)}টি মতামত ও অভিযোগ
          </p>
        </div>
        <Link
          to="/guardian-feedback"
          className="rounded-lg border border-emerald-700 px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-50 dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
        >
          পাবলিক অভিভাবক মতামত ফর্ম খুলুন →
        </Link>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">সকল বিষয়</option>
          {Object.entries(bn.feedbackCategories).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>

        <select
          value={resolvedFilter}
          onChange={(e) =>
            setResolvedFilter(e.target.value as 'all' | 'unresolved' | 'resolved')
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">সকল অবস্থা</option>
          <option value="unresolved">অমীমাংসিত</option>
          <option value="resolved">সমাধান হয়েছে</option>
        </select>

        <select
          value={minRating}
          onChange={(e) => setMinRating(Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <option value={0}>সকল রেটিং</option>
          <option value={4}>৪+ স্টার</option>
          <option value={3}>৩+ স্টার</option>
        </select>
      </div>

      {/* List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            কোনো মতামত বা অভিযোগ পাওয়া যায়নি।
          </div>
        ) : (
          filtered.map((fb) => {
            const veh = vehicles.find((v) => v.id === fb.vehicleId);
            return (
              <div
                key={fb.id}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {fb.authorName}
                    </span>
                    <span className="text-slate-500">
                      · {bn.feedbackAuthors[fb.authorType]} · {bn.feedbackCategories[fb.category]}
                    </span>
                    {veh && (
                      <Link
                        to={`/vehicles/${veh.id}`}
                        className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        · {veh.plateNumber}
                      </Link>
                    )}
                  </div>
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

                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>{formatBnDateTime(fb.createdAt)}</span>
                  {fb.rating && (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Star className="h-3.5 w-3.5" />
                      {toBengaliDigits(fb.rating)} / ৫
                    </span>
                  )}
                </div>

                {fb.resolved && fb.resolutionNote && (
                  <p className="mt-2.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                    সমাধান নোট: {fb.resolutionNote}
                  </p>
                )}

                {!fb.resolved && canWrite && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={notes[fb.id] || ''}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [fb.id]: e.target.value }))
                      }
                      placeholder="সমাধানের নোট লিখুন..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => handleResolve(fb.id)}
                      className="rounded-lg bg-emerald-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      সমাধান চিহ্নিত করুন
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
