import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MessageSquare } from 'lucide-react';
import { bn, toBengaliDigits } from '../i18n/bn';
import { verifyAndSubmitPublicFeedback } from '../services/transportService';
import { MadrasaCrest } from '../components/MadrasaCrest';
import type { FeedbackCategory } from '../types';

const RATE_LIMIT_KEY = 'mts_guardian_fb_last_ts';

export function GuardianFeedbackPage() {
  const [studentId, setStudentId] = useState('');
  const [guardianMobile, setGuardianMobile] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [category, setCategory] = useState<FeedbackCategory>('safety');
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const lastTs = Number(localStorage.getItem(RATE_LIMIT_KEY) || '0');
    if (Date.now() - lastTs < 60_000) {
      setError('অনুগ্রহ করে ১ মিনিট অপেক্ষা করে পরবর্তী মতামত জমা দিন।');
      return;
    }

    if (!/^01\d{9}$/.test(guardianMobile.trim())) {
      setError(bn.errors.invalidMobile);
      return;
    }

    setBusy(true);
    try {
      const res = await verifyAndSubmitPublicFeedback({
        studentId,
        guardianMobile,
        authorName,
        rating,
        category,
        text,
      });
      if (!res.ok) {
        setError(res.error || 'যাচাই করা যায়নি');
      } else {
        localStorage.setItem(RATE_LIMIT_KEY, String(Date.now()));
        setSubmitted(true);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <MadrasaCrest className="h-11 w-11 shrink-0" />
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              অভিভাবক পরিবহন মতামত ফর্ম
            </h1>
            <p className="text-xs text-slate-500">
              {bn.app.madrasaDefault} — বহিরাগত গাড়ির মান উন্নয়নে আপনার মতামত জানান
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="py-10 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" />
            <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
              জাযাকাল্লাহু খাইরান! আপনার মতামত গৃহীত হয়েছে।
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              মাদরাসা কর্তৃপক্ষ বিষয়টি পর্যালোচনা করে প্রয়োজনীয় ব্যবস্থা গ্রহণ করবে।
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setText('');
              }}
              className="mt-5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white"
            >
              আরেকটি মতামত দিন
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">শিক্ষার্থীর আইডি *</label>
                <input
                  type="text"
                  required
                  placeholder="যেমন: 0127401"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">অভিভাবকের নিবন্ধিত মোবাইল *</label>
                <input
                  type="tel"
                  required
                  placeholder="01XXXXXXXXX"
                  value={guardianMobile}
                  onChange={(e) => setGuardianMobile(e.target.value)}
                  className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">আপনার নাম *</label>
              <input
                type="text"
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">বিষয়</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {Object.entries(bn.feedbackCategories).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">রেটিং</label>
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {toBengaliDigits(r)} স্টার
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">মতামত বা অভিযোগের বিবরণ *</label>
              <textarea
                rows={4}
                required
                minLength={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <MessageSquare className="h-4 w-4" />
              <span>{busy ? 'যাচাই হচ্ছে...' : 'মতামত জমা দিন'}</span>
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs dark:border-slate-800">
          <Link to="/" className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
            স্টাফ পোর্টালে ফিরুন →
          </Link>
        </div>
      </div>
    </div>
  );
}
