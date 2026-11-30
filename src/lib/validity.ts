import { differenceInCalendarDays, isValid, parseISO, startOfDay } from 'date-fns';
import { toBengaliDigits } from '../i18n/bn';
import type {
  DocumentEvaluation,
  DocumentKind,
  DocumentStatusLevel,
  Person,
  ValidityLevel,
  Vehicle,
  VehicleValidityResult,
} from '../types';

const DOC_LABELS: Record<DocumentKind, string> = {
  fitness: 'ফিটনেস সনদ',
  license: 'ড্রাইভিং লাইসেন্স',
  registration: 'রেজিস্ট্রেশন সনদ',
  insurance: 'ইন্সুরেন্স / বীমা',
};

function evaluateSingleDocument(
  kind: DocumentKind,
  expiryIso: string | undefined,
  required: boolean,
  refDate: Date,
  thresholdDays: number
): DocumentEvaluation {
  const label = DOC_LABELS[kind];
  if (!expiryIso || expiryIso.trim() === '') {
    if (required) {
      return {
        kind,
        label,
        expiryDate: undefined,
        status: 'missing',
        daysRemaining: null,
        message: `${label}-এর মেয়াদের তারিখ দেওয়া হয়নি`,
      };
    }
    return {
      kind,
      label,
      expiryDate: undefined,
      status: 'valid',
      daysRemaining: null,
      message: null,
    };
  }

  const parsed = parseISO(expiryIso);
  if (!isValid(parsed)) {
    return {
      kind,
      label,
      expiryDate: expiryIso,
      status: 'expired',
      daysRemaining: -1,
      message: `${label}-এর তারিখ সঠিক নয়`,
    };
  }

  const days = differenceInCalendarDays(startOfDay(parsed), startOfDay(refDate));

  if (days < 0) {
    const daysAgo = Math.abs(days);
    return {
      kind,
      label,
      expiryDate: expiryIso,
      status: 'expired',
      daysRemaining: days,
      message: `${label}-এর মেয়াদ ${toBengaliDigits(daysAgo)} দিন আগে শেষ হয়েছে`,
    };
  }

  if (days === 0) {
    return {
      kind,
      label,
      expiryDate: expiryIso,
      status: 'expiring',
      daysRemaining: 0,
      message: `${label}-এর মেয়াদ আজই শেষ হবে`,
    };
  }

  if (days <= thresholdDays) {
    return {
      kind,
      label,
      expiryDate: expiryIso,
      status: 'expiring',
      daysRemaining: days,
      message: `${label}-এর মেয়াদ ${toBengaliDigits(days)} দিন পর শেষ হবে`,
    };
  }

  return {
    kind,
    label,
    expiryDate: expiryIso,
    status: 'valid',
    daysRemaining: days,
    message: null,
  };
}

function mapDocStatusToValidity(status: DocumentStatusLevel): ValidityLevel {
  if (status === 'missing' || status === 'expired') return 'expired';
  if (status === 'expiring') return 'expiring';
  return 'valid';
}

export function evaluateVehicleValidity(
  vehicle: Pick<
    Vehicle,
    'fitnessExpiry' | 'registrationExpiry' | 'insuranceExpiry' | 'type' | 'status'
  >,
  driver: Pick<Person, 'licenseExpiry'> | null | undefined,
  options?: {
    referenceDate?: Date;
    thresholdDays?: number;
  }
): VehicleValidityResult {
  const refDate = options?.referenceDate ?? new Date();
  const thresholdDays = options?.thresholdDays ?? 30;

  // For CNG/Auto/Van/Microbus/Bus: Fitness and Driver License are critical;
  // Registration expiry & Insurance are evaluated when provided.
  const fitnessRequired = vehicle.type !== 'van';
  const licenseRequired = true;

  const documents: DocumentEvaluation[] = [
    evaluateSingleDocument('fitness', vehicle.fitnessExpiry, fitnessRequired, refDate, thresholdDays),
    evaluateSingleDocument('license', driver?.licenseExpiry, licenseRequired, refDate, thresholdDays),
    evaluateSingleDocument('registration', vehicle.registrationExpiry, false, refDate, thresholdDays),
    evaluateSingleDocument('insurance', vehicle.insuranceExpiry, false, refDate, thresholdDays),
  ];

  let overallStatus: ValidityLevel = 'valid';
  let minDays = Number.POSITIVE_INFINITY;
  const issues: string[] = [];

  for (const docEval of documents) {
    if (docEval.message) {
      issues.push(docEval.message);
    }

    const mapped = mapDocStatusToValidity(docEval.status);
    if (mapped === 'expired') {
      overallStatus = 'expired';
    } else if (mapped === 'expiring' && overallStatus !== 'expired') {
      overallStatus = 'expiring';
    }

    if (docEval.status === 'missing') {
      minDays = Math.min(minDays, -999);
    } else if (docEval.daysRemaining !== null && (docEval.status === 'expired' || docEval.status === 'expiring')) {
      minDays = Math.min(minDays, docEval.daysRemaining);
    }
  }

  const urgencyScore = Number.isFinite(minDays) ? minDays : 9999;

  // Determine nearest reminder milestone (30, 15, 7, 1, or 0 for expired)
  let reminderMilestone: 30 | 15 | 7 | 1 | 0 | null = null;
  if (overallStatus === 'expired') {
    reminderMilestone = 0;
  } else {
    const expiringDays = documents
      .filter((d) => d.status === 'expiring' && d.daysRemaining !== null)
      .map((d) => d.daysRemaining as number);
    if (expiringDays.length > 0) {
      const nearest = Math.min(...expiringDays);
      if (nearest <= 1) reminderMilestone = 1;
      else if (nearest <= 7) reminderMilestone = 7;
      else if (nearest <= 15) reminderMilestone = 15;
      else if (nearest <= 30) reminderMilestone = 30;
    }
  }

  return {
    overallStatus,
    urgencyScore,
    issues,
    documents,
    reminderMilestone,
  };
}

export function evaluateDocumentExpiry(
  kind: DocumentKind,
  _label: string,
  expiryIso: string | undefined,
  thresholdDays = 30,
  required = true,
  refDate = new Date()
): DocumentEvaluation {
  return evaluateSingleDocument(kind, expiryIso, required, refDate, thresholdDays);
}

export function isOverCapacity(vehicle: Pick<Vehicle, 'capacity'>, assignedCount: number): boolean {
  return assignedCount > vehicle.capacity;
}
