import { ORDER_ALERT_AUDIO_DATA_URI } from './orderAlertAudioBase64';

export interface OrderSpeechTarget {
  customerName?: string;
  tableNumber?: number | string;
  deliveryType?: string;
  orderNumber?: string;
  status?: string;
  hasAddition?: boolean;
  lastAdditionAt?: string;
  lastAdditionItems?: Array<{
    menuId?: string;
    name: string;
    quantity: number;
    category?: string;
    isCancelled?: boolean;
    itemStatus?: string;
  }>;
  items?: Array<{
    menuId?: string;
    name: string;
    quantity: number;
    category?: string;
    isCancelled?: boolean;
    itemStatus?: string;
  }>;
}

const menuCategoryById = new Map<string, string>();
const menuCategoryByName = new Map<string, string>();

function normalizeMenuLookupName(name?: string): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isDrinkCategory(category?: string): boolean {
  if (!category) return false;
  return /เครื่องดื่ม|น้ำดื่ม|น้ำอัดลม|drink|beverage/i.test(category);
}

function isDrinkItemForSpeech(item: { menuId?: string; name: string; category?: string }): boolean {
  // 1) ใช้หมวดหมู่เมนูโดยตรงก่อน (แม่นยำที่สุด)
  if (item.category) {
    return isDrinkCategory(item.category);
  }
  if (item.menuId && menuCategoryById.has(item.menuId)) {
    return isDrinkCategory(menuCategoryById.get(item.menuId));
  }
  const normName = normalizeMenuLookupName(item.name);
  if (normName && menuCategoryByName.has(normName)) {
    return isDrinkCategory(menuCategoryByName.get(normName));
  }

  // 2) Fallback จากชื่อเมนู (ตัดชื่ออาหารที่มีคำว่า "น้ำ" ออก เพื่อไม่ให้เกี๊ยวน้ำ/ก๋วยเตี๋ยวน้ำ/น้ำซุป กลายเป็นขวด)
  const name = item.name || '';
  if (/เกี๊ยว|ก๋วยเตี๋ยว|ต้ม|แกง|ซุป|สุกี้|น้ำซุป|น้ำจิ้ม|น้ำสลัด|น้ำปลา|น้ำพริก|น้ำตก|ราดหน้า|ผัด|ยำ|สเต็ก|ข้าว|สปาเก็ตตี้|เฟรนช์ฟรายส์|สลัด|นักเก็ต|เบอร์เกอร์/i.test(name)) {
    return false;
  }
  return /น้ำเปล่า|น้ำดื่ม|น้ำแร่|น้ำแข็ง|น้ำอัดลม|น้ำหวาน|น้ำแดง|น้ำเขียว|น้ำส้ม|น้ำมะนาว|น้ำผลไม้|น้ำเก๊กฮวย|น้ำกระเจี๊ยบ|น้ำอัญชัน|โค้ก|เป๊ปซี่|แฟนต้า|สไปรท์|เอสโคล่า|ชเวปส์|ชา|กาแฟ|โกโก้|ไมโล|โอวัลติน|นมสด|นมเย็น|นมชมพู|โซดา|อิตาเลียนโซดา|เอสเพรสโซ่|ลาเต้|คาปูชิโน่|อเมริกาโน่|มัทฉะ|มอคค่า|สมูทตี้|coke|pepsi|sprite|fanta|soda|water|tea|coffee|milk|juice/i.test(name);
}

export function getSpeechItemUnit(
  item: { menuId?: string; name: string; category?: string },
  order?: OrderSpeechTarget
): 'ขวด' | 'กล่อง' | 'จาน' {
  if (isDrinkItemForSpeech(item)) {
    return 'ขวด';
  }
  const meta = order ? extractOrderSpeechMeta(order) : null;
  if (meta?.isExplicitNonDineIn) {
    return 'กล่อง';
  }
  return 'จาน';
}

interface ExtractedOrderSpeechMeta {
  tableNum: string;
  cleanName: string;
  hasName: boolean;
  isTakeaway: boolean;
  isPickup: boolean;
  isDelivery: boolean;
  isExplicitNonDineIn: boolean;
}

function extractOrderSpeechMeta(order: OrderSpeechTarget): ExtractedOrderSpeechMeta {
  const isTakeaway = order.deliveryType === 'สั่งกลับบ้าน';
  const isPickup = order.deliveryType === 'นัดรับอาหาร';
  const isDelivery =
    order.deliveryType === 'ส่งอาหารที่บ้าน' ||
    (Boolean(order.deliveryType) && order.deliveryType!.includes('ส่ง'));
  const isExplicitNonDineIn = isTakeaway || isPickup || isDelivery;

  let tableNum = '';
  const rawName = (order.customerName || '').trim();

  // เฉพาะออเดอร์ทานที่ร้านเท่านั้นที่ดึงเลขโต๊ะ (ป้องกันออเดอร์กลับบ้าน/ส่งบ้านไปอ่านเลขโต๊ะ)
  if (!isExplicitNonDineIn) {
    if (order.tableNumber !== undefined && order.tableNumber !== null && String(order.tableNumber).trim() !== '') {
      tableNum = String(order.tableNumber).replace(/^โต๊ะ(?:ที่)?\s*/i, '').trim();
    }
    if (!tableNum) {
      const match = rawName.match(/โต๊ะ(?:ที่)?\s*(\d+)/i);
      if (match) {
        tableNum = match[1];
      }
    }
  }

  let cleanName = rawName
    .replace(/^โต๊ะ(?:ที่)?\s*\d+\s*(?:คุณ\s*)?/i, '')
    .replace(/^ลูกค้าหน้าร้าน/i, '')
    .replace(/^ลูกค้าทานที่ร้าน/i, '')
    .replace(/^ลูกค้าสั่งกลับบ้าน/i, '')
    .replace(/^ลูกค้านัดรับกลับบ้าน/i, '')
    .replace(/^คุณ\s*/i, '')
    .trim();

  if (/^โต๊ะ\s*\d*$/i.test(cleanName) || /^\d+$/.test(cleanName)) {
    cleanName = '';
  }

  return {
    tableNum,
    cleanName,
    hasName: Boolean(cleanName),
    isTakeaway,
    isPickup,
    isDelivery,
    isExplicitNonDineIn,
  };
}

/**
 * รูปแบบตามที่ผู้ใช้กำหนด:
 * 1) เมื่อมีออเดอร์เข้า (สถานะ 'รับออเดอร์'):
 *    "ออเดอร์ของ" (โต๊ะที่.../คุณ... ทานที่ร้าน/คุณ... สั่งกลับบ้าน/คุณ...ส่งที่บ้าน) + "รับออเดอร์ มีรายการดังนี้ [เมนู 1 xจำนวน, เมนู 2 xจำนวน...]"
 * 2) เมื่อกดรับออเดอร์แล้ว (กำลังทำ / ส่งออเดอร์ / ส่งแล้ว):
 *    "ออเดอร์ของ" (...) + "สถานะออเดอร์" (ไม่ต้องมีเสียงรายการอาหาร)
 */
