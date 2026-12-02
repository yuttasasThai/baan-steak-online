import { ORDER_ALERT_AUDIO_DATA_URI } from './orderAlertAudioBase64';

export interface OrderSpeechTarget {
  customerName?: string;
  tableNumber?: number | string;
  deliveryType?: string;
  orderNumber?: string;
  status?: string;
  items?: Array<{ name: string; quantity: number; isCancelled?: boolean; itemStatus?: string }>;
}

/**
 * รูปแบบตามที่ผู้ใช้กำหนด:
 * 1) เมื่อมีออเดอร์เข้า (สถานะ 'รับออเดอร์'):
 *    "ออเดอร์ของ" (โต๊ะที่.../คุณ... ทานที่ร้าน/โต๊ะที่.../คุณ... กลับบ้าน/คุณ...ส่งที่บ้าน) + "รับออเดอร์ มีรายการดังนี้ [เมนู 1 xจำนวน, เมนู 2 xจำนวน...]"
 * 2) เมื่อกดรับออเดอร์แล้ว (กำลังทำ / ส่งออเดอร์ / ส่งแล้ว):
 *    "ออเดอร์ของ" (โต๊ะที่.../คุณ... ทานที่ร้าน/...) + "สถานะออเดอร์" (ไม่ต้องมีเสียงรายการอาหาร)
 */
export function formatOrderTargetDescription(order?: OrderSpeechTarget): string {
  if (!order) return 'ลูกค้า';

  // Extract table number
  let tableNum = '';
  if (order.tableNumber !== undefined && order.tableNumber !== null && String(order.tableNumber).trim() !== '') {
    tableNum = String(order.tableNumber).replace(/^โต๊ะ(?:ที่)?\s*/i, '').trim();
  }

  const rawName = (order.customerName || '').trim();

  // If tableNum not found, try to extract from customerName e.g. "โต๊ะ 1" or "โต๊ะที่ 1"
  if (!tableNum) {
    const match = rawName.match(/โต๊ะ(?:ที่)?\s*(\d+)/i);
    if (match) {
      tableNum = match[1];
    }
  }

  // Clean customer name from table prefixes and generic placeholder text
  let cleanName = rawName
    .replace(/^โต๊ะ(?:ที่)?\s*\d+\s*(?:คุณ\s*)?/i, '')
    .replace(/^ลูกค้าหน้าร้าน/i, '')
    .replace(/^ลูกค้าทานที่ร้าน/i, '')
    .replace(/^ลูกค้าสั่งกลับบ้าน/i, '')
    .replace(/^คุณ\s*/i, '')
    .trim();

  // If cleanName is just the word "โต๊ะ" or a number, treat as no name
  if (/^โต๊ะ\s*\d*$/i.test(cleanName) || /^\d+$/.test(cleanName)) {
    cleanName = '';
  }

  const hasName = Boolean(cleanName);

  const isDineIn =
    order.deliveryType === 'มาทานที่ร้าน' ||
    Boolean(tableNum) ||
    (order.deliveryType !== 'สั่งกลับบ้าน' && order.deliveryType !== 'นัดรับอาหาร' && !order.deliveryType?.includes('ส่ง'));

  const isTakeaway = order.deliveryType === 'สั่งกลับบ้าน';
  const isPickup = order.deliveryType === 'นัดรับอาหาร';
  const isDelivery =
    order.deliveryType === 'ส่งอาหารที่บ้าน' ||
    (Boolean(order.deliveryType) && order.deliveryType!.includes('ส่ง'));

  if (isDineIn || Boolean(tableNum)) {
    if (tableNum && hasName) {
      return `โต๊ะที่ ${tableNum} คุณ${cleanName}`;
    } else if (tableNum) {
      return `โต๊ะที่ ${tableNum}`;
    } else if (hasName) {
      return `คุณ${cleanName} ทานที่ร้าน`;
    }
    return 'ลูกค้าทานที่ร้าน';
  }
  if (isTakeaway) {
    return hasName ? `คุณ${cleanName} สั่งกลับบ้าน` : 'ลูกค้าสั่งกลับบ้าน';
  }
  if (isPickup) {
    return hasName ? `คุณ${cleanName} นัดรับกลับบ้าน` : 'ลูกค้านัดรับกลับบ้าน';
  }
  if (isDelivery) {
    return hasName ? `คุณ${cleanName} ส่งที่บ้าน` : 'ลูกค้าส่งที่บ้าน';
  }
  return hasName ? `คุณ${cleanName}` : tableNum ? `โต๊ะที่ ${tableNum}` : 'ลูกค้า';
}

