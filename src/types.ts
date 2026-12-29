export interface MenuItem {
  id: string;
  name: string;
  price: number;
  cost?: number; // ต้นทุนต่อหน่วย (บาท) สำหรับคำนวณกำไร
  prepTimeMinutes?: number; // เวลาทำอาหารโดยประมาณของเมนูนี้ (นาที)
  trackStock?: boolean; // เปิดตัดสต๊อกอัตโนมัติ (true = ตัดสต๊อกเมื่อมีออเดอร์และปิดขายอัตโนมัติเมื่อเหลือ 0)
  stockCount?: number; // จำนวนสต๊อกคงเหลือ
  imageUrl?: string;
  description?: string;
  category: string;
  isAvailable: boolean; // เปิด/ปิดการขาย (true = ขาย, false = หมดชั่วคราว)
  isPublished: boolean; // กำหนดให้แสดงบนหน้าเว็บลูกค้าหรือไม่
  orderIndex: number;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  updatedBy?: string;
  createdSourceAppVersion?: string;
  createdHost?: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  orderIndex: number;
}

export type OrderStatus =
  | 'รับออเดอร์'
  | 'กำลังทำ'
  | 'ส่งออเดอร์'
  | 'กำลังส่ง'
  | 'ส่งแล้ว'
  | 'เช็คบิล'
  | 'ยกเลิก';

export type DiningType = 'มาทานที่ร้าน' | 'สั่งกลับบ้าน' | 'ส่งอาหารที่บ้าน' | 'นัดรับอาหาร';

export type PaymentMethod = 'เงินสด' | 'โอนชำระ';
export type PaymentStatus = 'unpaid' | 'paid';

export type OrderItemStatus = 'รอทำ' | 'กำลังทำ' | 'พร้อมเสิร์ฟ' | 'เสิร์ฟแล้ว' | 'ยกเลิก';

export interface OrderItem {
  menuId: string;
  name: string;
  price: number;
  quantity: number;
  itemStatus?: OrderItemStatus;
  prepTimeMinutes?: number;
  isCancelled?: boolean;
  cancelledAt?: string;
  cancelReason?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  address: string;
  deliveryType?: DiningType;
  gps?: {
    lat: number;
    lng: number;
  } | null;
  distanceKm?: number;
  items: OrderItem[];
  subtotal: number;
  deliveryArea: string;
  deliveryFee: number;
  totalAmount: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  isArchived?: boolean; // true เมื่อสถานะเป็น "ส่งแล้ว", "เช็คบิล" หรือ "ยกเลิก"
  checkedOutAt?: string;
  isCancelled?: boolean;
  cancelledAt?: string;
  cancelReason?: string;
  isOutOfDeliveryZone?: boolean;
  earnedRewardsNotice?: string[];
  tableNumber?: number | string;
  estimatedPrepMinutes?: number;
  cookingStartedAt?: string;
  readyAt?: string;
  cancelledItemsCount?: number;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  transferAmount?: number;
  transferReportedAt?: string;
  paidAt?: string;
  paymentGateway?: 'omise_promptpay' | 'promptpay_qr' | 'slip_verify' | 'manual';
  paymentChargeId?: string;
  paymentRef?: string;
  paymentQrPayload?: string;
  hasAddition?: boolean; // true เมื่อมีการสั่งเพิ่มต่อเข้าบิลเดิม
  lastAdditionAt?: string; // วันเวลาล่าสุดที่สั่งอาหารเพิ่ม
  lastAdditionItems?: OrderItem[]; // รายการอาหารที่เพิ่งสั่งเพิ่มล่าสุด (สำหรับเสียงเตือน/แจ้งเตือน)
}

export interface DailyExpenseItem {
  id: string;
  category: string;
  title: string;
  amount: number;
  note?: string;
  createdAt: string;
}

export interface DailyExpenseRecord {
  id: string; // YYYY-MM-DD
  dateKey: string; // YYYY-MM-DD
  thaiDate: string; // e.g. "13 / 11 / 2569"
  items: DailyExpenseItem[];
  totalExpense: number;
  updatedAt: string;
}

