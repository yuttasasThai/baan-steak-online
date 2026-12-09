export interface RevisionRecord {
  version: string;
  revisionCode: string;
  buildTimestamp: string;
  formattedDateTh: string;
  description: string;
  features: string[];
}

export const CURRENT_REVISION: RevisionRecord = {
  version: '2.30.7',
  revisionCode: 'rev-2.30.7',
  buildTimestamp: new Date().toISOString(),
  formattedDateTh: new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  }).format(new Date()),
  description:
    'เวอร์ชัน 2.30.7: แก้ไขเสียงเตือนออเดอร์สั่งกลับบ้านอ่านเลขโต๊ะค้าง + ปรับปรุงคิวเสียงอ่านรายการเมนูให้พูดครบต่อเนื่องไม่ตัด/ไม่หายบน Chrome และ Android (rev-2.30.7)',
  features: [
    '🛍️ แก้ไขการล้างเลขโต๊ะเมื่อสลับเป็น "สั่งกลับบ้าน/ส่งที่บ้าน/นัดรับอาหาร" และล็อกเสียงเตือนให้พูดเฉพาะออเดอร์ทานที่ร้านเท่านั้น',
    '🔊 แบ่งประโยคอ่านรายการอาหารแบบต่อเนื่องเป็นท่อนสั้นๆ พร้อมคิวเสียงและตัวป้องกันค้าง/ตัดกลางคันบน Chrome และ Android',
    '🔁 ปรับรอบเสียงเตือนซ้ำให้รอจนอ่านรายการเมนูครบก่อนค่อยนับรอบถัดไป และไม่ตัดเสียงสถานะ "กำลังทำ" ตอนกดรับออเดอร์',
    '🏷️ รันเลข Revision (rev-2.30.7) และหมายเลขรอบดาวน์โหลดในชื่อไฟล์ ZIP อัตโนมัติ',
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
