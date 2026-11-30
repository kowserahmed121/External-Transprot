import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { bn } from '../i18n/bn';
import { MadrasaCrest } from '../components/MadrasaCrest';

export function LoginPage() {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, enterDemoMode, authError } =
    useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    setLocalError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'গুগল সাইন-ইন সম্পন্ন করা যায়নি।'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(name, email, password);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('operation-not-allowed')) {
        setLocalError(
          'Firebase Console-এ Email/Password লগইন এখনো চালু করা হয়নি। অনুগ্রহ করে গুগল দিয়ে প্রবেশ করুন অথবা নিচের ডেমো বাটন ব্যবহার করুন।'
        );
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setLocalError('ইমেইল বা পাসওয়ার্ড সঠিক নয়।');
      } else {
        setLocalError(msg || 'লগইন করতে সমস্যা হয়েছে।');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <MadrasaCrest className="mx-auto h-14 w-14" />
          <h1 className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            {bn.auth.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {bn.auth.subtitle}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {(localError || authError) && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              {localError || authError}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{bn.auth.googleLogin}</span>
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span>অথবা ইমেইল ও পাসওয়ার্ড</span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {bn.auth.nameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {bn.auth.emailLabel}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {bn.auth.passwordLabel}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
            >
              {mode === 'login' ? bn.auth.emailLogin : bn.auth.emailRegister}
            </button>
          </form>

          <button
            type="button"
            onClick={() => setMode((m) => (m === 'login' ? 'register' : 'login'))}
            className="mt-3 block w-full text-center text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            {mode === 'login' ? bn.auth.switchToRegister : bn.auth.switchToLogin}
          </button>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            {bn.auth.emailAuthNote}
          </p>
        </div>

        {/* Instant Role Preview (Demo Mode) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {bn.auth.demoSectionTitle}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => enterDemoMode('admin')}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>অ্যাডমিন</span>
            </button>
            <button
              type="button"
              onClick={() => enterDemoMode('staff')}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <UserCheck className="h-3.5 w-3.5 shrink-0" />
              <span>অফিস সহকারী</span>
            </button>
            <button
              type="button"
              onClick={() => enterDemoMode('viewer')}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>গেট গার্ড</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-center dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <Link
            to="/apply"
            className="text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
          >
            বহিরাগত গাড়ি ও চালক নিবন্ধন — অনলাইন গেট পাস আবেদন পোর্টাল →
          </Link>
          <Link
            to="/guardian-feedback"
            className="text-xs text-slate-600 hover:text-emerald-700 hover:underline dark:text-slate-400 dark:hover:text-emerald-400"
          >
            অভিভাবক মতামত ও অভিযোগ পোর্টাল →
          </Link>
        </div>
      </div>
    </div>
  );
}
