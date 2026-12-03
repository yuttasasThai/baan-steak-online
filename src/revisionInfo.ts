export interface RevisionRecord {
  version: string;
  revisionCode: string;
  buildTimestamp: string;
  formattedDateTh: string;
  description: string;
  features: string[];
}

export const CURRENT_REVISION: RevisionRecord = {
  version: '2.30.3',
  revisionCode: 'rev-2.30.3',
  buildTimestamp: new Date().toISOString(),
  formattedDateTh: new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  }).format(new Date()),
  description:
    'เวอร์ชัน 2.30.3: เพิ่ม Vercel Serverless API (/api/index.ts) และแก้ไข vercel.json ให้ตรวจสลิป SlipOK/Omise API ทำงานบน Vercel ได้จริง + รองรับใส่รหัสสาขา SlipOK (rev-2.30.3)',
  features: [
    '⚡ เพิ่ม Vercel Serverless API (/api/index.ts + src/server/apiRoutes.ts) และแยก /api/* ออกจากหน้า SPA ใน vercel.json ให้ตรวจสลิป SlipOK/Omise ทำงานบน baan-steak-online.vercel.app ได้จริง',
    '🧾 รองรับตั้งค่า SLIPOK_API_URL ทั้งแบบเต็ม (https://api.slipok.com/api/line/apikey/รหัสสาขา) และแบบใส่เฉพาะตัวเลขรหัสสาขา พร้อมแจ้งเตือนสถานะเมื่อคีย์ไม่ครบ',
    '🔐 เข้าสู่ระบบ Admin รับโทเค็น HMAC จากเซิร์ฟเวอร์อัตโนมัติ (ทดสอบจำลอง Gateway ได้ทั้งบน Vercel และ Node)',
    '🏷️ รันเลข Revision (rev-2.30.3) และหมายเลขรอบดาวน์โหลดในชื่อไฟล์ ZIP อัตโนมัติ',
  ],
};

const EXPORT_SEQ_STORAGE_KEY = 'baan_steak_export_run_seq';

export function getExportRunSequence(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(EXPORT_SEQ_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 1;
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  } catch {
    return 1;
  }
}

export function incrementExportRunSequence(): number {
  const current = getExportRunSequence();
  const next = current + 1;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(EXPORT_SEQ_STORAGE_KEY, String(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function resetExportRunSequence(): number {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(EXPORT_SEQ_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  }
  return 1;
}

export function bumpPatchVersion(versionStr: string): string {
  const clean = (versionStr || CURRENT_REVISION.version).replace(/^rev-/i, '').trim();
  const match = clean.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return `${clean}.1`;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]) + 1;
  return `${major}.${minor}.${patch}`;
}

export function getBangkokTimestampStr(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Bangkok',
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  return `${map.year}${map.month}${map.day}-${map.hour}${map.minute}${map.second}`;
}

export function getRevisionFileName(
  revCode = CURRENT_REVISION.revisionCode,
  options?: {
    prefix?: string;
    runSeq?: number;
    date?: Date;
  }
): string {
  const prefix = options?.prefix || 'baan-steak-source';
  const seq = options?.runSeq ?? getExportRunSequence();
  const seqStr = `r${String(seq).padStart(2, '0')}`;
  const timeStamp = getBangkokTimestampStr(options?.date || new Date());

  const normalizedRev = revCode.startsWith('rev-') ? revCode : `rev-${revCode}`;
  const cleanRev = normalizedRev.replace(/[^a-zA-Z0-9.-]/g, '') || CURRENT_REVISION.revisionCode;
  return `${prefix}-${cleanRev}-${seqStr}-${timeStamp}.zip`;
}
