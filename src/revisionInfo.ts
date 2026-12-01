export interface RevisionRecord {
  version: string;
  revisionCode: string;
  buildTimestamp: string;
  formattedDateTh: string;
  description: string;
  features: string[];
}

export const CURRENT_REVISION: RevisionRecord = {
  version: '2.29.0',
  revisionCode: 'rev-2.29.0',
  buildTimestamp: new Date().toISOString(),
  formattedDateTh: new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  }).format(new Date()),
  description: 'เวอร์ชัน 2.29.0: ระบบเสียงแจ้งเตือน "เงินเข้าแล้ว + ยอดโอน" แบบเรียลไทม์ (ลูกค้า/เช็คบิล/ยืนยันโอน) และระบบสต๊อกเมนูอัตโนมัติ (คีย์สต๊อก + ตัดสต๊อกตอนสั่ง + คืนเมื่อยกเลิก + ปิดขายอัตโนมัติเมื่อหมด) (rev-2.29.0)',
  features: [
    '💰🔊 เสียงพูดแจ้งเตือน "เงินเข้าแล้ว ยอดโอน X บาท" ทันทีเมื่อลูกค้าแจ้งโอนชำระหรือร้านกดเช็คบิล/ยืนยันโอน พร้อมปุ่มทดสอบเสียงและการตั้งค่าบัญชีรับโอน/พร้อมเพย์',
    '📦🔄 คีย์จำนวนสต๊อกรายเมนูและตัดสต๊อกอัตโนมัติด้วย Transaction (ป้องกันสั่งเกินสต๊อก คืนสต๊อกเมื่อยกเลิก และปิดสถานะขายเป็นสินค้าหมดทันทีเมื่อเหลือ 0)',
    '📲💳 รองรับเลือก "เงินสด / โอนชำระ" ในหน้าลูกค้าสั่งซื้อ หน้าติดตามออเดอร์ POS หน้าร้าน หน้าจัดการโต๊ะ หน้าเช็คบิล และใบเสร็จรับเงิน',
  ],
};

export function getRevisionFileName(revCode = CURRENT_REVISION.revisionCode): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const timeStamp = `${year}${month}${day}-${hours}${minutes}`;

  const cleanRev = revCode.replace(/[^a-zA-Z0-9.-]/g, '');
  return `baan-steak-source-${cleanRev}-${timeStamp}.zip`;
}
