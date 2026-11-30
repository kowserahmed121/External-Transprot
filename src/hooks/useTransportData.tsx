import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './useAuth';
import { useToast } from './useToast';
import { bn } from '../i18n/bn';
import {
  DEFAULT_SETTINGS,
  DEMO_AUDIT_LOG,
  DEMO_FEEDBACK,
  DEMO_INCIDENTS,
  DEMO_NOTIFICATIONS,
  DEMO_PEOPLE,
  DEMO_PUBLIC_APPLICATIONS,
  DEMO_STUDENTS,
  DEMO_VEHICLES,
} from '../lib/demoData';
import { evaluateVehicleValidity, isOverCapacity } from '../lib/validity';
import { generateNextGatePassNo, generateSafeId } from '../lib/utils';
import {
  deleteEntityPermanentlyFirestore,
  getLocalPublicApplications,
  markNotificationReadFirestore,
  saveFeedbackFirestore,
  saveIncidentFirestore,
  saveLocalPublicApplication,
  saveNotificationFirestore,
  savePersonFirestore,
  saveSettingsFirestore,
  saveStudentFirestore,
  saveUserAccountFirestore,
  saveVehicleFirestore,
  seedDemoDataToFirestore,
  subscribePortalCollections,
  updatePublicApplicationStatusFirestore,
} from '../services/transportService';
import type {
  AuditLog,
  Feedback,
  Incident,
  NotificationItem,
  Person,
  PortalSettings,
  PublicApplication,
  Student,
  UserAccount,
  Vehicle,
} from '../types';

const DEMO_CACHE_KEY = 'mts_demo_state_v1';
const OFFLINE_CACHE_KEY = 'mts_offline_cache_v1';

interface CachedState {
  people: Person[];
  vehicles: Vehicle[];
  students: Student[];
  feedback: Feedback[];
  incidents: Incident[];
  notifications: NotificationItem[];
  publicApplications: PublicApplication[];
  auditLog: AuditLog[];
  settings: PortalSettings;
  users: UserAccount[];
}

