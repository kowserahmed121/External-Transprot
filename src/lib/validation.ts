import { z } from 'zod';
import { bn } from '../i18n/bn';
import type { Vehicle } from '../types';

export const bdMobileRegex = /^01\d{9}$/;
export const bdNidRegex = /^(\d{10}|\d{13}|\d{17})$/;

export const personSchema = z.object({
  fullName: z.string().trim().min(2, bn.errors.requiredField).max(120),
  nid: z.string().trim().regex(bdNidRegex, bn.errors.invalidNid),
  mobile: z.string().trim().regex(bdMobileRegex, bn.errors.invalidMobile),
  altMobile: z
    .string()
    .trim()
    .refine((v) => v === '' || bdMobileRegex.test(v), bn.errors.invalidMobile)
    .optional(),
  address: z.string().trim().min(2, bn.errors.requiredField).max(300),
  licenseNo: z.string().trim().max(64).optional(),
  licenseType: z.string().trim().max(40).optional(),
  licenseExpiry: z.string().trim().max(32).optional(),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactMobile: z
    .string()
    .trim()
    .refine((v) => v === '' || bdMobileRegex.test(v), bn.errors.invalidMobile)
    .optional(),
});

export const vehicleSchema = z.object({
  gatePassNo: z.string().trim().min(4, bn.errors.requiredField).max(40),
  type: z.enum(['microbus', 'cng', 'auto', 'van', 'bus', 'other']),
  plateNumber: z.string().trim().min(3, bn.errors.requiredField).max(60),
  registrationNo: z.string().trim().min(3, bn.errors.requiredField).max(60),
  registrationExpiry: z.string().trim().max(32).optional(),
  fitnessCertNo: z.string().trim().max(60).optional(),
  fitnessExpiry: z.string().trim().max(32).optional(),
  insuranceNo: z.string().trim().max(60).optional(),
  insuranceExpiry: z.string().trim().max(32).optional(),
  capacity: z.coerce.number().int().min(1).max(100),
  routeArea: z.string().trim().min(2, bn.errors.requiredField).max(120),
  notes: z.string().trim().max(1000).optional(),
});

export const studentSchema = z.object({
  name: z.string().trim().min(2, bn.errors.requiredField).max(120),
  studentId: z.string().trim().min(2, bn.errors.requiredField).max(40),
  class: z.string().trim().min(1, bn.errors.requiredField).max(60),
  guardianName: z.string().trim().min(2, bn.errors.requiredField).max(120),
  guardianMobile: z.string().trim().regex(bdMobileRegex, bn.errors.invalidMobile),
  address: z.string().trim().max(300).optional(),
  pickupPoint: z.string().trim().max(160).optional(),
});

export const feedbackSchema = z.object({
  vehicleId: z.string().min(1, bn.errors.requiredField),
  authorName: z.string().trim().min(2, bn.errors.requiredField).max(120),
  authorType: z.enum(['guardian', 'staff', 'teacher']),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  category: z.enum(['punctuality', 'behavior', 'safety', 'overcrowding', 'cleanliness', 'other']),
  text: z.string().trim().min(3, bn.errors.requiredField).max(1000),
});

export const incidentSchema = z.object({
  vehicleId: z.string().min(1, bn.errors.requiredField),
  date: z.string().min(4, bn.errors.requiredField),
  type: z.enum(['accident', 'complaint', 'violation', 'breakdown']),
  description: z.string().trim().min(3, bn.errors.requiredField).max(1200),
  actionTaken: z.string().trim().max(600).optional(),
});

export function normalizePlate(plate: string): string {
  return plate.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isPlateUnique(
  plateNumber: string,
  vehicles: Vehicle[],
  excludeVehicleId?: string
): boolean {
  const target = normalizePlate(plateNumber);
  return !vehicles.some(
    (v) => !v.archived && v.id !== excludeVehicleId && normalizePlate(v.plateNumber) === target
  );
}

export function isGatePassUnique(
  gatePassNo: string,
  vehicles: Vehicle[],
  excludeVehicleId?: string
): boolean {
  const target = gatePassNo.trim().toLowerCase();
  return !vehicles.some(
    (v) => v.id !== excludeVehicleId && v.gatePassNo.trim().toLowerCase() === target
  );
}

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export function validateUploadFile(file: File): string | null {
  if (file.size > MAX_UPLOAD_BYTES) {
    return bn.errors.fileTooLarge;
  }
  if (!ALLOWED_UPLOAD_TYPES.includes(file.type)) {
    return bn.errors.invalidFileType;
  }
  return null;
}

/**
 * Client-side image compression before upload or DataURL fallback.
 * PDF files are returned untouched; images are resized to max 900px and encoded as JPEG.
 */
export async function compressImageFile(file: File, maxDimension = 900, quality = 0.78): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          resolve(blob ?? file);
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export function sanitizeText(input: string): string {
  return input.replace(/[<>]/g, '').trim();
}