export function formatOrderTargetDescription(order?: OrderSpeechTarget): string {
  if (!order) return 'ลูกค้า';

  const meta = extractOrderSpeechMeta(order);

  // ตรวจสอบประเภทที่ไม่ใช่ทานที่ร้านก่อนเสมอ เพื่อไม่ให้หลุดไปอ่านเลขโต๊ะเด็ดขาด
  if (meta.isTakeaway) {
    return meta.hasName ? `คุณ${meta.cleanName} สั่งกลับบ้าน` : 'ลูกค้าสั่งกลับบ้าน';
  }
  if (meta.isPickup) {
    return meta.hasName ? `คุณ${meta.cleanName} นัดรับกลับบ้าน` : 'ลูกค้านัดรับกลับบ้าน';
  }
  if (meta.isDelivery) {
    return meta.hasName ? `คุณ${meta.cleanName} ส่งที่บ้าน` : 'ลูกค้าส่งที่บ้าน';
  }

  // กรณีทานที่ร้าน (มาทานที่ร้าน หรือ legacy ที่ไม่มี deliveryType)
  if (meta.tableNum && meta.hasName) {
    return `โต๊ะที่ ${meta.tableNum} คุณ${meta.cleanName}`;
  }
  if (meta.tableNum) {
    return `โต๊ะที่ ${meta.tableNum}`;
  }
  if (meta.hasName) {
    return `คุณ${meta.cleanName} ทานที่ร้าน`;
  }
  return 'ลูกค้าทานที่ร้าน';
}

function formatActiveOrderItemPhrases(
  order?: OrderSpeechTarget,
  itemsOverride?: OrderSpeechTarget['items']
): string[] {
  const sourceItems = itemsOverride ?? order?.items;
  if (!sourceItems || sourceItems.length === 0) return [];
  const activeItems = sourceItems.filter(
    (it) => !it.isCancelled && it.itemStatus !== 'ยกเลิก'
  );
  return activeItems.map((it) => {
    const unit = getSpeechItemUnit(it, order);
    return `${it.name} ${it.quantity} ${unit}`;
  });
}

export function formatOrderStatusSpeech(
  order?: OrderSpeechTarget,
  statusText: string = 'รับออเดอร์'
): string {
  if (!order) return `มีออเดอร์เข้า ${statusText}`;

  const targetDesc = formatOrderTargetDescription(order);
  const meta = extractOrderSpeechMeta(order);

  // ปรับเสียงคำอ่านสถานะออเดอร์ให้เป็นธรรมชาติ ชัดเจน
  let statusPhrase = statusText;
  if (statusText === 'รับออเดอร์') statusPhrase = 'รับออเดอร์';
  else if (statusText === 'กำลังทำ') statusPhrase = 'กำลังทำ';
  else if (statusText === 'ส่งออเดอร์' || statusText === 'กำลังส่ง') statusPhrase = 'ส่งออเดอร์';
  else if (statusText === 'ส่งแล้ว' || statusText === 'สำเร็จ') statusPhrase = 'ส่งเรียบร้อยแล้ว';
  else if (statusText === 'เช็คบิล') statusPhrase = 'เช็คบิลแล้ว';
  else if (statusText === 'ยกเลิก') statusPhrase = 'ยกเลิกแล้ว';

  if (statusText === 'เช็คบิล') {
    if (meta.isTakeaway) {
      return meta.hasName ? `คุณ${meta.cleanName} สั่งกลับบ้าน เช็คบิลแล้ว` : 'ลูกค้าสั่งกลับบ้าน เช็คบิลแล้ว';
    }
    if (meta.isPickup) {
      return meta.hasName ? `คุณ${meta.cleanName} นัดรับกลับบ้าน เช็คบิลแล้ว` : 'ลูกค้านัดรับกลับบ้าน เช็คบิลแล้ว';
    }
    if (meta.isDelivery) {
      return meta.hasName ? `คุณ${meta.cleanName} ส่งที่บ้าน เช็คบิลแล้ว` : 'ลูกค้าส่งที่บ้าน เช็คบิลแล้ว';
    }
    if (meta.tableNum && meta.hasName) {
      return `โต๊ะที่ ${meta.tableNum} คุณ${meta.cleanName} เช็คบิลแล้ว`;
    } else if (meta.tableNum) {
      return `โต๊ะที่ ${meta.tableNum} เช็คบิลแล้ว`;
    } else if (meta.hasName) {
      return `คุณ${meta.cleanName} เช็คบิลแล้ว`;
    }
    return 'เช็คบิลแล้ว';
  }

  const isAdditionAlert =
    statusText === 'รับออเดอร์' &&
    Boolean(order.hasAddition && order.lastAdditionItems && order.lastAdditionItems.length > 0);
  let result = isAdditionAlert
    ? `ออเดอร์ของ ${targetDesc} สั่งอาหารเพิ่ม`
    : `ออเดอร์ของ ${targetDesc} ${statusPhrase}`;

  // หากเป็นสถานะ "รับออเดอร์" (ออเดอร์ใหม่เข้าค้างรับ หรือมีการสั่งเพิ่มเข้าบิลเดิม) ให้ไล่รายการอาหารด้วย
  if (statusText === 'รับออเดอร์') {
    const itemPhrases = formatActiveOrderItemPhrases(
      order,
      isAdditionAlert ? order.lastAdditionItems : undefined
    );
    if (itemPhrases.length > 0) {
      result += ` มีรายการดังนี้ ${itemPhrases.join(', ')}`;
    }
  }

  return result;
}

/**
 * แตกประโยคพูดที่ยาว (เช่น รายการอาหารหลายเมนู) เป็นท่อนสั้นๆ เพื่อให้ Android Chrome / Chrome TTS
 * พูดจบครบทุกเมนู ไม่ตัดกลางคันหรือเงียบหายเมื่อข้อความยาวเกิน ~120 ตัวอักษร
 */
function buildOrderSpeechSegments(
  order?: OrderSpeechTarget,
  statusText: string = 'รับออเดอร์'
): string[] {
  if (!order) return [formatOrderStatusSpeech(order, statusText)];
  if (statusText !== 'รับออเดอร์') {
    return splitSpeechTextIntoChunks(formatOrderStatusSpeech(order, statusText));
  }

  const targetDesc = formatOrderTargetDescription(order);
  const isAdditionAlert = Boolean(
    order.hasAddition && order.lastAdditionItems && order.lastAdditionItems.length > 0
  );
  const headText = isAdditionAlert
    ? `ออเดอร์ของ ${targetDesc} สั่งอาหารเพิ่ม`
    : `ออเดอร์ของ ${targetDesc} รับออเดอร์`;
  const itemPhrases = formatActiveOrderItemPhrases(
    order,
    isAdditionAlert ? order.lastAdditionItems : undefined
  );

  if (itemPhrases.length === 0) {
    return [headText];
  }

  const fullText = `${headText} มีรายการดังนี้ ${itemPhrases.join(', ')}`;
  if (fullText.length <= 95) {
    return [fullText];
  }

  const segments: string[] = [`${headText} มีรายการดังนี้`];
  let currentChunk = '';
  let itemsInChunk = 0;

  for (const phrase of itemPhrases) {
    const candidate = currentChunk ? `${currentChunk}, ${phrase}` : phrase;
    if (currentChunk && (candidate.length > 90 || itemsInChunk >= 2)) {
      segments.push(currentChunk);
      currentChunk = phrase;
      itemsInChunk = 1;
    } else {
      currentChunk = candidate;
      itemsInChunk++;
    }
  }
  if (currentChunk) {
    segments.push(currentChunk);
  }

  return segments;
}