function mergeLocalPublicApps(base: PublicApplication[]): PublicApplication[] {
  const localApps = getLocalPublicApplications();
  const byId = new Map<string, PublicApplication>();
  for (const a of base) byId.set(a.id, a);
  for (const a of localApps) {
    const prev = byId.get(a.id);
    if (!prev || a.updatedAt > prev.updatedAt) {
      byId.set(a.id, a);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function loadDemoInitialState(): CachedState {
  try {
    const raw = localStorage.getItem(DEMO_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CachedState>;
      return {
        people: parsed.people || DEMO_PEOPLE,
        vehicles: parsed.vehicles || DEMO_VEHICLES,
        students: parsed.students || DEMO_STUDENTS,
        feedback: parsed.feedback || DEMO_FEEDBACK,
        incidents: parsed.incidents || DEMO_INCIDENTS,
        notifications: parsed.notifications || DEMO_NOTIFICATIONS,
        publicApplications: mergeLocalPublicApps(
          parsed.publicApplications && parsed.publicApplications.length > 0
            ? parsed.publicApplications
            : DEMO_PUBLIC_APPLICATIONS
        ),
        auditLog: parsed.auditLog || DEMO_AUDIT_LOG,
        settings: parsed.settings || DEFAULT_SETTINGS,
        users: parsed.users || [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    people: DEMO_PEOPLE,
    vehicles: DEMO_VEHICLES,
    students: DEMO_STUDENTS,
    feedback: DEMO_FEEDBACK,
    incidents: DEMO_INCIDENTS,
    notifications: DEMO_NOTIFICATIONS,
    publicApplications: mergeLocalPublicApps(DEMO_PUBLIC_APPLICATIONS),
    auditLog: DEMO_AUDIT_LOG,
    settings: DEFAULT_SETTINGS,
    users: [
      {
        uid: 'demo_admin',
        email: 'admin@madrasatussunnah.demo',
        displayName: 'মুফতি আবদুস সালাম (অ্যাডমিন)',
        role: 'admin',
        disabled: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        uid: 'demo_staff',
        email: 'staff@madrasatussunnah.demo',
        displayName: 'মোঃ তারেকুল ইসলাম (অফিস)',
        role: 'staff',
        disabled: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        uid: 'demo_viewer',
        email: 'guard@madrasatussunnah.demo',
        displayName: 'মোঃ হানিফ (গেট গার্ড)',
        role: 'viewer',
        disabled: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
  };
}

interface TransportContextValue extends CachedState {
  loading: boolean;
  isOffline: boolean;
  savePerson: (person: Person, isNew: boolean) => Promise<void>;
  saveVehicle: (vehicle: Vehicle, isNew: boolean, action?: string) => Promise<void>;
  saveStudent: (student: Student, isNew: boolean, action?: string) => Promise<void>;
  saveFeedback: (item: Feedback, isNew: boolean) => Promise<void>;
  saveIncident: (incident: Incident) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateSettings: (settings: PortalSettings) => Promise<void>;
  updateUserAccount: (user: UserAccount) => Promise<void>;
  deletePermanently: (col: 'vehicles' | 'people' | 'students', id: string) => Promise<void>;
  loadDemoData: () => Promise<void>;
  runExpirySweep: () => Promise<number>;
  approvePublicApplication: (
    app: PublicApplication
  ) => Promise<{ vehicle: Vehicle; gatePassNo: string }>;
  rejectPublicApplication: (app: PublicApplication, reason: string) => Promise<void>;
}

const TransportContext = createContext<TransportContextValue | null>(null);

export function TransportProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isDemoMode, firebaseUser, account, isAdmin, canWrite } = useAuth();
  const { showToast } = useToast();

  const [state, setState] = useState<CachedState>(() => loadDemoInitialState());
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Persist demo state whenever in demo mode
  useEffect(() => {
    if (isDemoMode) {
      try {
        localStorage.setItem(DEMO_CACHE_KEY, JSON.stringify(state));
      } catch {
        // ignore quota issues
      }
    }
  }, [isDemoMode, state]);

  // Subscribe to Firestore when signed into Firebase
  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }

    if (isDemoMode) {
      setState(loadDemoInitialState());
      setLoading(false);
      return;
    }

    if (!firebaseUser) {
      setLoading(false);
      return;
    }

    setLoading(true);
    // Load offline cache first for instant display on slow Android connections
    try {
      const cached = localStorage.getItem(OFFLINE_CACHE_KEY);
      if (cached) {
        setState(JSON.parse(cached) as CachedState);
      }
    } catch {
      // ignore
    }

    const unsub = subscribePortalCollections(isAdmin, {
      onPeople: (people) => setState((prev) => ({ ...prev, people })),
      onVehicles: (vehicles) => {
        setState((prev) => ({ ...prev, vehicles }));
        setLoading(false);
      },
      onStudents: (students) => setState((prev) => ({ ...prev, students })),
      onFeedback: (feedback) => setState((prev) => ({ ...prev, feedback })),
      onIncidents: (incidents) => setState((prev) => ({ ...prev, incidents })),
      onNotifications: (notifications) => setState((prev) => ({ ...prev, notifications })),
      onPublicApplications: (publicApplications) =>
        setState((prev) => ({ ...prev, publicApplications })),
      onAuditLog: (auditLog) => setState((prev) => ({ ...prev, auditLog })),
      onSettings: (settings) => setState((prev) => ({ ...prev, settings })),
      onUsers: (users) => setState((prev) => ({ ...prev, users })),
      onError: (err) => {
        console.error(err);
        setLoading(false);
      },
    });

    // Ensure loading clears even if collections are initially empty
    const timer = setTimeout(() => setLoading(false), 1200);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [isAuthenticated, isDemoMode, firebaseUser, isAdmin]);

  // Cache live state for offline viewing
  useEffect(() => {
    if (!isDemoMode && firebaseUser && state.vehicles.length > 0) {
      try {
        localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(state));
      } catch {
        // ignore
      }
    }
  }, [isDemoMode, firebaseUser, state]);

  const actor = useMemo(
    () => ({
      uid: account?.uid || 'unknown',
      name: account?.displayName || 'ব্যবহারকারী',
    }),
    [account]
  );

  const appendDemoAudit = useCallback(
    (
      action: string,
      entityType: AuditLog['entityType'],
      entityId: string,
      before: Record<string, unknown> | null,
      after: Record<string, unknown> | null
    ): AuditLog => ({
      id: generateSafeId('aud'),
      actorUid: actor.uid,
      actorName: actor.name,
      action,
      entityType,
      entityId,
      before,
      after,
      timestamp: new Date().toISOString(),
    }),
    [actor]
  );

  const savePerson = useCallback(
    async (person: Person, isNew: boolean) => {
      if (!canWrite) throw new Error(bn.errors.permissionDenied);
      const before = state.people.find((p) => p.id === person.id) ?? null;
      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          people: isNew
            ? [person, ...prev.people]
            : prev.people.map((p) => (p.id === person.id ? person : p)),
          auditLog: [
            appendDemoAudit(isNew ? 'create' : 'update', 'person', person.id, null, {
              fullName: person.fullName,
            }),
            ...prev.auditLog,
          ],
        }));
        return;
      }
      await savePersonFirestore(person, isNew, actor, before);
    },
    [canWrite, isDemoMode, state.people, actor, appendDemoAudit]
  );

  const saveVehicle = useCallback(
    async (vehicle: Vehicle, isNew: boolean, action = isNew ? 'create' : 'update') => {
      if (!canWrite) throw new Error(bn.errors.permissionDenied);
      const before = state.vehicles.find((v) => v.id === vehicle.id) ?? null;
      const driver = state.people.find((p) => p.id === vehicle.driverId);

      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          vehicles: isNew
            ? [vehicle, ...prev.vehicles]
            : prev.vehicles.map((v) => (v.id === vehicle.id ? vehicle : v)),
          auditLog: [
            appendDemoAudit(
              action,
              'vehicle',
              vehicle.id,
              before ? { status: before.status } : null,
              { status: vehicle.status, gatePassNo: vehicle.gatePassNo }
            ),
            ...prev.auditLog,
          ],
        }));
        return;
      }
      await saveVehicleFirestore(
        vehicle,
        driver,
        state.settings.warningThresholdDays,
        isNew,
        action,
        actor,
        before
      );
    },
    [canWrite, isDemoMode, state.vehicles, state.people, state.settings.warningThresholdDays, actor, appendDemoAudit]
  );

  const saveStudent = useCallback(
    async (student: Student, isNew: boolean, action = isNew ? 'create' : 'update') => {
      if (!canWrite) throw new Error(bn.errors.permissionDenied);
      const before = state.students.find((s) => s.id === student.id) ?? null;
      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          students: isNew
            ? [student, ...prev.students]
            : prev.students.map((s) => (s.id === student.id ? student : s)),
          auditLog: [
            appendDemoAudit(
              action,
              'student',
              student.id,
              before ? { vehicleId: before.vehicleId } : null,
              { vehicleId: student.vehicleId, name: student.name }
            ),
            ...prev.auditLog,
          ],
        }));
        return;
      }
      await saveStudentFirestore(student, isNew, action, actor, before);
    },
    [canWrite, isDemoMode, state.students, actor, appendDemoAudit]
  );

  const saveFeedback = useCallback(
    async (item: Feedback, isNew: boolean) => {
      if (!canWrite) throw new Error(bn.errors.permissionDenied);
      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          feedback: isNew
            ? [item, ...prev.feedback]
            : prev.feedback.map((f) => (f.id === item.id ? item : f)),
          auditLog: [
            appendDemoAudit(isNew ? 'create' : 'resolve_feedback', 'feedback', item.id, null, {
              resolved: item.resolved,
            }),
            ...prev.auditLog,
          ],
        }));
        return;
      }
      await saveFeedbackFirestore(item, isNew, actor);
    },
    [canWrite, isDemoMode, actor, appendDemoAudit]
  );

  const saveIncident = useCallback(
    async (incident: Incident) => {
      if (!canWrite) throw new Error(bn.errors.permissionDenied);
      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          incidents: [incident, ...prev.incidents],
          auditLog: [
            appendDemoAudit('create', 'incident', incident.id, null, { type: incident.type }),
            ...prev.auditLog,
          ],
        }));
        return;
      }
      await saveIncidentFirestore(incident, actor);
    },
    [canWrite, isDemoMode, actor, appendDemoAudit]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        }));
        return;
      }
      if (canWrite) {
        await markNotificationReadFirestore(id);
      }
    },
    [isDemoMode, canWrite]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unread = state.notifications.filter((n) => !n.read);
    if (isDemoMode) {
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, read: true })),
      }));
      return;
    }
    if (canWrite) {
      await Promise.all(unread.map((n) => markNotificationReadFirestore(n.id)));
    }
  }, [isDemoMode, canWrite, state.notifications]);

  const updateSettings = useCallback(
    async (settings: PortalSettings) => {
      if (!isAdmin) throw new Error(bn.errors.permissionDenied);
      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          settings,
          auditLog: [
            appendDemoAudit('settings_update', 'settings', 'portalConfig', null, {
              warningThresholdDays: settings.warningThresholdDays,
            }),
            ...prev.auditLog,
          ],
        }));
        return;
      }
      await saveSettingsFirestore(settings, actor);
    },
    [isAdmin, isDemoMode, actor, appendDemoAudit]
  );

  const updateUserAccount = useCallback(
    async (user: UserAccount) => {
      if (!isAdmin) throw new Error(bn.errors.permissionDenied);
      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          users: prev.users.some((u) => u.uid === user.uid)
            ? prev.users.map((u) => (u.uid === user.uid ? user : u))
            : [...prev.users, user],
        }));
        return;
      }
      await saveUserAccountFirestore(user, actor);
    },
    [isAdmin, isDemoMode, actor]
  );

  const deletePermanently = useCallback(
    async (col: 'vehicles' | 'people' | 'students', id: string) => {
      if (!isAdmin) throw new Error(bn.errors.permissionDenied);
      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          [col]: (prev[col] as Array<{ id: string }>).filter((x) => x.id !== id),
        }));
        return;
      }
      await deleteEntityPermanentlyFirestore(col, id, actor);
    },
    [isAdmin, isDemoMode, actor]
  );

  const loadDemoData = useCallback(async () => {
    if (isDemoMode) {
      localStorage.removeItem(DEMO_CACHE_KEY);
      setState(loadDemoInitialState());
      showToast(bn.toasts.demoLoaded);
      return;
    }
    if (!canWrite) {
      showToast(bn.errors.permissionDenied, 'error');
      return;
    }
    await seedDemoDataToFirestore(actor);
    showToast(bn.toasts.demoLoaded);
  }, [isDemoMode, canWrite, actor, showToast]);

  const runExpirySweep = useCallback(async () => {
    if (!canWrite) return 0;
    let createdCount = 0;
    const newNotifs: NotificationItem[] = [];
    const existingKeys = new Set(state.notifications.map((n) => `${n.vehicleId}_${n.type}`));

    for (const v of state.vehicles) {
      if (v.archived) continue;
      const driver = state.people.find((p) => p.id === v.driverId);
      const validity = evaluateVehicleValidity(v, driver, {
        thresholdDays: state.settings.warningThresholdDays,
      });

      if (validity.reminderMilestone !== null) {
        const typeMap: Record<number, NotificationItem['type']> = {
          30: 'expiry_30',
          15: 'expiry_15',
          7: 'expiry_7',
          1: 'expiry_1',
          0: 'expired',
        };
        const notifType = typeMap[validity.reminderMilestone];
        if (!existingKeys.has(`${v.id}_${notifType}`)) {
          const item: NotificationItem = {
            id: generateSafeId('notif'),
            vehicleId: v.id,
            gatePassNo: v.gatePassNo,
            plateNumber: v.plateNumber,
            type: notifType,
            message: `${v.plateNumber} (${v.gatePassNo}): ${validity.issues[0] || 'মেয়াদ সতর্কতা'}`,
            severity: validity.overallStatus === 'expired' ? 'critical' : 'warning',
            read: false,
            createdAt: new Date().toISOString(),
          };
          newNotifs.push(item);
          createdCount++;
        }
      }

      // Optional auto-suspend when expired
      if (
        state.settings.autoSuspendOnExpiry &&
        v.status === 'active' &&
        validity.overallStatus === 'expired' &&
        isAdmin
      ) {
        await saveVehicle(
          {
            ...v,
            status: 'suspended',
            notes: `${v.notes ? v.notes + '\n' : ''}স্বয়ংক্রিয় স্থগিত: ডকুমেন্ট মেয়াদ উত্তীর্ণ।`,
            updatedAt: new Date().toISOString(),
          },
          false,
          'suspend'
        );
      }

      const assignedCount = state.students.filter((s) => !s.archived && s.vehicleId === v.id).length;
      if (isOverCapacity(v, assignedCount) && !existingKeys.has(`${v.id}_overcapacity`)) {
        newNotifs.push({
          id: generateSafeId('notif'),
          vehicleId: v.id,
          gatePassNo: v.gatePassNo,
          plateNumber: v.plateNumber,
          type: 'overcapacity',
          message: `${v.plateNumber}: নির্ধারিত ${v.capacity} আসনের বিপরীতে ${assignedCount} জন শিক্ষার্থী রয়েছে।`,
          severity: 'critical',
          read: false,
          createdAt: new Date().toISOString(),
        });
        createdCount++;
      }
    }

    if (newNotifs.length > 0) {
      if (isDemoMode) {
        setState((prev) => ({
          ...prev,
          notifications: [...newNotifs, ...prev.notifications],
        }));
      } else {
        await Promise.all(newNotifs.map((n) => saveNotificationFirestore(n)));
      }
    }
    return createdCount;
  }, [canWrite, isAdmin, isDemoMode, state, saveVehicle]);

  const approvePublicApplication = useCallback(
    async (app: PublicApplication): Promise<{ vehicle: Vehicle; gatePassNo: string }> => {
      if (!isAdmin) throw new Error(bn.errors.permissionDenied);
      const nowIso = new Date().toISOString();
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);

      const hasSeparateOwner =
        app.applicantRole === 'driver' &&
        Boolean(app.ownerName?.trim()) &&
        Boolean(app.ownerMobile?.trim());

      const driverId = generateSafeId('drv');
      const ownerId = hasSeparateOwner ? generateSafeId('own') : driverId;

      const driverPerson: Person = {
        id: driverId,
        role: hasSeparateOwner ? 'driver' : 'both',
        fullName: app.driverName,
        nid: app.driverNid,
        mobile: app.driverMobile,
        address: app.driverAddress,
        photoUrl: app.driverPhotoUrl,
        licenseNo: app.licenseNo,
        licenseType: app.licenseType,
        licenseExpiry: app.licenseExpiry,
        emergencyContactName: app.emergencyContactName,
        emergencyContactMobile: app.emergencyContactMobile,
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const ownerPerson: Person | null = hasSeparateOwner
        ? {
            id: ownerId,
            role: 'owner',
            fullName: app.ownerName!,
            nid: app.ownerNid || app.driverNid,
            mobile: app.ownerMobile!,
            address: app.ownerAddress || app.driverAddress,
            archived: false,
            createdAt: nowIso,
            updatedAt: nowIso,
          }
        : null;

      const gatePassNo = generateNextGatePassNo(state.vehicles);
      const vehicleId = generateSafeId('veh');
      const vehicle: Vehicle = {
        id: vehicleId,
        gatePassNo,
        type: app.vehicleType,
        plateNumber: app.plateNumber,
        registrationNo: app.registrationNo,
        registrationExpiry: app.registrationExpiry,
        fitnessCertNo: app.fitnessCertNo,
        fitnessExpiry: app.fitnessExpiry,
        capacity: app.capacity,
        routeArea: app.routeArea,
        status: 'active',
        validFrom: nowIso.slice(0, 10),
        validUntil: nextYear.toISOString().slice(0, 10),
        ownerId,
        driverId,
        docUrls: app.docUrls,
        checklist: app.checklist,
        notes: app.expectedStudentsNote
          ? `অনলাইন আবেদন (${app.trackingCode}) নোট: ${app.expectedStudentsNote}`
          : `অনলাইন আবেদন (${app.trackingCode}) থেকে অনুমোদিত।`,
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        approvedBy: actor.name,
        approvedAt: nowIso,
      };

      const updatedApp: PublicApplication = {
        ...app,
        status: 'approved',
        assignedGatePassNo: gatePassNo,
        assignedVehicleId: vehicleId,
        updatedAt: nowIso,
      };

      if (isDemoMode) {
        saveLocalPublicApplication(updatedApp);
        setState((prev) => ({
          ...prev,
          people: ownerPerson
            ? [driverPerson, ownerPerson, ...prev.people]
            : [driverPerson, ...prev.people],
          vehicles: [vehicle, ...prev.vehicles],
          publicApplications: prev.publicApplications.map((a) =>
            a.id === app.id ? updatedApp : a
          ),
          auditLog: [
            appendDemoAudit('approve_public_app', 'vehicle', vehicle.id, null, {
              trackingCode: app.trackingCode,
              gatePassNo,
              plateNumber: vehicle.plateNumber,
            }),
            ...prev.auditLog,
          ],
        }));
        return { vehicle, gatePassNo };
      }

      await savePersonFirestore(driverPerson, true, actor);
      if (ownerPerson) {
        await savePersonFirestore(ownerPerson, true, actor);
      }
      await saveVehicleFirestore(
        vehicle,
        driverPerson,
        state.settings.warningThresholdDays,
        true,
        'approve_public_app',
        actor
      );
      await updatePublicApplicationStatusFirestore(updatedApp, actor, app);
      return { vehicle, gatePassNo };
    },
    [isAdmin, isDemoMode, state.vehicles, state.settings.warningThresholdDays, actor, appendDemoAudit]
  );

  const rejectPublicApplication = useCallback(
    async (app: PublicApplication, reason: string) => {
      if (!isAdmin) throw new Error(bn.errors.permissionDenied);
      const nowIso = new Date().toISOString();
      const updatedApp: PublicApplication = {
        ...app,
        status: 'rejected',
        rejectionReason: reason.trim(),
        updatedAt: nowIso,
      };

      if (isDemoMode) {
        saveLocalPublicApplication(updatedApp);
        setState((prev) => ({
          ...prev,
          publicApplications: prev.publicApplications.map((a) =>
            a.id === app.id ? updatedApp : a
          ),
          auditLog: [
            appendDemoAudit('reject_public_app', 'vehicle', app.id, null, {
              trackingCode: app.trackingCode,
              reason: reason.trim(),
            }),
            ...prev.auditLog,
          ],
        }));
        return;
      }

      await updatePublicApplicationStatusFirestore(updatedApp, actor, app);
    },
    [isAdmin, isDemoMode, actor, appendDemoAudit]
  );

  return (
    <TransportContext.Provider
      value={{
        ...state,
        loading,
        isOffline,
        savePerson,
        saveVehicle,
        saveStudent,
        saveFeedback,
        saveIncident,
        markNotificationRead,
        markAllNotificationsRead,
        updateSettings,
        updateUserAccount,
        deletePermanently,
        loadDemoData,
        runExpirySweep,
        approvePublicApplication,
        rejectPublicApplication,
      }}
    >
      {children}
    </TransportContext.Provider>
  );
}

export function useTransportData() {
  const ctx = useContext(TransportContext);
  if (!ctx) throw new Error('useTransportData must be used inside TransportProvider');
  return ctx;
}
