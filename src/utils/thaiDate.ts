const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

/**
 * Format an ISO date string (YYYY-MM-DD) into a readable Thai Buddhist Era date,
 * e.g. "2027-04-13" -> "13 เม.ย. 2570"
 */
export function formatThaiClosureDate(isoDate?: string): string {
  if (!isoDate || !isoDate.trim()) return '';
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate.trim();
  const year = Number(match[1]) + 543;
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = THAI_SHORT_MONTHS[monthIdx];
  if (!monthName || Number.isNaN(day) || Number.isNaN(year)) return isoDate.trim();
  return `${day} ${monthName} ${year}`;
}

export interface ClosedNoticeContent {
  isHolidayMode: boolean;
  heading: string;
  subline: string;
  reopenLine: string;
  compactSummary: string;
}

export function buildShopClosedNotice(settings?: {
  regularClosedMessage?: string;
  holidayClosedEnabled?: boolean;
  holidayClosedTitle?: string;
  holidayClosedStartDate?: string;
  holidayClosedEndDate?: string;
  holidayReopenDate?: string;
} | null): ClosedNoticeContent {
  const regularMsg = (settings?.regularClosedMessage || '').trim() || 'ร้านปิดทุกวันอังคารและวันเสาร์';
  const holidayEnabled = Boolean(settings?.holidayClosedEnabled);
  const startTh = formatThaiClosureDate(settings?.holidayClosedStartDate);
  const endTh = formatThaiClosureDate(settings?.holidayClosedEndDate);
  const reopenTh = formatThaiClosureDate(settings?.holidayReopenDate);
  const hasAnyHolidayDate = Boolean(startTh || endTh || reopenTh);

  if (holidayEnabled) {
    const heading = (settings?.holidayClosedTitle || '').trim() || 'ประกาศหยุดร้านช่วงเทศกาล';
    const subline =
      startTh && endTh
        ? `ร้านหยุด วันที่ ${startTh} ถึง วันที่ ${endTh}`
        : startTh
        ? `ร้านหยุด วันที่ ${startTh}`
        : endTh
        ? `ร้านหยุด ถึง วันที่ ${endTh}`
        : hasAnyHolidayDate
        ? ''
        : regularMsg;
    const reopenLine = reopenTh ? `จะเปิดวันที่ ${reopenTh}` : '';
    const compactSummary = [subline, reopenLine].filter(Boolean).join(' • ') || heading;
    return {
      isHolidayMode: true,
      heading,
      subline,
      reopenLine,
      compactSummary,
    };
  }

  return {
    isHolidayMode: false,
    heading: 'วันนี้ร้านปิด',
    subline: regularMsg,
    reopenLine: '',
    compactSummary: regularMsg,
  };
}
