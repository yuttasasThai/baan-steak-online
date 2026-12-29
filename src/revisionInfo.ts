export interface RevisionRecord {
  version: string;
  revisionCode: string;
  buildTimestamp: string;
  formattedDateTh: string;
  description: string;
  features: string[];
}

export const CURRENT_REVISION: RevisionRecord = {
  version: '2.30.12',
  revisionCode: 'rev-2.30.12',
  buildTimestamp: new Date().toISOString(),
  formattedDateTh: new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  }).format(new Date()),
  description:
    'เวอร์ชัน 2.30.12: แก้หน่วยเสียงเตือน (เครื่องดื่ม=ขวด, ทานร้าน=จาน, กลับบ้าน=กล่อง), สแกน QR โต๊ะเดิมรวมบิลอัตโนมัติ, แยกสถานะเมนูที่สั่งเพิ่มเป็นรอทำ, เพิ่มปุ่มดูออเดอร์ทั้งหมด และหน้าเว็บสีเทาพร้อมข้อความปิดร้าน/เทศกาลทับภาพหน้าปก (rev-2.30.12)',
  features: [
    '🔊 แก้หน่วยเสียงเตือนแม่นยำตามหมวดหมู่: เครื่องดื่ม = ขวด, อาหารทานร้าน = จาน, อาหารสั่งกลับบ้าน/จัดส่ง = กล่อง (พร้อมแจ้งเมื่อมีการสั่งอาหารเพิ่ม)',
    '🧾 สแกน QR Code โต๊ะเดิมซ้ำจะรวมรายการต่อในบิลเดิมโดยอัตโนมัติ ไม่แยกบิลซ้ำซ้อน',
    '🔄 รายการอาหารที่สั่งเพิ่มเข้าบิลเดิมจะขึ้นเป็นสถานะ "รอทำ" และเปิดสถานะออเดอร์กลับมาให้ครัวอัปเดตได้ครบทุกรายการ',
    '📋 เพิ่มปุ่ม "ทั้งหมด" ในหน้ารายการออเดอร์ แสดงออเดอร์ทุกรายการ (รอจัดการ, ส่งแล้ว, เช็คบิลแล้ว, ยกเลิกแล้ว) รวมในหน้าเดียว',
    '⛔ เมื่อกดปิดร้าน หน้าเว็บลูกค้าจะแสดงเป็นสีเทาพร้อมข้อความขนาดใหญ่ทับภาพหน้าปก ("ร้านปิดทุกวันอังคารและวันเสาร์") และตั้งค่าประกาศหยุดช่วงเทศกาล (วันที่เริ่ม-สิ้นสุด และวันเปิด) ในเมนูตั้งค่าได้',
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