export interface ShopSettings {
  name: string;
  slogan: string;
  phone: string; // 085-045-1606
  lineOaName: string; // เริ่มต้น: บ้าน สเต็กออนไลน์
  lineName?: string;
  lineUrl: string; // ลิงก์ LINE OA
  lineId?: string; // ID LINE OA
  lineEnabled: boolean; // เปิด/ปิดการแสดง LINE OA (true = แสดง, false = ซ่อน)
  isOpen: boolean; // สถานะร้าน: true = 🟢 ร้านเปิด (สั่งได้), false = 🔴 ร้านปิด (งดรับออเดอร์)
  shopLatitude: number;
  shopLongitude: number;
  heroBannerUrl?: string;
  hideAdminButtonInCustomerView?: boolean; // ซ่อนปุ่ม Admin บนหน้าลูกค้า (ให้เข้าผ่านลิงก์ /admin เท่านั้น)
  // LINE Official Account & Webhook Notifications (Replacing deprecated LINE Notify)
  lineNotifyEnabled?: boolean; // เปิด/ปิด การแจ้งเตือนเมื่อมีออเดอร์ใหม่เข้า
  notificationProvider?: 'line_oa' | 'webhook' | 'line_notify' | 'all'; // รูปแบบการแจ้งเตือน
  lineChannelAccessToken?: string; // LINE OA Messaging API Channel Access Token (Long-Lived)
  lineDestinationId?: string; // Destination User ID (U...) หรือ Group ID ของร้าน
  webhookUrl?: string; // Webhook URL สากล เช่น Discord, Telegram, Make, Zapier, Google Apps Script
  lineNotifyToken?: string; // LINE Notify Token (สำหรับ Token เดิมที่ยังใช้งานได้ ก่อนปิดตัว 31 มี.ค. 2568)
  lineNotifySendOnCreate?: boolean; // ส่งการแจ้งเตือนทันทีเมื่อมีออเดอร์ใหม่เข้า (ค่าเริ่มต้น true)
  recommendedMenuMode?: 'auto' | 'manual'; // โหมดเมนูแนะนำประจำสัปดาห์: auto = สุ่มขายดี/ใหม่ล่าสุด, manual = ร้านค้าเลือกเอง
  recommendedMenuIds?: string[]; // รายการ ID เมนูแนะนำประจำสัปดาห์ที่ร้านค้ากำหนดเอง
  newMenuIds?: string[]; // รายการ ID เมนูมาใหม่ที่ร้านค้ายืนยันให้แสดงบนหน้าเว็บ
  defaultPrepTimeMinutes?: number; // เวลาทำอาหารมาตรฐานของร้านต่อออเดอร์ (นาที) ค่าเริ่มต้น 12
  promptPayNumber?: string; // หมายเลขพร้อมเพย์สำหรับรับโอนเงิน
  bankName?: string; // ชื่อธนาคารสำหรับโอนเงิน
  bankAccountNumber?: string; // เลขที่บัญชีธนาคาร
  bankAccountName?: string; // ชื่อบัญชีธนาคาร
  paymentGatewayMode?: 'auto' | 'omise_promptpay' | 'promptpay_qr';
  regularClosedMessage?: string; // ข้อความแจ้งวันหยุดประจำ เช่น "ร้านปิดทุกวันอังคารและวันเสาร์"
  holidayClosedEnabled?: boolean; // เปิดใช้ข้อความหยุดร้านช่วงเทศกาล
  holidayClosedTitle?: string; // หัวข้อประกาศหยุดเทศกาล
  holidayClosedStartDate?: string; // วันที่เริ่มหยุด (YYYY-MM-DD)
  holidayClosedEndDate?: string; // วันที่สิ้นสุดการหยุด (YYYY-MM-DD)
  holidayReopenDate?: string; // วันที่จะเปิดร้านอีกครั้ง (YYYY-MM-DD)
}

export interface CustomerRecord {
  phone: string;
  name: string;
  address: string;
  orderCount: number;
  lastOrderMonthYear: string; // e.g. "10/2569"
  lastOrderAt: string;
  itemCounts?: Record<string, number>; // จำนวนจาน/ออเดอร์ของแต่ละเมนู e.g. { "สเต็กเนื้อโคขุน": 12 }
  redeemedCoke?: number; // จำนวนขวดโค้กที่ใช้สิทธิ์ไปแล้ว
  redeemedItems?: Record<string, number>; // จำนวนสิทธิ์ฟรีที่ใช้ไปแล้วของแต่ละเมนู
}

export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
}

export interface RestaurantTable {
  id: string; // e.g. "table_1"
  number: number; // 1, 2, 3...
  name: string; // e.g. "โต๊ะ 1"
  isOccupied: boolean; // false = ว่าง (Available), true = เต็ม (Occupied)
  occupiedSource?: 'order' | 'manual'; // 'order' = ลูกค้าสั่งออเดอร์, 'manual' = แอดมินกดปิดเอง
  updatedAt?: string;
}
