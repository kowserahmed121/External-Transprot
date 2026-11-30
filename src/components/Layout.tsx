import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Car,
  ClipboardCheck,
  FileBarChart2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareWarning,
  Moon,
  Settings,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTransportData } from '../hooks/useTransportData';
import { bn, formatBnDateTime, toBengaliDigits } from '../i18n/bn';
import { MadrasaCrest } from './MadrasaCrest';

export function Layout() {
  const { account, role, isDemoMode, signOut, isAdmin } = useAuth();
  const { notifications, markNotificationRead, markAllNotificationsRead, isOffline, settings } =
    useTransportData();
  const location = useLocation();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('mts_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      localStorage.setItem('mts_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('mts_theme', 'light');
    }
  }, [dark]);

  useEffect(() => {
    setMobileNavOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems = [
    { to: '/', label: bn.nav.dashboard, icon: LayoutDashboard, end: true },
    { to: '/vehicles', label: bn.nav.vehicles, icon: Car },
    { to: '/drivers', label: bn.nav.drivers, icon: Users },
    { to: '/gate-pass', label: bn.nav.gatePass, icon: ClipboardCheck },
    { to: '/students', label: bn.nav.students, icon: GraduationCap },
    { to: '/feedback', label: bn.nav.feedback, icon: MessageSquareWarning },
    { to: '/reports', label: bn.nav.reports, icon: FileBarChart2 },
    ...(isAdmin || role === 'staff'
      ? [{ to: '/settings', label: bn.nav.settings, icon: Settings }]
      : []),
  ];

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
        <MadrasaCrest className="h-9 w-9 shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">
            {settings.madrasaName || bn.app.madrasaDefault}
          </p>
          <p className="truncate text-xs text-slate-400">{bn.app.subtitle}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="প্রধান নেভিগেশন">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}

        <div className="pt-4">
          <div className="space-y-1 border-t border-slate-800 pt-3">
            <NavLink
              to="/apply"
              className="flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-emerald-300 transition-colors hover:bg-slate-800 hover:text-emerald-200"
            >
              <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{bn.nav.applyPortal}</span>
            </NavLink>
            <NavLink
              to="/guardian-feedback"
              className="flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{bn.nav.guardianPortal}</span>
            </NavLink>
          </div>
        </div>
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="mb-3">
          <p className="truncate text-sm font-medium text-white">{account?.displayName}</p>
          <p className="truncate text-xs text-emerald-400">
            {role ? bn.roles[role] : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-500"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{bn.app.signOut}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-2 text-slate-300 hover:bg-slate-800"
              aria-label={bn.app.close}
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar (Clean 3-Zone Header) */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden"
              aria-label="মেনু খুলুন"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-base font-semibold text-slate-900 dark:text-white whitespace-nowrap">
              {bn.app.name}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label={dark ? bn.app.lightMode : bn.app.darkMode}
              title={dark ? bn.app.lightMode : bn.app.darkMode}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                aria-label={bn.app.notifications}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="tabular-nums rounded bg-red-700 px-1.5 py-0.5 text-xs font-semibold text-white">
                    {toBengaliDigits(unreadCount)}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                    <span className="text-sm font-semibold">{bn.app.notifications}</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllNotificationsRead()}
                        className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        {bn.app.markAllRead}
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-center text-xs text-slate-500">{bn.app.noData}</p>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <div
                          key={n.id}
                          onClick={() => !n.read && markNotificationRead(n.id)}
                          className={`cursor-pointer px-4 py-3 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                            !n.read ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''
                          }`}
                        >
                          <p
                            className={`font-medium ${
                              n.severity === 'critical'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {n.message}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {formatBnDateTime(n.createdAt)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Contextual Banners */}
        {isOffline && (
          <div className="no-print flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200 lg:px-6">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>{bn.app.offlineBanner}</span>
          </div>
        )}

        {isDemoMode && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50/80 px-4 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200 lg:px-6">
            <span>{bn.app.demoModeBanner}</span>
            <button
              type="button"
              onClick={signOut}
              className="font-semibold underline hover:text-emerald-700 dark:hover:text-emerald-300"
            >
              সাইন-ইন স্ক্রিনে যান
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