export function formatOrderStatusSpeech(
  order?: OrderSpeechTarget,
  statusText: string = 'รับออเดอร์'
): string {
  if (!order) return `มีออเดอร์เข้า ${statusText}`;

  const targetDesc = formatOrderTargetDescription(order);

  // Extract table number & clean name for custom checkout sentence
  let tableNum = '';
  if (order.tableNumber !== undefined && order.tableNumber !== null && String(order.tableNumber).trim() !== '') {
    tableNum = String(order.tableNumber).replace(/^โต๊ะ(?:ที่)?\s*/i, '').trim();
  }
  const rawName = (order.customerName || '').trim();
  if (!tableNum) {
    const match = rawName.match(/โต๊ะ(?:ที่)?\s*(\d+)/i);
    if (match) tableNum = match[1];
  }
  let cleanName = rawName
    .replace(/^โต๊ะ(?:ที่)?\s*\d+\s*(?:คุณ\s*)?/i, '')
    .replace(/^ลูกค้าหน้าร้าน/i, '')
    .replace(/^ลูกค้าทานที่ร้าน/i, '')
    .replace(/^ลูกค้าสั่งกลับบ้าน/i, '')
    .replace(/^คุณ\s*/i, '')
    .trim();
  if (/^โต๊ะ\s*\d*$/i.test(cleanName) || /^\d+$/.test(cleanName)) {
    cleanName = '';
  }
  const hasName = Boolean(cleanName);
  const isTakeaway = order.deliveryType === 'สั่งกลับบ้าน';

  // ปรับเสียงคำอ่านสถานะออเดอร์ให้เป็นธรรมชาติ ชัดเจน
  let statusPhrase = statusText;
  if (statusText === 'รับออเดอร์') statusPhrase = 'รับออเดอร์';
  else if (statusText === 'กำลังทำ') statusPhrase = 'กำลังทำ';
  else if (statusText === 'ส่งออเดอร์' || statusText === 'กำลังส่ง') statusPhrase = 'ส่งออเดอร์';
  else if (statusText === 'ส่งแล้ว' || statusText === 'สำเร็จ') statusPhrase = 'ส่งเรียบร้อยแล้ว';
  else if (statusText === 'เช็คบิล') statusPhrase = 'เช็คบิลแล้ว';
  else if (statusText === 'ยกเลิก') statusPhrase = 'ยกเลิกแล้ว';

  if (statusText === 'เช็คบิล') {
    if (tableNum && hasName) {
      return `โต๊ะที่ ${tableNum} คุณ${cleanName} เช็คบิลแล้ว`;
    } else if (tableNum) {
      return `โต๊ะที่ ${tableNum} เช็คบิลแล้ว`;
    } else if (hasName) {
      return `คุณ${cleanName} เช็คบิลแล้ว`;
    } else if (isTakeaway) {
      return 'ลูกค้าสั่งกลับบ้าน เช็คบิลแล้ว';
    }
    return 'เช็คบิลแล้ว';
  }

  let result = `ออเดอร์ของ ${targetDesc} ${statusPhrase}`;

  // หากเป็นสถานะ "รับออเดอร์" (ออเดอร์ใหม่เข้าค้างรับ) ให้ไล่รายการอาหารทั้งหมดด้วย
  // เมื่อกดรับแล้ว (สถานะอื่น เช่น กำลังทำ, ส่งออเดอร์, ส่งแล้ว) ไม่ต้องพูดรายการอาหาร
  if (statusText === 'รับออเดอร์' && order.items && order.items.length > 0) {
    const activeItems = order.items.filter(
      (it) => !it.isCancelled && it.itemStatus !== 'ยกเลิก'
    );
    if (activeItems.length > 0) {
      const itemsPhrase = activeItems
        .map((it) => {
          const isDrink = /น้ำ|โค้ก|เป๊ปซี่|ชา|กาแฟ|นม|โซดา/i.test(it.name);
          const unit = isDrink ? 'แก้ว' : 'จาน';
          return `${it.name} ${it.quantity} ${unit}`;
        })
        .join(', ');
      result += ` มีรายการดังนี้ ${itemsPhrase}`;
    }
  }

  return result;
}

