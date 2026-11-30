import { describe, it, expect } from 'vitest';
import { evaluateVehicleValidity, isOverCapacity } from './validity';
import type { Person, Vehicle } from '../types';

const refDate = new Date('2026-11-30T10:00:00Z');

const baseVehicle: Pick<Vehicle, 'fitnessExpiry' | 'registrationExpiry' | 'insuranceExpiry' | 'type' | 'status'> = {
  type: 'microbus',
  status: 'active',
  fitnessExpiry: '2027-06-15',
  registrationExpiry: '2027-09-01',
  insuranceExpiry: '2027-08-10',
};

const baseDriver: Pick<Person, 'licenseExpiry'> = {
  licenseExpiry: '2027-12-01',
};

describe('evaluateVehicleValidity', () => {
  it('marks vehicle valid when all documents expire beyond threshold', () => {
    const res = evaluateVehicleValidity(baseVehicle, baseDriver, { referenceDate: refDate, thresholdDays: 30 });
    expect(res.overallStatus).toBe('valid');
    expect(res.issues).toHaveLength(0);
    expect(res.reminderMilestone).toBeNull();
  });

  it('detects expiring document within 30 days and computes reminder milestone', () => {
    const res = evaluateVehicleValidity(
      { ...baseVehicle, fitnessExpiry: '2026-12-12' }, // 12 days left
      baseDriver,
      { referenceDate: refDate, thresholdDays: 30 }
    );
    expect(res.overallStatus).toBe('expiring');
    expect(res.reminderMilestone).toBe(15);
    expect(res.issues[0]).toContain('ফিটনেস সনদ');
    expect(res.issues[0]).toContain('১২ দিন পর');
  });

  it('detects 7-day and 1-day milestones accurately', () => {
    const res7 = evaluateVehicleValidity(
      baseVehicle,
      { licenseExpiry: '2026-12-06' }, // 6 days left
      { referenceDate: refDate, thresholdDays: 30 }
    );
    expect(res7.overallStatus).toBe('expiring');
    expect(res7.reminderMilestone).toBe(7);

    const res1 = evaluateVehicleValidity(
      baseVehicle,
      { licenseExpiry: '2026-12-01' }, // 1 day left
      { referenceDate: refDate, thresholdDays: 30 }
    );
    expect(res1.reminderMilestone).toBe(1);
  });

  it('marks vehicle expired when fitness or license expired in the past', () => {
    const res = evaluateVehicleValidity(
      { ...baseVehicle, fitnessExpiry: '2026-11-18' }, // 12 days ago
      baseDriver,
      { referenceDate: refDate, thresholdDays: 30 }
    );
    expect(res.overallStatus).toBe('expired');
    expect(res.reminderMilestone).toBe(0);
    expect(res.urgencyScore).toBe(-12);
    expect(res.issues[0]).toContain('১২ দিন আগে শেষ হয়েছে');
  });

  it('uses worst status across documents (expired beats expiring)', () => {
    const res = evaluateVehicleValidity(
      { ...baseVehicle, fitnessExpiry: '2026-12-10' }, // expiring
      { licenseExpiry: '2026-11-20' }, // expired
      { referenceDate: refDate, thresholdDays: 30 }
    );
    expect(res.overallStatus).toBe('expired');
    expect(res.issues).toHaveLength(2);
  });

  it('marks missing required fitness or license as expired with urgent issue text', () => {
    const res = evaluateVehicleValidity(
      { ...baseVehicle, fitnessExpiry: undefined },
      { licenseExpiry: undefined },
      { referenceDate: refDate, thresholdDays: 30 }
    );
    expect(res.overallStatus).toBe('expired');
    expect(res.issues).toHaveLength(2);
    expect(res.urgencyScore).toBe(-999);
  });

  it('respects configurable warning threshold', () => {
    const res = evaluateVehicleValidity(
      { ...baseVehicle, fitnessExpiry: '2027-01-10' }, // 41 days away
      baseDriver,
      { referenceDate: refDate, thresholdDays: 45 }
    );
    expect(res.overallStatus).toBe('expiring');
  });

  it('detects overcapacity cleanly', () => {
    expect(isOverCapacity({ capacity: 10 }, 10)).toBe(false);
    expect(isOverCapacity({ capacity: 10 }, 11)).toBe(true);
  });
});
