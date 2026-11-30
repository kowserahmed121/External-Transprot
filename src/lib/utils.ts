import type { Vehicle } from '../types';

export function generateSafeId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const timePart = Date.now().toString(36);
  return `${prefix}_${timePart}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateNextGatePassNo(vehicles: Vehicle[], year = 2026): string {
  const prefix = `MTS-${year}-`;
  let maxNum = 0;
  for (const v of vehicles) {
    if (v.gatePassNo.startsWith(prefix)) {
      const tail = Number(v.gatePassNo.slice(prefix.length));
      if (!Number.isNaN(tail) && tail > maxNum) {
        maxNum = tail;
      }
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number | undefined | null)[][]): void {
  const escapeCell = (val: string | number | undefined | null) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  // UTF-8 BOM ensures Excel renders Bengali characters properly
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ParsedStudentCsvRow {
  name: string;
  studentId: string;
  class: string;
  guardianName: string;
  guardianMobile: string;
  vehiclePlate?: string;
  pickupPoint?: string;
}

export function parseStudentsCsv(csvText: string): ParsedStudentCsvRow[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
  const idx = (key: string, fallbackIdx: number) => {
    const found = headers.indexOf(key.toLowerCase());
    return found >= 0 ? found : fallbackIdx;
  };

  const iName = idx('name', 0);
  const iId = idx('studentid', 1);
  const iClass = idx('class', 2);
  const iGuardian = idx('guardianname', 3);
  const iMobile = idx('guardianmobile', 4);
  const iPlate = idx('vehicleplate', 5);
  const iPickup = idx('pickuppoint', 6);

  const parsed: ParsedStudentCsvRow[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r]);
    if (!cols[iName] || !cols[iId]) continue;
    parsed.push({
      name: cols[iName],
      studentId: cols[iId],
      class: cols[iClass] || 'নাজেরা',
      guardianName: cols[iGuardian] || 'অভিভাবক',
      guardianMobile: cols[iMobile] || '01700000000',
      vehiclePlate: cols[iPlate] || undefined,
      pickupPoint: cols[iPickup] || undefined,
    });
  }
  return parsed;
}

export async function sha256Hex(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', enc);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function computeGuardianVerificationHash(
  studentId: string,
  guardianMobile: string
): Promise<string> {
  return sha256Hex(`${studentId.trim().toLowerCase()}:${guardianMobile.trim()}`);
}

export function classNames(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