export interface ItemStatusSpeechParams {
  order?: OrderSpeechTarget;
  itemName: string;
  itemQuantity?: number;
  itemStatus: string;
  isAllCompleted?: boolean;
  completedLines?: number;
  totalLines?: number;
}

export function formatOrderItemStatusSpeech({
  order,
  itemName,
  itemQuantity,
  itemStatus,
  isAllCompleted,
  completedLines,
  totalLines,
}: ItemStatusSpeechParams): string {
  const targetDesc = order ? formatOrderTargetDescription(order) : '';
  const isDrink = /น้ำ|โค้ก|เป๊ปซี่|ชา|กาแฟ|นม|โซดา/i.test(itemName);
  const unit = isDrink ? 'แก้ว' : 'จาน';
  const qtyText = itemQuantity && itemQuantity > 1 ? ` ${itemQuantity} ${unit}` : '';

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

  let tableNum = '';
  if (order.tableNumber !== undefined && order.tableNumber !== null && String(order.tableNumber).trim() !== '') {
    tableNum = String(order.tableNumber).replace(/^โต๊ะ(?:ที่)?\s*/i, '').trim();
  }
  if (!tableNum && order.customerName) {
    const match = order.customerName.match(/โต๊ะ(?:ที่)?\s*(\d+)/i);
    if (match) tableNum = match[1];
  }

  const isDineInOrTakeaway =
    order.deliveryType === 'มาทานที่ร้าน' ||
    order.deliveryType === 'สั่งกลับบ้าน' ||
    Boolean(tableNum);

  if (!isDineInOrTakeaway) return null;

  if (tableNum) {
    return `โต๊ะที่ ${tableNum} ว่างแล้ว`;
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
  private titleFlashTimer: any = null;
  private titleFlashState = false;

  private repeatTimer: any = null;
  private isAlertLooping = false;
  private pendingOrdersList: OrderSpeechTarget[] = [];
  private currentCycleIndex = 0;
  private transferAlertPriorityUntilMs = 0;
  private activeUtterances = new Set<SpeechSynthesisUtterance>();
  private hasPrimedSpeech = false;
  private pendingSpeakTimer: ReturnType<typeof setTimeout> | null = null;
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

      // Stop title flash when user switches back to this tab
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !this.isAlertLooping) {
          this.stopTitleFlash();
        }
      });

      // Pre-warm SpeechSynthesis voices if available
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

  /**
   * Request system notification permission (for background tab Chrome alerts)
   */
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

      // Pre-create and unlock the Thai spoken audio element on user gesture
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

      // Pre-warm and prime SpeechSynthesis inside user gesture so Android Chrome allows async real-time alerts
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.getVoices();
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          if (!this.hasPrimedSpeech && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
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

      // Request notification permission quietly on first user gesture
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
        // Bright 3-note PromptPay / cash-register rising chime (C6 -> E6 -> G6)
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
        osc1.frequency.setValueAtTime(783.99, now); // G5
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
        osc2.frequency.setValueAtTime(1046.5, now + 0.09); // C6
        gain2.gain.setValueAtTime(0, now + 0.09);
        gain2.gain.linearRampToValueAtTime(0.32, now + 0.11);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.09);
        osc2.stop(now + 0.36);
        return;
      }

      // Note 1: E5 (659.25 Hz)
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

      // Note 2: C5 (523.25 Hz)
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

  /**
   * Play alert tone: two-tone doorbell chime ('order'), snappy chime ('item'), or bright coin/transfer triple-ding ('transfer')
   */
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

  /**
   * Play real Thai voice audio ("มีออเดอร์เข้า")
   * Uses HTMLAudioElement which continues playing even when Chrome tab is in background!
   */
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
          // Fallback to embedded base64 audio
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
            // Attempt fallback to base64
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

      // Safety timeout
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

  /**
   * Speak supplementary text using Web Speech API (e.g. "โต๊ะ 1" or "รับกลับบ้าน")
   */
  public speakText(text: string, cancelPrevious = false): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;

    try {
      const synth = window.speechSynthesis;
      if (this.pendingSpeakTimer) {
        clearTimeout(this.pendingSpeakTimer);
        this.pendingSpeakTimer = null;
      }

      const wasBusy = synth.speaking || synth.pending;
      if (cancelPrevious) {
        synth.cancel();
      }
      if (synth.paused) {
        synth.resume();
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'th-TH';
      utterance.rate = 1.0;
      utterance.pitch = 1.05;
      utterance.volume = 1.0;

      const voices = synth.getVoices();
      const thaiVoice = voices.find(
        (v) => v.lang.toLowerCase().includes('th') || v.name.toLowerCase().includes('thai')
      );
      if (thaiVoice) {
        utterance.voice = thaiVoice;
      }

      // Hold reference so Android Chrome doesn't GC the utterance mid-speech
      this.activeUtterances.add(utterance);
      const release = () => this.activeUtterances.delete(utterance);
      utterance.onend = release;
      utterance.onerror = release;
      setTimeout(release, 15000);

      if (cancelPrevious && wasBusy) {
        // Android Chrome drops utterances if speak() runs 0ms after cancel()
        this.pendingSpeakTimer = setTimeout(() => {
          this.pendingSpeakTimer = null;
          try {
            if (synth.paused) synth.resume();
            synth.speak(utterance);
          } catch {
            release();
          }
        }, 65);
      } else {
        synth.speak(utterance);
      }
      return true;
    } catch (err) {
      console.warn('SpeechSynthesis error:', err);
      return false;
    }
  }

  /**
   * Send background Chrome notification when tab is in background
   */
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

  /**
   * Start title flashing so other Chrome tabs see the alert in their tab bar
   */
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

  /**
   * Play single alert cycle with the exact template:
   * "ออเดอร์ของ (โต๊ะที่.../คุณ... ทานที่ร้าน/โต๊ะที่.../คุณ... กลับบ้าน/คุณ...ส่งที่บ้าน) + สถานะออเดอร์"
   */
  public playOneAlertCycle(): void {
    if (!this.isAudioEnabled) return;

    // If a transfer announcement ("เงินเข้าแล้ว...") just started, let it finish cleanly without overlapping
    if (Date.now() < this.transferAlertPriorityUntilMs) {
      return;
    }

    const targetOrder =
      this.pendingOrdersList.length > 0
        ? this.pendingOrdersList[this.currentCycleIndex % this.pendingOrdersList.length]
        : undefined;

    this.currentCycleIndex++;

    this.unlock();
    this.playChime();

    const speechText = formatOrderStatusSpeech(targetOrder, targetOrder?.status || 'รับออเดอร์');

    setTimeout(() => {
      if (Date.now() < this.transferAlertPriorityUntilMs) return;
      this.speakText(speechText);
    }, 280);
  }

  /**
   * Trigger immediate voice alert for order status change:
   * "ออเดอร์ของ (โต๊ะที่.../คุณ... ทานที่ร้าน/กลับบ้าน/ส่งที่บ้าน) + สถานะออเดอร์"
   */
  public playOrderStatusAlert(order?: OrderSpeechTarget, status: string = 'รับออเดอร์'): void {
    if (!this.isAudioEnabled) return;
    this.unlock();
    this.playChime('order');

    const speechText = formatOrderStatusSpeech(order, status);
    const tableFreeSpeech = status === 'เช็คบิล' ? getTableAvailableSpeechOnCheckout(order) : null;
    const notifBody = tableFreeSpeech ? `${speechText} (${tableFreeSpeech})` : speechText;
    this.sendBackgroundNotification(notifBody);

    setTimeout(() => {
      this.speakText(speechText);
      if (tableFreeSpeech) {
        this.speakText(tableFreeSpeech);
      }
    }, 280);
  }

  /**
   * Trigger immediate voice alert when a single menu item's status inside an order is updated
   * e.g. "โต๊ะที่ 1 สเต็กหมู กำลังทำ" / "โต๊ะที่ 1 สเต็กหมู เสิร์ฟแล้ว, เหลืออีก 1 รายการ"
   */
  public playItemStatusAlert(params: ItemStatusSpeechParams): void {
    if (!this.isAudioEnabled) return;
    this.unlock();
    this.playChime('item');

    const speechText = formatOrderItemStatusSpeech(params);
    setTimeout(() => {
      this.speakText(speechText, true);
    }, 180);
  }

  /**
   * Trigger voice alert when tapping "ติ๊กครบทุกรายการ"
   */
  public playAllItemsCompletedAlert(order?: OrderSpeechTarget, totalLines?: number): void {
    if (!this.isAudioEnabled) return;
    this.unlock();
    this.playChime('item');

    const speechText = formatAllItemsCompletedSpeech(order, totalLines);
    setTimeout(() => {
      this.speakText(speechText, true);
    }, 180);
  }

  public playItemCancelledAlert(params: {
    order?: OrderSpeechTarget;
    itemName: string;
    reason?: string;
    isWholeOrderCancelled?: boolean;
  }): void {
    if (!this.isAudioEnabled) return;
    this.unlock();
    this.playChime('item');

    const speechText = formatItemCancelledSpeech(params);
    setTimeout(() => {
      this.speakText(speechText, true);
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

    // Reserve priority window so incoming-order loop or accept-button cancel does not swallow this announcement
    this.transferAlertPriorityUntilMs = Date.now() + 6500;
    this.unlock();
    this.playChime('transfer');

    // Play HTML5 WAV chime fallback as well so background Chrome tabs / locked Android screens still emit chime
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

    setTimeout(() => {
      this.speakText(speechText, true);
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
   * Works both in active tab and background Google Chrome tabs!
   */
  public startRepeatingOrderAlert(orders: OrderSpeechTarget[] = []): void {
    this.pendingOrdersList = [...orders];

    if (this.pendingOrdersList.length === 0) {
      this.stopRepeatingOrderAlert();
      return;
    }

    // Determine target order details for notification & speech
    const firstOrder = this.pendingOrdersList[0];
    const orderDetailText = formatOrderStatusSpeech(firstOrder, firstOrder?.status || 'รับออเดอร์');

    // Start tab title flashing
    this.startTitleFlash(this.pendingOrdersList.length);

    // Send Chrome System Notification if tab is in background
    if (typeof document !== 'undefined' && document.hidden) {
      this.sendBackgroundNotification(orderDetailText);
    }

    if (this.isAlertLooping) {
      return;
    }

    this.isAlertLooping = true;
    this.currentCycleIndex = 0;

    // Play immediately first round
    this.playOneAlertCycle();

    // Background Audio Chaining:
    // Chrome does NOT throttle HTMLAudioElement event listeners in background tabs!
    const scheduleNextBackgroundPlay = () => {
      if (!this.isAlertLooping || this.pendingOrdersList.length === 0) {
        return;
      }

      // If tab is in background, also re-trigger HTML5 Audio directly
      try {
        if (!this.backgroundLoopAudio) {
          this.backgroundLoopAudio = new Audio('/order-alert.mp3');
          this.backgroundLoopAudio.volume = 1.0;
        }
      } catch {
        // ignore
      }
    };

    // Repeat every 6.0 seconds until stopped
    if (this.repeatTimer) {
      clearInterval(this.repeatTimer);
    }

    this.repeatTimer = setInterval(() => {
      if (!this.isAlertLooping || this.pendingOrdersList.length === 0) {
        this.stopRepeatingOrderAlert();
        return;
      }
      this.playOneAlertCycle();
      scheduleNextBackgroundPlay();
    }, 6000);
  }

  /**
   * Update active pending orders list during looping
   */
  public updateRepeatingOrders(orders: OrderSpeechTarget[]): void {
    this.pendingOrdersList = [...orders];
    if (this.pendingOrdersList.length === 0) {
      this.stopRepeatingOrderAlert();
    } else {
      this.startTitleFlash(this.pendingOrdersList.length);
      if (!this.isAlertLooping) {
        this.startRepeatingOrderAlert(orders);
      }
    }
  }

  /**
   * Stop repeating alert loop immediately (called when user presses "กดรับออเดอร์")
   */
  public stopRepeatingOrderAlert(): void {
    if (this.repeatTimer) {
      clearInterval(this.repeatTimer);
      this.repeatTimer = null;
    }
    this.isAlertLooping = false;
    this.pendingOrdersList = [];

    // Stop Title Flashing
    this.stopTitleFlash();

    // Stop Background audio
    if (this.backgroundLoopAudio) {
      try {
        this.backgroundLoopAudio.pause();
        this.backgroundLoopAudio.currentTime = 0;
      } catch {
        // ignore
      }
    }

    // Immediately stop any active speech (unless a transfer payment announcement is currently speaking)
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      Date.now() >= this.transferAlertPriorityUntilMs
    ) {
      try {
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
