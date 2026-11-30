import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ToastProvider } from './hooks/useToast';
import { TransportProvider } from './hooks/useTransportData';
import { DashboardPage } from './pages/DashboardPage';
import { DriverProfilePage } from './pages/DriverProfilePage';
import { DriversPage } from './pages/DriversPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { GatePassPage } from './pages/GatePassPage';
import { GuardianFeedbackPage } from './pages/GuardianFeedbackPage';
import { LoginPage } from './pages/LoginPage';
import { PublicApplyPage } from './pages/PublicApplyPage';
import { PublicVerifyPage } from './pages/PublicVerifyPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StudentsPage } from './pages/StudentsPage';
import { VehicleProfilePage } from './pages/VehicleProfilePage';
import { VehiclesPage } from './pages/VehiclesPage';

function ProtectedRoutes() {
  const { ready, isAuthenticated } = useAuth();

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        পোর্টাল লোড হচ্ছে...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <TransportProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="vehicles" element={<VehiclesPage />} />
          <Route path="vehicles/:id" element={<VehicleProfilePage />} />
          <Route path="drivers" element={<DriversPage />} />
          <Route path="drivers/:id" element={<DriverProfilePage />} />
          <Route path="gate-pass" element={<GatePassPage />} />
          <Route path="students" element={<StudentsPage />} />
          <Route path="feedback" element={<FeedbackPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </TransportProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Application, QR Verification & Guardian Feedback routes */}
              <Route path="/apply" element={<PublicApplyPage />} />
              <Route path="/verify/:vehicleId" element={<PublicVerifyPage />} />
              <Route path="/guardian-feedback" element={<GuardianFeedbackPage />} />
              {/* Authenticated Portal */}
              <Route path="/*" element={<ProtectedRoutes />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
