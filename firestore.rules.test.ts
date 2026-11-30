import fs from 'node:fs';
import { describe, it, expect } from 'vitest';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');

describe('Firestore Security Rules Structural Invariants', () => {
  it('declares rules_version 2 and default-deny safety net', () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toContain('match /{document=**}');
    expect(rulesText).toContain('allow read, write: if false;');
  });

  it('requires email_verified == true for bootstrapped admin and privileged roles', () => {
    expect(rulesText).toContain('request.auth.token.email_verified == true');
  });

  it('enforces strict ID regex and field allowlists across all collections', () => {
    const requiredCollections = [
      '/users/{uid}',
      '/people/{personId}',
      '/vehicles/{vehicleId}',
      '/publicVehicleCards/{vehicleId}',
      '/students/{studentId}',
      '/feedback/{feedbackId}',
      '/incidents/{incidentId}',
      '/notifications/{notificationId}',
      '/auditLog/{logId}',
      '/settings/{docId}',
      '/guardianVerifications/{lookupKey}',
      '/publicFeedbackSubmissions/{submissionId}',
      '/publicApplications/{appId}',
      '/publicApplicationStatus/{lookupKey}',
    ];
    for (const col of requiredCollections) {
      expect(rulesText).toContain(`match ${col}`);
    }
    expect(rulesText).toContain('hasOnly(');
    expect(rulesText).toContain('isValidId(');
  });

  it('blocks public list queries on publicVehicleCards, guardianVerifications, and publicApplicationStatus', () => {
    const cardSection = rulesText.slice(rulesText.indexOf('match /publicVehicleCards/{vehicleId}'));
    expect(cardSection).toContain('allow list: if false;');
    const guardianSection = rulesText.slice(rulesText.indexOf('match /guardianVerifications/{lookupKey}'));
    expect(guardianSection).toContain('allow list: if false;');
    const appStatusSection = rulesText.slice(rulesText.indexOf('match /publicApplicationStatus/{lookupKey}'));
    expect(appStatusSection).toContain('allow list: if false;');
  });

  it('makes auditLog strictly append-only', () => {
    const auditSection = rulesText.slice(
      rulesText.indexOf('match /auditLog/{logId}'),
      rulesText.indexOf('match /settings/{docId}')
    );
    expect(auditSection).toContain('allow update, delete: if false;');
  });
});
