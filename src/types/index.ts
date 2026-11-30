export type UserRole = 'admin' | 'staff' | 'viewer';

export type VehicleType = 'microbus' | 'cng' | 'auto' | 'van' | 'bus' | 'other';

export type VehicleStatus = 'pending' | 'active' | 'suspended' | 'rejected';

export type ValidityLevel = 'valid' | 'expiring' | 'expired';

export type DocumentKind = 'fitness' | 'license' | 'registration' | 'insurance';

export type DocumentStatusLevel = ValidityLevel | 'missing';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  disabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Person {
  id: string;
  role: 'owner' | 'driver' | 'both';
  fullName: string;
  nid: string; // 10, 13, or 17 digits
  mobile: string; // 01XXXXXXXXX
  altMobile?: string;
  address: string;
  photoUrl?: string;
  licenseNo?: string;
  licenseType?: string;
  licenseExpiry?: string; // ISO YYYY-MM-DD
  emergencyContactName?: string;
  emergencyContactMobile?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleDocUrls {
  nidCopy?: string;
  licenseCopy?: string;
  registrationCopy?: string;
  fitnessCopy?: string;
  insuranceCopy?: string;
}

export interface GatePassChecklist {
  nidCopy: boolean;
  licenseCopy: boolean;
  registrationCopy: boolean;
  fitnessCopy: boolean;
  studentList: boolean;
  declarationSigned: boolean;
}

export interface Vehicle {
  id: string;
  gatePassNo: string; // e.g., MTS-2026-0001
  type: VehicleType;
  plateNumber: string;
  registrationNo: string;
  registrationExpiry?: string; // ISO YYYY-MM-DD
  fitnessCertNo?: string;
  fitnessExpiry?: string; // ISO YYYY-MM-DD
  insuranceNo?: string;
  insuranceExpiry?: string; // ISO YYYY-MM-DD
  capacity: number;
  routeArea: string;
  status: VehicleStatus;
  rejectionReason?: string;
  validFrom?: string;
  validUntil?: string;
  ownerId: string;
  driverId: string;
  photoUrls?: string[];
  docUrls?: VehicleDocUrls;
  checklist?: GatePassChecklist;
  notes?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface PublicVehicleCard {
  vehicleId: string;
  gatePassNo: string;
  plateNumber: string;
  type: VehicleType;
  driverName: string;
  driverPhotoUrl?: string;
  vehicleStatus: VehicleStatus;
  validityStatus: ValidityLevel;
  validUntil?: string;
  updatedAt: string;
}

export interface StudentAssignmentHistoryItem {
  vehicleId: string | null;
  vehiclePlate: string;
  assignedAt: string;
  removedAt?: string;
  reason?: string;
}

export interface Student {
  id: string;
  name: string;
  studentId: string;
  class: string;
  guardianName: string;
  guardianMobile: string;
  address?: string;
  vehicleId: string | null;
  pickupPoint?: string;
  assignmentHistory?: StudentAssignmentHistoryItem[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FeedbackAuthorType = 'guardian' | 'staff' | 'teacher';
export type FeedbackCategory =
  | 'punctuality'
  | 'behavior'
  | 'safety'
  | 'overcrowding'
  | 'cleanliness'
  | 'other';

export interface Feedback {
  id: string;
  vehicleId: string;
  authorName: string;
  authorType: FeedbackAuthorType;
  rating?: number; // 1 to 5
  category: FeedbackCategory;
  text: string;
  createdAt: string;
  createdBy: string;
  resolved: boolean;
  resolutionNote?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export type IncidentType = 'accident' | 'complaint' | 'violation' | 'breakdown';

export interface Incident {
  id: string;
  vehicleId: string;
  date: string; // ISO YYYY-MM-DD
  type: IncidentType;
  description: string;
  actionTaken?: string;
  attachments?: string[];
  createdAt: string;
  createdBy: string;
}

export type NotificationType =
  | 'expiry_30'
  | 'expiry_15'
  | 'expiry_7'
  | 'expiry_1'
  | 'expired'
  | 'auto_suspended'
  | 'overcapacity';

export interface NotificationItem {
  id: string;
  vehicleId: string;
  gatePassNo?: string;
  plateNumber?: string;
  type: NotificationType;
  message: string;
  severity: 'warning' | 'critical' | 'info';
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName?: string;
  action: string;
  entityType: 'vehicle' | 'person' | 'student' | 'feedback' | 'incident' | 'user' | 'settings';
  entityId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  timestamp: string;
}

export interface PortalSettings {
  warningThresholdDays: number;
  autoSuspendOnExpiry: boolean;
  defaultCapacities: Record<VehicleType, number>;
  madrasaName: string;
  madrasaNameEn?: string;
  madrasaAddress?: string;
  madrasaPhone?: string;
  academicYear?: string;
  smsNotificationsEnabled?: boolean;
  updatedAt: string;
}

export interface DocumentEvaluation {
  kind: DocumentKind;
  label: string;
  expiryDate?: string;
  status: DocumentStatusLevel;
  daysRemaining: number | null;
  message: string | null;
}

export interface VehicleValidityResult {
  overallStatus: ValidityLevel;
  urgencyScore: number; // Lower = more urgent (negative = days overdue)
  issues: string[];
  documents: DocumentEvaluation[];
  reminderMilestone: 30 | 15 | 7 | 1 | 0 | null;
}

export type PublicApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface PublicApplication {
  id: string;
  trackingCode: string; // e.g., APP-2026-4812
  applicantRole: 'both' | 'driver';
  driverName: string;
  driverNid: string;
  driverMobile: string;
  driverAddress: string;
  driverPhotoUrl?: string;
  licenseNo?: string;
  licenseType?: string;
  licenseExpiry?: string;
  emergencyContactName?: string;
  emergencyContactMobile?: string;
  ownerName?: string;
  ownerNid?: string;
  ownerMobile?: string;
  ownerAddress?: string;
  vehicleType: VehicleType;
  plateNumber: string;
  registrationNo: string;
  registrationExpiry?: string;
  fitnessCertNo?: string;
  fitnessExpiry?: string;
  capacity: number;
  routeArea: string;
  expectedStudentsNote?: string;
  docUrls?: VehicleDocUrls;
  checklist: GatePassChecklist;
  status: PublicApplicationStatus;
  assignedGatePassNo?: string;
  assignedVehicleId?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicApplicationStatusRecord {
  status: PublicApplicationStatus;
  trackingCode: string;
  gatePassNo?: string;
  rejectionReason?: string;
  updatedAt: string;
}