function splitSpeechTextIntoChunks(text: string, maxChars = 105): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const parts = clean.split(/,\s*/).filter(Boolean);
  if (parts.length <= 1) {
    const words = clean.split(/\s+/).filter(Boolean);
    const chunks: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (current && candidate.length > maxChars) {
        chunks.push(current);
        current = w;
      } else {
        current = candidate;
      }
    }
    if (current) chunks.push(current);
    return chunks.length > 0 ? chunks : [clean];
  }

  const chunks: string[] = [];
  let current = '';
  for (const part of parts) {
    const candidate = current ? `${current}, ${part}` : part;
    if (current && candidate.length > maxChars) {
      chunks.push(current);
      current = part;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [clean];
}

export interface ItemStatusSpeechParams {
  order?: OrderSpeechTarget;
  menuId?: string;
  category?: string;
  itemName: string;
  itemQuantity?: number;
  itemStatus: string;
  isAllCompleted?: boolean;
  completedLines?: number;
  totalLines?: number;
}

export function formatOrderItemStatusSpeech({
  order,
  menuId,
  category,
  itemName,
  itemQuantity,
  itemStatus,
  isAllCompleted,
  completedLines,
  totalLines,
}: ItemStatusSpeechParams): string {
  const targetDesc = order ? formatOrderTargetDescription(order) : '';
  const unit = getSpeechItemUnit({ menuId, name: itemName, category }, order);
  const qtyText = itemQuantity && itemQuantity > 0 ? ` ${itemQuantity} ${unit}` : '';

  let statusPhrase = itemStatus;
  if (itemStatus === 'รอทำ') statusPhrase = 'รอทำ';
  else if (itemStatus === 'กำลังทำ') statusPhrase = 'กำลังทำ';
  else if (itemStatus === 'พร้อมเสิร์ฟ') statusPhrase = 'พร้อมเสิร์ฟแล้ว';
  else if (itemStatus === 'เสิร์ฟแล้ว') statusPhrase = 'เสิร์ฟแล้ว';
  else if (itemStatus === 'ยกเลิก') statusPhrase = 'ถูกยกเลิกแล้ว';

  let sentence = `${targetDesc ? `${targetDesc} ` : ''}${itemName}${qtyText} ${statusPhrase}`;

  if (itemStatus === 'เสิร์ฟแล้ว' && totalLines && totalLines > 1) {
    if (isAllCompleted) {
      sentence += `, ครบทั้ง ${totalLines} รายการแล้ว`;
    } else if (completedLines !== undefined) {
      const remaining = Math.max(0, totalLines - completedLines);
      if (remaining > 0) {
        sentence += `, เหลืออีก ${remaining} รายการ`;
      }
    }
  }

  return sentence;
}

export function formatItemCancelledSpeech(params: {
  order?: OrderSpeechTarget;
  itemName: string;
  reason?: string;
  isWholeOrderCancelled?: boolean;
}): string {
  const targetDesc = params.order ? formatOrderTargetDescription(params.order) : 'ออเดอร์นี้';
  const reasonText = (params.reason || '').trim();
  if (params.isWholeOrderCancelled) {
    return `${targetDesc} ยกเลิกรายการ ${params.itemName}${reasonText ? ` เนื่องจาก${reasonText}` : ''} ออเดอร์ถูกยกเลิกทั้งหมดแล้ว`;
  }
  return `${targetDesc} ยกเลิกรายการ ${params.itemName}${reasonText ? ` เนื่องจาก${reasonText}` : ''}`;
}

export function formatAllItemsCompletedSpeech(
  order?: OrderSpeechTarget,
  totalLines?: number
): string {
  const targetDesc = order ? formatOrderTargetDescription(order) : 'ออเดอร์นี้';
  if (totalLines && totalLines > 1) {
    return `${targetDesc} ได้รับอาหารครบทั้ง ${totalLines} รายการแล้ว`;
  }
  return `${targetDesc} ได้รับอาหารครบทุกรายการแล้ว`;
}

export function getTableAvailableSpeechOnCheckout(order?: OrderSpeechTarget): string | null {
  if (!order) return null;

  const meta = extractOrderSpeechMeta(order);
  if (meta.isExplicitNonDineIn) return null;

  if (meta.tableNum) {
    return `โต๊ะที่ ${meta.tableNum} ว่างแล้ว`;
  }
  if (order.deliveryType === 'มาทานที่ร้าน') {
    return 'โต๊ะว่างแล้ว';
  }
  return null;
}

const announcedTransferKeys = new Set<string>();

export function markTransferKeyAnnounced(key: string): void {
  if (!key) return;
  announcedTransferKeys.add(key);
  if (announcedTransferKeys.size > 500) {
    const first = announcedTransferKeys.values().next().value;
    if (first) announcedTransferKeys.delete(first);
  }
}

export function hasTransferKeyAnnounced(key: string): boolean {
  return Boolean(key && announcedTransferKeys.has(key));
}

export function formatAmountForThaiSpeech(amount: number): string {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (Number.isInteger(num)) return String(num);
  const rounded = Math.round(num * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function formatTransferReceivedSpeech(params: {
  amount: number;
  order?: OrderSpeechTarget;
}): string {
  const amountText = formatAmountForThaiSpeech(params.amount);
  const targetDesc = params.order ? formatOrderTargetDescription(params.order) : '';
  return targetDesc
    ? `เงินเข้าแล้ว ยอดโอน ${amountText} บาท จาก ${targetDesc}`
    : `เงินเข้าแล้ว ยอดโอน ${amountText} บาท`;
}

function generateTransferChimeWavDataUri(): string {
  try {
    const sampleRate = 16000;
    const notes = [
      { freq: 1046.5, start: 0.0, dur: 0.12 },
      { freq: 1318.5, start: 0.1, dur: 0.12 },
      { freq: 1567.98, start: 0.2, dur: 0.35 },
    ];
    const totalSec = 0.6;
    const numSamples = Math.floor(sampleRate * totalSec);
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset: number, s: string) => {
      for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;
      for (const n of notes) {
        if (t >= n.start && t <= n.start + n.dur) {
          const lt = t - n.start;
          const env = Math.min(1, lt / 0.01) * Math.exp((-4.5 * lt) / n.dur);
          sample += Math.sin(2 * Math.PI * n.freq * lt) * 0.45 * env;
        }
      }
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return `data:audio/wav;base64,${btoa(binary)}`;
  } catch {
    return '';
  }
}

type SpeechSourceType = 'loop' | 'status' | 'item' | 'transfer' | 'manual';

interface QueuedSpeechTask {
  text: string;
  source: SpeechSourceType;
  generation: number;
  onQueueDone?: () => void;
}

class AudioAlertService {
  private isAudioEnabled = true;
  private audioCtx: AudioContext | null = null;
  private isUnlocked = false;
  private voiceAudioElement: HTMLAudioElement | null = null;
  private backgroundLoopAudio: HTMLAudioElement | null = null;
  private transferChimeAudio: HTMLAudioElement | null = null;
  private transferChimeDataUri = '';

  // Background and Tab Flashing state
  private originalDocumentTitle = '';
  private titleFlashTimer: ReturnType<typeof setInterval> | null = null;
  private titleFlashState = false;

  // Dynamic self-scheduling alert loop timers (prevents interrupting long menu speech)
  private repeatCooldownTimer: ReturnType<typeof setTimeout> | null = null;
  private repeatSafetyCeilingTimer: ReturnType<typeof setTimeout> | null = null;
  private repeatStartDelayTimer: ReturnType<typeof setTimeout> | null = null;
  private isAlertLooping = false;
  private pendingOrdersList: OrderSpeechTarget[] = [];
  private currentCycleIndex = 0;
  private lastPendingSignature = '';

  // Priority & anti-cancellation guards
  private transferAlertPriorityUntilMs = 0;
  private protectedSpeechUntilMs = 0;

  // Robust sequential SpeechSynthesis queue & Chrome watchdog
  private activeUtterances = new Set<SpeechSynthesisUtterance>();
  private speechQueue: QueuedSpeechTask[] = [];
  private isSpeakingQueueActive = false;
  private currentSpeechSource: SpeechSourceType | null = null;
  private speechGeneration = 0;
  private pendingSpeakTimer: ReturnType<typeof setTimeout> | null = null;
  private speechWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private speechKeepaliveTimer: ReturnType<typeof setInterval> | null = null;
  private hasPrimedSpeech = false;
  private stateListeners = new Set<() => void>();

  constructor() {
    try {
      const saved = localStorage.getItem('baan_steak_audio_alert_enabled');
      if (saved !== null) {
        this.isAudioEnabled = saved === 'true';
      }
    } catch {
      this.isAudioEnabled = true;
    }

    if (typeof window !== 'undefined') {
      this.originalDocumentTitle = document.title || 'บ้าน สเต็กออนไลน์ (Baan Steak Online)';

      const unlockHandler = () => {
        this.unlock();
      };
      window.addEventListener('click', unlockHandler, { passive: true });
      window.addEventListener('touchstart', unlockHandler, { passive: true });
      window.addEventListener('keydown', unlockHandler, { passive: true });

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !this.isAlertLooping) {
          this.stopTitleFlash();
        }
      });

      if ('speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.onvoiceschanged = () => {
          window.speechSynthesis.getVoices();
        };
      }
    }
  }

  private notifyStateListeners(): void {
    this.stateListeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // ignore listener errors
      }
    });
  }

  public subscribeState(cb: () => void): () => void {
    this.stateListeners.add(cb);
    return () => {
      this.stateListeners.delete(cb);
    };
  }

  public isAudioUnlocked(): boolean {
    return this.isUnlocked;
  }

  public isEnabled(): boolean {
    return this.isAudioEnabled;
  }

  public setEnabled(enabled: boolean): void {
    this.isAudioEnabled = enabled;
    try {
      localStorage.setItem('baan_steak_audio_alert_enabled', String(enabled));
    } catch {
      // ignore
    }
    this.notifyStateListeners();
  }

  public setMenusCatalog(menus: Array<{ id: string; name: string; category?: string }>): void {
    menuCategoryById.clear();
    menuCategoryByName.clear();
    for (const m of menus) {
      if (m.category) {
        if (m.id) menuCategoryById.set(m.id, m.category);
        const norm = normalizeMenuLookupName(m.name);
        if (norm) menuCategoryByName.set(norm, m.category);
      }
    }
  }

  public async requestNotificationPermission(): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    try {
      if (Notification.permission === 'granted') return true;
      if (Notification.permission !== 'denied') {
        const permission = await Notification.requestPermission();
        return permission === 'granted';
      }
    } catch {
      // ignore
    }
    return false;
  }

  public unlock(): void {
    try {
      const wasUnlocked = this.isUnlocked;
      const ctx = this.getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      if (!this.voiceAudioElement && typeof window !== 'undefined') {
        try {
          const audio = new Audio('/order-alert.mp3');
          audio.preload = 'auto';
          this.voiceAudioElement = audio;
        } catch {
          // fallback
        }
      }

      if (!this.transferChimeDataUri && typeof window !== 'undefined') {
        this.transferChimeDataUri = generateTransferChimeWavDataUri();
      }
      if (!this.transferChimeAudio && this.transferChimeDataUri && typeof window !== 'undefined') {
        try {
          const chimeEl = new Audio(this.transferChimeDataUri);
          chimeEl.preload = 'auto';
          this.transferChimeAudio = chimeEl;
        } catch {
          // ignore
        }
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.getVoices();
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          if (!this.hasPrimedSpeech && !window.speechSynthesis.speaking && !window.speechSynthesis.pending && !this.isSpeakingQueueActive) {
            this.hasPrimedSpeech = true;
            const silentPrime = new SpeechSynthesisUtterance(' ');
            silentPrime.lang = 'th-TH';
            silentPrime.volume = 0;
            silentPrime.rate = 2.0;
            this.activeUtterances.add(silentPrime);
            const cleanup = () => this.activeUtterances.delete(silentPrime);
            silentPrime.onend = cleanup;
            silentPrime.onerror = cleanup;
            setTimeout(cleanup, 2000);
            window.speechSynthesis.speak(silentPrime);
          }
        } catch {
          // ignore
        }
      }

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }

      this.isUnlocked = true;
      if (!wasUnlocked) {
        this.notifyStateListeners();
      }
    } catch {
      // ignore
    }
  }

  private getAudioContext(): AudioContext | null {
    try {
      if (!this.audioCtx) {
        const AudioCtxClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxClass) {
          this.audioCtx = new AudioCtxClass();
        }
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private scheduleChimeNotes(ctx: AudioContext, variant: 'order' | 'item' | 'transfer'): void {
    try {
      const now = ctx.currentTime;

      if (variant === 'transfer') {
        const notes = [
          { freq: 1046.5, delay: 0, gain: 0.34, dur: 0.16 },
          { freq: 1318.5, delay: 0.1, gain: 0.36, dur: 0.16 },
          { freq: 1567.98, delay: 0.2, gain: 0.44, dur: 0.45 },
        ];
        notes.forEach((n) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(n.freq, now + n.delay);
          gain.gain.setValueAtTime(0, now + n.delay);
          gain.gain.linearRampToValueAtTime(n.gain, now + n.delay + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, now + n.delay + n.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + n.delay);
          osc.stop(now + n.delay + n.dur + 0.03);
        });
        return;
      }

      if (variant === 'item') {
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(783.99, now);
        gain1.gain.setValueAtTime(0, now);
        gain1.gain.linearRampToValueAtTime(0.28, now + 0.02);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.2);

        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(1046.5, now + 0.09);
        gain2.gain.setValueAtTime(0, now + 0.09);
        gain2.gain.linearRampToValueAtTime(0.32, now + 0.11);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.09);
        osc2.stop(now + 0.36);
        return;
      }

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(659.25, now);
      gain1.gain.setValueAtTime(0, now);
      gain1.gain.linearRampToValueAtTime(0.4, now + 0.04);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.5);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(523.25, now + 0.22);
      gain2.gain.setValueAtTime(0, now + 0.22);
      gain2.gain.linearRampToValueAtTime(0.5, now + 0.26);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.22);
      osc2.stop(now + 0.9);
    } catch (err) {
      console.warn('AudioContext chime error:', err);
    }
  }

  public playChime(variant: 'order' | 'item' | 'transfer' = 'order'): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') {
        ctx
          .resume()
          .then(() => {
            this.scheduleChimeNotes(ctx, variant);
          })
          .catch(() => {});
        return;
      }

      this.scheduleChimeNotes(ctx, variant);
    } catch (err) {
      console.warn('AudioContext chime error:', err);
    }
  }

  public playSpokenVoiceAudio(): Promise<void> {
    return new Promise((resolve) => {
      let resolved = false;
      const onDone = () => {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      };

      try {
        let audio = this.voiceAudioElement;
        if (!audio) {
          audio = new Audio('/order-alert.mp3');
          this.voiceAudioElement = audio;
        }

        audio.currentTime = 0;
        audio.volume = 1.0;
        audio.onended = onDone;
        audio.onerror = () => {
          try {
            const fallbackAudio = new Audio(ORDER_ALERT_AUDIO_DATA_URI);
            fallbackAudio.volume = 1.0;
            fallbackAudio.onended = onDone;
            fallbackAudio.onerror = () => onDone();
            fallbackAudio.play().catch(() => onDone());
          } catch {
            onDone();
          }
        };

        const playPromise = audio.play();
        if (playPromise) {
          playPromise.catch(() => {
            try {
              const fallbackAudio = new Audio(ORDER_ALERT_AUDIO_DATA_URI);
              fallbackAudio.volume = 1.0;
              fallbackAudio.onended = onDone;
              fallbackAudio.onerror = () => onDone();
              fallbackAudio.play().catch(() => onDone());
            } catch {
              onDone();
            }
          });
        }
      } catch {
        onDone();
      }

      setTimeout(onDone, 2600);
    });
  }

  public getAudioDiagnostics(): {
    isEnabled: boolean;
    isUnlocked: boolean;
    speechSupported: boolean;
    hasThaiVoice: boolean;
    notificationPermission: string;
  } {
    const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    let hasThaiVoice = false;
    if (speechSupported) {
      try {
        const voices = window.speechSynthesis.getVoices();
        hasThaiVoice = voices.some(
          (v) => v.lang.toLowerCase().includes('th') || v.name.toLowerCase().includes('thai')
        );
      } catch {
        hasThaiVoice = false;
      }
    }
    const notificationPermission =
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported';

    return {
      isEnabled: this.isAudioEnabled,
      isUnlocked: this.isUnlocked,
      speechSupported,
      hasThaiVoice,
      notificationPermission,
    };
  }

  private clearSpeechRuntimeTimers(): void {
    if (this.pendingSpeakTimer) {
      clearTimeout(this.pendingSpeakTimer);
      this.pendingSpeakTimer = null;
    }
    if (this.speechWatchdogTimer) {
      clearTimeout(this.speechWatchdogTimer);
      this.speechWatchdogTimer = null;
    }
    if (this.speechKeepaliveTimer) {
      clearInterval(this.speechKeepaliveTimer);
      this.speechKeepaliveTimer = null;
    }
  }

  private findPreferredThaiVoice(synth: SpeechSynthesis): SpeechSynthesisVoice | undefined {
    const voices = synth.getVoices();
    return (
      voices.find((v) => v.lang.toLowerCase() === 'th-th') ||
      voices.find((v) => v.lang.toLowerCase().includes('th') || v.name.toLowerCase().includes('thai'))
    );
  }

  private enqueueSpeechSegments(
    segments: string[],
    options: {
      cancelPrevious?: boolean;
      source?: SpeechSourceType;
      onComplete?: () => void;
    } = {}
  ): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      options.onComplete?.();
      return false;
    }

    const cleanSegments = segments.map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (cleanSegments.length === 0) {
      options.onComplete?.();
      return false;
    }

    try {
      const synth = window.speechSynthesis;
      const source = options.source || 'manual';
      const cancelPrev = Boolean(options.cancelPrevious);

      if (cancelPrev) {
        this.speechGeneration++;
        this.speechQueue = [];
        this.clearSpeechRuntimeTimers();
        this.isSpeakingQueueActive = false;
        this.currentSpeechSource = null;
        this.activeUtterances.clear();
        const wasBusy = synth.speaking || synth.pending;
        if (wasBusy) {
          synth.cancel();
        }
        const gen = this.speechGeneration;
        cleanSegments.forEach((seg, idx) => {
          this.speechQueue.push({
            text: seg,
            source,
            generation: gen,
            onQueueDone: idx === cleanSegments.length - 1 ? options.onComplete : undefined,
          });
        });

        // Android Chrome drops speech if speak() fires 0ms after synth.cancel()
        this.pendingSpeakTimer = setTimeout(() => {
          this.pendingSpeakTimer = null;
          this.pumpSpeechQueue(gen);
        }, wasBusy ? 95 : 0);
        return true;
      }

      // Non-cancelling append: if Chrome speechSynthesis is stuck wedged silently, recover cleanly
      if (!this.isSpeakingQueueActive && (synth.speaking || synth.pending) && this.activeUtterances.size === 0) {
        synth.cancel();
      }

      const gen = this.speechGeneration;
      cleanSegments.forEach((seg, idx) => {
        this.speechQueue.push({
          text: seg,
          source,
          generation: gen,
          onQueueDone: idx === cleanSegments.length - 1 ? options.onComplete : undefined,
        });
      });

      if (!this.isSpeakingQueueActive) {
        this.pumpSpeechQueue(gen);
      }
      return true;
    } catch (err) {
      console.warn('SpeechSynthesis queue error:', err);
      options.onComplete?.();
      return false;
    }
  }

  private pumpSpeechQueue(expectedGeneration: number): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (expectedGeneration !== this.speechGeneration) return;

    this.clearSpeechRuntimeTimers();

    const nextTask = this.speechQueue.shift();
    if (!nextTask) {
      this.isSpeakingQueueActive = false;
      this.currentSpeechSource = null;
      return;
    }
    if (nextTask.generation !== this.speechGeneration) {
      this.isSpeakingQueueActive = false;
      this.currentSpeechSource = null;
      return;
    }

    const synth = window.speechSynthesis;
    if (synth.paused) {
      try {
        synth.resume();
      } catch {
        // ignore
      }
    }

    this.isSpeakingQueueActive = true;
    this.currentSpeechSource = nextTask.source;

    const utterance = new SpeechSynthesisUtterance(nextTask.text);
    utterance.lang = 'th-TH';
    utterance.rate = 1.0;
    utterance.pitch = 1.05;
    utterance.volume = 1.0;

    const thaiVoice = this.findPreferredThaiVoice(synth);
    if (thaiVoice) {
      utterance.voice = thaiVoice;
    }

    // Hold strong reference until actual end/error/watchdog so Android GC never kills speech mid-sentence
    this.activeUtterances.add(utterance);

    let settled = false;
    const finishTask = (didTimeout: boolean) => {
      if (settled) return;
      settled = true;
      this.activeUtterances.delete(utterance);
      this.clearSpeechRuntimeTimers();

      if (didTimeout) {
        try {
          synth.cancel();
        } catch {
          // ignore
        }
      }

      if (nextTask.generation !== this.speechGeneration) {
        this.isSpeakingQueueActive = false;
        this.currentSpeechSource = null;
        return;
      }

      if (this.speechQueue.length === 0) {
        this.isSpeakingQueueActive = false;
        this.currentSpeechSource = null;
        try {
          nextTask.onQueueDone?.();
        } catch {
          // ignore
        }
        return;
      }

      // Brief natural pause between menu chunks for crisp Thai pronunciation
      const delayMs = didTimeout ? 95 : 45;
      this.pendingSpeakTimer = setTimeout(() => {
        this.pendingSpeakTimer = null;
        this.pumpSpeechQueue(expectedGeneration);
      }, delayMs);
    };

    utterance.onend = () => finishTask(false);
    utterance.onerror = () => finishTask(false);

    // Keep Chrome/Android Web Speech alive if OS auto-pauses
    this.speechKeepaliveTimer = setInterval(() => {
      if (synth.paused) {
        try {
          synth.resume();
        } catch {
          // ignore
        }
      }
    }, 1000);

    // Watchdog: prevents silent Chromium hangs from freezing future menu alerts
    const estimatedTimeoutMs = Math.max(7000, Math.min(18000, nextTask.text.length * 165));
    this.speechWatchdogTimer = setTimeout(() => {
      finishTask(true);
    }, estimatedTimeoutMs);

    try {
      synth.speak(utterance);
    } catch {
      finishTask(true);
    }
  }

  /**
   * Speak text (automatically chunked & sequentially queued for reliability)
   */
  public speakText(text: string, cancelPrevious = false): boolean {
    const chunks = splitSpeechTextIntoChunks(text);
    return this.enqueueSpeechSegments(chunks, {
      cancelPrevious,
      source: 'manual',
    });
  }

  public sendBackgroundNotification(orderInfoText: string, titleText?: string): void {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      if (Notification.permission === 'granted') {
        const notif = new Notification(titleText || '🚨 มีออเดอร์เข้าใหม่! (ร้านบ้าน สเต็ก)', {
          body: orderInfoText || 'มีออเดอร์ใหม่เข้ามา กรุณากดเพื่อดูและกดยืนยันรับออเดอร์',
          icon: '/IMG_20261007_161813.jpg',
          tag: 'incoming-order-alert',
          requireInteraction: true,
        });

        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      }
    } catch {
      // ignore
    }
  }

  private startTitleFlash(count = 1): void {
    if (typeof window === 'undefined') return;
    if (this.titleFlashTimer) return;

    this.titleFlashState = false;
    this.titleFlashTimer = setInterval(() => {
      this.titleFlashState = !this.titleFlashState;
      if (this.titleFlashState) {
        document.title = `🚨 (${count}) มีออเดอร์เข้าใหม่! 🥩`;
      } else {
        document.title = `🔔 [กดรับออเดอร์] ร้านบ้านสเต็ก`;
      }
    }, 1000);
  }

  private stopTitleFlash(): void {
    if (this.titleFlashTimer) {
      clearInterval(this.titleFlashTimer);
      this.titleFlashTimer = null;
    }
    if (typeof window !== 'undefined' && this.originalDocumentTitle) {
      document.title = this.originalDocumentTitle;
    }
  }

  private clearRepeatLoopTimers(): void {
    if (this.repeatCooldownTimer) {
      clearTimeout(this.repeatCooldownTimer);
      this.repeatCooldownTimer = null;
    }
    if (this.repeatSafetyCeilingTimer) {
      clearTimeout(this.repeatSafetyCeilingTimer);
      this.repeatSafetyCeilingTimer = null;
    }
    if (this.repeatStartDelayTimer) {
      clearTimeout(this.repeatStartDelayTimer);
      this.repeatStartDelayTimer = null;
    }
  }

  private scheduleNextLoopCycle(delayMs: number): void {
    if (!this.isAlertLooping || this.pendingOrdersList.length === 0) {
      return;
    }
    if (this.repeatCooldownTimer) {
      clearTimeout(this.repeatCooldownTimer);
    }
    this.repeatCooldownTimer = setTimeout(() => {
      this.repeatCooldownTimer = null;
      if (!this.isAlertLooping || this.pendingOrdersList.length === 0) {
        this.stopRepeatingOrderAlert();
        return;
      }
      this.runLoopCycle();
    }, delayMs);
  }

  private runLoopCycle(): void {
    if (!this.isAlertLooping || this.pendingOrdersList.length === 0) {
      return;
    }

    if (!this.isAudioEnabled) {
      this.scheduleNextLoopCycle(6000);
      return;
    }

    // Wait cleanly if a higher-priority transfer/status/item speech is still protected
    if (Date.now() < this.transferAlertPriorityUntilMs || Date.now() < this.protectedSpeechUntilMs) {
      this.scheduleNextLoopCycle(1800);
      return;
    }

    // Do not cut off an active non-loop speech task if still speaking
    if (this.isSpeakingQueueActive && this.currentSpeechSource !== 'loop') {
      this.scheduleNextLoopCycle(1500);
      return;
    }

    const targetOrder =
      this.pendingOrdersList[this.currentCycleIndex % this.pendingOrdersList.length];
    this.currentCycleIndex++;

    this.unlock();
    this.playChime('order');

    const segments = buildOrderSpeechSegments(targetOrder, targetOrder?.status || 'รับออเดอร์');

    // Safety ceiling: ensures loop resumes even if speech API is blocked in an inactive tab
    if (this.repeatSafetyCeilingTimer) {
      clearTimeout(this.repeatSafetyCeilingTimer);
    }
    const maxCycleMs = Math.max(9000, Math.min(35000, segments.join(' ').length * 165 + 4500));
    this.repeatSafetyCeilingTimer = setTimeout(() => {
      this.repeatSafetyCeilingTimer = null;
      if (this.isAlertLooping && this.pendingOrdersList.length > 0 && !this.repeatCooldownTimer) {
        this.scheduleNextLoopCycle(500);
      }
    }, maxCycleMs);

    if (this.repeatStartDelayTimer) {
      clearTimeout(this.repeatStartDelayTimer);
    }
    this.repeatStartDelayTimer = setTimeout(() => {
      this.repeatStartDelayTimer = null;
      if (!this.isAlertLooping || this.pendingOrdersList.length === 0) return;
      if (Date.now() < this.transferAlertPriorityUntilMs || Date.now() < this.protectedSpeechUntilMs) {
        this.scheduleNextLoopCycle(1800);
        return;
      }

      const ok = this.enqueueSpeechSegments(segments, {
        cancelPrevious: this.currentSpeechSource === 'loop',
        source: 'loop',
        onComplete: () => {
          if (this.repeatSafetyCeilingTimer) {
            clearTimeout(this.repeatSafetyCeilingTimer);
            this.repeatSafetyCeilingTimer = null;
          }
          if (this.isAlertLooping && this.pendingOrdersList.length > 0) {
            // เว้น 3.8 วินาทีหลังจากพูดครบทุกเมนูแล้วค่อยวนซ้ำรอบถัดไป ไม่ตัดกลางประโยค
            this.scheduleNextLoopCycle(3800);
          }
        },
      });

      if (!ok) {
        this.scheduleNextLoopCycle(5500);
      }
    }, 280);
  }

  /**
   * Play single alert cycle with full chunked menu speech
   */
  public playOneAlertCycle(): void {
    if (!this.isAudioEnabled) return;
    if (Date.now() < this.transferAlertPriorityUntilMs) return;

    const targetOrder =
      this.pendingOrdersList.length > 0
        ? this.pendingOrdersList[this.currentCycleIndex % this.pendingOrdersList.length]
        : undefined;

    this.currentCycleIndex++;
    this.unlock();
    this.playChime('order');

    const segments = buildOrderSpeechSegments(targetOrder, targetOrder?.status || 'รับออเดอร์');
    setTimeout(() => {
      if (Date.now() < this.transferAlertPriorityUntilMs) return;
      this.enqueueSpeechSegments(segments, {
        cancelPrevious: false,
        source: 'loop',
      });
    }, 280);
  }

  /**
   * Trigger immediate voice alert for order status change:
   * "ออเดอร์ของ (โต๊ะที่.../คุณ... ทานที่ร้าน/กลับบ้าน/ส่งที่บ้าน) + สถานะออเดอร์"
   */
  public playOrderStatusAlert(order?: OrderSpeechTarget, status: string = 'รับออเดอร์'): void {
    if (!this.isAudioEnabled) return;
    this.protectedSpeechUntilMs = Date.now() + 4500;
    this.unlock();
    this.playChime('order');

    const segments = buildOrderSpeechSegments(order, status);
    const tableFreeSpeech = status === 'เช็คบิล' ? getTableAvailableSpeechOnCheckout(order) : null;
    if (tableFreeSpeech) {
      segments.push(tableFreeSpeech);
    }

    const fullPreview = segments.join(' ');
    this.sendBackgroundNotification(fullPreview);

    setTimeout(() => {
      // ล้างรอบวนลูปเดิมก่อนพูดสถานะใหม่ (ยกเว้นเสียงเงินเข้าที่กำลังทำงานอยู่)
      const shouldCancel = Date.now() >= this.transferAlertPriorityUntilMs && this.currentSpeechSource === 'loop';
      this.enqueueSpeechSegments(segments, {
        cancelPrevious: shouldCancel,
        source: 'status',
      });
    }, 260);
  }

  /**
   * Trigger immediate voice alert when a single menu item's status inside an order is updated
   */
  public playItemStatusAlert(params: ItemStatusSpeechParams): void {
    if (!this.isAudioEnabled) return;
    this.protectedSpeechUntilMs = Date.now() + 3500;
    this.unlock();
    this.playChime('item');

    const speechText = formatOrderItemStatusSpeech(params);
    const segments = splitSpeechTextIntoChunks(speechText);
    setTimeout(() => {
      const canCancel = Date.now() >= this.transferAlertPriorityUntilMs;
      this.enqueueSpeechSegments(segments, {
        cancelPrevious: canCancel,
        source: 'item',
      });
    }, 180);
  }

  /**
   * Trigger voice alert when tapping "ติ๊กครบทุกรายการ"
   */
  public playAllItemsCompletedAlert(order?: OrderSpeechTarget, totalLines?: number): void {
    if (!this.isAudioEnabled) return;
    this.protectedSpeechUntilMs = Date.now() + 3500;
    this.unlock();
    this.playChime('item');

    const speechText = formatAllItemsCompletedSpeech(order, totalLines);
    const segments = splitSpeechTextIntoChunks(speechText);
    setTimeout(() => {
      const canCancel = Date.now() >= this.transferAlertPriorityUntilMs;
      this.enqueueSpeechSegments(segments, {
        cancelPrevious: canCancel,
        source: 'item',
      });
    }, 180);
  }

  public playItemCancelledAlert(params: {
    order?: OrderSpeechTarget;
    itemName: string;
    reason?: string;
    isWholeOrderCancelled?: boolean;
  }): void {
    if (!this.isAudioEnabled) return;
    this.protectedSpeechUntilMs = Date.now() + 4000;
    this.unlock();
    this.playChime('item');

    const speechText = formatItemCancelledSpeech(params);
    const segments = splitSpeechTextIntoChunks(speechText);
    setTimeout(() => {
      const canCancel = Date.now() >= this.transferAlertPriorityUntilMs;
      this.enqueueSpeechSegments(segments, {
        cancelPrevious: canCancel,
        source: 'item',
      });
    }, 180);
  }

  /**
   * Play chime + voice announcement when bank/PromptPay transfer payment is received:
   * "เงินเข้าแล้ว ยอดโอน X บาท ..."
   */
  public playTransferPaymentReceivedAlert(params: {
    amount: number;
    order?: OrderSpeechTarget;
    dedupKey?: string;
    bypassEnabledCheck?: boolean;
  }): {
    played: boolean;
    reason?: 'dedup' | 'disabled';
    speechSupported: boolean;
    hasThaiVoice: boolean;
    isUnlocked: boolean;
  } {
    const diag = this.getAudioDiagnostics();
    if (params.dedupKey) {
      if (hasTransferKeyAnnounced(params.dedupKey)) {
        return {
          played: false,
          reason: 'dedup',
          speechSupported: diag.speechSupported,
          hasThaiVoice: diag.hasThaiVoice,
          isUnlocked: diag.isUnlocked,
        };
      }
      markTransferKeyAnnounced(params.dedupKey);
    }
    if (!params.bypassEnabledCheck && !this.isAudioEnabled) {
      return {
        played: false,
        reason: 'disabled',
        speechSupported: diag.speechSupported,
        hasThaiVoice: diag.hasThaiVoice,
        isUnlocked: diag.isUnlocked,
      };
    }

    this.transferAlertPriorityUntilMs = Date.now() + 6500;
    this.protectedSpeechUntilMs = Date.now() + 6500;
    this.unlock();
    this.playChime('transfer');

    try {
      if (!this.transferChimeDataUri && typeof window !== 'undefined') {
        this.transferChimeDataUri = generateTransferChimeWavDataUri();
      }
      if (this.transferChimeAudio || this.transferChimeDataUri) {
        const el = this.transferChimeAudio || new Audio(this.transferChimeDataUri);
        this.transferChimeAudio = el;
        el.currentTime = 0;
        el.volume = 0.85;
        el.play().catch(() => {});
      }
    } catch {
      // non-fatal fallback
    }

    const speechText = formatTransferReceivedSpeech({
      amount: params.amount,
      order: params.order,
    });
    const formattedAmount = (Number(params.amount) || 0).toLocaleString();
    const targetDesc = params.order ? formatOrderTargetDescription(params.order) : 'โอนชำระ';
    this.sendBackgroundNotification(
      `ยอดโอน ฿${formattedAmount} (${targetDesc})`,
      '💰 เงินเข้าแล้ว! (ร้านบ้าน สเต็ก)'
    );

    const segments = splitSpeechTextIntoChunks(speechText);
    setTimeout(() => {
      this.enqueueSpeechSegments(segments, {
        cancelPrevious: true,
        source: 'transfer',
      });
    }, 340);

    return {
      played: true,
      speechSupported: diag.speechSupported,
      hasThaiVoice: diag.hasThaiVoice,
      isUnlocked: true,
    };
  }

  /**
   * Start repeating alert loop until all pending incoming orders are accepted
   */
  public startRepeatingOrderAlert(orders: OrderSpeechTarget[] = []): void {
    this.pendingOrdersList = [...orders];
    this.lastPendingSignature = this.pendingOrdersList
      .map((o) => `${o.orderNumber || o.customerName || ''}:${o.items?.length || 0}`)
      .join('|');

    if (this.pendingOrdersList.length === 0) {
      this.stopRepeatingOrderAlert();
      return;
    }

    const firstOrder = this.pendingOrdersList[0];
    const orderDetailText = formatOrderStatusSpeech(firstOrder, firstOrder?.status || 'รับออเดอร์');

    this.startTitleFlash(this.pendingOrdersList.length);

    if (typeof document !== 'undefined' && document.hidden) {
      this.sendBackgroundNotification(orderDetailText);
    }

    if (this.isAlertLooping) {
      return;
    }

    this.isAlertLooping = true;
    this.currentCycleIndex = 0;
    this.clearRepeatLoopTimers();

    try {
      if (!this.backgroundLoopAudio && typeof window !== 'undefined') {
        this.backgroundLoopAudio = new Audio('/order-alert.mp3');
        this.backgroundLoopAudio.volume = 1.0;
      }
    } catch {
      // ignore
    }

    // Play immediately first round (loop self-reschedules cleanly after speech finishes)
    this.runLoopCycle();
  }

  /**
   * Update active pending orders list during looping
   */
  public updateRepeatingOrders(orders: OrderSpeechTarget[]): void {
    const nextSignature = orders
      .map((o) => `${o.orderNumber || o.customerName || ''}:${o.items?.length || 0}`)
      .join('|');
    const hasNewOrderArrived =
      this.isAlertLooping &&
      orders.length > 0 &&
      nextSignature !== this.lastPendingSignature &&
      orders.length >= this.pendingOrdersList.length;

    this.pendingOrdersList = [...orders];
    this.lastPendingSignature = nextSignature;

    if (this.pendingOrdersList.length === 0) {
      this.stopRepeatingOrderAlert();
      return;
    }

    this.startTitleFlash(this.pendingOrdersList.length);
    if (!this.isAlertLooping) {
      this.startRepeatingOrderAlert(orders);
    } else if (hasNewOrderArrived) {
      // เลื่อนคิวมาอ่านออเดอร์ใหม่ล่าสุดทันที (หากอยู่ในช่วงเว้นวรรค ให้เริ่มรอบถัดไปเร็วขึ้นโดยไม่ตัดเสียงที่กำลังพูด)
      this.currentCycleIndex = 0;
      if (this.repeatCooldownTimer && Date.now() >= this.transferAlertPriorityUntilMs) {
        this.scheduleNextLoopCycle(350);
      }
    }
  }

  /**
   * Stop repeating alert loop immediately (called when user presses "กดรับออเดอร์")
   */
  public stopRepeatingOrderAlert(): void {
    this.clearRepeatLoopTimers();
    this.isAlertLooping = false;
    this.pendingOrdersList = [];
    this.lastPendingSignature = '';

    this.stopTitleFlash();

    if (this.backgroundLoopAudio) {
      try {
        this.backgroundLoopAudio.pause();
        this.backgroundLoopAudio.currentTime = 0;
      } catch {
        // ignore
      }
    }

    // ล้างเฉพาะข้อความวนลูปเดิม ห้ามไปตัดเสียงแจ้งสถานะ ("กำลังทำ" / "เงินเข้าแล้ว" / "รายเมนู") ที่เพิ่งกด
    this.speechQueue = this.speechQueue.filter((t) => t.source !== 'loop');

    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      this.currentSpeechSource === 'loop' &&
      Date.now() >= this.transferAlertPriorityUntilMs &&
      Date.now() >= this.protectedSpeechUntilMs
    ) {
      try {
        this.speechGeneration++;
        this.clearSpeechRuntimeTimers();
        this.isSpeakingQueueActive = false;
        this.currentSpeechSource = null;
        this.activeUtterances.clear();
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public isLooping(): boolean {
    return this.isAlertLooping;
  }

  public triggerNewOrderAlert(info?: OrderSpeechTarget): void {
    if (info) {
      this.startRepeatingOrderAlert([info]);
    } else {
      this.playOneAlertCycle();
    }
  }

  public testVoiceAlert(
    target: OrderSpeechTarget = { tableNumber: 1, deliveryType: 'มาทานที่ร้าน' },
    status: string = 'รับออเดอร์'
  ): void {
    this.playOrderStatusAlert(target, status);
  }
}

export const audioAlert = new AudioAlertService();
