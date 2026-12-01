import QRCode from 'qrcode';

/**
 * Normalize Thai PromptPay target (mobile 10-digit, 13-digit Tax/Citizen ID, or 15-digit e-Wallet)
 */
export function normalizePromptPayTarget(raw?: string): {
  subTag: '01' | '02' | '03';
  formattedValue: string;
  displayTarget: string;
} | null {
  if (!raw || typeof raw !== 'string') return null;
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return null;

  // 10-digit Thai mobile number starting with 0 (e.g. 0850451606 -> 0066850451606)
  if (digits.length === 10 && digits.startsWith('0')) {
    return {
      subTag: '01',
      formattedValue: `0066${digits.slice(1)}`,
      displayTarget: digits,
    };
  }
  // 11-12 digit international Thai mobile starting with 66 or 0066
  if (digits.length === 11 && digits.startsWith('66')) {
    return {
      subTag: '01',
      formattedValue: `00${digits}`,
      displayTarget: `0${digits.slice(2)}`,
    };
  }
  if (digits.length === 13 && digits.startsWith('0066')) {
    return {
      subTag: '01',
      formattedValue: digits,
      displayTarget: `0${digits.slice(4)}`,
    };
  }
  // 13-digit National ID / Tax ID
  if (digits.length === 13) {
    return {
      subTag: '02',
      formattedValue: digits,
      displayTarget: digits,
    };
  }
  // 15-digit e-Wallet ID
  if (digits.length === 15) {
    return {
      subTag: '03',
      formattedValue: digits,
      displayTarget: digits,
    };
  }

  return null;
}

function tlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

/**
 * Standard CRC-16/CCITT-FALSE (0xFFFF, polynomial 0x1021) for EMVCo Thai PromptPay QR
 */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Build standard EMVCo Thai PromptPay QR string with optional exact amount (THB)
 */
export function buildPromptPayPayload(promptPayId?: string, amount?: number): string | null {
  const target = normalizePromptPayTarget(promptPayId);
  if (!target) return null;

  const hasAmount = typeof amount === 'number' && Number.isFinite(amount) && amount > 0;
  const formattedAmount = hasAmount ? amount.toFixed(2) : null;

  const merchantInfo = [
    tlv('00', 'A000000677010111'),
    tlv(target.subTag, target.formattedValue),
  ].join('');

  const segments = [
    tlv('00', '01'),
    tlv('01', hasAmount ? '12' : '11'),
    tlv('29', merchantInfo),
    tlv('58', 'TH'),
    tlv('53', '764'),
  ];

  if (formattedAmount) {
    segments.push(tlv('54', formattedAmount));
  }

  const unsignedPayload = `${segments.join('')}6304`;
  return `${unsignedPayload}${crc16Ccitt(unsignedPayload)}`;
}

export async function generatePromptPayQrDataUrl(
  promptPayId?: string,
  amount?: number
): Promise<{ payload: string; dataUrl: string } | null> {
  const payload = buildPromptPayPayload(promptPayId, amount);
  if (!payload) return null;

  const dataUrl = await QRCode.toDataURL(payload, {
    width: 340,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111827',
      light: '#FFFFFF',
    },
  });
  return { payload, dataUrl };
}
