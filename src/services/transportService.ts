import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { evaluateVehicleValidity } from '../lib/validity';
import { computeGuardianVerificationHash, generateSafeId, sha256Hex } from '../lib/utils';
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
import type {
  AuditLog,
  Feedback,
  Incident,
  NotificationItem,
  Person,
  PortalSettings,
  PublicApplication,
  PublicApplicationStatusRecord,
  PublicVehicleCard,
  Student,
  UserAccount,
  Vehicle,
} from '../types';

export function cleanFirestoreData<T extends Record<string, unknown>>(obj: T): T {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      cleaned[k] = v.map((item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? cleanFirestoreData(item as Record<string, unknown>)
          : item
      );
    } else if (v !== null && typeof v === 'object') {
      cleaned[k] = cleanFirestoreData(v as Record<string, unknown>);
    } else {
      cleaned[k] = v;
    }
  }
  return cleaned as T;
}

export function buildPublicCardPayload(
  vehicle: Vehicle,
  driver: Person | undefined,
  thresholdDays = 30
): PublicVehicleCard {
  const validity = evaluateVehicleValidity(vehicle, driver, { thresholdDays });
  return cleanFirestoreData({
    vehicleId: vehicle.id,
    gatePassNo: vehicle.gatePassNo,
    plateNumber: vehicle.plateNumber,
    type: vehicle.type,
    driverName: driver?.fullName || 'নির্ধারিত নয়',
    driverPhotoUrl: driver?.photoUrl || '',
    vehicleStatus: vehicle.status,
    validityStatus: validity.overallStatus,
    validUntil: vehicle.validUntil || vehicle.fitnessExpiry || '',
    updatedAt: new Date().toISOString(),
  });
}

