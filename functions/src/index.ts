import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';

admin.initializeApp();
const db = admin.firestore();

/**
 * Pluggable Bangladeshi Bulk SMS Provider Interface.
 * Replace `StubSmsProvider` with SSLWireless, BulkSMSBD, or GreenWeb SMS HTTP API.
 */
export interface SmsProvider {
  sendSms(mobile: string, message: string): Promise<{ ok: boolean; reference?: string }>;
}

class StubSmsProvider implements SmsProvider {
  async sendSms(mobile: string, message: string) {
    console.log(`[SMS STUB] To: ${mobile} | Message: ${message}`);
    return { ok: true, reference: `stub_${Date.now()}` };
  }
}

/*
Example SSLWireless / BulkSMSBD implementation:
class BangladeshiBulkSmsProvider implements SmsProvider {
  constructor(private apiKey: string, private senderId: string) {}
  async sendSms(mobile: string, message: string) {
    const res = await fetch('https://bulksmsbd.net/api/smsapi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: this.apiKey,
        senderid: this.senderId,
        number: mobile,
        message,
      }),
    });
    const data = await res.json();
    return { ok: res.ok, reference: String(data?.response_code ?? '') };
  }
}
*/

const smsProvider: SmsProvider = new StubSmsProvider();

function daysUntil(isoDate?: string): number | null {
  if (!isoDate) return null;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export const dailyTransportExpiryCheck = onSchedule(
  {
    schedule: 'every day 06:00',
    timeZone: 'Asia/Dhaka',
  },
  async () => {
    const settingsSnap = await db.doc('settings/portalConfig').get();
    const settings = settingsSnap.exists ? settingsSnap.data() : {};
    const thresholdDays = Number(settings?.warningThresholdDays ?? 30);
    const autoSuspend = Boolean(settings?.autoSuspendOnExpiry ?? false);
    const smsEnabled = Boolean(settings?.smsNotificationsEnabled ?? false);

    const vehiclesSnap = await db.collection('vehicles').where('archived', '==', false).get();

    for (const vDoc of vehiclesSnap.docs) {
      const v = vDoc.data();
      const driverSnap = v.driverId ? await db.doc(`people/${v.driverId}`).get() : null;
      const driver = driverSnap?.exists ? driverSnap.data() : null;

      const checks = [
        { label: 'ফিটনেস সনদ', days: daysUntil(v.fitnessExpiry) },
        { label: 'ড্রাইভিং লাইসেন্স', days: daysUntil(driver?.licenseExpiry) },
        { label: 'রেজিস্ট্রেশন সনদ', days: daysUntil(v.registrationExpiry) },
        { label: 'ইন্সুরেন্স', days: daysUntil(v.insuranceExpiry) },
      ];

      let worstDays: number | null = null;
      let worstMsg = '';

      for (const c of checks) {
        if (c.days === null) continue;
        if (worstDays === null || c.days < worstDays) {
          worstDays = c.days;
          worstMsg =
            c.days < 0
              ? `${c.label}-এর মেয়াদ ${Math.abs(c.days)} দিন আগে শেষ হয়েছে`
              : `${c.label}-এর মেয়াদ ${c.days} দিন পর শেষ হবে`;
        }
      }

      if (worstDays === null) continue;

      const isMilestone = [30, 15, 7, 1].includes(worstDays) || worstDays <= 0;
      if (isMilestone && worstDays <= thresholdDays) {
        const notifType =
          worstDays <= 0
            ? 'expired'
            : worstDays <= 1
            ? 'expiry_1'
            : worstDays <= 7
            ? 'expiry_7'
            : worstDays <= 15
            ? 'expiry_15'
            : 'expiry_30';

        const notifId = `auto_${vDoc.id}_${notifType}`;
        await db.doc(`notifications/${notifId}`).set(
          {
            id: notifId,
            vehicleId: vDoc.id,
            gatePassNo: v.gatePassNo,
            plateNumber: v.plateNumber,
            type: notifType,
            message: `${v.plateNumber} (${v.gatePassNo}): ${worstMsg}`,
            severity: worstDays <= 0 ? 'critical' : 'warning',
            read: false,
            createdAt: new Date().toISOString(),
          },
          { merge: true }
        );

        if (smsEnabled && driver?.mobile) {
          await smsProvider.sendSms(
            driver.mobile,
            `মাদরাসাতুস সুন্নাহ: আপনার গাড়ি (${v.plateNumber})-এর ${worstMsg}। অনুগ্রহ করে অফিসে যোগাযোগ করুন।`
          );
        }
      }

      if (autoSuspend && worstDays < 0 && v.status === 'active') {
        await vDoc.ref.update({
          status: 'suspended',
          updatedAt: new Date().toISOString(),
        });
        await db.doc(`publicVehicleCards/${vDoc.id}`).set(
          {
            vehicleStatus: 'suspended',
            validityStatus: 'expired',
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      }
    }
  }
);