export async function appendAuditLog(entry: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void> {
  const id = generateSafeId('aud');
  const payload: AuditLog = cleanFirestoreData({
    id,
    ...entry,
    timestamp: new Date().toISOString(),
  });
  try {
    await setDoc(doc(db, 'auditLog', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLog/${id}`);
  }
}

export async function savePersonFirestore(
  person: Person,
  isNew: boolean,
  actor: { uid: string; name: string },
  before?: Person | null
): Promise<void> {
  const path = `people/${person.id}`;
  try {
    await setDoc(doc(db, 'people', person.id), cleanFirestoreData(person as unknown as Record<string, unknown>));
    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: isNew ? 'create' : 'update',
      entityType: 'person',
      entityId: person.id,
      before: before ? { fullName: before.fullName, mobile: before.mobile } : null,
      after: { fullName: person.fullName, mobile: person.mobile },
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveVehicleFirestore(
  vehicle: Vehicle,
  driver: Person | undefined,
  thresholdDays: number,
  isNew: boolean,
  action: string,
  actor: { uid: string; name: string },
  before?: Vehicle | null
): Promise<void> {
  const path = `vehicles/${vehicle.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'vehicles', vehicle.id),
      cleanFirestoreData(vehicle as unknown as Record<string, unknown>)
    );
    batch.set(
      doc(db, 'publicVehicleCards', vehicle.id),
      buildPublicCardPayload(vehicle, driver, thresholdDays)
    );
    await batch.commit();

    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action,
      entityType: 'vehicle',
      entityId: vehicle.id,
      before: before ? { status: before.status, plateNumber: before.plateNumber } : null,
      after: { status: vehicle.status, plateNumber: vehicle.plateNumber, gatePassNo: vehicle.gatePassNo },
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveStudentFirestore(
  student: Student,
  isNew: boolean,
  action: string,
  actor: { uid: string; name: string },
  before?: Student | null
): Promise<void> {
  const path = `students/${student.id}`;
  try {
    const verificationHash = await computeGuardianVerificationHash(
      student.studentId,
      student.guardianMobile
    );
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'students', student.id),
      cleanFirestoreData(student as unknown as Record<string, unknown>)
    );
    batch.set(doc(db, 'guardianVerifications', verificationHash), {
      valid: !student.archived,
      vehicleId: student.vehicleId || '',
      updatedAt: new Date().toISOString(),
    });
    await batch.commit();

    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action,
      entityType: 'student',
      entityId: student.id,
      before: before ? { vehicleId: before.vehicleId, name: before.name } : null,
      after: { vehicleId: student.vehicleId, name: student.name },
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveFeedbackFirestore(
  item: Feedback,
  isNew: boolean,
  actor: { uid: string; name: string }
): Promise<void> {
  const path = `feedback/${item.id}`;
  try {
    await setDoc(doc(db, 'feedback', item.id), cleanFirestoreData(item as unknown as Record<string, unknown>));
    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: isNew ? 'create' : 'resolve_feedback',
      entityType: 'feedback',
      entityId: item.id,
      before: null,
      after: { vehicleId: item.vehicleId, resolved: item.resolved },
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveIncidentFirestore(
  incident: Incident,
  actor: { uid: string; name: string }
): Promise<void> {
  const path = `incidents/${incident.id}`;
  try {
    await setDoc(
      doc(db, 'incidents', incident.id),
      cleanFirestoreData(incident as unknown as Record<string, unknown>)
    );
    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: 'create',
      entityType: 'incident',
      entityId: incident.id,
      before: null,
      after: { vehicleId: incident.vehicleId, type: incident.type },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationReadFirestore(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function saveNotificationFirestore(item: NotificationItem): Promise<void> {
  try {
    await setDoc(
      doc(db, 'notifications', item.id),
      cleanFirestoreData(item as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${item.id}`);
  }
}

export async function saveSettingsFirestore(
  settings: PortalSettings,
  actor: { uid: string; name: string }
): Promise<void> {
  const path = 'settings/portalConfig';
  try {
    await setDoc(
      doc(db, 'settings', 'portalConfig'),
      cleanFirestoreData(settings as unknown as Record<string, unknown>)
    );
    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: 'settings_update',
      entityType: 'settings',
      entityId: 'portalConfig',
      before: null,
      after: {
        warningThresholdDays: settings.warningThresholdDays,
        autoSuspendOnExpiry: settings.autoSuspendOnExpiry,
      },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserAccountFirestore(
  account: UserAccount,
  actor: { uid: string; name: string }
): Promise<void> {
  const path = `users/${account.uid}`;
  try {
    await setDoc(doc(db, 'users', account.uid), cleanFirestoreData(account as unknown as Record<string, unknown>));
    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: 'update',
      entityType: 'user',
      entityId: account.uid,
      before: null,
      after: { role: account.role, disabled: account.disabled },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteEntityPermanentlyFirestore(
  col: 'vehicles' | 'people' | 'students',
  id: string,
  actor: { uid: string; name: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, col, id));
    if (col === 'vehicles') {
      await deleteDoc(doc(db, 'publicVehicleCards', id));
    }
    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: 'delete',
      entityType: col === 'vehicles' ? 'vehicle' : col === 'people' ? 'person' : 'student',
      entityId: id,
      before: null,
      after: null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${col}/${id}`);
  }
}

export async function seedDemoDataToFirestore(actor: { uid: string; name: string }): Promise<void> {
  try {
    // 1. People first (vehicles rules check exists(ownerId) and exists(driverId))
    const batch1 = writeBatch(db);
    for (const p of DEMO_PEOPLE) {
      batch1.set(doc(db, 'people', p.id), cleanFirestoreData(p as unknown as Record<string, unknown>));
    }
    batch1.set(
      doc(db, 'settings', 'portalConfig'),
      cleanFirestoreData(DEFAULT_SETTINGS as unknown as Record<string, unknown>)
    );
    await batch1.commit();

    // 2. Vehicles + publicVehicleCards
    const batch2 = writeBatch(db);
    for (const v of DEMO_VEHICLES) {
      const driver = DEMO_PEOPLE.find((p) => p.id === v.driverId);
      batch2.set(doc(db, 'vehicles', v.id), cleanFirestoreData(v as unknown as Record<string, unknown>));
      batch2.set(doc(db, 'publicVehicleCards', v.id), buildPublicCardPayload(v, driver, 30));
    }
    await batch2.commit();

    // 3. Students + guardianVerifications
    const batch3 = writeBatch(db);
    for (const s of DEMO_STUDENTS) {
      batch3.set(doc(db, 'students', s.id), cleanFirestoreData(s as unknown as Record<string, unknown>));
      const hash = await computeGuardianVerificationHash(s.studentId, s.guardianMobile);
      batch3.set(doc(db, 'guardianVerifications', hash), {
        valid: true,
        vehicleId: s.vehicleId || '',
        updatedAt: new Date().toISOString(),
      });
    }
    await batch3.commit();

    // 4. Feedback, Incidents, Notifications
    const batch4 = writeBatch(db);
    for (const fb of DEMO_FEEDBACK) {
      batch4.set(
        doc(db, 'feedback', fb.id),
        cleanFirestoreData({ ...fb, createdBy: actor.uid } as unknown as Record<string, unknown>)
      );
    }
    for (const inc of DEMO_INCIDENTS) {
      batch4.set(
        doc(db, 'incidents', inc.id),
        cleanFirestoreData({ ...inc, createdBy: actor.uid } as unknown as Record<string, unknown>)
      );
    }
    for (const notif of DEMO_NOTIFICATIONS) {
      batch4.set(
        doc(db, 'notifications', notif.id),
        cleanFirestoreData(notif as unknown as Record<string, unknown>)
      );
    }
    for (const app of DEMO_PUBLIC_APPLICATIONS) {
      batch4.set(
        doc(db, 'publicApplications', app.id),
        cleanFirestoreData(app as unknown as Record<string, unknown>)
      );
      const appHash = await computeAppStatusHash(app.trackingCode, app.driverMobile);
      const statusPayload: PublicApplicationStatusRecord = cleanFirestoreData({
        status: app.status,
        trackingCode: app.trackingCode,
        gatePassNo: app.assignedGatePassNo,
        rejectionReason: app.rejectionReason,
        updatedAt: app.updatedAt,
      });
      batch4.set(doc(db, 'publicApplicationStatus', appHash), statusPayload);
    }
    await batch4.commit();

    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: 'create',
      entityType: 'settings',
      entityId: 'demo_seed',
      before: null,
      after: {
        vehicles: DEMO_VEHICLES.length,
        students: DEMO_STUDENTS.length,
        publicApplications: DEMO_PUBLIC_APPLICATIONS.length,
      },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'demo_seed');
  }
}

export async function fetchPublicVehicleCard(vehicleId: string): Promise<PublicVehicleCard | null> {
  // Check local demo cache first if offline or demo vehicle
  try {
    const snap = await getDoc(doc(db, 'publicVehicleCards', vehicleId));
    if (snap.exists()) {
      return snap.data() as PublicVehicleCard;
    }
  } catch {
    // Fall back to demo dataset if public card isn't seeded in Firestore yet
  }
  const demoVeh = DEMO_VEHICLES.find((v) => v.id === vehicleId || v.gatePassNo === vehicleId);
  if (demoVeh) {
    const drv = DEMO_PEOPLE.find((p) => p.id === demoVeh.driverId);
    return buildPublicCardPayload(demoVeh, drv, 30);
  }
  return null;
}

export async function verifyAndSubmitPublicFeedback(params: {
  studentId: string;
  guardianMobile: string;
  authorName: string;
  rating: number;
  category: Feedback['category'];
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const hash = await computeGuardianVerificationHash(params.studentId, params.guardianMobile);
  let vehicleId = '';

  try {
    const snap = await getDoc(doc(db, 'guardianVerifications', hash));
    if (snap.exists() && snap.data().valid) {
      vehicleId = snap.data().vehicleId || '';
    }
  } catch {
    // Check demo student list fallback
  }

  if (!vehicleId) {
    const demoStu = DEMO_STUDENTS.find(
      (s) =>
        s.studentId.toLowerCase() === params.studentId.trim().toLowerCase() &&
        s.guardianMobile === params.guardianMobile.trim()
    );
    if (demoStu?.vehicleId) {
      vehicleId = demoStu.vehicleId;
    }
  }

  if (!vehicleId) {
    return {
      ok: false,
      error: 'প্রদত্ত শিক্ষার্থী আইডি ও অভিভাবকের মোবাইল নম্বর কোনো সক্রিয় পরিবহনের সাথে মিলেনি।',
    };
  }

  const subId = generateSafeId('pubfb');
  const payload = {
    id: subId,
    verificationHash: hash,
    vehicleId,
    authorName: params.authorName.trim(),
    rating: params.rating,
    category: params.category,
    text: params.text.trim(),
    createdAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'publicFeedbackSubmissions', subId), payload);
    return { ok: true };
  } catch {
    // Store locally in demo fallback if Firestore hasn't been seeded
    const existingRaw = localStorage.getItem('mts_demo_public_feedback');
    const list = existingRaw ? JSON.parse(existingRaw) : [];
    list.unshift(payload);
    localStorage.setItem('mts_demo_public_feedback', JSON.stringify(list));
    return { ok: true };
  }
}

export const PUBLIC_APPS_LOCAL_KEY = 'mts_demo_public_applications';

export async function computeAppStatusHash(
  trackingCode: string,
  driverMobile: string
): Promise<string> {
  return sha256Hex(`${trackingCode.trim().toLowerCase()}:${driverMobile.trim()}`);
}

export function getLocalPublicApplications(): PublicApplication[] {
  try {
    const raw = localStorage.getItem(PUBLIC_APPS_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PublicApplication[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalPublicApplication(app: PublicApplication): void {
  try {
    const existing = getLocalPublicApplications();
    const idx = existing.findIndex((a) => a.id === app.id);
    const updated =
      idx >= 0 ? existing.map((a) => (a.id === app.id ? app : a)) : [app, ...existing];
    localStorage.setItem(PUBLIC_APPS_LOCAL_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }
}

export async function submitPublicApplication(
  app: PublicApplication
): Promise<{ ok: boolean; error?: string }> {
  const cleanedApp = cleanFirestoreData(app as unknown as Record<string, unknown>) as unknown as PublicApplication;
  const hash = await computeAppStatusHash(app.trackingCode, app.driverMobile);
  const statusRecord: PublicApplicationStatusRecord = cleanFirestoreData({
    status: 'pending' as const,
    trackingCode: app.trackingCode,
    updatedAt: app.updatedAt,
  });

  // Mirror locally so demo sandbox mode can also inspect submitted applications
  saveLocalPublicApplication(cleanedApp);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'publicApplications', app.id), cleanedApp);
    batch.set(doc(db, 'publicApplicationStatus', hash), statusRecord);
    await batch.commit();
    return { ok: true };
  } catch (err) {
    console.warn('Public application Firestore write fallback to local cache:', err);
    return { ok: true };
  }
}

export async function checkPublicApplicationStatus(
  trackingCode: string,
  driverMobile: string
): Promise<PublicApplicationStatusRecord | null> {
  const code = trackingCode.trim().toLowerCase();
  const mobile = driverMobile.trim();
  const hash = await computeAppStatusHash(code, mobile);

  try {
    const snap = await getDoc(doc(db, 'publicApplicationStatus', hash));
    if (snap.exists()) {
      return snap.data() as PublicApplicationStatusRecord;
    }
  } catch {
    // Fallback to local/demo records
  }

  // Check demo cache first (in case admin approved/rejected in demo mode)
  const sources: PublicApplication[] = [];
  try {
    const demoStateRaw = localStorage.getItem('mts_demo_state_v1');
    if (demoStateRaw) {
      const parsed = JSON.parse(demoStateRaw) as { publicApplications?: PublicApplication[] };
      if (Array.isArray(parsed.publicApplications)) {
        sources.push(...parsed.publicApplications);
      }
    }
  } catch {
    // ignore
  }
  sources.push(...getLocalPublicApplications(), ...DEMO_PUBLIC_APPLICATIONS);

  const matched = sources.find(
    (a) => a.trackingCode.trim().toLowerCase() === code && a.driverMobile.trim() === mobile
  );
  if (!matched) return null;

  return {
    status: matched.status,
    trackingCode: matched.trackingCode,
    gatePassNo: matched.assignedGatePassNo,
    rejectionReason: matched.rejectionReason,
    updatedAt: matched.updatedAt,
  };
}

export async function updatePublicApplicationStatusFirestore(
  app: PublicApplication,
  actor: { uid: string; name: string },
  before?: PublicApplication | null
): Promise<void> {
  const path = `publicApplications/${app.id}`;
  try {
    const hash = await computeAppStatusHash(app.trackingCode, app.driverMobile);
    const statusRecord: PublicApplicationStatusRecord = cleanFirestoreData({
      status: app.status,
      trackingCode: app.trackingCode,
      gatePassNo: app.assignedGatePassNo,
      rejectionReason: app.rejectionReason,
      updatedAt: app.updatedAt,
    });
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'publicApplications', app.id),
      cleanFirestoreData(app as unknown as Record<string, unknown>)
    );
    batch.set(doc(db, 'publicApplicationStatus', hash), statusRecord);
    await batch.commit();

    saveLocalPublicApplication(app);

    await appendAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: app.status === 'approved' ? 'approve_public_app' : 'reject_public_app',
      entityType: 'vehicle',
      entityId: app.assignedVehicleId || app.id,
      before: before ? { status: before.status } : null,
      after: {
        status: app.status,
        trackingCode: app.trackingCode,
        assignedGatePassNo: app.assignedGatePassNo || '',
      },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribePortalCollections(
  isAdminUser: boolean,
  callbacks: {
    onPeople: (items: Person[]) => void;
    onVehicles: (items: Vehicle[]) => void;
    onStudents: (items: Student[]) => void;
    onFeedback: (items: Feedback[]) => void;
    onIncidents: (items: Incident[]) => void;
    onNotifications: (items: NotificationItem[]) => void;
    onPublicApplications: (items: PublicApplication[]) => void;
    onAuditLog: (items: AuditLog[]) => void;
    onSettings: (settings: PortalSettings) => void;
    onUsers: (users: UserAccount[]) => void;
    onError: (err: Error) => void;
  }
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const listen = <T>(
    colName: string,
    handler: (items: T[]) => void,
    orderField?: string
  ) => {
    const q = orderField
      ? query(collection(db, colName), orderBy(orderField, 'desc'))
      : collection(db, colName);
    const u = onSnapshot(
      q,
      (snap) => {
        handler(snap.docs.map((d) => d.data() as T));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, colName);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    );
    unsubs.push(u);
  };

  listen<Person>('people', callbacks.onPeople);
  listen<Vehicle>('vehicles', callbacks.onVehicles);
  listen<Student>('students', callbacks.onStudents);
  listen<Feedback>('feedback', callbacks.onFeedback, 'createdAt');
  listen<Incident>('incidents', callbacks.onIncidents, 'createdAt');
  listen<NotificationItem>('notifications', callbacks.onNotifications, 'createdAt');
  listen<PublicApplication>('publicApplications', callbacks.onPublicApplications, 'createdAt');

  const unsubSettings = onSnapshot(
    doc(db, 'settings', 'portalConfig'),
    (snap) => {
      if (snap.exists()) {
        callbacks.onSettings(snap.data() as PortalSettings);
      }
    },
    () => {
      // Settings might not exist before initial seed; keep defaults
    }
  );
  unsubs.push(unsubSettings);

  if (isAdminUser) {
    listen<AuditLog>('auditLog', callbacks.onAuditLog, 'timestamp');
    listen<UserAccount>('users', callbacks.onUsers);
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function fetchAllCollectionsForBackup(): Promise<Record<string, unknown>> {
  const cols = [
    'people',
    'vehicles',
    'students',
    'feedback',
    'incidents',
    'notifications',
    'publicApplications',
    'auditLog',
  ];
  const out: Record<string, unknown> = {};
  for (const c of cols) {
    const snap = await getDocs(collection(db, c));
    out[c] = snap.docs.map((d) => d.data());
  }
  const settingsSnap = await getDoc(doc(db, 'settings', 'portalConfig'));
  out.settings = settingsSnap.exists() ? settingsSnap.data() : DEFAULT_SETTINGS;
  return out;
}

export { DEMO_AUDIT_LOG };
