import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CategoryItem, CustomerRecord, DailyExpenseItem, DailyExpenseRecord, DiningType, MenuItem, Order, OrderItem, OrderItemStatus, OrderStatus, PaymentMethod, PaymentStatus, RestaurantTable, ShopSettings } from '../types';
import { resolveMenuImageUrl, DEFAULT_FALLBACK_IMAGE } from '../utils/menuImages';
import { sendOrderNotification } from './notificationService';
import { CURRENT_REVISION } from '../revisionInfo';
import {
  DEFAULT_SHOP_PREP_MINUTES,
  estimateOrderPrepMinutes,
  isOrderItemCancelled,
} from '../utils/orderPrepUtils';
import {
  aggregateMenuQuantities,
  computeStockAfterOrder,
  normalizeStockCount,
} from '../utils/stockUtils';

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  name: 'บ้าน สเต็กออนไลน์',
  slogan: 'อร่อย สะอาด ส่งถึงบ้าน',
  phone: '085-045-1606',
  lineOaName: 'บ้าน สเต็กออนไลน์',
  lineName: 'บ้าน สเต็กออนไลน์',
  lineUrl: 'https://line.me/ti/p/~0850451606',
  lineId: '@baansteak',
  lineEnabled: true,
  isOpen: true,
  shopLatitude: 16.5373606, // พิกัด บ้านสเต็กออนไลน์ ประยูรพืชผล อ.ชุมแพ จ.ขอนแก่น 40130
  shopLongitude: 102.102266,
  heroBannerUrl: '/IMG_20261007_161813.jpg',
  hideAdminButtonInCustomerView: false,
  lineNotifyEnabled: false,
  notificationProvider: 'line_oa',
  lineChannelAccessToken: '',
  lineDestinationId: '',
  webhookUrl: '',
  lineNotifyToken: '',
  lineNotifySendOnCreate: true,
  recommendedMenuMode: 'auto',
  recommendedMenuIds: [],
  newMenuIds: [],
  defaultPrepTimeMinutes: DEFAULT_SHOP_PREP_MINUTES,
  promptPayNumber: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountName: '',
  paymentGatewayMode: 'auto',
  regularClosedMessage: 'ร้านปิดทุกวันอังคารและวันเสาร์',
  holidayClosedEnabled: false,
  holidayClosedTitle: 'ประกาศหยุดร้านช่วงเทศกาล',
  holidayClosedStartDate: '',
  holidayClosedEndDate: '',
  holidayReopenDate: '',
};

export const SHOP_INFO = {
  ...DEFAULT_SHOP_SETTINGS,
  phone1: '085-045-1606',
  phone2: '085-045-1606', // Deprecated, only single number
};

// Calculate distance in kilometers using Haversine formula
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c;
  return Math.round(d * 10) / 10;
}

// Calculate delivery fee by GPS distance:
// 0 - 2 กม. = ฟรี 0 บาท
// มากกว่า 2 - 4 กม. = 20 บาท
// มากกว่า 4 - 5 กม. = 30 บาท
// มากกว่า 5 - 6 กม. = 40 บาท
// มากกว่า 6 - 10 กม. = 50 บาท
// มากกว่า 10 - 12 กม. = 80 บาท
// มากกว่า 12 กม. = 100 บาท
export function calculateDeliveryFeeByDistance(distanceKm: number): {
  fee: number;
  rateDescription: string;
} {
  if (distanceKm <= 2) {
    return { fee: 0, rateDescription: '0 - 2 กม. (ฟรีค่าจัดส่ง 0 บาท)' };
  } else if (distanceKm <= 4) {
    return { fee: 20, rateDescription: 'มากกว่า 2 - 4 กม. (20 บาท)' };
  } else if (distanceKm <= 5) {
    return { fee: 30, rateDescription: 'มากกว่า 4 - 5 กม. (30 บาท)' };
  } else if (distanceKm <= 6) {
    return { fee: 40, rateDescription: 'มากกว่า 5 - 6 กม. (40 บาท)' };
  } else if (distanceKm <= 10) {
    return { fee: 50, rateDescription: 'มากกว่า 6 - 10 กม. (50 บาท)' };
  } else if (distanceKm <= 12) {
    return { fee: 80, rateDescription: 'มากกว่า 10 - 12 กม. (80 บาท)' };
  } else {
    return { fee: 100, rateDescription: 'มากกว่า 12 กม. (100 บาท)' };
  }
}

// Subscribe to Shop Settings from Firestore
export function subscribeShopSettings(
  onUpdate: (settings: ShopSettings) => void
): () => void {
  const settingsDocRef = doc(db, 'settings', 'shop');
  return onSnapshot(
    settingsDocRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const rawLat = typeof data.shopLatitude === 'number' ? data.shopLatitude : DEFAULT_SHOP_SETTINGS.shopLatitude;
        const rawLng = typeof data.shopLongitude === 'number' ? data.shopLongitude : DEFAULT_SHOP_SETTINGS.shopLongitude;
        const isLegacyDefaultPin =
          Math.abs(rawLat - 16.5447) < 0.0001 && Math.abs(rawLng - 102.1005) < 0.0001;

        onUpdate({
          name: data.name || DEFAULT_SHOP_SETTINGS.name,
          slogan: data.slogan || DEFAULT_SHOP_SETTINGS.slogan,
          phone: data.phone || DEFAULT_SHOP_SETTINGS.phone,
          lineOaName: data.lineOaName || data.lineName || DEFAULT_SHOP_SETTINGS.lineOaName,
          lineName: data.lineName || data.lineOaName || DEFAULT_SHOP_SETTINGS.lineName,
          lineUrl: data.lineUrl || DEFAULT_SHOP_SETTINGS.lineUrl,
          lineId: data.lineId || DEFAULT_SHOP_SETTINGS.lineId,
          lineEnabled: data.lineEnabled !== false,
          isOpen: data.isOpen !== false,
          shopLatitude: isLegacyDefaultPin ? DEFAULT_SHOP_SETTINGS.shopLatitude : rawLat,
          shopLongitude: isLegacyDefaultPin ? DEFAULT_SHOP_SETTINGS.shopLongitude : rawLng,
          heroBannerUrl:
            data.heroBannerUrl &&
            !data.heroBannerUrl.includes('file_00000000322c8230a99655a0452e2494')
              ? data.heroBannerUrl
              : '/IMG_20261007_161813.jpg',
          hideAdminButtonInCustomerView: Boolean(data.hideAdminButtonInCustomerView),
          lineNotifyEnabled: Boolean(data.lineNotifyEnabled),
          notificationProvider: data.notificationProvider || DEFAULT_SHOP_SETTINGS.notificationProvider,
          lineChannelAccessToken: typeof data.lineChannelAccessToken === 'string' ? data.lineChannelAccessToken : '',
          lineDestinationId: typeof data.lineDestinationId === 'string' ? data.lineDestinationId : '',
          lineNotifyToken: typeof data.lineNotifyToken === 'string' ? data.lineNotifyToken : '',
          webhookUrl: typeof data.webhookUrl === 'string' ? data.webhookUrl : '',
          lineNotifySendOnCreate: data.lineNotifySendOnCreate !== false,
          recommendedMenuMode: data.recommendedMenuMode === 'manual' ? 'manual' : 'auto',
          recommendedMenuIds: Array.isArray(data.recommendedMenuIds)
            ? data.recommendedMenuIds.filter((id: unknown): id is string => typeof id === 'string')
            : [],
          newMenuIds: Array.isArray(data.newMenuIds)
            ? data.newMenuIds.filter((id: unknown): id is string => typeof id === 'string')
            : [],
          defaultPrepTimeMinutes:
            typeof data.defaultPrepTimeMinutes === 'number' && data.defaultPrepTimeMinutes > 0
              ? Math.max(1, Math.min(120, Math.round(data.defaultPrepTimeMinutes)))
              : DEFAULT_SHOP_PREP_MINUTES,
          promptPayNumber: typeof data.promptPayNumber === 'string' ? data.promptPayNumber : '',
          bankName: typeof data.bankName === 'string' ? data.bankName : '',
          bankAccountNumber: typeof data.bankAccountNumber === 'string' ? data.bankAccountNumber : '',
          bankAccountName: typeof data.bankAccountName === 'string' ? data.bankAccountName : '',
          paymentGatewayMode:
            data.paymentGatewayMode === 'omise_promptpay' || data.paymentGatewayMode === 'promptpay_qr'
              ? data.paymentGatewayMode
              : 'auto',
          regularClosedMessage:
            typeof data.regularClosedMessage === 'string' && data.regularClosedMessage.trim()
              ? data.regularClosedMessage
              : 'ร้านปิดทุกวันอังคารและวันเสาร์',
          holidayClosedEnabled: Boolean(data.holidayClosedEnabled),
          holidayClosedTitle:
            typeof data.holidayClosedTitle === 'string' && data.holidayClosedTitle.trim()
              ? data.holidayClosedTitle
              : 'ประกาศหยุดร้านช่วงเทศกาล',
          holidayClosedStartDate:
            typeof data.holidayClosedStartDate === 'string' ? data.holidayClosedStartDate : '',
          holidayClosedEndDate:
            typeof data.holidayClosedEndDate === 'string' ? data.holidayClosedEndDate : '',
          holidayReopenDate:
            typeof data.holidayReopenDate === 'string' ? data.holidayReopenDate : '',
        });
      } else {
        onUpdate(DEFAULT_SHOP_SETTINGS);
      }
    },
    (err) => {
      console.warn('Error subscribing shop settings:', err);
      onUpdate(DEFAULT_SHOP_SETTINGS);
    }
  );
}

// Update Shop Settings in Firestore
export async function updateShopSettings(settings: Partial<ShopSettings>): Promise<void> {
  const settingsDocRef = doc(db, 'settings', 'shop');
  await setDoc(settingsDocRef, settings, { merge: true });
}

// Default UI-only fallback tables (6 โต๊ะ) — NEVER auto-written to Firestore
export const INITIAL_TABLES: RestaurantTable[] = Array.from({ length: 6 }, (_, i) => ({
  id: `table_${i + 1}`,
  number: i + 1,
  name: `โต๊ะ ${i + 1}`,
  isOccupied: false,
}));

// Subscribe to Tables Real-Time (strictly read-only: NEVER overwrites settings/tables on cache miss)
export function subscribeTables(
  onUpdate: (tables: RestaurantTable[]) => void
): () => void {
  const tableDocRef = doc(db, 'settings', 'tables');
  return onSnapshot(
    tableDocRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (Array.isArray(data.tables) && data.tables.length > 0) {
          onUpdate(data.tables);
          return;
        }
      }
      // In-memory UI fallback only when server confirms document does not exist (never write INITIAL_TABLES)
      if (!docSnap.metadata.fromCache) {
        onUpdate(INITIAL_TABLES);
      }
    },
    (err) => {
      console.warn('Error subscribing tables:', err);
    }
  );
}

// Toggle or update single table status (ว่าง / เต็ม) using atomic Firestore Transaction
export async function updateTableStatus(
  tableId: string,
  isOccupied: boolean,
  source: 'order' | 'manual' = 'manual'
): Promise<void> {
  const tableDocRef = doc(db, 'settings', 'tables');
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tableDocRef);
    if (!snap.exists() || !Array.isArray(snap.data().tables) || snap.data().tables.length === 0) {
      return;
    }
    const currentTables = snap.data().tables as RestaurantTable[];
    const nowIso = new Date().toISOString();
    const updated = currentTables.map((t) => {
      if (t.id !== tableId) return t;
      const { occupiedSource: _prev, ...rest } = t;
      return isOccupied
        ? { ...rest, isOccupied: true, occupiedSource: source, updatedAt: nowIso }
        : { ...rest, isOccupied: false, updatedAt: nowIso };
    });
    tx.set(tableDocRef, { tables: updated, updatedAt: nowIso }, { merge: true });
  });
}

// Set total table count (explicit Admin action only, e.g. 6 โต๊ะ)
export async function setTotalTableCount(count: number): Promise<void> {
  const validCount = Math.max(1, Math.min(50, count));
  const tableDocRef = doc(db, 'settings', 'tables');
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tableDocRef);
    let currentTables: RestaurantTable[] = [];
    if (snap.exists() && Array.isArray(snap.data().tables)) {
      currentTables = snap.data().tables as RestaurantTable[];
    }

    const nowIso = new Date().toISOString();
    const newTables: RestaurantTable[] = [];
    for (let i = 1; i <= validCount; i++) {
      const existing = currentTables.find((t) => t.number === i || t.id === `table_${i}`);
      if (existing) {
        newTables.push(existing);
      } else {
        newTables.push({
          id: `table_${i}`,
          number: i,
          name: `โต๊ะ ${i}`,
          isOccupied: false,
        });
      }
    }

    tx.set(
      tableDocRef,
      {
        tables: newTables,
        tableCount: validCount,
        updatedBy: 'admin-table-config',
        updatedSourceAppVersion: CURRENT_REVISION.revisionCode,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  });
}

// Set all tables status (ว่างทั้งหมด หรือ เต็มทั้งหมด) using Transaction
export async function setAllTablesStatus(isOccupied: boolean): Promise<void> {
  const tableDocRef = doc(db, 'settings', 'tables');
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tableDocRef);
    if (!snap.exists() || !Array.isArray(snap.data().tables) || snap.data().tables.length === 0) {
      return;
    }
    const currentTables = snap.data().tables as RestaurantTable[];
    const nowIso = new Date().toISOString();
    const updated = currentTables.map((t) => {
      const { occupiedSource: _prev, ...rest } = t;
      return isOccupied
        ? { ...rest, isOccupied: true, occupiedSource: 'manual' as const, updatedAt: nowIso }
        : { ...rest, isOccupied: false, updatedAt: nowIso };
    });
    tx.set(tableDocRef, { tables: updated, updatedAt: nowIso }, { merge: true });
  });
}

// Add custom table name (explicit Admin action)
export async function addCustomTable(name: string): Promise<void> {
  const tableDocRef = doc(db, 'settings', 'tables');
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tableDocRef);
    const currentTables: RestaurantTable[] =
      snap.exists() && Array.isArray(snap.data().tables) && snap.data().tables.length > 0
        ? (snap.data().tables as RestaurantTable[])
        : INITIAL_TABLES;
    const nextNum = currentTables.length + 1;
    const newTable: RestaurantTable = {
      id: `table_${Date.now()}`,
      number: nextNum,
      name: name.trim() || `โต๊ะ ${nextNum}`,
      isOccupied: false,
    };
    const nextTables = [...currentTables, newTable];
    tx.set(
      tableDocRef,
      {
        tables: nextTables,
        tableCount: nextTables.length,
        updatedBy: 'admin-table-config',
        updatedSourceAppVersion: CURRENT_REVISION.revisionCode,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  });
}

// Delete table (explicit Admin action)
export async function deleteTable(tableId: string): Promise<void> {
  const tableDocRef = doc(db, 'settings', 'tables');
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tableDocRef);
    if (!snap.exists() || !Array.isArray(snap.data().tables)) return;
    const filtered = (snap.data().tables as RestaurantTable[]).filter((t) => t.id !== tableId);
    tx.set(
      tableDocRef,
      {
        tables: filtered,
        tableCount: filtered.length,
        updatedBy: 'admin-table-config',
        updatedSourceAppVersion: CURRENT_REVISION.revisionCode,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  });
}

export const INITIAL_CATEGORIES: CategoryItem[] = [
  { id: 'cat_steak', name: 'สเต็ก', orderIndex: 0 },
  { id: 'cat_spaghetti', name: 'สปาเก็ตตี้', orderIndex: 1 },
  { id: 'cat_salad', name: 'สลัด', orderIndex: 2 },
  { id: 'cat_snacks', name: 'ของทานเล่น', orderIndex: 3 },
  { id: 'cat_drinks', name: 'เครื่องดื่ม', orderIndex: 4 },
];

export const CATEGORY_PRIORITY_ORDER = ['สเต็ก', 'สปาเก็ตตี้', 'สลัด', 'ของทานเล่น', 'เครื่องดื่ม'];

export function isSpaghettiMenuName(name?: string): boolean {
  if (!name) return false;
  return /สปาเก็ตตี้|สปาเกตตี้|สปาเก็ตตี|spaghetti|พาสต้า|pasta/i.test(name.trim());
}

export function getCategoryPriorityIndex(categoryName?: string, categories?: CategoryItem[]): number {
  if (!categoryName) return 999;
  const trimmed = categoryName.trim();
  const idx = CATEGORY_PRIORITY_ORDER.indexOf(trimmed);
  if (idx !== -1) return idx;
  if (categories && categories.length > 0) {
    const found = categories.find((c) => c.name.trim() === trimmed || c.id === trimmed);
    if (found) return 100 + (found.orderIndex ?? 0);
  }
  return 999;
}

export function sortCategories(categories: CategoryItem[]): CategoryItem[] {
  return [...categories].sort((a, b) => {
    const idxA = getCategoryPriorityIndex(a.name);
    const idxB = getCategoryPriorityIndex(b.name);
    if (idxA !== idxB) return idxA - idxB;
    return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
  });
}

export function mergeCategoriesWithMenus(
  categories: CategoryItem[],
  menus: Array<Pick<MenuItem, 'category'>>
): CategoryItem[] {
  const byName = new Map<string, CategoryItem>();
  for (const c of categories || []) {
    const cleanName = (c.name || '').trim();
    if (!cleanName) continue;
    if (!byName.has(cleanName)) {
      byName.set(cleanName, { ...c, name: cleanName });
    }
  }
  for (const m of menus || []) {
    const cleanCat = (m.category || '').trim();
    if (!cleanCat || byName.has(cleanCat)) continue;
    byName.set(cleanCat, {
      id: cleanCat === 'สปาเก็ตตี้' ? 'cat_spaghetti' : `cat_derived_${cleanCat}`,
      name: cleanCat,
      orderIndex: getCategoryPriorityIndex(cleanCat),
    });
  }
  return sortCategories(Array.from(byName.values()));
}

export function isDrinkCategory(categoryName?: string): boolean {
  if (!categoryName) return false;
  const normalized = categoryName.trim().toLowerCase();
  return (
    normalized === 'เครื่องดื่ม' ||
    normalized.includes('เครื่องดื่ม') ||
    normalized.includes('drink') ||
    normalized.includes('beverage')
  );
}

/**
 * จัดเรียงเมนูอาหารตามความต้องการล่าสุด:
 * 1) เมนูอาหารทั้งหมด (ไม่ใช่เครื่องดื่ม) อยู่ด้านบน — เมนูเครื่องดื่มจัดไว้ด้านล่างเสมอ
 * 2) ภายในกลุ่มอาหาร และภายในกลุ่มเครื่องดื่ม: เรียงลำดับตามราคาจาก "ราคาน้อย (ถูก) อยู่บน" -> "ราคาแพงอยู่ล่าง" ทุกครั้ง
 * 3) หากราคาเท่ากัน: ใช้ลำดับหมวดหมู่, orderIndex และชื่อภาษาไทยตามลำดับ
 */
export function sortMenus(items: MenuItem[], categories?: CategoryItem[]): MenuItem[] {
  return [...items].sort((a, b) => {
    const isDrinkA = isDrinkCategory(a.category);
    const isDrinkB = isDrinkCategory(b.category);
    if (isDrinkA !== isDrinkB) {
      return isDrinkA ? 1 : -1;
    }

    // ราคาถูกลงมาราคาแพงทุกครั้ง (lowest price first)
    if (a.price !== b.price) {
      return a.price - b.price;
    }

    const catA = getCategoryPriorityIndex(a.category, categories);
    const catB = getCategoryPriorityIndex(b.category, categories);
    if (catA !== catB) return catA - catB;

    if ((a.orderIndex ?? 0) !== (b.orderIndex ?? 0)) {
      return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
    }
    return a.name.localeCompare(b.name, 'th');
  });
}

// The core items for "บ้าน สเต็กออนไลน์" (สเต็ก, สลัด, ของทานเล่น, เครื่องดื่ม)
// เรียงลำดับ: สเต็กไก่ (59) -> สเต็กหมู (69) -> สลัด (49) -> ของทานเล่น (35) -> เครื่องดื่ม (10, 20, 25):
export const EXACT_INITIAL_MENUS: Omit<MenuItem, 'id'>[] = [
  {
    name: 'สเต็กไก่',
    price: 59,
    category: 'สเต็ก',
    description: 'สเต็กอกไก่นุ่ม ย่างพริกไทยดำหอมกลมกล่อม เสิร์ฟพร้อมเฟรนช์ฟรายส์และสลัดผักสด',
    imageUrl: '/images/steak_gai_1791353798435.jpg',
    isAvailable: true,
    isPublished: true,
    orderIndex: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'สเต็กหมู',
    price: 69,
    category: 'สเต็ก',
    description: 'สเต็กหมูหมักนุ่มสูตรพิเศษ ย่างหอมกรุ่น เสิร์ฟพร้อมเฟรนช์ฟรายส์ สลัดผัก และน้ำสลัด',
    imageUrl: '/images/steak_moo_1791353856229.jpg',
    isAvailable: true,
    isPublished: true,
    orderIndex: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'สลัดไก่',
    price: 49,
    category: 'สลัด',
    description: 'ผักสลัดสดใหม่ กะหล่ำม่วง แครอท ข้าวโพดหวาน ท็อปด้วยเนื้อไก่ย่างนุ่ม พร้อมน้ำสลัดเข้มข้น',
    imageUrl: '/images/salad_gai_1791353810767.jpg',
    isAvailable: true,
    isPublished: true,
    orderIndex: 2,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'เกี๊ยวน้ำหมูสับ',
    price: 35,
    category: 'ของทานเล่น',
    description: 'เกี๊ยวหมูสับคำโต แป้งนุ่มหมูแน่น ในน้ำซุปใสหอมหวานกลมกล่อม โรยกระเทียมเจียวหอมๆ',
    imageUrl: '/images/kiao_nam_1791353821099.jpg',
    isAvailable: true,
    isPublished: true,
    orderIndex: 3,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'เกี๊ยวหมูสับทอด',
    price: 35,
    category: 'ของทานเล่น',
    description: 'เกี๊ยวหมูสับทอดกรอบสีทอง กรอบอร่อยเคี้ยวเพลิน เสิร์ฟพร้อมน้ำจิ้มไก่รสหวานกลมกล่อม',
    imageUrl: '/images/kiao_thod_1791353830468.jpg',
    isAvailable: true,
    isPublished: true,
    orderIndex: 4,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'น้ำดื่มขวดเย็น',
    price: 10,
    category: 'เครื่องดื่ม',
    description: 'น้ำดื่มสะอาดบริสุทธิ์ แช่เย็นสดชื่น ดับกระหาย',
    imageUrl: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?auto=format&fit=crop&w=600&q=80',
    isAvailable: true,
    isPublished: true,
    orderIndex: 5,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'โค้ก / เป๊ปซี่ เย็นฉ่ำ',
    price: 20,
    category: 'เครื่องดื่ม',
    description: 'น้ำอัดลมเย็นสดชื่น ซ่าถึงใจ เข้ากันดีกับสเต็ก',
    imageUrl: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=600&q=80',
    isAvailable: true,
    isPublished: true,
    orderIndex: 6,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'ชามะนาวเย็น',
    price: 25,
    category: 'เครื่องดื่ม',
    description: 'ชาดำผสมมะนาวแท้ รสชาติเปรี้ยวอมหวาน หอมกลิ่นชา ดื่มแล้วสดชื่นทันที',
    imageUrl: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=80',
    isAvailable: true,
    isPublished: true,
    orderIndex: 7,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'ชาเขียวเย็น',
    price: 25,
    category: 'เครื่องดื่ม',
    description: 'ชาเขียวหอมละมุน ชงสดเย็นชื่นใจ ดื่มง่าย หวานกำลังดี',
    imageUrl: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
    isAvailable: true,
    isPublished: true,
    orderIndex: 8,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'น้ำส้มเย็นสดชื่น',
    price: 25,
    category: 'เครื่องดื่ม',
    description: 'น้ำส้มรสชาติหวานอมเปรี้ยว สดชื่น อุดมด้วยวิตามินซี',
    imageUrl: 'https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&w=600&q=80',
    isAvailable: true,
    isPublished: true,
    orderIndex: 9,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// Helper: Normalize menu image URLs so published site never loses images
export function normalizeMenuImageUrl(url?: string, menuName?: string): string {
  return resolveMenuImageUrl(url, menuName);
}
export { resolveMenuImageUrl, DEFAULT_FALLBACK_IMAGE };

// Helper: Format current Month/Year in Thai (e.g., 10/2569)
export function getThaiMonthYear(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear() + 543;
  return `${month}/${year}`;
}

// Helper: Format ISO timestamp to Thai Date & Time (e.g., "9 ต.ค. 2569, 14:20 น.")
export function formatThaiDateTime(isoString?: string): string {
  if (!isoString) return '-';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '-';
    const day = d.getDate();
    const thaiMonths = [
      'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
      'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
    ];
    const month = thaiMonths[d.getMonth()];
    const year = d.getFullYear() + 543;
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${day} ${month} ${year}, ${hours}:${minutes} น.`;
  } catch {
    return '-';
  }
}

// Helper: Format ISO timestamp to Thai Month/Year (e.g., "10/2569")
export function formatOrderThaiMonth(isoString?: string): string {
  if (!isoString) return getThaiMonthYear();
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return getThaiMonthYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear() + 543;
    return `${month}/${year}`;
  } catch {
    return getThaiMonthYear();
  }
}

// Normalize order status to strict allowed statuses
export function normalizeOrderStatus(rawStatus?: string): OrderStatus {
  if (rawStatus === 'กำลังทำ') return 'กำลังทำ';
  if (rawStatus === 'ส่งออเดอร์' || rawStatus === 'กำลังส่ง' || rawStatus === 'ออกไปส่ง') return 'ส่งออเดอร์';
  if (rawStatus === 'ส่งแล้ว' || rawStatus === 'สำเร็จ') return 'ส่งแล้ว';
  if (rawStatus === 'เช็คบิล') return 'เช็คบิล';
  if (rawStatus === 'ยกเลิก') return 'ยกเลิก';
  return 'รับออเดอร์';
}

// Strictly 1-way order status forward transitions: รับออเดอร์ -> กำลังทำ -> ส่งออเดอร์ -> ส่งแล้ว -> เช็คบิล
export const NEXT_ORDER_STATUS_MAP: Record<OrderStatus, OrderStatus | null> = {
  'รับออเดอร์': 'กำลังทำ',
  'กำลังทำ': 'ส่งออเดอร์',
  'ส่งออเดอร์': 'ส่งแล้ว',
  'กำลังส่ง': 'ส่งแล้ว',
  'ส่งแล้ว': 'เช็คบิล',
  'เช็คบิล': null,
  'ยกเลิก': null,
};

export interface MenuFetchAuditEntry {
  seq: number;
  readAt: string;
  readAtThai: string;
  fromCache: boolean;
  hasPendingWrites: boolean;
  totalDocs: number;
  changesCount: number;
  anomaliesCount: number;
  appRevision: string;
  host: string;
  anomalies: Array<{
    menuId: string;
    name: string;
    price: number;
    category: string;
    changeType: 'initial-scan' | 'added' | 'modified' | 'removed';
    readAt: string;
    readAtThai: string;
    fromCache: boolean;
    createdAt: string;
    updatedAt: string;
    createdBy: string;
    updatedBy: string;
    createdSourceAppVersion: string;
    createdHost: string;
    inferredOrigin: string;
    anomalyReasons: string[];
  }>;
  changes: Array<{
    type: 'added' | 'modified' | 'removed';
    menuId: string;
    name: string;
    price: number;
    category: string;
    createdAt: string;
    updatedAt: string;
    createdBy: string;
    inferredOrigin: string;
  }>;
}

const MENU_FETCH_AUDIT_LOGS: MenuFetchAuditEntry[] = [];
const MAX_MENU_AUDIT_LOGS = 100;

export function getMenuFetchAuditLogs(): MenuFetchAuditEntry[] {
  return [...MENU_FETCH_AUDIT_LOGS];
}

function getRuntimeHost(): string {
  return typeof window !== 'undefined' ? window.location.host : 'server';
}

export function inferMenuCreatorOrigin(menuId: string, data: Record<string, any>): string {
  if (typeof data.createdBy === 'string' && data.createdBy.trim()) {
    return data.createdBy.trim();
  }
  if (/^menu_drink_\d+$/.test(menuId)) {
    return 'legacy-auto-drink-seeder (!hasDrinks)';
  }
  if (/^menu_00\d+$/.test(menuId)) {
    return 'legacy-exact-initial-seeder (hasOldMockData / forceReset)';
  }
  if (/^menu_seed_\d+_\d+$/.test(menuId)) {
    return 'explicit-initial-seeder';
  }
  if (/^menu_\d{13}_[a-z0-9]+$/i.test(menuId)) {
    return 'admin-manual-form (legacy-untagged)';
  }
  return 'unknown-external-client';
}

function detectMenuAnomalyReasons(
  menuId: string,
  data: Record<string, any>,
  inferredOrigin: string,
  changeType: 'initial-scan' | 'added' | 'modified' | 'removed',
  isRuntimeUpdate: boolean
): string[] {
  const reasons: string[] = [];
  const name = String(data.name || '').trim();
  const price = Number(data.price) || 0;

  if (/^menu_drink_\d+$/.test(menuId)) {
    reasons.push('legacy_auto_drink_id');
  }
  if (/^menu_00\d+$/.test(menuId)) {
    reasons.push('legacy_initial_seed_id');
  }
  if (/^menu_seed_\d+_\d+$/.test(menuId)) {
    reasons.push('explicit_seed_id');
  }
  if (!data.createdBy) {
    reasons.push('missing_createdBy_provenance');
  }
  if (AUTO_INJECTED_DRINK_NAMES.includes(name)) {
    reasons.push('matches_auto_injected_drink_name');
  }
  if ((name === 'เกี๊ยวน้ำหมูสับ' || name === 'เกี๊ยวหมูสับทอด') && !data.createdBy) {
    reasons.push('matches_legacy_snack_without_creator');
  }
  if (name === 'สเต็กไก่' && price === 59 && /^menu_00\d+$/.test(menuId)) {
    reasons.push('legacy_default_chicken_steak_price_59');
  }
  if (inferredOrigin === 'unknown-external-client') {
    reasons.push('unrecognized_doc_id_pattern');
  }
  if (isRuntimeUpdate && changeType === 'added' && (!data.createdBy || data.createdBy !== 'admin-manual')) {
    reasons.push('runtime_added_non_manual_source');
  }

  return reasons;
}

// Subscribe Menus
export function subscribeMenus(
  onUpdate: (menus: MenuItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const menusRef = collection(db, 'menus');
  const q = query(menusRef, orderBy('orderIndex', 'asc'));
  let snapshotSeq = 0;

  return onSnapshot(
    q,
    (snapshot) => {
      snapshotSeq += 1;
      const isInitialSnapshot = snapshotSeq === 1;
      const readDate = new Date();
      const readAt = readDate.toISOString();
      const readAtThai = new Intl.DateTimeFormat('th-TH', {
        dateStyle: 'short',
        timeStyle: 'medium',
        timeZone: 'Asia/Bangkok',
      }).format(readDate);
      const fromCache = snapshot.metadata.fromCache;
      const hasPendingWrites = snapshot.metadata.hasPendingWrites;
      const runtimeHost = getRuntimeHost();

      const items: MenuItem[] = [];
      const docDataById = new Map<string, Record<string, any>>();

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        docDataById.set(docSnap.id, data);
        items.push({
          id: docSnap.id,
          name: data.name || '',
          price: Number(data.price) || 0,
          cost: Number(data.cost) || 0,
          prepTimeMinutes:
            typeof data.prepTimeMinutes === 'number' && data.prepTimeMinutes > 0
              ? Math.max(1, Math.min(180, Math.round(data.prepTimeMinutes)))
              : undefined,
          trackStock: Boolean(data.trackStock),
          stockCount:
            typeof data.stockCount === 'number' && Number.isFinite(data.stockCount)
              ? normalizeStockCount(data.stockCount)
              : data.trackStock
              ? 0
              : undefined,
          category: data.category || 'สเต็ก',
          imageUrl: normalizeMenuImageUrl(data.imageUrl),
          description: data.description || '',
          isAvailable: Boolean(data.isAvailable),
          isPublished: data.isPublished !== undefined ? Boolean(data.isPublished) : true,
          orderIndex: Number(data.orderIndex) ?? 0,
          createdAt: data.createdAt || '',
          updatedAt: data.updatedAt || '',
          createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          createdSourceAppVersion:
            typeof data.createdSourceAppVersion === 'string' ? data.createdSourceAppVersion : undefined,
          createdHost: typeof data.createdHost === 'string' ? data.createdHost : undefined,
        });
      });

      const docChanges = snapshot.docChanges();
      const changeLogs: MenuFetchAuditEntry['changes'] = [];
      const anomalies: MenuFetchAuditEntry['anomalies'] = [];
      const flaggedIds = new Set<string>();

      docChanges.forEach((change) => {
        const docSnap = change.doc;
        const data = docSnap.data();
        const inferredOrigin = inferMenuCreatorOrigin(docSnap.id, data);

        changeLogs.push({
          type: change.type,
          menuId: docSnap.id,
          name: String(data.name || ''),
          price: Number(data.price) || 0,
          category: String(data.category || ''),
          createdAt: String(data.createdAt || ''),
          updatedAt: String(data.updatedAt || ''),
          createdBy: String(data.createdBy || ''),
          inferredOrigin,
        });

        if (change.type !== 'removed') {
          const reasons = detectMenuAnomalyReasons(
            docSnap.id,
            data,
            inferredOrigin,
            change.type,
            !isInitialSnapshot
          );
          if (reasons.length > 0) {
            flaggedIds.add(docSnap.id);
            anomalies.push({
              menuId: docSnap.id,
              name: String(data.name || ''),
              price: Number(data.price) || 0,
              category: String(data.category || ''),
              changeType: change.type,
              readAt,
              readAtThai,
              fromCache,
              createdAt: String(data.createdAt || ''),
              updatedAt: String(data.updatedAt || ''),
              createdBy: String(data.createdBy || '(none)'),
              updatedBy: String(data.updatedBy || '(none)'),
              createdSourceAppVersion: String(data.createdSourceAppVersion || '(unknown-older-version)'),
              createdHost: String(data.createdHost || '(unknown-host)'),
              inferredOrigin,
              anomalyReasons: reasons,
            });
          }
        }
      });

      // On initial snapshot, ensure any pre-existing doc not emitted or missed in changes is scanned
      if (isInitialSnapshot) {
        docDataById.forEach((data, docId) => {
          if (flaggedIds.has(docId)) return;
          const inferredOrigin = inferMenuCreatorOrigin(docId, data);
          const reasons = detectMenuAnomalyReasons(docId, data, inferredOrigin, 'initial-scan', false);
          if (reasons.length > 0) {
            flaggedIds.add(docId);
            anomalies.push({
              menuId: docId,
              name: String(data.name || ''),
              price: Number(data.price) || 0,
              category: String(data.category || ''),
              changeType: 'initial-scan',
              readAt,
              readAtThai,
              fromCache,
              createdAt: String(data.createdAt || ''),
              updatedAt: String(data.updatedAt || ''),
              createdBy: String(data.createdBy || '(none)'),
              updatedBy: String(data.updatedBy || '(none)'),
              createdSourceAppVersion: String(data.createdSourceAppVersion || '(unknown-older-version)'),
              createdHost: String(data.createdHost || '(unknown-host)'),
              inferredOrigin,
              anomalyReasons: reasons,
            });
          }
        });
      }

      const auditEntry: MenuFetchAuditEntry = {
        seq: snapshotSeq,
        readAt,
        readAtThai,
        fromCache,
        hasPendingWrites,
        totalDocs: items.length,
        changesCount: changeLogs.length,
        anomaliesCount: anomalies.length,
        appRevision: CURRENT_REVISION.revisionCode,
        host: runtimeHost,
        anomalies,
        changes: changeLogs,
      };

      MENU_FETCH_AUDIT_LOGS.push(auditEntry);
      if (MENU_FETCH_AUDIT_LOGS.length > MAX_MENU_AUDIT_LOGS) {
        MENU_FETCH_AUDIT_LOGS.shift();
      }
      if (typeof window !== 'undefined') {
        (window as any).__baanSteakMenuLogs = MENU_FETCH_AUDIT_LOGS;
      }

      console.info(
        `[subscribeMenus] #${snapshotSeq} readAt=${readAtThai} (${readAt}) | source=${
          fromCache ? 'local-cache' : 'firestore-server'
        } | pendingWrites=${hasPendingWrites} | docs=${items.length} | changes=${changeLogs.length} | anomalies=${anomalies.length}`,
        {
          appRevision: CURRENT_REVISION.revisionCode,
          host: runtimeHost,
          changes: changeLogs,
        }
      );

      if (anomalies.length > 0) {
        console.warn(
          `[subscribeMenus][ANOMALY] พบเมนูผิดปกติหรือไม่มีข้อมูลผู้สร้าง ${anomalies.length} รายการ (อ่านเมื่อ ${readAtThai}, source=${
            fromCache ? 'local-cache' : 'firestore-server'
          }):`,
          anomalies
        );
      }

      const sortedItems = sortMenus(items);
      onUpdate(sortedItems);
    },
    (error) => {
      console.error('[subscribeMenus][ERROR]', {
        readAt: new Date().toISOString(),
        error,
      });
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'menus');
    }
  );
}

// Subscribe Categories
export function subscribeCategories(
  onUpdate: (categories: CategoryItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const catRef = collection(db, 'categories');
  const q = query(catRef, orderBy('orderIndex', 'asc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CategoryItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        items.push({
          id: docSnap.id,
          name: data.name || '',
          orderIndex: Number(data.orderIndex) || 0,
        });
      });
      const sortedCats = sortCategories(items);
      onUpdate(sortedCats);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'categories');
    }
  );
}

const ORDERS_CACHE_STORAGE_KEY = 'baan_steak_orders_backup_v1';

export function getCachedOrdersBackup(): Order[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ORDERS_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch {
    return [];
  }
}

// Subscribe Orders (supports optional limitCount on customer view to reduce daily Firestore reads)
export function subscribeOrders(
  onUpdate: (orders: Order[]) => void,
  onError?: (err: unknown) => void,
  options?: { limitCount?: number; cacheToLocalStorage?: boolean }
): () => void {
  const ordersRef = collection(db, 'orders');
  const q =
    options?.limitCount && options.limitCount > 0
      ? query(ordersRef, orderBy('createdAt', 'desc'), limit(options.limitCount))
      : query(ordersRef, orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const orders: Order[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const normStatus = normalizeOrderStatus(data.status);
        const isCancelled = Boolean(data.isCancelled || normStatus === 'ยกเลิก');
        const isArchived = Boolean(
          data.isArchived || normStatus === 'ส่งแล้ว' || normStatus === 'เช็คบิล' || isCancelled
        );

        // Infer or read deliveryType from Firestore document
        const rawDeliveryType = data.deliveryType as DiningType | undefined;
        const inferredDeliveryType: DiningType =
          rawDeliveryType ||
          (typeof data.address === 'string' && data.address.includes('มาทานที่ร้าน')
            ? 'มาทานที่ร้าน'
            : (typeof data.address === 'string' && data.address.includes('นัดรับ')) ||
              (typeof data.deliveryArea === 'string' && data.deliveryArea.includes('นัดรับ'))
            ? 'นัดรับอาหาร'
            : 'ส่งอาหารที่บ้าน');

        orders.push({
          id: docSnap.id,
          orderNumber: data.orderNumber || docSnap.id,
          customerName: data.customerName || '',
          customerPhone: data.customerPhone || '',
          address: data.address || '',
          deliveryType: inferredDeliveryType,
          tableNumber: data.tableNumber !== null && data.tableNumber !== undefined ? data.tableNumber : undefined,
          gps: data.gps || null,
          distanceKm: typeof data.distanceKm === 'number' ? data.distanceKm : undefined,
          items: data.items || [],
          subtotal: Number(data.subtotal) || 0,
          deliveryArea: data.deliveryArea || '',
          deliveryFee: Number(data.deliveryFee) || 0,
          totalAmount: Number(data.totalAmount) || 0,
          status: normStatus,
          createdAt: data.createdAt || '',
          updatedAt: data.updatedAt || '',
          isArchived,
          checkedOutAt: data.checkedOutAt,
          isCancelled,
          cancelledAt: data.cancelledAt,
          cancelReason: data.cancelReason,
          isOutOfDeliveryZone: Boolean(
            data.isOutOfDeliveryZone ||
              (typeof data.distanceKm === 'number' && data.distanceKm > 12)
          ),
          earnedRewardsNotice: Array.isArray(data.earnedRewardsNotice) ? data.earnedRewardsNotice : [],
          estimatedPrepMinutes:
            typeof data.estimatedPrepMinutes === 'number' && data.estimatedPrepMinutes > 0
              ? Math.round(data.estimatedPrepMinutes)
              : undefined,
          cookingStartedAt: typeof data.cookingStartedAt === 'string' ? data.cookingStartedAt : undefined,
          readyAt: typeof data.readyAt === 'string' ? data.readyAt : undefined,
          cancelledItemsCount:
            typeof data.cancelledItemsCount === 'number'
              ? data.cancelledItemsCount
              : Array.isArray(data.items)
              ? data.items.filter((it: OrderItem) => isOrderItemCancelled(it)).length
              : 0,
          paymentMethod:
            data.paymentMethod === 'โอนชำระ'
              ? 'โอนชำระ'
              : data.paymentMethod === 'เงินสด'
              ? 'เงินสด'
              : undefined,
          paymentStatus:
            data.paymentStatus === 'paid'
              ? 'paid'
              : data.paymentStatus === 'unpaid'
              ? 'unpaid'
              : undefined,
          transferAmount:
            typeof data.transferAmount === 'number' && Number.isFinite(data.transferAmount)
              ? data.transferAmount
              : undefined,
          transferReportedAt:
            typeof data.transferReportedAt === 'string' ? data.transferReportedAt : undefined,
          paidAt: typeof data.paidAt === 'string' ? data.paidAt : undefined,
          paymentGateway:
            data.paymentGateway === 'omise_promptpay' ||
            data.paymentGateway === 'promptpay_qr' ||
            data.paymentGateway === 'slip_verify' ||
            data.paymentGateway === 'manual'
              ? data.paymentGateway
              : undefined,
          paymentChargeId: typeof data.paymentChargeId === 'string' ? data.paymentChargeId : undefined,
          paymentRef: typeof data.paymentRef === 'string' ? data.paymentRef : undefined,
          paymentQrPayload: typeof data.paymentQrPayload === 'string' ? data.paymentQrPayload : undefined,
          hasAddition: Boolean(data.hasAddition),
          lastAdditionAt: typeof data.lastAdditionAt === 'string' ? data.lastAdditionAt : undefined,
          lastAdditionItems: Array.isArray(data.lastAdditionItems) ? data.lastAdditionItems : undefined,
        });
      });
      if (options?.cacheToLocalStorage && orders.length > 0 && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(ORDERS_CACHE_STORAGE_KEY, JSON.stringify(orders.slice(0, 300)));
        } catch {
          // ignore localStorage quota overflow
        }
      }
      onUpdate(orders);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'orders');
    }
  );
}

// Subscribe Customers (Customer History)
export function subscribeCustomers(
  onUpdate: (customers: CustomerRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const custRef = collection(db, 'customers');

  return onSnapshot(
    custRef,
    (snapshot) => {
      const records: CustomerRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        records.push({
          phone: docSnap.id,
          name: data.name || '',
          address: data.address || '',
          orderCount: Number(data.orderCount) || 1,
          lastOrderMonthYear: data.lastOrderMonthYear || getThaiMonthYear(),
          lastOrderAt: data.lastOrderAt || '',
          itemCounts: data.itemCounts || {},
          redeemedCoke: Number(data.redeemedCoke) || 0,
          redeemedItems: data.redeemedItems || {},
        });
      });
      // Sort by latest order first (ล่าสุดให้อยู่บนสุด)
      records.sort((a, b) => {
        const timeA = a.lastOrderAt ? new Date(a.lastOrderAt).getTime() : 0;
        const timeB = b.lastOrderAt ? new Date(b.lastOrderAt).getTime() : 0;
        if (timeB !== timeA) return timeB - timeA;
        return (b.orderCount || 0) - (a.orderCount || 0);
      });
      onUpdate(records);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'customers');
    }
  );
}

// Create a new order with atomic Firestore transaction for stock validation & deduction
export async function createOrder(data: {
  customerName: string;
  customerPhone: string;
  address: string;
  deliveryType?: DiningType;
  gps?: { lat: number; lng: number } | null;
  distanceKm?: number;
  items: { menuId: string; name: string; price: number; quantity: number; prepTimeMinutes?: number }[];
  subtotal: number;
  deliveryArea: string;
  deliveryFee: number;
  totalAmount: number;
  earnedRewardsNotice?: string[];
  tableNumber?: number | string;
  estimatedPrepMinutes?: number;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  transferAmount?: number;
}): Promise<string> {
  const orderNumber = `BSO-${Date.now().toString().slice(-6)}`;
  const orderId = `order_${Date.now()}`;
  const orderRef = doc(db, 'orders', orderId);
  const nowIso = new Date().toISOString();

  const isOutOfZone = Boolean(
    typeof data.distanceKm === 'number' && data.distanceKm > 12
  );

  const sanitizedItems: OrderItem[] = (data.items || []).map((it) => {
    const base: OrderItem = {
      menuId: it.menuId,
      name: it.name,
      price: Number(it.price) || 0,
      quantity: Math.max(1, Number(it.quantity) || 1),
      itemStatus: 'รอทำ',
    };
    if (typeof it.prepTimeMinutes === 'number' && it.prepTimeMinutes > 0) {
      base.prepTimeMinutes = Math.max(1, Math.min(180, Math.round(it.prepTimeMinutes)));
    }
    return base;
  });

  const qtyByMenuId = aggregateMenuQuantities(sanitizedItems);
  const uniqueMenuIds = Array.from(qtyByMenuId.keys());

  try {
    const payloadToWrite = await runTransaction(db, async (tx) => {
      const settingsDocRef = doc(db, 'settings', 'shop');
      const settingsSnap = await tx.get(settingsDocRef);

      let shopDefaultPrep = DEFAULT_SHOP_PREP_MINUTES;
      if (settingsSnap.exists()) {
        const sData = settingsSnap.data();
        if (sData.isOpen === false) {
          throw new Error('ขณะนี้ร้านปิด ยังไม่สามารถสั่งอาหารได้');
        }
        if (typeof sData.defaultPrepTimeMinutes === 'number' && sData.defaultPrepTimeMinutes > 0) {
          shopDefaultPrep = Math.max(1, Math.min(120, Math.round(sData.defaultPrepTimeMinutes)));
        }
      }

      // Read all unique menu docs BEFORE any writes inside the transaction
      const menuSnaps = await Promise.all(
        uniqueMenuIds.map((menuId) => tx.get(doc(db, 'menus', menuId)))
      );

      const menuUpdates: Array<{
        ref: ReturnType<typeof doc>;
        data: Record<string, any>;
      }> = [];

      menuSnaps.forEach((snap, idx) => {
        const menuId = uniqueMenuIds[idx];
        const requestedQty = qtyByMenuId.get(menuId) || 0;
        if (!snap.exists()) return;
        const mData = snap.data();
        const calc = computeStockAfterOrder(
          {
            name: String(mData.name || menuId),
            isAvailable: mData.isAvailable !== false,
            trackStock: Boolean(mData.trackStock),
            stockCount: typeof mData.stockCount === 'number' ? mData.stockCount : 0,
          },
          requestedQty
        );
        if (calc.shouldUpdate) {
          menuUpdates.push({
            ref: doc(db, 'menus', menuId),
            data: {
              stockCount: calc.nextStockCount,
              isAvailable: calc.nextIsAvailable,
              updatedAt: nowIso,
              updatedBy: calc.autoClosed ? 'system-stock-auto-close' : 'system-stock-deduct',
            },
          });
        }
      });

      const computedPrepMinutes =
        typeof data.estimatedPrepMinutes === 'number' && data.estimatedPrepMinutes > 0
          ? Math.max(1, Math.min(180, Math.round(data.estimatedPrepMinutes)))
          : estimateOrderPrepMinutes(sanitizedItems, [], shopDefaultPrep);

      const paymentMethod: PaymentMethod = data.paymentMethod === 'โอนชำระ' ? 'โอนชำระ' : 'เงินสด';
      const paymentStatus: PaymentStatus = data.paymentStatus === 'paid' ? 'paid' : 'unpaid';
      const transferAmount =
        paymentMethod === 'โอนชำระ' && paymentStatus === 'paid'
          ? Math.max(0, Number(data.transferAmount ?? data.totalAmount) || 0)
          : undefined;

      const normalizedDeliveryType = data.deliveryType || 'ส่งอาหารที่บ้าน';
      const safeTableNumber =
        normalizedDeliveryType === 'มาทานที่ร้าน' && data.tableNumber !== undefined && data.tableNumber !== null
          ? data.tableNumber
          : null;

      const payload: Record<string, any> = {
        orderNumber,
        customerName: data.customerName.trim(),
        customerPhone: data.customerPhone.trim(),
        address: data.address.trim(),
        deliveryType: normalizedDeliveryType,
        tableNumber: safeTableNumber,
        gps: data.gps || null,
        latitude: data.gps ? data.gps.lat : null,
        longitude: data.gps ? data.gps.lng : null,
        distanceKm: typeof data.distanceKm === 'number' ? data.distanceKm : null,
        isOutOfDeliveryZone: isOutOfZone,
        earnedRewardsNotice: data.earnedRewardsNotice || [],
        items: sanitizedItems,
        subtotal: data.subtotal,
        deliveryArea: data.deliveryArea,
        deliveryFee: data.deliveryFee,
        totalAmount: data.totalAmount,
        estimatedPrepMinutes: computedPrepMinutes,
        cancelledItemsCount: 0,
        status: 'รับออเดอร์' as OrderStatus,
        paymentMethod,
        paymentStatus,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (transferAmount !== undefined) {
        payload.transferAmount = transferAmount;
        payload.transferReportedAt = nowIso;
        payload.paidAt = nowIso;
      }

      tx.set(orderRef, payload);
      menuUpdates.forEach((mu) => tx.update(mu.ref, mu.data));
      return payload;
    });

    // Auto update table status to occupied (ไม่ว่าง) via transaction — never reset/expand table count
    if (data.deliveryType === 'มาทานที่ร้าน' && data.tableNumber !== undefined && data.tableNumber !== null) {
      try {
        const rawNum = String(data.tableNumber).trim();
        const parsedNum = parseInt(rawNum, 10);
        const tableDocRef = doc(db, 'settings', 'tables');
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(tableDocRef);
          if (!snap.exists() || !Array.isArray(snap.data().tables) || snap.data().tables.length === 0) {
            return;
          }
          const currentTables = snap.data().tables as RestaurantTable[];
          const tblIso = new Date().toISOString();
          let found = false;
          const updated = currentTables.map((t) => {
            if (
              (!isNaN(parsedNum) && t.number === parsedNum) ||
              t.name === `โต๊ะ ${rawNum}` ||
              t.name === rawNum ||
              t.id === `table_${rawNum}` ||
              t.id === `table_${parsedNum}`
            ) {
              found = true;
              return {
                ...t,
                isOccupied: true,
                occupiedSource: 'order' as const,
                updatedAt: tblIso,
              };
            }
            return t;
          });
          if (found) {
            tx.set(tableDocRef, { tables: updated, updatedAt: tblIso }, { merge: true });
          }
        });
      } catch (tblErr) {
        console.warn('Auto set table occupied error:', tblErr);
      }
    }

    // Register or update customer record in Firestore immediately
    if (data.customerPhone) {
      const cleanPhone = data.customerPhone.trim().replace(/[^0-9]/g, '');
      if (cleanPhone) {
        try {
          const custRef = doc(db, 'customers', cleanPhone);
          const custSnap = await getDoc(custRef);
          const existingData = custSnap.exists() ? (custSnap.data() || {}) : {};
          const currentCount = custSnap.exists()
            ? Number(existingData.orderCount || 1)
            : 1;

          await setDoc(
            custRef,
            {
              name: data.customerName.trim(),
              phone: data.customerPhone.trim(),
              address: data.address.trim(),
              monthYear: getThaiMonthYear(),
              lastOrderMonthYear: getThaiMonthYear(),
              orderCount: currentCount,
              lastOrderAt: nowIso,
              updatedAt: nowIso,
            },
            { merge: true }
          );
        } catch (custErr) {
          console.warn('Customer upsert on createOrder non-fatal warning:', custErr);
        }
      }
    }

    // Trigger LINE Notify & Webhook notification in background
    try {
      const settingsDocRef = doc(db, 'settings', 'shop');
      const settingsSnap = await getDoc(settingsDocRef);
      const currentSettings = settingsSnap.exists()
        ? (settingsSnap.data() as ShopSettings)
        : DEFAULT_SHOP_SETTINGS;

      if (currentSettings.lineNotifyEnabled && currentSettings.lineNotifySendOnCreate !== false) {
        sendOrderNotification(
          {
            id: orderId,
            orderNumber,
            customerName: data.customerName,
            customerPhone: data.customerPhone,
            address: data.address,
            deliveryType: data.deliveryType,
            tableNumber: data.tableNumber,
            items: data.items,
            subtotal: data.subtotal,
            deliveryFee: data.deliveryFee,
            totalAmount: data.totalAmount,
            createdAt: payloadToWrite.createdAt,
          },
          currentSettings
        ).catch((notifyErr) => {
          console.warn('Background order notification warning:', notifyErr);
        });
      }
    } catch (notifyErr) {
      console.warn('Order notification trigger non-fatal error:', notifyErr);
    }

    return orderNumber;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('ขณะนี้ร้านปิด') ||
        error.message.includes('สินค้าหมด') ||
        error.message.includes('สต๊อก'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
    throw error;
  }
}

// Save generated Payment Gateway QR / Charge metadata onto an order
export async function attachOrderPaymentSession(
  orderId: string,
  meta: {
    paymentGateway: 'omise_promptpay' | 'promptpay_qr' | 'slip_verify' | 'manual';
    paymentChargeId?: string;
    paymentQrPayload?: string;
  }
): Promise<void> {
  if (!orderId) return;
  try {
    const orderRef = doc(db, 'orders', orderId);
    const payload: Record<string, any> = {
      paymentGateway: meta.paymentGateway,
      updatedAt: new Date().toISOString(),
    };
    if (meta.paymentChargeId) payload.paymentChargeId = meta.paymentChargeId;
    if (meta.paymentQrPayload) payload.paymentQrPayload = meta.paymentQrPayload;
    await updateDoc(orderRef, payload);
  } catch (err) {
    console.warn('attachOrderPaymentSession non-fatal warning:', err);
  }
}

// Confirm / report transfer payment (Customer, Gateway auto-verify, Slip verify, or Admin confirm)
export async function confirmOrderTransferPayment(
  order: Order,
  amount?: number,
  reportedBy: 'customer' | 'admin' | 'gateway' = 'customer',
  gatewayMeta?: {
    paymentGateway?: 'omise_promptpay' | 'promptpay_qr' | 'slip_verify' | 'manual';
    paymentChargeId?: string;
    paymentRef?: string;
  }
): Promise<{ transferAmount: number; paidAt: string; transferReportedAt: string }> {
  const normStatus = normalizeOrderStatus(order.status);
  if (order.isCancelled || normStatus === 'ยกเลิก') {
    throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว ไม่สามารถแจ้งโอนชำระได้');
  }
  const safeAmount = Math.max(0, Number(amount ?? order.totalAmount) || 0);
  if (safeAmount <= 0) {
    throw new Error('กรุณาระบุยอดโอนที่มากกว่า 0 บาท');
  }
  const nowIso = new Date().toISOString();
  const orderRef = doc(db, 'orders', order.id);

  try {
    const updatePayload: Record<string, any> = {
      paymentMethod: 'โอนชำระ' as PaymentMethod,
      paymentStatus: 'paid' as PaymentStatus,
      transferAmount: safeAmount,
      transferReportedAt: nowIso,
      paidAt: order.paidAt || nowIso,
      transferReportedBy: reportedBy,
      updatedAt: nowIso,
    };
    if (gatewayMeta?.paymentGateway) updatePayload.paymentGateway = gatewayMeta.paymentGateway;
    if (gatewayMeta?.paymentChargeId) updatePayload.paymentChargeId = gatewayMeta.paymentChargeId;
    if (gatewayMeta?.paymentRef) updatePayload.paymentRef = gatewayMeta.paymentRef;

    await updateDoc(orderRef, updatePayload);
    return {
      transferAmount: safeAmount,
      paidAt: order.paidAt || nowIso,
      transferReportedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    throw error;
  }
}

// Append / Add extra items to an existing active order (atomic stock deduction & auto-close)
export async function appendItemsToOrder(
  orderId: string,
  newItems: Array<{ menuId: string; name: string; price: number; quantity: number; prepTimeMinutes?: number }>,
  customNote?: string,
  options?: { reopenStatus?: 'รับออเดอร์' | 'กำลังทำ'; markCustomerAddition?: boolean }
): Promise<{ newSubtotal: number; newTotal: number; orderNumber: string; nextStatus: OrderStatus }> {
  if (!newItems || newItems.length === 0) {
    throw new Error('กรุณาเลือกรายการอาหารที่ต้องการสั่งเพิ่ม');
  }

  const orderRef = doc(db, 'orders', orderId);
  const nowIso = new Date().toISOString();
  const qtyByMenuId = aggregateMenuQuantities(newItems);
  const uniqueMenuIds = Array.from(qtyByMenuId.keys());

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        throw new Error('ไม่พบออเดอร์นี้ในระบบ');
      }

      const menuSnaps = await Promise.all(
        uniqueMenuIds.map((menuId) => tx.get(doc(db, 'menus', menuId)))
      );

      const orderData = snap.data();
      const orderStatus = normalizeOrderStatus(orderData.status);
      if (orderData.isCancelled || orderStatus === 'ยกเลิก') {
        throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว ไม่สามารถสั่งเพิ่มได้');
      }
      if (orderStatus === 'เช็คบิล') {
        throw new Error('ออเดอร์นี้เช็คบิลเรียบร้อยแล้ว ไม่สามารถสั่งเพิ่มได้');
      }

      const menuUpdates: Array<{
        ref: ReturnType<typeof doc>;
        data: Record<string, any>;
      }> = [];

      menuSnaps.forEach((mSnap, idx) => {
        const menuId = uniqueMenuIds[idx];
        const requestedQty = qtyByMenuId.get(menuId) || 0;
        if (!mSnap.exists()) return;
        const mData = mSnap.data();
        const calc = computeStockAfterOrder(
          {
            name: String(mData.name || menuId),
            isAvailable: mData.isAvailable !== false,
            trackStock: Boolean(mData.trackStock),
            stockCount: typeof mData.stockCount === 'number' ? mData.stockCount : 0,
          },
          requestedQty
        );
        if (calc.shouldUpdate) {
          menuUpdates.push({
            ref: doc(db, 'menus', menuId),
            data: {
              stockCount: calc.nextStockCount,
              isAvailable: calc.nextIsAvailable,
              updatedAt: nowIso,
              updatedBy: calc.autoClosed ? 'system-stock-auto-close' : 'system-stock-deduct',
            },
          });
        }
      });

      const currentItems = (orderData.items || []) as OrderItem[];

      // Preserve exact status of items already cooking/ready/served:
      // Only merge into an existing non-cancelled line that is still 'รอทำ'.
      const merged: OrderItem[] = [...currentItems];
      const addedFreshItems: OrderItem[] = [];
      for (const it of newItems) {
        const safeQty = Math.max(1, Number(it.quantity) || 1);
        const safePrep =
          typeof it.prepTimeMinutes === 'number' && it.prepTimeMinutes > 0
            ? Math.max(1, Math.min(180, Math.round(it.prepTimeMinutes)))
            : undefined;
        const freshItem: OrderItem = {
          menuId: it.menuId,
          name: it.name,
          price: Number(it.price) || 0,
          quantity: safeQty,
          itemStatus: 'รอทำ',
          ...(safePrep ? { prepTimeMinutes: safePrep } : {}),
        };
        addedFreshItems.push(freshItem);

        const existingIdx = merged.findIndex(
          (m) =>
            !isOrderItemCancelled(m) &&
            m.menuId === it.menuId &&
            normalizeOrderItemStatus(m.itemStatus) === 'รอทำ' &&
            orderStatus !== 'ส่งแล้ว' &&
            orderStatus !== 'ส่งออเดอร์' &&
            orderStatus !== 'กำลังส่ง'
        );
        if (existingIdx >= 0) {
          merged[existingIdx] = {
            ...merged[existingIdx],
            quantity: (merged[existingIdx].quantity || 1) + safeQty,
            ...(safePrep ? { prepTimeMinutes: safePrep } : {}),
          };
        } else {
          merged.push(freshItem);
        }
      }

      const activeItems = merged.filter((m) => !isOrderItemCancelled(m));
      const newSubtotal = activeItems.reduce(
        (sum, it) => sum + (Number(it.price) || 0) * Math.max(1, Number(it.quantity) || 1),
        0
      );
      const deliveryFee = Math.max(0, Number(orderData.deliveryFee) || 0);
      const newTotal = newSubtotal + deliveryFee;

      const estimatedPrepMinutes = estimateOrderPrepMinutes(activeItems);
      const existingEstimated = Number(orderData.estimatedPrepMinutes) || 0;
      const nextEstimatedPrep = Math.max(existingEstimated, estimatedPrepMinutes);

      // Reopen status when appending so new items remain 'รอทำ' and visible in active queue
      let nextStatus: OrderStatus = orderStatus;
      if (options?.markCustomerAddition && options?.reopenStatus) {
        nextStatus = options.reopenStatus;
      } else if (
        orderStatus === 'ส่งแล้ว' ||
        orderStatus === 'ส่งออเดอร์' ||
        orderStatus === 'กำลังส่ง' ||
        orderData.isArchived
      ) {
        nextStatus = options?.reopenStatus || 'กำลังทำ';
      }

      const currentNotes = orderData.notes || '';
      const newNoteText = customNote
        ? `${currentNotes ? currentNotes + ' | ' : ''}สั่งเพิ่ม: ${customNote}`
        : currentNotes;

      tx.update(orderRef, {
        items: merged,
        subtotal: newSubtotal,
        totalAmount: newTotal,
        status: nextStatus,
        isArchived: false,
        estimatedPrepMinutes: nextEstimatedPrep,
        cancelledItemsCount: merged.length - activeItems.length,
        hasAddition: true,
        lastAdditionAt: nowIso,
        lastAdditionItems: addedFreshItems,
        updatedAt: nowIso,
        ...(newNoteText ? { notes: newNoteText } : {}),
      });
      menuUpdates.forEach((mu) => tx.update(mu.ref, mu.data));

      return {
        newSubtotal,
        newTotal,
        orderNumber: String(orderData.orderNumber || orderId),
        nextStatus,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('สินค้าหมด') ||
        error.message.includes('สต๊อก') ||
        error.message.includes('ไม่พบออเดอร์') ||
        error.message.includes('ยกเลิก') ||
        error.message.includes('เช็คบิล'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    throw error;
  }
}

// Cancel an order (Removes from active list, restores tracked stock if not stock-out, and frees its table)
export async function cancelOrder(order: Order, reason: string = 'ยกเลิกโดยร้าน'): Promise<void> {
  const orderRef = doc(db, 'orders', order.id);
  const nowIso = new Date().toISOString();
  const isStockOutReason = /หมด/.test(reason);
  const qtyByMenuId = !isStockOutReason
    ? aggregateMenuQuantities(order.items || [])
    : new Map<string, number>();
  const uniqueMenuIds = Array.from(qtyByMenuId.keys());

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(orderRef);
      const liveItems = snap.exists() && Array.isArray(snap.data().items)
        ? (snap.data().items as OrderItem[])
        : order.items || [];
      const liveQtyMap = !isStockOutReason
        ? aggregateMenuQuantities(liveItems)
        : new Map<string, number>();
      const idsToRead = Array.from(new Set([...uniqueMenuIds, ...liveQtyMap.keys()]));

      const menuSnaps = await Promise.all(
        idsToRead.map((id) => tx.get(doc(db, 'menus', id)))
      );

      const updatePayload = {
        status: 'ยกเลิก' as OrderStatus,
        isArchived: true,
        isCancelled: true,
        cancelReason: reason,
        cancelledAt: nowIso,
        updatedAt: nowIso,
      };

      if (snap.exists()) {
        tx.update(orderRef, updatePayload);
      } else {
        tx.set(orderRef, updatePayload, { merge: true });
      }

      menuSnaps.forEach((mSnap, idx) => {
        if (!mSnap.exists()) return;
        const mId = idsToRead[idx];
        const restoreQty = liveQtyMap.get(mId) || 0;
        if (restoreQty <= 0) return;
        const mData = mSnap.data();
        if (!mData.trackStock) return;
        const nextStock = normalizeStockCount(mData.stockCount) + restoreQty;
        tx.update(doc(db, 'menus', mId), {
          stockCount: nextStock,
          isAvailable: nextStock > 0,
          updatedAt: nowIso,
          updatedBy: 'system-stock-restore',
        });
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    throw error;
  }

  // Reconcile / free table associated with this cancelled order
  await freeTableIfNoOtherActiveOrders(order);
}

// Permanently delete a single order document from Firestore (Admin only)
export async function deleteOrder(orderId: string): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  try {
    const snap = await getDoc(orderRef);
    const orderData = snap.exists() ? ({ id: snap.id, ...snap.data() } as Order) : null;
    await deleteDoc(orderRef);
    if (orderData) {
      await freeTableIfNoOtherActiveOrders(orderData);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orders/${orderId}`);
    throw error;
  }
}

// Clear order history for Admin (supports all orders, only completed/cancelled, or only active test orders)
export async function clearOrdersHistory(options: {
  scope: 'all' | 'archived_and_cancelled' | 'active_only';
  resetCustomerPoints?: boolean;
}): Promise<{ deletedOrdersCount: number; resetCustomersCount: number }> {
  try {
    const ordersSnap = await getDocs(collection(db, 'orders'));
    const orderDocsToDelete: string[] = [];

    ordersSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const status = normalizeOrderStatus(data.status);
      const isArchived = Boolean(data.isArchived || status === 'ส่งแล้ว' || status === 'เช็คบิล');
      const isCancelled = Boolean(data.isCancelled || status === 'ยกเลิก');

      if (options.scope === 'all') {
        orderDocsToDelete.push(docSnap.id);
      } else if (options.scope === 'archived_and_cancelled') {
        if (isArchived || isCancelled) {
          orderDocsToDelete.push(docSnap.id);
        }
      } else if (options.scope === 'active_only') {
        if (!isArchived && !isCancelled) {
          orderDocsToDelete.push(docSnap.id);
        }
      }
    });

    // Delete in parallel chunks of 20
    const chunkSize = 20;
    for (let i = 0; i < orderDocsToDelete.length; i += chunkSize) {
      const chunk = orderDocsToDelete.slice(i, i + chunkSize);
      await Promise.all(chunk.map((id) => deleteDoc(doc(db, 'orders', id))));
    }

    let resetCustomersCount = 0;
    if (options.resetCustomerPoints) {
      const custSnap = await getDocs(collection(db, 'customers'));
      const custIds: string[] = [];
      custSnap.forEach((docSnap) => {
        custIds.push(docSnap.id);
      });
      for (let i = 0; i < custIds.length; i += chunkSize) {
        const chunk = custIds.slice(i, i + chunkSize);
        await Promise.all(chunk.map((id) => deleteDoc(doc(db, 'customers', id))));
      }
      resetCustomersCount = custIds.length;
    }

    // If active orders were wiped, free stale order-locked tables as well
    if (options.scope === 'all' || options.scope === 'active_only') {
      try {
        const tableDocRef = doc(db, 'settings', 'tables');
        const tableSnap = await getDoc(tableDocRef);
        if (tableSnap.exists() && Array.isArray(tableSnap.data().tables)) {
          const remainingOrdersSnap = await getDocs(collection(db, 'orders'));
          const remainingOrders: Order[] = remainingOrdersSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Order, 'id'>),
          }));
          await reconcileTablesWithOrders(tableSnap.data().tables as RestaurantTable[], remainingOrders);
        }
      } catch (tblErr) {
        console.warn('Reconcile tables after clearOrdersHistory warning:', tblErr);
      }
    }

    return {
      deletedOrdersCount: orderDocsToDelete.length,
      resetCustomersCount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'orders');
    throw error;
  }
}

// Query customer rewards eligibility by phone for checkout display
export async function getCustomerRewardsByPhone(rawPhone: string): Promise<{
  phone: string;
  orderCount: number;
  availableCoke: number;
  freeDishes: Array<{ name: string; available: number }>;
  allRewardsSummary: string[];
}> {
  const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
  if (!cleanPhone) {
    return { phone: '', orderCount: 0, availableCoke: 0, freeDishes: [], allRewardsSummary: [] };
  }
  try {
    const custRef = doc(db, 'customers', cleanPhone);
    const snap = await getDoc(custRef);
    if (!snap.exists()) {
      return { phone: cleanPhone, orderCount: 0, availableCoke: 0, freeDishes: [], allRewardsSummary: [] };
    }
    const data = snap.data();
    const orderCount = Number(data.orderCount) || 0;
    const totalCokeEarned = Math.floor(orderCount / 20);
    const redeemedCoke = Number(data.redeemedCoke) || 0;
    const availableCoke = Math.max(0, totalCokeEarned - redeemedCoke);

    const itemCounts = (data.itemCounts || {}) as Record<string, number>;
    const redeemedItems = (data.redeemedItems || {}) as Record<string, number>;
    const freeDishes: Array<{ name: string; available: number }> = [];

    Object.entries(itemCounts).forEach(([name, count]) => {
      const earned = Math.floor(count / 10);
      const used = redeemedItems[name] || 0;
      const avail = Math.max(0, earned - used);
      if (avail > 0) {
        freeDishes.push({ name, available: avail });
      }
    });

    const allRewardsSummary: string[] = [];
    if (availableCoke > 0) {
      allRewardsSummary.push(`ฟรีน้ำโค้ก ${availableCoke} ขวด (สะสมครบ 20 ออเดอร์)`);
    }
    freeDishes.forEach((d) => {
      allRewardsSummary.push(`ฟรี "${d.name}" ${d.available} ออเดอร์ (สะสมครบ 10 ออเดอร์)`);
    });

    return {
      phone: cleanPhone,
      orderCount,
      availableCoke,
      freeDishes,
      allRewardsSummary,
    };
  } catch (err) {
    console.warn('Could not query customer rewards:', err);
    return { phone: cleanPhone, orderCount: 0, availableCoke: 0, freeDishes: [], allRewardsSummary: [] };
  }
}

// Helper: Extract numeric/raw table identifier from an Order (returns '' for takeaway/delivery/pickup)
export function extractOrderTableIdentifier(
  order: Pick<Order, 'tableNumber' | 'customerName' | 'address' | 'deliveryType'>
): string {
  if (
    order.deliveryType === 'สั่งกลับบ้าน' ||
    order.deliveryType === 'นัดรับอาหาร' ||
    order.deliveryType === 'ส่งอาหารที่บ้าน' ||
    Boolean(order.deliveryType && order.deliveryType.includes('ส่ง'))
  ) {
    return '';
  }
  let rawNum = '';
  if (order.tableNumber !== undefined && order.tableNumber !== null && String(order.tableNumber).trim() !== '') {
    rawNum = String(order.tableNumber).replace(/^โต๊ะ(?:ที่)?\s*/i, '').trim();
  }
  if (!rawNum && order.customerName) {
    const m = order.customerName.match(/โต๊ะ(?:ที่)?\s*(\d+)/i);
    if (m) rawNum = m[1];
  }
  if (!rawNum && order.address) {
    const m = order.address.match(/โต๊ะ(?:ที่)?\s*(\d+)/i);
    if (m) rawNum = m[1];
  }
  return rawNum;
}

// Helper: Determine whether an order currently holds a table (active dine-in before checkout/cancel)
export function isOrderHoldingTable(order: Order): boolean {
  const normStatus = normalizeOrderStatus(order.status);
  if (order.isCancelled || normStatus === 'ยกเลิก' || normStatus === 'เช็คบิล') {
    return false;
  }
  if (order.deliveryType && order.deliveryType !== 'มาทานที่ร้าน') {
    return false;
  }
  // Pre-v2.22 legacy delivered orders older than 12 hours no longer hold a physical table
  if (normStatus === 'ส่งแล้ว') {
    const refIso = order.updatedAt || order.createdAt;
    const ageHours = refIso ? (Date.now() - new Date(refIso).getTime()) / (1000 * 60 * 60) : 999;
    if (isNaN(ageHours) || ageHours > 12) {
      return false;
    }
  }
  const hasTable = extractOrderTableIdentifier(order) !== '';
  return hasTable && (order.deliveryType === 'มาทานที่ร้าน' || (order.tableNumber !== undefined && order.tableNumber !== null));
}

// Helper: Find the newest active (non-checked-out, non-cancelled) dine-in order for a given table number
export function findActiveOrderForTable(
  orders: Order[],
  tableNumber: number | string | null | undefined
): Order | null {
  if (tableNumber === null || tableNumber === undefined || String(tableNumber).trim() === '') {
    return null;
  }
  const targetRaw = String(tableNumber).replace(/^โต๊ะ(?:ที่)?\s*/i, '').trim();
  const targetNum = parseInt(targetRaw, 10);
  const targetNorm = !isNaN(targetNum) ? String(targetNum) : targetRaw;
  if (!targetNorm) return null;

  const matching = orders.filter((ord) => {
    if (!isOrderHoldingTable(ord)) return false;
    const raw = extractOrderTableIdentifier(ord);
    if (!raw) return false;
    const parsed = parseInt(raw, 10);
    const norm = !isNaN(parsed) ? String(parsed) : raw;
    return norm === targetNorm;
  });

  if (matching.length === 0) return null;
  matching.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return matching[0];
}

// Reconcile occupied tables with live orders atomically via Transaction so table count is never overwritten
export async function reconcileTablesWithOrders(
  _tables: RestaurantTable[],
  orders: Order[]
): Promise<boolean> {
  const activeTableKeys = new Set<string>();
  for (const ord of orders) {
    if (!isOrderHoldingTable(ord)) continue;
    const rawNum = extractOrderTableIdentifier(ord);
    if (rawNum) {
      activeTableKeys.add(rawNum);
      const parsed = parseInt(rawNum, 10);
      if (!isNaN(parsed)) {
        activeTableKeys.add(String(parsed));
      }
    }
  }

  try {
    const tableDocRef = doc(db, 'settings', 'tables');
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(tableDocRef);
      if (!snap.exists() || !Array.isArray(snap.data().tables) || snap.data().tables.length === 0) {
        return false;
      }
      const currentTables = snap.data().tables as RestaurantTable[];
      const nowIso = new Date().toISOString();
      let hasChanges = false;

      const updated = currentTables.map((t) => {
        if (!t.isOccupied) return t;
        // Respect explicit manual locks toggled by Admin
        if (t.occupiedSource === 'manual') return t;

        const numKey = String(t.number);
        const nameKey = t.name.replace(/^โต๊ะ(?:ที่)?\s*/i, '').trim();
        const hasActiveOrder = activeTableKeys.has(numKey) || (nameKey && activeTableKeys.has(nameKey));

        if (!hasActiveOrder) {
          hasChanges = true;
          const { occupiedSource: _prev, ...rest } = t;
          return { ...rest, isOccupied: false, updatedAt: nowIso };
        }
        return t;
      });

      if (!hasChanges) return false;
      tx.set(tableDocRef, { tables: updated, updatedAt: nowIso }, { merge: true });
      return true;
    });
  } catch (err) {
    console.warn('Reconcile stale tables warning:', err);
    return false;
  }
}

// Helper: Extract table number from order & set table status to available (false) if no other active order occupies it
async function freeTableIfNoOtherActiveOrders(order: Order): Promise<void> {
  const rawNum = extractOrderTableIdentifier(order);
  if (!rawNum) return;

  try {
    const parsedNum = parseInt(rawNum, 10);
    const ordersSnap = await getDocs(collection(db, 'orders'));
    let stillOccupiedByOther = false;
    ordersSnap.forEach((d) => {
      if (d.id === order.id) return;
      const other = { id: d.id, ...(d.data() as Omit<Order, 'id'>) };
      if (!isOrderHoldingTable(other)) return;
      const otherRaw = extractOrderTableIdentifier(other);
      const otherParsed = parseInt(otherRaw, 10);
      if (otherRaw === rawNum || (!isNaN(parsedNum) && otherParsed === parsedNum)) {
        stillOccupiedByOther = true;
      }
    });

    if (!stillOccupiedByOther) {
      await freeTableForCheckedOutOrder(order);
    }
  } catch {
    await freeTableForCheckedOutOrder(order);
  }
}

// Helper: Extract table number from order & set table status to available (false) via Transaction
async function freeTableForCheckedOutOrder(order: Order): Promise<void> {
  const rawNum = extractOrderTableIdentifier(order);
  if (!rawNum) return;

  try {
    const parsedNum = parseInt(rawNum, 10);
    const tableDocRef = doc(db, 'settings', 'tables');
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(tableDocRef);
      if (!snap.exists() || !Array.isArray(snap.data().tables) || snap.data().tables.length === 0) {
        return;
      }
      const currentTables = snap.data().tables as RestaurantTable[];
      const nowIso = new Date().toISOString();
      let changed = false;

      const updated = currentTables.map((t) => {
        if (
          (!isNaN(parsedNum) && t.number === parsedNum) ||
          t.name === `โต๊ะ ${rawNum}` ||
          t.name === rawNum ||
          t.id === `table_${rawNum}` ||
          t.id === `table_${parsedNum}`
        ) {
          changed = true;
          const { occupiedSource: _prev, ...rest } = t;
          return { ...rest, isOccupied: false, updatedAt: nowIso };
        }
        return t;
      });

      if (changed) {
        tx.set(tableDocRef, { tables: updated, updatedAt: nowIso }, { merge: true });
      }
    });
  } catch (err) {
    console.warn('Auto free table on checkout error:', err);
  }
}

// Order status linear index for forward-only progression
const ORDER_STEP_INDEX: Record<OrderStatus, number> = {
  'รับออเดอร์': 0,
  'กำลังทำ': 1,
  'ส่งออเดอร์': 2,
  'กำลังส่ง': 2,
  'ส่งแล้ว': 3,
  'เช็คบิล': 4,
  'ยกเลิก': 99,
};

export const ORDER_ITEM_STATUS_OPTIONS: OrderItemStatus[] = [
  'รอทำ',
  'กำลังทำ',
  'พร้อมเสิร์ฟ',
  'เสิร์ฟแล้ว',
];

export const ITEM_STEP_INDEX: Record<OrderItemStatus, number> = {
  'รอทำ': 0,
  'กำลังทำ': 1,
  'พร้อมเสิร์ฟ': 2,
  'เสิร์ฟแล้ว': 3,
  'ยกเลิก': 99,
};

export interface OrderItemUpdateResult {
  items: OrderItem[];
  previousOrderStatus: OrderStatus;
  nextOrderStatus: OrderStatus;
  didAdvanceOrderStatus: boolean;
}

export interface CancelOrderItemResult {
  items: OrderItem[];
  cancelledItemName: string;
  newSubtotal: number;
  newTotal: number;
  isWholeOrderCancelled: boolean;
  previousOrderStatus: OrderStatus;
  nextOrderStatus: OrderStatus;
  didAdvanceOrderStatus: boolean;
  didDisableMenu: boolean;
}

export function normalizeOrderItemStatus(raw?: string): OrderItemStatus {
  if (raw === 'ยกเลิก') return 'ยกเลิก';
  if (raw === 'กำลังทำ') return 'กำลังทำ';
  if (raw === 'พร้อมเสิร์ฟ') return 'พร้อมเสิร์ฟ';
  if (raw === 'เสิร์ฟแล้ว') return 'เสิร์ฟแล้ว';
  return 'รอทำ';
}

export function getEffectiveItemStatus(item: OrderItem, orderStatus: OrderStatus): OrderItemStatus {
  if (isOrderItemCancelled(item)) {
    return 'ยกเลิก';
  }
  const norm = normalizeOrderStatus(orderStatus);
  if (norm === 'ส่งแล้ว' || norm === 'เช็คบิล') {
    return 'เสิร์ฟแล้ว';
  }
  return normalizeOrderItemStatus(item.itemStatus);
}

export function computeNextOrderStatusFromItems(
  items: OrderItem[],
  currentOrderStatus: OrderStatus
): OrderStatus {
  const normCurrent = normalizeOrderStatus(currentOrderStatus);
  const currentIdx = ORDER_STEP_INDEX[normCurrent] ?? 0;
  const activeItems = (items || []).filter((it) => !isOrderItemCancelled(it));

  if (
    activeItems.length === 0 ||
    normCurrent === 'เช็คบิล' ||
    normCurrent === 'ยกเลิก' ||
    currentIdx >= 3
  ) {
    return normCurrent;
  }

  let minItemIdx = 3;
  let maxItemIdx = 0;
  for (const it of activeItems) {
    const eff = getEffectiveItemStatus(it, normCurrent);
    const idx = ITEM_STEP_INDEX[eff] ?? 0;
    if (idx < minItemIdx) {
      minItemIdx = idx;
    }
    if (idx > maxItemIdx) {
      maxItemIdx = idx;
    }
  }

  // Strictly forward-only auto-advance for the main order based on active item progress:
  // - If all active items == 'เสิร์ฟแล้ว' (min === 3) -> 'ส่งแล้ว' (step 3)
  // - Else if all active items >= 'พร้อมเสิร์ฟ' (min >= 2) -> 'ส่งออเดอร์' (step 2)
  // - Else if at least 1 active item started (max >= 1) -> 'กำลังทำ' (step 1)
  // - Else -> 'รับออเดอร์' (step 0)
  let derivedStep = 0;
  if (minItemIdx >= 3) {
    derivedStep = 3;
  } else if (minItemIdx >= 2) {
    derivedStep = 2;
  } else if (maxItemIdx >= 1) {
    derivedStep = 1;
  }

  const targetStep = Math.max(currentIdx, derivedStep);
  if (targetStep <= currentIdx) {
    return normCurrent;
  }

  if (targetStep >= 3) return 'ส่งแล้ว';
  if (targetStep === 2) return 'ส่งออเดอร์';
  if (targetStep === 1) return 'กำลังทำ';
  return normCurrent;
}

export function getOrderCompletionSummary(order: Pick<Order, 'items' | 'status'>): {
  totalLines: number;
  completedLines: number;
  readyLines: number;
  cookingLines: number;
  pendingLines: number;
  cancelledLines: number;
  totalDishes: number;
  completedDishes: number;
  cancelledDishes: number;
  isAllCompleted: boolean;
  progressPercent: number;
} {
  const items = Array.isArray(order.items) ? order.items : [];
  let activeLines = 0;
  let completedLines = 0;
  let readyLines = 0;
  let cookingLines = 0;
  let pendingLines = 0;
  let cancelledLines = 0;
  let totalDishes = 0;
  let completedDishes = 0;
  let cancelledDishes = 0;

  for (const item of items) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    if (isOrderItemCancelled(item)) {
      cancelledLines += 1;
      cancelledDishes += qty;
      continue;
    }

    activeLines += 1;
    totalDishes += qty;
    const effective = getEffectiveItemStatus(item, order.status);
    if (effective === 'เสิร์ฟแล้ว') {
      completedLines += 1;
      completedDishes += qty;
    } else if (effective === 'พร้อมเสิร์ฟ') {
      readyLines += 1;
    } else if (effective === 'กำลังทำ') {
      cookingLines += 1;
    } else {
      pendingLines += 1;
    }
  }

  const totalLines = activeLines;
  const isAllCompleted = totalLines > 0 && completedLines === totalLines;
  const progressPercent = totalLines > 0 ? Math.round((completedLines / totalLines) * 100) : 0;

  return {
    totalLines,
    completedLines,
    readyLines,
    cookingLines,
    pendingLines,
    cancelledLines,
    totalDishes,
    completedDishes,
    cancelledDishes,
    isAllCompleted,
    progressPercent,
  };
}

// Record customer loyalty summary helper (reusable across updateOrderStatus & finalizeOrderCheckout)
async function upsertCustomerStatsForOrder(
  order: Pick<Order, 'customerPhone' | 'customerName' | 'address' | 'items'>,
  nowIso: string
): Promise<void> {
  if (!order.customerPhone) return;
  const rawPhone = order.customerPhone.trim();
  const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
  if (!cleanPhone) return;

  const custRef = doc(db, 'customers', cleanPhone);
  const existingSnap = await getDoc(custRef);

  const existingData = existingSnap.exists() ? (existingSnap.data() || {}) : {};
  const currentCount = existingSnap.exists()
    ? Number(existingData.orderCount || 0) + 1
    : 1;

  const currentItemCounts: Record<string, number> = { ...(existingData.itemCounts || {}) };
  if (Array.isArray(order.items)) {
    for (const itm of order.items) {
      if (isOrderItemCancelled(itm)) continue;
      if (itm.name) {
        const q = Number(itm.quantity) || 1;
        currentItemCounts[itm.name] = (currentItemCounts[itm.name] || 0) + q;
      }
    }
  }

  await setDoc(
    custRef,
    {
      name: (order.customerName || '').trim(),
      phone: rawPhone,
      address: (order.address || '').trim(),
      monthYear: getThaiMonthYear(),
      lastOrderMonthYear: getThaiMonthYear(),
      orderCount: currentCount,
      itemCounts: currentItemCounts,
      lastOrderAt: nowIso,
      updatedAt: nowIso,
    },
    { merge: true }
  );
}

// Update individual item status inside an order atomically via Firestore transaction
// Strictly 1-way forward: รอทำ -> กำลังทำ -> พร้อมเสิร์ฟ -> เสิร์ฟแล้ว
// Also automatically advances the main order status forward in real-time based on per-item statuses
export async function updateOrderItemStatus(
  order: Order,
  itemIndex: number,
  nextItemStatus: OrderItemStatus
): Promise<OrderItemUpdateResult> {
  if (nextItemStatus === 'ยกเลิก') {
    throw new Error('กรุณาใช้ปุ่มยกเลิกรายการอาหาร (ของหมด) เพื่อคำนวณยอดใหม่');
  }
  const normalizedTargetItemStatus = normalizeOrderItemStatus(nextItemStatus);
  const targetItemIdx = ITEM_STEP_INDEX[normalizedTargetItemStatus] ?? 0;
  const orderRef = doc(db, 'orders', order.id);
  const nowIso = new Date().toISOString();

  let txResult: {
    items: OrderItem[];
    previousOrderStatus: OrderStatus;
    nextOrderStatus: OrderStatus;
    didAdvanceOrderStatus: boolean;
    customerPhone: string;
    customerName: string;
    address: string;
  };

  try {
    txResult = await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(orderRef);
      const liveData = snap.exists() ? snap.data() : null;

      const currentOrderStatus = normalizeOrderStatus(
        (liveData?.status as string | undefined) || order.status
      );
      const isCancelled = Boolean(liveData?.isCancelled || order.isCancelled || currentOrderStatus === 'ยกเลิก');
      if (isCancelled) {
        throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว ไม่สามารถเปลี่ยนสถานะรายการได้');
      }
      if (currentOrderStatus === 'เช็คบิล') {
        throw new Error('ออเดอร์นี้เช็คบิลเรียบร้อยแล้ว');
      }

      const rawItems = Array.isArray(liveData?.items) ? liveData.items : order.items;
      const currentItems: OrderItem[] = Array.isArray(rawItems)
        ? rawItems.map((it: OrderItem) => ({ ...it }))
        : [];

      if (itemIndex < 0 || itemIndex >= currentItems.length) {
        throw new Error('ไม่พบรายการอาหารที่ต้องการอัปเดต');
      }

      if (isOrderItemCancelled(currentItems[itemIndex])) {
        throw new Error('รายการนี้ถูกยกเลิกแล้ว ไม่สามารถเปลี่ยนสถานะได้');
      }

      const currentItemStatus = getEffectiveItemStatus(currentItems[itemIndex], currentOrderStatus);
      const currentItemIdx = ITEM_STEP_INDEX[currentItemStatus] ?? 0;

      if (targetItemIdx <= currentItemIdx) {
        throw new Error(
          `ไม่อนุญาตให้ย้อนสถานะหรือเลือกสถานะเดิมของรายการอาหาร (จาก "${currentItemStatus}" ไป "${normalizedTargetItemStatus}")`
        );
      }

      currentItems[itemIndex] = {
        ...currentItems[itemIndex],
        itemStatus: normalizedTargetItemStatus,
      };

      const nextOrderStatus = computeNextOrderStatusFromItems(currentItems, currentOrderStatus);
      const didAdvanceOrderStatus = nextOrderStatus !== currentOrderStatus;

      const updatePayload: Record<string, any> = {
        items: currentItems,
        updatedAt: nowIso,
      };

      if (
        (normalizedTargetItemStatus === 'กำลังทำ' || nextOrderStatus === 'กำลังทำ') &&
        !liveData?.cookingStartedAt &&
        !order.cookingStartedAt
      ) {
        updatePayload.cookingStartedAt = nowIso;
      }

      if (
        (nextOrderStatus === 'ส่งออเดอร์' || nextOrderStatus === 'ส่งแล้ว') &&
        !liveData?.readyAt &&
        !order.readyAt
      ) {
        updatePayload.readyAt = nowIso;
      }

      if (didAdvanceOrderStatus) {
        updatePayload.status = nextOrderStatus;
        if (nextOrderStatus === 'ส่งแล้ว') {
          updatePayload.isArchived = true;
        }
      }

      transaction.update(orderRef, updatePayload);

      return {
        items: currentItems,
        previousOrderStatus: currentOrderStatus,
        nextOrderStatus,
        didAdvanceOrderStatus,
        customerPhone: String(liveData?.customerPhone ?? order.customerPhone ?? ''),
        customerName: String(liveData?.customerName ?? order.customerName ?? ''),
        address: String(liveData?.address ?? order.address ?? ''),
      };
    });

    if (
      txResult.didAdvanceOrderStatus &&
      txResult.nextOrderStatus === 'ส่งแล้ว' &&
      txResult.previousOrderStatus !== 'ส่งแล้ว'
    ) {
      await upsertCustomerStatsForOrder(
        {
          customerPhone: txResult.customerPhone,
          customerName: txResult.customerName,
          address: txResult.address,
          items: txResult.items,
        },
        nowIso
      );
    }

    return {
      items: txResult.items,
      previousOrderStatus: txResult.previousOrderStatus,
      nextOrderStatus: txResult.nextOrderStatus,
      didAdvanceOrderStatus: txResult.didAdvanceOrderStatus,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('ไม่อนุญาตให้ย้อนสถานะ') ||
        error.message.includes('ถูกยกเลิก') ||
        error.message.includes('เช็คบิล') ||
        error.message.includes('ไม่พบรายการ'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    return {
      items: order.items,
      previousOrderStatus: normalizeOrderStatus(order.status),
      nextOrderStatus: normalizeOrderStatus(order.status),
      didAdvanceOrderStatus: false,
    };
  }
}

// Mark all active items inside an order forward to a target status (e.g. 'เสิร์ฟแล้ว') & advance main order status atomically
export async function markAllOrderItemsStatus(
  order: Order,
  targetItemStatus: OrderItemStatus = 'เสิร์ฟแล้ว'
): Promise<OrderItemUpdateResult> {
  if (targetItemStatus === 'ยกเลิก') {
    throw new Error('ไม่รองรับการยกเลิกทุกรายการผ่านคำสั่งนี้');
  }
  const normalizedTarget = normalizeOrderItemStatus(targetItemStatus);
  const targetIdx = ITEM_STEP_INDEX[normalizedTarget] ?? 3;
  const orderRef = doc(db, 'orders', order.id);
  const nowIso = new Date().toISOString();

  let txResult: {
    items: OrderItem[];
    previousOrderStatus: OrderStatus;
    nextOrderStatus: OrderStatus;
    didAdvanceOrderStatus: boolean;
    customerPhone: string;
    customerName: string;
    address: string;
  };

  try {
    txResult = await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(orderRef);
      const liveData = snap.exists() ? snap.data() : null;

      const currentOrderStatus = normalizeOrderStatus(
        (liveData?.status as string | undefined) || order.status
      );
      const isCancelled = Boolean(liveData?.isCancelled || order.isCancelled || currentOrderStatus === 'ยกเลิก');
      if (isCancelled) {
        throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว ไม่สามารถเปลี่ยนสถานะรายการได้');
      }
      if (currentOrderStatus === 'เช็คบิล') {
        throw new Error('ออเดอร์นี้เช็คบิลเรียบร้อยแล้ว');
      }

      const rawItems = Array.isArray(liveData?.items) ? liveData.items : order.items;
      const currentItems: OrderItem[] = Array.isArray(rawItems) ? rawItems : [];
      const updatedItems: OrderItem[] = currentItems.map((it) => {
        if (isOrderItemCancelled(it)) {
          return it;
        }
        const eff = getEffectiveItemStatus(it, currentOrderStatus);
        const curIdx = ITEM_STEP_INDEX[eff] ?? 0;
        if (curIdx >= targetIdx) {
          return { ...it, itemStatus: eff };
        }
        return { ...it, itemStatus: normalizedTarget };
      });

      const nextOrderStatus = computeNextOrderStatusFromItems(updatedItems, currentOrderStatus);
      const didAdvanceOrderStatus = nextOrderStatus !== currentOrderStatus;

      const updatePayload: Record<string, any> = {
        items: updatedItems,
        updatedAt: nowIso,
      };

      if (
        (normalizedTarget === 'กำลังทำ' || nextOrderStatus === 'กำลังทำ') &&
        !liveData?.cookingStartedAt &&
        !order.cookingStartedAt
      ) {
        updatePayload.cookingStartedAt = nowIso;
      }

      if (
        (nextOrderStatus === 'ส่งออเดอร์' || nextOrderStatus === 'ส่งแล้ว') &&
        !liveData?.readyAt &&
        !order.readyAt
      ) {
        updatePayload.readyAt = nowIso;
      }

      if (didAdvanceOrderStatus) {
        updatePayload.status = nextOrderStatus;
        if (nextOrderStatus === 'ส่งแล้ว') {
          updatePayload.isArchived = true;
        }
      }

      transaction.update(orderRef, updatePayload);

      return {
        items: updatedItems,
        previousOrderStatus: currentOrderStatus,
        nextOrderStatus,
        didAdvanceOrderStatus,
        customerPhone: String(liveData?.customerPhone ?? order.customerPhone ?? ''),
        customerName: String(liveData?.customerName ?? order.customerName ?? ''),
        address: String(liveData?.address ?? order.address ?? ''),
      };
    });

    if (
      txResult.didAdvanceOrderStatus &&
      txResult.nextOrderStatus === 'ส่งแล้ว' &&
      txResult.previousOrderStatus !== 'ส่งแล้ว'
    ) {
      await upsertCustomerStatsForOrder(
        {
          customerPhone: txResult.customerPhone,
          customerName: txResult.customerName,
          address: txResult.address,
          items: txResult.items,
        },
        nowIso
      );
    }

    return {
      items: txResult.items,
      previousOrderStatus: txResult.previousOrderStatus,
      nextOrderStatus: txResult.nextOrderStatus,
      didAdvanceOrderStatus: txResult.didAdvanceOrderStatus,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('ถูกยกเลิก') || error.message.includes('เช็คบิล'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    return {
      items: order.items,
      previousOrderStatus: normalizeOrderStatus(order.status),
      nextOrderStatus: normalizeOrderStatus(order.status),
      didAdvanceOrderStatus: false,
    };
  }
}

// Cancel a single item inside an active order (e.g. sudden ingredient stock-out)
// Automatically recalculates subtotal/totalAmount/estimatedPrepMinutes, optionally marks menu sold-out,
// and either auto-cancels the whole order if no active items remain or advances main order status.
export async function cancelOrderItem(params: {
  order: Order;
  itemIndex: number;
  reason?: string;
  markMenuUnavailable?: boolean;
}): Promise<CancelOrderItemResult> {
  const { order, itemIndex, reason = 'ของหมดกระทันหัน', markMenuUnavailable = false } = params;
  const cleanReason = (reason || 'ของหมดกระทันหัน').trim().slice(0, 120);
  const orderRef = doc(db, 'orders', order.id);
  const nowIso = new Date().toISOString();

  const txResult = await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(orderRef);
    const liveData = snap.exists() ? snap.data() : null;

    const currentOrderStatus = normalizeOrderStatus(
      (liveData?.status as string | undefined) || order.status
    );
    if (Boolean(liveData?.isCancelled || order.isCancelled || currentOrderStatus === 'ยกเลิก')) {
      throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว');
    }
    if (currentOrderStatus === 'เช็คบิล') {
      throw new Error('ออเดอร์นี้เช็คบิลเรียบร้อยแล้ว ไม่สามารถยกเลิกรายการได้');
    }

    const rawItems = Array.isArray(liveData?.items) ? liveData.items : order.items;
    const currentItems: OrderItem[] = Array.isArray(rawItems)
      ? rawItems.map((it: OrderItem) => ({ ...it }))
      : [];

    if (itemIndex < 0 || itemIndex >= currentItems.length) {
      throw new Error('ไม่พบรายการอาหารที่ต้องการยกเลิก');
    }
    if (isOrderItemCancelled(currentItems[itemIndex])) {
      throw new Error('รายการอาหารนี้ถูกยกเลิกไปแล้ว');
    }

    const targetItem = currentItems[itemIndex];
    const targetMenuRef =
      targetItem.menuId && !targetItem.menuId.startsWith('custom_')
        ? doc(db, 'menus', targetItem.menuId)
        : null;
    const menuSnap = targetMenuRef ? await transaction.get(targetMenuRef) : null;

    currentItems[itemIndex] = {
      ...targetItem,
      itemStatus: 'ยกเลิก',
      isCancelled: true,
      cancelledAt: nowIso,
      cancelReason: cleanReason,
    };

    const activeItems = currentItems.filter((it) => !isOrderItemCancelled(it));
    const cancelledItemsCount = currentItems.length - activeItems.length;
    const deliveryFee = Math.max(0, Number(liveData?.deliveryFee ?? order.deliveryFee) || 0);

    let updatedMenuInsideTx = false;
    let disabledMenuInsideTx = false;
    if (menuSnap && menuSnap.exists() && targetMenuRef) {
      const mData = menuSnap.data();
      if (markMenuUnavailable) {
        transaction.update(targetMenuRef, {
          ...(mData.trackStock ? { stockCount: 0 } : {}),
          isAvailable: false,
          updatedAt: nowIso,
          updatedBy: 'admin-stockout-cancel',
        });
        updatedMenuInsideTx = true;
        disabledMenuInsideTx = mData.isAvailable !== false;
      } else if (mData.trackStock && !/หมด/.test(cleanReason)) {
        const nextStock = normalizeStockCount(mData.stockCount) + Math.max(1, Number(targetItem.quantity) || 1);
        transaction.update(targetMenuRef, {
          stockCount: nextStock,
          isAvailable: nextStock > 0,
          updatedAt: nowIso,
          updatedBy: 'system-stock-restore',
        });
        updatedMenuInsideTx = true;
      }
    }

    if (activeItems.length === 0) {
      transaction.update(orderRef, {
        items: currentItems,
        subtotal: 0,
        totalAmount: 0,
        estimatedPrepMinutes: 0,
        cancelledItemsCount,
        status: 'ยกเลิก' as OrderStatus,
        isCancelled: true,
        isArchived: true,
        cancelledAt: nowIso,
        cancelReason: `ยกเลิกรายการทั้งหมด (${cleanReason})`,
        updatedAt: nowIso,
      });

      return {
        items: currentItems,
        targetMenuId: targetItem.menuId,
        cancelledItemName: targetItem.name,
        newSubtotal: 0,
        newTotal: 0,
        isWholeOrderCancelled: true,
        previousOrderStatus: currentOrderStatus,
        nextOrderStatus: 'ยกเลิก' as OrderStatus,
        didAdvanceOrderStatus: true,
        updatedMenuInsideTx,
        disabledMenuInsideTx,
        customerPhone: String(liveData?.customerPhone ?? order.customerPhone ?? ''),
        customerName: String(liveData?.customerName ?? order.customerName ?? ''),
        address: String(liveData?.address ?? order.address ?? ''),
      };
    }

    const newSubtotal = activeItems.reduce(
      (sum, it) => sum + (Number(it.price) || 0) * Math.max(1, Number(it.quantity) || 1),
      0
    );
    const newTotal = newSubtotal + deliveryFee;
    const nextEstimatedPrep = estimateOrderPrepMinutes(activeItems);
    const nextOrderStatus = computeNextOrderStatusFromItems(currentItems, currentOrderStatus);
    const didAdvanceOrderStatus = nextOrderStatus !== currentOrderStatus;

    const updatePayload: Record<string, any> = {
      items: currentItems,
      subtotal: newSubtotal,
      totalAmount: newTotal,
      estimatedPrepMinutes: nextEstimatedPrep,
      cancelledItemsCount,
      updatedAt: nowIso,
    };

    if (
      (nextOrderStatus === 'ส่งออเดอร์' || nextOrderStatus === 'ส่งแล้ว') &&
      !liveData?.readyAt &&
      !order.readyAt
    ) {
      updatePayload.readyAt = nowIso;
    }

    if (didAdvanceOrderStatus) {
      updatePayload.status = nextOrderStatus;
      if (nextOrderStatus === 'ส่งแล้ว') {
        updatePayload.isArchived = true;
      }
    }

    transaction.update(orderRef, updatePayload);

    return {
      items: currentItems,
      targetMenuId: targetItem.menuId,
      cancelledItemName: targetItem.name,
      newSubtotal,
      newTotal,
      isWholeOrderCancelled: false,
      previousOrderStatus: currentOrderStatus,
      nextOrderStatus,
      didAdvanceOrderStatus,
      updatedMenuInsideTx,
      disabledMenuInsideTx,
      customerPhone: String(liveData?.customerPhone ?? order.customerPhone ?? ''),
      customerName: String(liveData?.customerName ?? order.customerName ?? ''),
      address: String(liveData?.address ?? order.address ?? ''),
    };
  });

  let didDisableMenu = Boolean(txResult.disabledMenuInsideTx);
  if (
    !txResult.updatedMenuInsideTx &&
    markMenuUnavailable &&
    txResult.targetMenuId &&
    !txResult.targetMenuId.startsWith('custom_')
  ) {
    try {
      const menuSnap = await getDoc(doc(db, 'menus', txResult.targetMenuId));
      if (menuSnap.exists() && menuSnap.data()?.isAvailable !== false) {
        await updateMenuItem(txResult.targetMenuId, {
          isAvailable: false,
          ...(menuSnap.data()?.trackStock ? { stockCount: 0 } : {}),
          updatedBy: 'admin-stockout-cancel',
        });
        didDisableMenu = true;
      }
    } catch (menuErr) {
      console.warn('Could not mark menu unavailable after item cancellation:', menuErr);
    }
  }

  if (txResult.isWholeOrderCancelled) {
    await freeTableIfNoOtherActiveOrders(order);
  } else if (
    txResult.didAdvanceOrderStatus &&
    txResult.nextOrderStatus === 'ส่งแล้ว' &&
    txResult.previousOrderStatus !== 'ส่งแล้ว'
  ) {
    await upsertCustomerStatsForOrder(
      {
        customerPhone: txResult.customerPhone,
        customerName: txResult.customerName,
        address: txResult.address,
        items: txResult.items,
      },
      nowIso
    );
  }

  return {
    items: txResult.items,
    cancelledItemName: txResult.cancelledItemName,
    newSubtotal: txResult.newSubtotal,
    newTotal: txResult.newTotal,
    isWholeOrderCancelled: txResult.isWholeOrderCancelled,
    previousOrderStatus: txResult.previousOrderStatus,
    nextOrderStatus: txResult.nextOrderStatus,
    didAdvanceOrderStatus: txResult.didAdvanceOrderStatus,
    didDisableMenu,
  };
}

export interface UpdateOrderLineItemResult {
  items: OrderItem[];
  newSubtotal: number;
  newTotal: number;
  previousItemName: string;
  updatedItemName: string;
  didSwapMenu: boolean;
}

// Edit or swap a single menu line item inside an order (quantity, unit price, name, or switch to another menu)
// Atomically restores stock on the old menu item (if swapped/decreased) and deducts from the new menu item.
export async function updateOrderLineItem(params: {
  order: Order;
  itemIndex: number;
  replacementMenu?: {
    menuId: string;
    name: string;
    price: number;
    prepTimeMinutes?: number;
  };
  nextName?: string;
  nextPrice?: number;
  nextQuantity?: number;
}): Promise<UpdateOrderLineItemResult> {
  const { order, itemIndex, replacementMenu, nextName, nextPrice, nextQuantity } = params;
  const orderRef = doc(db, 'orders', order.id);
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(orderRef);
      if (!snap.exists()) {
        throw new Error('ไม่พบออเดอร์นี้ในระบบ');
      }

      const liveData = snap.data() || {};
      const currentOrderStatus = normalizeOrderStatus(
        (liveData.status as string | undefined) || order.status
      );
      if (Boolean(liveData.isCancelled || order.isCancelled || currentOrderStatus === 'ยกเลิก')) {
        throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว ไม่สามารถแก้ไขรายการเมนูได้');
      }
      if (currentOrderStatus === 'เช็คบิล') {
        throw new Error('ออเดอร์นี้เช็คบิลเรียบร้อยแล้ว ไม่สามารถแก้ไขรายการเมนูได้');
      }

      const rawItems = Array.isArray(liveData.items) ? liveData.items : order.items;
      const currentItems: OrderItem[] = Array.isArray(rawItems)
        ? rawItems.map((it: OrderItem) => ({ ...it }))
        : [];

      if (itemIndex < 0 || itemIndex >= currentItems.length) {
        throw new Error('ไม่พบรายการอาหารที่ต้องการแก้ไข');
      }

      const oldItem = currentItems[itemIndex];
      if (isOrderItemCancelled(oldItem)) {
        throw new Error('รายการนี้ถูกยกเลิกแล้ว กรุณาเพิ่มเป็นรายการใหม่แทน');
      }

      const oldQty = Math.max(1, Math.round(Number(oldItem.quantity) || 1));
      const newQty = Math.max(1, Math.round(Number(nextQuantity ?? oldQty) || 1));
      const didSwapMenu = Boolean(replacementMenu && replacementMenu.menuId !== oldItem.menuId);
      const targetMenuId = replacementMenu ? replacementMenu.menuId : oldItem.menuId;
      const targetName = (
        replacementMenu
          ? replacementMenu.name
          : typeof nextName === 'string' && nextName.trim()
          ? nextName.trim()
          : oldItem.name
      ).slice(0, 120);
      const targetPrice = Math.max(
        0,
        Number(
          typeof nextPrice === 'number' && Number.isFinite(nextPrice)
            ? nextPrice
            : replacementMenu
            ? replacementMenu.price
            : oldItem.price
        ) || 0
      );
      const targetPrepTime =
        replacementMenu?.prepTimeMinutes !== undefined
          ? replacementMenu.prepTimeMinutes
          : oldItem.prepTimeMinutes;

      const oldMenuRef =
        oldItem.menuId && !oldItem.menuId.startsWith('custom_')
          ? doc(db, 'menus', oldItem.menuId)
          : null;
      const newMenuRef =
        didSwapMenu && targetMenuId && !targetMenuId.startsWith('custom_')
          ? doc(db, 'menus', targetMenuId)
          : null;

      // Read all involved menu documents BEFORE performing writes inside the transaction
      const shouldReadOldMenu = Boolean(oldMenuRef && (didSwapMenu || newQty !== oldQty));
      const oldMenuSnap = shouldReadOldMenu && oldMenuRef ? await transaction.get(oldMenuRef) : null;
      const newMenuSnap = newMenuRef ? await transaction.get(newMenuRef) : null;

      const menuUpdates: Array<{ ref: ReturnType<typeof doc>; data: Record<string, any> }> = [];

      if (!didSwapMenu) {
        const deltaQty = newQty - oldQty;
        if (deltaQty !== 0 && oldMenuSnap && oldMenuSnap.exists() && oldMenuRef) {
          const mData = oldMenuSnap.data();
          if (mData.trackStock) {
            if (deltaQty > 0) {
              const calc = computeStockAfterOrder(
                {
                  name: String(mData.name || targetName),
                  isAvailable: mData.isAvailable !== false,
                  trackStock: true,
                  stockCount: typeof mData.stockCount === 'number' ? mData.stockCount : 0,
                },
                deltaQty
              );
              if (calc.shouldUpdate) {
                menuUpdates.push({
                  ref: oldMenuRef,
                  data: {
                    stockCount: calc.nextStockCount,
                    isAvailable: calc.nextIsAvailable,
                    updatedAt: nowIso,
                    updatedBy: calc.autoClosed ? 'system-stock-auto-close' : 'admin-order-item-edit',
                  },
                });
              }
            } else {
              const restored = normalizeStockCount(mData.stockCount) + Math.abs(deltaQty);
              menuUpdates.push({
                ref: oldMenuRef,
                data: {
                  stockCount: restored,
                  isAvailable: restored > 0,
                  updatedAt: nowIso,
                  updatedBy: 'admin-order-item-restore',
                },
              });
            }
          }
        }
      } else {
        if (oldMenuSnap && oldMenuSnap.exists() && oldMenuRef) {
          const oldM = oldMenuSnap.data();
          if (oldM.trackStock) {
            const restoredOld = normalizeStockCount(oldM.stockCount) + oldQty;
            menuUpdates.push({
              ref: oldMenuRef,
              data: {
                stockCount: restoredOld,
                isAvailable: restoredOld > 0,
                updatedAt: nowIso,
                updatedBy: 'admin-order-swap-restore',
              },
            });
          }
        }
        if (newMenuSnap && newMenuSnap.exists() && newMenuRef) {
          const newM = newMenuSnap.data();
          const calc = computeStockAfterOrder(
            {
              name: String(newM.name || targetName),
              isAvailable: newM.isAvailable !== false,
              trackStock: Boolean(newM.trackStock),
              stockCount: typeof newM.stockCount === 'number' ? newM.stockCount : 0,
            },
            newQty
          );
          if (calc.shouldUpdate) {
            menuUpdates.push({
              ref: newMenuRef,
              data: {
                stockCount: calc.nextStockCount,
                isAvailable: calc.nextIsAvailable,
                updatedAt: nowIso,
                updatedBy: calc.autoClosed ? 'system-stock-auto-close' : 'admin-order-swap-deduct',
              },
            });
          }
        }
      }

      const updatedItem: OrderItem = {
        ...oldItem,
        menuId: targetMenuId,
        name: targetName,
        price: targetPrice,
        quantity: newQty,
        itemStatus: didSwapMenu ? 'รอทำ' : oldItem.itemStatus || 'รอทำ',
      };
      if (typeof targetPrepTime === 'number' && targetPrepTime > 0) {
        updatedItem.prepTimeMinutes = Math.max(1, Math.min(180, Math.round(targetPrepTime)));
      }

      currentItems[itemIndex] = updatedItem;

      const activeItems = currentItems.filter((it) => !isOrderItemCancelled(it));
      const newSubtotal = activeItems.reduce(
        (sum, it) => sum + (Number(it.price) || 0) * Math.max(1, Number(it.quantity) || 1),
        0
      );
      const deliveryFee = Math.max(0, Number(liveData.deliveryFee ?? order.deliveryFee) || 0);
      const newTotal = newSubtotal + deliveryFee;
      const estimatedPrepMinutes = estimateOrderPrepMinutes(activeItems);

      transaction.update(orderRef, {
        items: currentItems,
        subtotal: newSubtotal,
        totalAmount: newTotal,
        estimatedPrepMinutes,
        cancelledItemsCount: currentItems.length - activeItems.length,
        updatedAt: nowIso,
      });

      menuUpdates.forEach((mu) => transaction.update(mu.ref, mu.data));

      return {
        items: currentItems,
        newSubtotal,
        newTotal,
        previousItemName: oldItem.name,
        updatedItemName: targetName,
        didSwapMenu,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('สินค้าหมด') ||
        error.message.includes('สต๊อก') ||
        error.message.includes('ถูกยกเลิก') ||
        error.message.includes('เช็คบิล') ||
        error.message.includes('ไม่พบ'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    throw error;
  }
}

export interface RemoveOrderLineItemResult {
  items: OrderItem[];
  removedItemName: string;
  newSubtotal: number;
  newTotal: number;
  isWholeOrderCancelled: boolean;
}

// Permanently remove a menu line item from an active order (e.g. customer changed mind before prep)
// Restores tracked stock cleanly; if no active items remain, cancels the whole order and frees any table.
export async function removeOrderLineItem(params: {
  order: Order;
  itemIndex: number;
}): Promise<RemoveOrderLineItemResult> {
  const { order, itemIndex } = params;
  const orderRef = doc(db, 'orders', order.id);
  const nowIso = new Date().toISOString();

  try {
    const txResult = await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(orderRef);
      if (!snap.exists()) {
        throw new Error('ไม่พบออเดอร์นี้ในระบบ');
      }

      const liveData = snap.data() || {};
      const currentOrderStatus = normalizeOrderStatus(
        (liveData.status as string | undefined) || order.status
      );
      if (Boolean(liveData.isCancelled || order.isCancelled || currentOrderStatus === 'ยกเลิก')) {
        throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว');
      }
      if (currentOrderStatus === 'เช็คบิล') {
        throw new Error('ออเดอร์นี้เช็คบิลเรียบร้อยแล้ว ไม่สามารถลบรายการเมนูได้');
      }

      const rawItems = Array.isArray(liveData.items) ? liveData.items : order.items;
      const currentItems: OrderItem[] = Array.isArray(rawItems)
        ? rawItems.map((it: OrderItem) => ({ ...it }))
        : [];

      if (itemIndex < 0 || itemIndex >= currentItems.length) {
        throw new Error('ไม่พบรายการอาหารที่ต้องการลบ');
      }

      const targetItem = currentItems[itemIndex];
      const shouldRestoreStock =
        !isOrderItemCancelled(targetItem) &&
        Boolean(targetItem.menuId) &&
        !targetItem.menuId.startsWith('custom_');

      const menuRef = shouldRestoreStock ? doc(db, 'menus', targetItem.menuId) : null;
      const menuSnap = menuRef ? await transaction.get(menuRef) : null;

      if (menuSnap && menuSnap.exists() && menuRef) {
        const mData = menuSnap.data();
        if (mData.trackStock) {
          const qtyToRestore = Math.max(1, Math.round(Number(targetItem.quantity) || 1));
          const restored = normalizeStockCount(mData.stockCount) + qtyToRestore;
          transaction.update(menuRef, {
            stockCount: restored,
            isAvailable: restored > 0,
            updatedAt: nowIso,
            updatedBy: 'admin-order-item-delete-restore',
          });
        }
      }

      const remainingItems = currentItems.filter((_, idx) => idx !== itemIndex);
      const activeItems = remainingItems.filter((it) => !isOrderItemCancelled(it));
      const cancelledItemsCount = remainingItems.length - activeItems.length;

      if (activeItems.length === 0) {
        transaction.update(orderRef, {
          items: remainingItems,
          subtotal: 0,
          totalAmount: 0,
          estimatedPrepMinutes: 0,
          cancelledItemsCount,
          status: 'ยกเลิก' as OrderStatus,
          isCancelled: true,
          isArchived: true,
          cancelledAt: nowIso,
          cancelReason: `ลบรายการเมนูออกทั้งหมด (ล่าสุดลบ: ${targetItem.name})`,
          updatedAt: nowIso,
        });

        return {
          items: remainingItems,
          removedItemName: targetItem.name,
          newSubtotal: 0,
          newTotal: 0,
          isWholeOrderCancelled: true,
        };
      }

      const newSubtotal = activeItems.reduce(
        (sum, it) => sum + (Number(it.price) || 0) * Math.max(1, Number(it.quantity) || 1),
        0
      );
      const deliveryFee = Math.max(0, Number(liveData.deliveryFee ?? order.deliveryFee) || 0);
      const newTotal = newSubtotal + deliveryFee;
      const nextEstimatedPrep = estimateOrderPrepMinutes(activeItems);

      transaction.update(orderRef, {
        items: remainingItems,
        subtotal: newSubtotal,
        totalAmount: newTotal,
        estimatedPrepMinutes: nextEstimatedPrep,
        cancelledItemsCount,
        updatedAt: nowIso,
      });

      return {
        items: remainingItems,
        removedItemName: targetItem.name,
        newSubtotal,
        newTotal,
        isWholeOrderCancelled: false,
      };
    });

    if (txResult.isWholeOrderCancelled) {
      await freeTableIfNoOtherActiveOrders(order);
    }

    return txResult;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('ถูกยกเลิก') ||
        error.message.includes('เช็คบิล') ||
        error.message.includes('ไม่พบ'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    throw error;
  }
}

// Adjust target prep time (minutes) on an active order for kitchen pacing
export async function adjustOrderPrepTime(
  orderId: string,
  nextMinutes: number
): Promise<number> {
  const safeMinutes = Math.max(1, Math.min(180, Math.round(Number(nextMinutes) || DEFAULT_SHOP_PREP_MINUTES)));
  const orderRef = doc(db, 'orders', orderId);
  try {
    await updateDoc(orderRef, {
      estimatedPrepMinutes: safeMinutes,
      updatedAt: new Date().toISOString(),
    });
    return safeMinutes;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    throw error;
  }
}

// Finalize check-bill with summarized / added items, payment method, and atomic stock delta adjustment
export async function finalizeOrderCheckout(params: {
  order: Order;
  finalItems: OrderItem[];
  deliveryFee: number;
  finalTotalAmount: number;
  markAllItemsServed?: boolean;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  transferAmount?: number;
}): Promise<Order> {
  const {
    order,
    finalItems,
    deliveryFee,
    finalTotalAmount,
    markAllItemsServed = true,
    paymentMethod = order.paymentMethod || 'เงินสด',
    paymentStatus = 'paid',
    transferAmount,
  } = params;
  const currentStatus = normalizeOrderStatus(order.status);

  if (currentStatus === 'ยกเลิก') {
    throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว ไม่สามารถเช็คบิลได้');
  }
  if (currentStatus === 'เช็คบิล') {
    throw new Error('ออเดอร์นี้เช็คบิลเรียบร้อยแล้ว');
  }

  const sanitizedActiveItems: OrderItem[] = finalItems
    .filter((it) => !isOrderItemCancelled(it) && Number(it.quantity) > 0)
    .map((it) => {
      const clean: OrderItem = {
        menuId: it.menuId,
        name: it.name,
        price: Math.max(0, Number(it.price) || 0),
        quantity: Math.max(1, Number(it.quantity) || 1),
        itemStatus: markAllItemsServed ? 'เสิร์ฟแล้ว' : it.itemStatus || 'เสิร์ฟแล้ว',
      };
      if (typeof it.prepTimeMinutes === 'number' && it.prepTimeMinutes > 0) {
        clean.prepTimeMinutes = Math.round(it.prepTimeMinutes);
      }
      return clean;
    });

  const safeDeliveryFee = Math.max(0, Number(deliveryFee) || 0);
  const safeTotal = Math.max(0, Number(finalTotalAmount) || 0);
  const resolvedTransferAmount =
    paymentMethod === 'โอนชำระ'
      ? Math.max(0, Number(transferAmount ?? order.transferAmount ?? safeTotal) || 0)
      : undefined;
  const nowIso = new Date().toISOString();

  const orderRef = doc(db, 'orders', order.id);
  const nextQtyMap = aggregateMenuQuantities(sanitizedActiveItems);
  const prevQtyFallback = aggregateMenuQuantities(order.items || []);
  const deltaCandidateIds = Array.from(new Set([...nextQtyMap.keys(), ...prevQtyFallback.keys()]));

  try {
    const resultOrder = await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      const liveData = orderSnap.exists() ? orderSnap.data() : null;
      const liveStatus = normalizeOrderStatus((liveData?.status as string | undefined) || order.status);
      if (liveStatus === 'ยกเลิก' || liveData?.isCancelled) {
        throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว ไม่สามารถเช็คบิลได้');
      }
      if (liveStatus === 'เช็คบิล') {
        throw new Error('ออเดอร์นี้เช็คบิลเรียบร้อยแล้ว');
      }

      const liveItems = Array.isArray(liveData?.items) ? (liveData.items as OrderItem[]) : order.items || [];
      const liveQtyMap = aggregateMenuQuantities(liveItems);
      const allMenuIds = Array.from(new Set([...deltaCandidateIds, ...liveQtyMap.keys()]));

      const menuSnaps = await Promise.all(
        allMenuIds.map((id) => tx.get(doc(db, 'menus', id)))
      );

      const menuUpdates: Array<{ ref: ReturnType<typeof doc>; data: Record<string, any> }> = [];
      menuSnaps.forEach((mSnap, idx) => {
        if (!mSnap.exists()) return;
        const menuId = allMenuIds[idx];
        const mData = mSnap.data();
        if (!mData.trackStock) return;

        const nextQty = nextQtyMap.get(menuId) || 0;
        const prevQty = liveQtyMap.get(menuId) || 0;
        const delta = nextQty - prevQty;
        if (delta === 0) return;

        if (delta > 0) {
          const calc = computeStockAfterOrder(
            {
              name: String(mData.name || menuId),
              isAvailable: mData.isAvailable !== false,
              trackStock: true,
              stockCount: typeof mData.stockCount === 'number' ? mData.stockCount : 0,
            },
            delta
          );
          if (calc.shouldUpdate) {
            menuUpdates.push({
              ref: doc(db, 'menus', menuId),
              data: {
                stockCount: calc.nextStockCount,
                isAvailable: calc.nextIsAvailable,
                updatedAt: nowIso,
                updatedBy: calc.autoClosed ? 'system-stock-auto-close' : 'system-stock-deduct',
              },
            });
          }
        } else {
          const restoreQty = Math.abs(delta);
          const nextStock = normalizeStockCount(mData.stockCount) + restoreQty;
          menuUpdates.push({
            ref: doc(db, 'menus', menuId),
            data: {
              stockCount: nextStock,
              isAvailable: nextStock > 0,
              updatedAt: nowIso,
              updatedBy: 'system-stock-restore',
            },
          });
        }
      });

      const preservedCancelledItems: OrderItem[] = liveItems
        .filter((it) => isOrderItemCancelled(it))
        .map((it) => ({
          ...it,
          itemStatus: 'ยกเลิก' as OrderItemStatus,
          isCancelled: true,
        }));

      const mergedItems: OrderItem[] = [...sanitizedActiveItems, ...preservedCancelledItems];
      const computedSubtotal = sanitizedActiveItems.reduce(
        (sum, it) => sum + it.price * it.quantity,
        0
      );

      const updatePayload: Record<string, any> = {
        items: mergedItems,
        subtotal: computedSubtotal,
        deliveryFee: safeDeliveryFee,
        totalAmount: safeTotal,
        cancelledItemsCount: preservedCancelledItems.length,
        status: 'เช็คบิล' as OrderStatus,
        isArchived: true,
        paymentMethod,
        paymentStatus,
        paidAt: liveData?.paidAt || order.paidAt || nowIso,
        checkedOutAt: nowIso,
        updatedAt: nowIso,
      };
      if (paymentMethod === 'โอนชำระ' && resolvedTransferAmount !== undefined) {
        updatePayload.transferAmount = resolvedTransferAmount;
        updatePayload.transferReportedAt =
          liveData?.transferReportedAt || order.transferReportedAt || nowIso;
      }
      if (!liveData?.readyAt && !order.readyAt) {
        updatePayload.readyAt = nowIso;
      }

      tx.update(orderRef, updatePayload);
      menuUpdates.forEach((mu) => tx.update(mu.ref, mu.data));

      return {
        ...order,
        items: mergedItems,
        subtotal: computedSubtotal,
        deliveryFee: safeDeliveryFee,
        totalAmount: safeTotal,
        cancelledItemsCount: preservedCancelledItems.length,
        status: 'เช็คบิล' as OrderStatus,
        isArchived: true,
        paymentMethod,
        paymentStatus,
        transferAmount:
          paymentMethod === 'โอนชำระ' ? resolvedTransferAmount : order.transferAmount,
        transferReportedAt:
          paymentMethod === 'โอนชำระ'
            ? updatePayload.transferReportedAt
            : order.transferReportedAt,
        paidAt: updatePayload.paidAt,
        readyAt: liveData?.readyAt || order.readyAt || nowIso,
        checkedOutAt: nowIso,
        updatedAt: nowIso,
      };
    });

    await freeTableForCheckedOutOrder(order);

    if (currentStatus !== 'ส่งแล้ว') {
      await upsertCustomerStatsForOrder(
        {
          customerPhone: order.customerPhone,
          customerName: order.customerName,
          address: order.address,
          items: sanitizedActiveItems,
        },
        nowIso
      );
    }

    return resultOrder;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('สินค้าหมด') ||
        error.message.includes('สต๊อก') ||
        error.message.includes('ถูกยกเลิก') ||
        error.message.includes('เช็คบิล'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    throw error;
  }
}

// Update order status & record customer summary when status is "ส่งแล้ว" or "เช็คบิล"
// Strictly 1-way forward progression via Firestore transaction
export async function updateOrderStatus(order: Order, newStatus: OrderStatus): Promise<void> {
  const targetStatus = normalizeOrderStatus(newStatus);
  const targetIdx = ORDER_STEP_INDEX[targetStatus] ?? 0;
  const orderRef = doc(db, 'orders', order.id);
  const nowIso = new Date().toISOString();

  try {
    const txInfo = await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(orderRef);
      const liveData = snap.exists() ? snap.data() : null;
      const currentStatus = normalizeOrderStatus(
        (liveData?.status as string | undefined) || order.status
      );

      if (currentStatus === 'ยกเลิก' || liveData?.isCancelled) {
        throw new Error('ออเดอร์นี้ถูกยกเลิกแล้ว ไม่สามารถเปลี่ยนสถานะได้');
      }
      if (currentStatus === 'เช็คบิล') {
        throw new Error('ออเดอร์นี้เช็คบิลเรียบร้อยแล้ว');
      }

      const currentIdx = ORDER_STEP_INDEX[currentStatus] ?? 0;
      if (targetStatus !== 'เช็คบิล' && targetIdx <= currentIdx) {
        throw new Error(
          `ไม่อนุญาตให้ย้อนสถานะหรือเลือกสถานะเดิม (จาก "${currentStatus}" ไป "${targetStatus}")`
        );
      }

      const isArchived = targetStatus === 'ส่งแล้ว' || targetStatus === 'เช็คบิล';
      const liveItems = Array.isArray(liveData?.items) ? (liveData.items as OrderItem[]) : order.items || [];
      const updatePayload: Record<string, any> = {
        status: targetStatus,
        isArchived,
        updatedAt: nowIso,
      };
      if (targetStatus === 'กำลังทำ' && !liveData?.cookingStartedAt && !order.cookingStartedAt) {
        updatePayload.cookingStartedAt = nowIso;
      }
      if (
        (targetStatus === 'ส่งออเดอร์' || targetStatus === 'ส่งแล้ว' || targetStatus === 'เช็คบิล') &&
        !liveData?.readyAt &&
        !order.readyAt
      ) {
        if (!liveData?.cookingStartedAt && !order.cookingStartedAt) {
          updatePayload.cookingStartedAt = String(liveData?.createdAt || order.createdAt || nowIso);
        }
        updatePayload.readyAt = nowIso;
      }
      if (targetStatus === 'ส่งแล้ว' || targetStatus === 'เช็คบิล') {
        updatePayload.items = liveItems.map((it) =>
          isOrderItemCancelled(it)
            ? it
            : {
                ...it,
                itemStatus: 'เสิร์ฟแล้ว' as OrderItemStatus,
              }
        );
      }
      if (targetStatus === 'เช็คบิล') {
        updatePayload.checkedOutAt = nowIso;
      }

      transaction.update(orderRef, updatePayload);
      return {
        currentStatus,
        liveOrderForStats: {
          customerPhone: String(liveData?.customerPhone ?? order.customerPhone ?? ''),
          customerName: String(liveData?.customerName ?? order.customerName ?? ''),
          address: String(liveData?.address ?? order.address ?? ''),
          items: liveItems,
        },
      };
    });

    if (targetStatus === 'เช็คบิล') {
      await freeTableForCheckedOutOrder(order);
    }

    const shouldRecordCustomer =
      (targetStatus === 'ส่งแล้ว' && txInfo.currentStatus !== 'ส่งแล้ว') ||
      (targetStatus === 'เช็คบิล' && txInfo.currentStatus !== 'ส่งแล้ว');

    if (shouldRecordCustomer) {
      await upsertCustomerStatsForOrder(txInfo.liveOrderForStats, nowIso);
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('ไม่อนุญาตให้ย้อนสถานะ') ||
        error.message.includes('ถูกยกเลิก') ||
        error.message.includes('เช็คบิล'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

// Redeem customer loyalty reward (Coke or Free item)
export async function redeemCustomerReward(
  rawPhone: string,
  rewardType: 'coke' | 'item',
  itemName?: string
): Promise<void> {
  const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
  if (!cleanPhone) return;

  const custRef = doc(db, 'customers', cleanPhone);
  try {
    const snap = await getDoc(custRef);
    if (!snap.exists()) return;

    const data = snap.data();
    if (rewardType === 'coke') {
      const currentCoke = Number(data.redeemedCoke || 0) + 1;
      await updateDoc(custRef, {
        redeemedCoke: currentCoke,
        updatedAt: new Date().toISOString(),
      });
    } else if (rewardType === 'item' && itemName) {
      const currentItems: Record<string, number> = { ...(data.redeemedItems || {}) };
      currentItems[itemName] = (currentItems[itemName] || 0) + 1;
      await updateDoc(custRef, {
        redeemedItems: currentItems,
        updatedAt: new Date().toISOString(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `customers/${cleanPhone}`);
  }
}

async function markMenusInitializedFlag(): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'shop'), { menusInitialized: true }, { merge: true });
  } catch {
    // non-fatal metadata flag
  }
}

// Menu Management Functions for Admin
export async function addMenuItem(data: Omit<MenuItem, 'id'>): Promise<string> {
  const menuId = `menu_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const menuRef = doc(db, 'menus', menuId);
  const nowIso = new Date().toISOString();
  const runtimeHost = getRuntimeHost();

  const trackStock = Boolean(data.trackStock);
  const stockCount = trackStock ? normalizeStockCount(data.stockCount) : 0;
  const resolvedAvailable = trackStock ? (stockCount > 0 ? Boolean(data.isAvailable) : false) : Boolean(data.isAvailable);

  const payload: Record<string, any> = {
    name: data.name.trim().slice(0, 120),
    price: Math.max(0, Number(data.price) || 0),
    cost: Math.max(0, Number(data.cost) || 0),
    category: data.category.trim().slice(0, 60),
    imageUrl: data.imageUrl ? data.imageUrl.trim() : '',
    description: (data.description || '').slice(0, 800),
    isAvailable: resolvedAvailable,
    isPublished: Boolean(data.isPublished),
    trackStock,
    stockCount,
    orderIndex: Number(data.orderIndex),
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: data.createdBy || 'admin-manual',
    updatedBy: 'admin-manual',
    createdSourceAppVersion: CURRENT_REVISION.revisionCode,
    createdHost: runtimeHost,
  };

  if (typeof data.prepTimeMinutes === 'number' && data.prepTimeMinutes > 0) {
    payload.prepTimeMinutes = Math.max(1, Math.min(180, Math.round(data.prepTimeMinutes)));
  }

  try {
    await setDoc(menuRef, payload);
    void markMenusInitializedFlag();
    return menuId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `menus/${menuId}`);
  }
}

const VALID_FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function buildRepairedMenuDocument(
  existingData: Record<string, any> | undefined,
  overrides: Partial<MenuItem>
): Record<string, any> {
  const base = existingData || {};
  const nowIso = new Date().toISOString();
  const runtimeHost = getRuntimeHost();

  const rawName = overrides.name !== undefined ? overrides.name : base.name;
  const cleanName = (typeof rawName === 'string' ? rawName : String(rawName || 'เมนูอาหาร'))
    .trim()
    .slice(0, 120) || 'เมนูอาหาร';

  const rawPrice = overrides.price !== undefined ? overrides.price : base.price;
  const parsedPrice = Number(rawPrice);
  const cleanPrice = Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0;

  const rawCost = overrides.cost !== undefined ? overrides.cost : base.cost;
  const parsedCost = Number(rawCost);
  const cleanCost = Number.isFinite(parsedCost) && parsedCost >= 0 ? parsedCost : 0;

  const rawCategory = overrides.category !== undefined ? overrides.category : base.category;
  const cleanCategory =
    (typeof rawCategory === 'string' ? rawCategory : String(rawCategory || 'สเต็ก'))
      .trim()
      .slice(0, 60) || 'สเต็ก';

  const rawOrderIndex =
    overrides.orderIndex !== undefined ? overrides.orderIndex : base.orderIndex;
  const parsedOrderIndex = Number(rawOrderIndex);
  const cleanOrderIndex =
    Number.isFinite(parsedOrderIndex) && parsedOrderIndex >= 0
      ? Math.floor(parsedOrderIndex)
      : 0;

  const cleanTrackStock =
    overrides.trackStock !== undefined
      ? Boolean(overrides.trackStock)
      : Boolean(base.trackStock);

  const cleanStockCount =
    overrides.stockCount !== undefined
      ? normalizeStockCount(overrides.stockCount)
      : normalizeStockCount(base.stockCount);

  const rawIsAvailable =
    overrides.isAvailable !== undefined
      ? Boolean(overrides.isAvailable)
      : base.isAvailable !== undefined
      ? Boolean(base.isAvailable)
      : true;
  const cleanIsAvailable = cleanTrackStock && cleanStockCount <= 0 ? false : rawIsAvailable;

  const cleanIsPublished =
    overrides.isPublished !== undefined
      ? Boolean(overrides.isPublished)
      : base.isPublished !== undefined
      ? Boolean(base.isPublished)
      : true;

  const rawDescription =
    overrides.description !== undefined ? overrides.description : base.description;
  const cleanDescription =
    typeof rawDescription === 'string' ? rawDescription.slice(0, 800) : '';

  const rawImageUrl =
    overrides.imageUrl !== undefined ? overrides.imageUrl : base.imageUrl;
  const cleanImageUrl = typeof rawImageUrl === 'string' ? rawImageUrl.trim() : '';

  const docData: Record<string, any> = {
    name: cleanName,
    price: cleanPrice,
    cost: cleanCost,
    category: cleanCategory,
    imageUrl: cleanImageUrl,
    description: cleanDescription,
    isAvailable: cleanIsAvailable,
    isPublished: cleanIsPublished,
    trackStock: cleanTrackStock,
    stockCount: cleanStockCount,
    orderIndex: cleanOrderIndex,
    createdAt:
      typeof base.createdAt === 'string' && base.createdAt.trim()
        ? base.createdAt
        : nowIso,
    updatedAt: nowIso,
    createdBy:
      typeof base.createdBy === 'string' && base.createdBy.trim()
        ? base.createdBy.slice(0, 120)
        : 'admin-manual',
    updatedBy:
      typeof overrides.updatedBy === 'string' && overrides.updatedBy.trim()
        ? overrides.updatedBy.slice(0, 120)
        : 'admin-manual',
    updatedSourceAppVersion: CURRENT_REVISION.revisionCode,
    updatedHost: runtimeHost,
  };

  if (typeof base.createdSourceAppVersion === 'string') {
    docData.createdSourceAppVersion = base.createdSourceAppVersion;
  }
  if (typeof base.createdHost === 'string') {
    docData.createdHost = base.createdHost;
  }

  if ('prepTimeMinutes' in overrides) {
    if (
      typeof overrides.prepTimeMinutes === 'number' &&
      Number.isFinite(overrides.prepTimeMinutes) &&
      overrides.prepTimeMinutes > 0
    ) {
      docData.prepTimeMinutes = Math.max(1, Math.min(180, Math.round(overrides.prepTimeMinutes)));
    }
  } else if (
    typeof base.prepTimeMinutes === 'number' &&
    Number.isFinite(base.prepTimeMinutes) &&
    base.prepTimeMinutes > 0
  ) {
    docData.prepTimeMinutes = Math.max(1, Math.min(180, Math.round(base.prepTimeMinutes)));
  }

  return docData;
}

function hasMenuDocumentSchemaDefects(raw: Record<string, any> | undefined): boolean {
  if (!raw) return true;
  if (typeof raw.name !== 'string' || raw.name.trim().length === 0 || raw.name.length > 120) return true;
  if (typeof raw.price !== 'number' || !Number.isFinite(raw.price) || raw.price < 0) return true;
  if (typeof raw.category !== 'string' || raw.category.trim().length === 0 || raw.category.length > 60) return true;
  if (typeof raw.isAvailable !== 'boolean') return true;
  if (typeof raw.isPublished !== 'boolean') return true;
  if (typeof raw.orderIndex !== 'number' || !Number.isFinite(raw.orderIndex) || raw.orderIndex < 0) return true;
  if ('description' in raw && (typeof raw.description !== 'string' || raw.description.length > 800)) return true;
  if ('imageUrl' in raw && typeof raw.imageUrl !== 'string') return true;
  return false;
}

export async function updateMenuItem(id: string, data: Partial<MenuItem>): Promise<void> {
  const menuRef = doc(db, 'menus', id);
  const payload: Record<string, any> = {
    updatedAt: new Date().toISOString(),
    updatedBy: data.updatedBy || 'admin-manual',
    updatedSourceAppVersion: CURRENT_REVISION.revisionCode,
    updatedHost: getRuntimeHost(),
  };

  if (data.name !== undefined) payload.name = data.name.trim().slice(0, 120);
  if (data.price !== undefined) payload.price = Math.max(0, Number(data.price) || 0);
  if (data.cost !== undefined) payload.cost = Math.max(0, Number(data.cost) || 0);
  if ('prepTimeMinutes' in data) {
    if (typeof data.prepTimeMinutes === 'number' && data.prepTimeMinutes > 0) {
      payload.prepTimeMinutes = Math.max(1, Math.min(180, Math.round(data.prepTimeMinutes)));
    } else {
      payload.prepTimeMinutes = deleteField();
    }
  }
  if (data.category !== undefined) payload.category = data.category.trim().slice(0, 60);
  if (data.imageUrl !== undefined) payload.imageUrl = data.imageUrl ? data.imageUrl.trim() : '';
  if (data.description !== undefined) payload.description = data.description.slice(0, 800);
  if (data.isAvailable !== undefined) payload.isAvailable = Boolean(data.isAvailable);
  if (data.isPublished !== undefined) payload.isPublished = Boolean(data.isPublished);
  if ('trackStock' in data) payload.trackStock = Boolean(data.trackStock);
  if ('stockCount' in data) payload.stockCount = normalizeStockCount(data.stockCount);
  if (payload.trackStock === true && 'stockCount' in payload && payload.stockCount <= 0) {
    payload.isAvailable = false;
  }
  if (data.orderIndex !== undefined) payload.orderIndex = Math.max(0, Number(data.orderIndex) || 0);

  try {
    await updateDoc(menuRef, payload);
    void markMenusInitializedFlag();
  } catch (primaryError) {
    try {
      const existingSnap = await getDoc(menuRef);
      const existingData = existingSnap.exists() ? existingSnap.data() : undefined;
      const repaired = buildRepairedMenuDocument(existingData, data);

      if (!VALID_FIRESTORE_ID_REGEX.test(id)) {
        const cleanNewId = `menu_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        await setDoc(doc(db, 'menus', cleanNewId), {
          ...repaired,
          createdBy: 'admin-manual',
        });
        try {
          await deleteDoc(menuRef);
        } catch {
          // Legacy invalid doc ID might be blocked from delete by rules
        }
        void markMenusInitializedFlag();
        return;
      }

      await setDoc(menuRef, repaired);
      void markMenusInitializedFlag();
    } catch (repairError) {
      console.error('Menu update + repair failed:', { id, primaryError, repairError });
      handleFirestoreError(repairError, OperationType.UPDATE, `menus/${id}`);
    }
  }
}

export async function updateMenuStock(
  id: string,
  stockCount: number,
  trackStock: boolean = true
): Promise<{ stockCount: number; isAvailable: boolean; trackStock: boolean }> {
  const safeCount = normalizeStockCount(stockCount);
  const nextAvailable = trackStock ? safeCount > 0 : true;
  await updateMenuItem(id, {
    trackStock,
    stockCount: safeCount,
    isAvailable: nextAvailable,
    updatedBy: 'admin-stock-adjust',
  });
  return {
    stockCount: safeCount,
    isAvailable: nextAvailable,
    trackStock,
  };
}

export async function deleteMenuItem(id: string): Promise<void> {
  const menuRef = doc(db, 'menus', id);
  try {
    await deleteDoc(menuRef);
    void markMenusInitializedFlag();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `menus/${id}`);
  }
}

export const AUTO_INJECTED_DRINK_NAMES = [
  'น้ำดื่มขวดเย็น',
  'โค้ก / เป๊ปซี่ เย็นฉ่ำ',
  'ชามะนาวเย็น',
  'ชาเขียวเย็น',
  'น้ำส้มเย็นสดชื่น',
];

export function isLegacyAutoSeededDrink(item: Pick<MenuItem, 'id' | 'name'>): boolean {
  return /^menu_drink_\d+$/.test(item.id) || AUTO_INJECTED_DRINK_NAMES.includes(item.name.trim());
}

/**
 * ลบเฉพาะเมนูเครื่องดื่มตัวอย่างที่ระบบเวอร์ชันเก่าแทรกเข้ามาอัตโนมัติ (id ขึ้นต้นด้วย menu_drink_*)
 * จะไม่แตะต้องเมนูที่ร้านค้าเพิ่มเอง (ซึ่งใช้ id รูปแบบ menu_<timestamp>_...)
 */
export async function cleanupLegacyAutoSeededMenus(idsToDelete?: string[]): Promise<number> {
  const menusSnap = await getDocs(collection(db, 'menus'));
  let deletedCount = 0;

  for (const docSnap of menusSnap.docs) {
    const matchesTarget = idsToDelete
      ? idsToDelete.includes(docSnap.id) && /^menu_drink_\d+$/.test(docSnap.id)
      : /^menu_drink_\d+$/.test(docSnap.id);

    if (matchesTarget) {
      await deleteDoc(doc(db, 'menus', docSnap.id));
      deletedCount++;
    }
  }

  await markMenusInitializedFlag();
  return deletedCount;
}

export async function toggleMenuItemAvailability(id: string, current: boolean): Promise<boolean> {
  const next = !current;
  const menuRef = doc(db, 'menus', id);

  try {
    const snap = await getDoc(menuRef);
    if (snap.exists()) {
      const raw = snap.data();
      if (next && raw.trackStock && normalizeStockCount(raw.stockCount) <= 0) {
        throw new Error('เมนูนี้เปิดตัดสต๊อกและเหลือ 0 ที่ กรุณาเติมสต๊อกก่อนเปิดขาย');
      }
      if (hasMenuDocumentSchemaDefects(raw) || !VALID_FIRESTORE_ID_REGEX.test(id)) {
        const repaired = buildRepairedMenuDocument(raw, {
          isAvailable: next,
          updatedBy: 'admin-toggle-avail-repair',
        });

        if (!VALID_FIRESTORE_ID_REGEX.test(id)) {
          const cleanNewId = `menu_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          await setDoc(doc(db, 'menus', cleanNewId), {
            ...repaired,
            createdBy: 'admin-manual',
          });
          try {
            await deleteDoc(menuRef);
          } catch {
            // ignore if rules block deleting legacy non-standard ID
          }
          void markMenusInitializedFlag();
          return next;
        }

        await setDoc(menuRef, repaired);
        void markMenusInitializedFlag();
        return next;
      }
    }
  } catch (precheckErr) {
    if (precheckErr instanceof Error && precheckErr.message.includes('กรุณาเติมสต๊อก')) {
      throw precheckErr;
    }
    console.warn('Precheck before toggleMenuItemAvailability fallback to updateMenuItem:', precheckErr);
  }

  await updateMenuItem(id, { isAvailable: next, updatedBy: 'admin-toggle-avail' });
  return next;
}

export async function toggleMenuItemPublish(id: string, current: boolean): Promise<boolean> {
  const next = !current;
  await updateMenuItem(id, { isPublished: next });
  return next;
}

export async function reorderMenuItem(
  item: MenuItem,
  direction: 'up' | 'down',
  allItems: MenuItem[]
): Promise<void> {
  const currentIndex = allItems.findIndex((m) => m.id === item.id);
  if (currentIndex === -1) return;

  const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
  if (targetIndex < 0 || targetIndex >= allItems.length) return;

  const targetItem = allItems[targetIndex];
  const currentOrder = Math.max(0, Number(item.orderIndex) || 0);
  const targetOrder = Math.max(0, Number(targetItem.orderIndex) || 0);

  let nextItemOrder = targetOrder;
  let nextTargetOrder = currentOrder;

  if (targetOrder === currentOrder) {
    if (direction === 'up') {
      if (currentOrder === 0) {
        nextItemOrder = 0;
        nextTargetOrder = 1;
      } else {
        nextItemOrder = currentOrder - 1;
      }
    } else {
      nextItemOrder = currentOrder + 1;
    }
  }

  await Promise.all([
    updateMenuItem(item.id, { orderIndex: Math.max(0, nextItemOrder) }),
    updateMenuItem(targetItem.id, { orderIndex: Math.max(0, nextTargetOrder) }),
  ]);
}

/**
 * ปรับปรุงและบันทึกลำดับ orderIndex ใน Firestore ทั้งหมดใหม่ทันที
 * ตามเงื่อนไข:
 * 1) หมวดหมู่นำหน้า: สเต็ก -> สปาเก็ตตี้ -> สลัด -> ของทานเล่น -> เครื่องดื่ม
 * 2) ราคา: ราคาน้อยอยู่บน -> ราคาแพงอยู่ล่าง (เช่น สเต็กไก่ 59 บ. ก่อน สเต็กหมู 69 บ.)
 */
export async function reorderMenusByCategoryAndPrice(categories?: CategoryItem[]): Promise<void> {
  const menusRef = collection(db, 'menus');
  const snap = await getDocs(menusRef);
  const items: MenuItem[] = [];
  snap.forEach((docSnap) => {
    const data = docSnap.data();
    items.push({
      id: docSnap.id,
      name: data.name || '',
      price: Number(data.price) || 0,
      category: data.category || 'สเต็ก',
      imageUrl: data.imageUrl || '',
      description: data.description || '',
      isAvailable: Boolean(data.isAvailable),
      isPublished: data.isPublished !== undefined ? Boolean(data.isPublished) : true,
      orderIndex: Math.max(0, Number(data.orderIndex) || 0),
    });
  });

  const sorted = sortMenus(items, categories);
  const updates = sorted.map((item, idx) =>
    updateMenuItem(item.id, {
      orderIndex: idx,
      updatedBy: 'admin-auto-reorder',
    })
  );
  await Promise.all(updates);
}

export async function addCategory(name: string, orderIndex: number, fixedId?: string): Promise<string> {
  const catId = fixedId || `cat_${Date.now()}`;
  const catRef = doc(db, 'categories', catId);
  try {
    await setDoc(catRef, { name: name.trim().slice(0, 60), orderIndex });
    return catId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `categories/${catId}`);
  }
}

export async function deleteCategory(id: string): Promise<void> {
  const catRef = doc(db, 'categories', id);
  try {
    await deleteDoc(catRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
  }
}

export async function reclassifySpaghettiMenus(targetMenuIds?: string[]): Promise<number> {
  const catSnap = await getDocs(collection(db, 'categories'));
  const hasSpaghettiCat = catSnap.docs.some(
    (d) => String(d.data().name || '').trim() === 'สปาเก็ตตี้'
  );
  if (!hasSpaghettiCat) {
    await setDoc(doc(db, 'categories', 'cat_spaghetti'), {
      id: 'cat_spaghetti',
      name: 'สปาเก็ตตี้',
      orderIndex: 1,
    });
  }

  const menusSnap = await getDocs(collection(db, 'menus'));
  let updatedCount = 0;

  for (const docSnap of menusSnap.docs) {
    const data = docSnap.data();
    const name = String(data.name || '');
    const cat = String(data.category || '').trim();
    const shouldMove = targetMenuIds
      ? targetMenuIds.includes(docSnap.id) && cat !== 'สปาเก็ตตี้'
      : isSpaghettiMenuName(name) && cat !== 'สปาเก็ตตี้';

    if (shouldMove) {
      await updateMenuItem(docSnap.id, {
        category: 'สปาเก็ตตี้',
        updatedBy: 'admin-spaghetti-category',
      });
      updatedCount++;
    }
  }

  return updatedCount;
}

let spaghettiMigrationInFlight: Promise<{ addedCategory: boolean; reclassifiedCount: number }> | null = null;

/**
 * เพิ่มหมวดหมู่ "สปาเก็ตตี้" และแยกเมนูที่ชื่อเป็นสปาเก็ตตี้/พาสต้าเข้าหมวดใหม่อัตโนมัติ (ทำงานครั้งเดียวเท่านั้น)
 */
export async function ensureSpaghettiCategoryOnce(): Promise<{
  addedCategory: boolean;
  reclassifiedCount: number;
}> {
  if (spaghettiMigrationInFlight) {
    return spaghettiMigrationInFlight;
  }

  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage.getItem('baan_steak_spaghetti_initialized_v1') === '1') {
        return { addedCategory: false, reclassifiedCount: 0 };
      }
    } catch {
      // ignore
    }
  }

  spaghettiMigrationInFlight = (async () => {
    try {
      const shopRef = doc(db, 'settings', 'shop');
      const shopSnap = await getDoc(shopRef);
      if (shopSnap.exists() && shopSnap.data()?.spaghettiCategoryInitialized === true) {
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem('baan_steak_spaghetti_initialized_v1', '1');
          } catch {
            // ignore
          }
        }
        return { addedCategory: false, reclassifiedCount: 0 };
      }

      const catSnap = await getDocs(collection(db, 'categories'));
      const hasSpaghettiCat = catSnap.docs.some(
        (d) => String(d.data().name || '').trim() === 'สปาเก็ตตี้'
      );

      let addedCategory = false;
      if (!hasSpaghettiCat) {
        await setDoc(doc(db, 'categories', 'cat_spaghetti'), {
          id: 'cat_spaghetti',
          name: 'สปาเก็ตตี้',
          orderIndex: 1,
        });
        addedCategory = true;
      }

      const menusSnap = await getDocs(collection(db, 'menus'));
      let reclassifiedCount = 0;
      for (const docSnap of menusSnap.docs) {
        const data = docSnap.data();
        const name = String(data.name || '');
        const cat = String(data.category || '').trim();
        if (isSpaghettiMenuName(name) && cat !== 'สปาเก็ตตี้') {
          await updateMenuItem(docSnap.id, {
            category: 'สปาเก็ตตี้',
            updatedBy: 'system-spaghetti-migration',
          });
          reclassifiedCount++;
        }
      }

      await setDoc(shopRef, { spaghettiCategoryInitialized: true }, { merge: true });
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('baan_steak_spaghetti_initialized_v1', '1');
        } catch {
          // ignore
        }
      }
      return { addedCategory, reclassifiedCount };
    } catch (err) {
      console.warn('ensureSpaghettiCategoryOnce warning:', err);
      return { addedCategory: false, reclassifiedCount: 0 };
    }
  })();

  return spaghettiMigrationInFlight;
}

// Strict manual-only reset helper (NEVER runs automatically on startup or visitor load)
export async function initializeBaanSteakMenu(
  forceReset: boolean = false,
  confirmToken?: string
): Promise<void> {
  if (!forceReset || confirmToken !== 'CONFIRM_ADMIN_FORCE_RESET') {
    return;
  }

  try {
    const menusSnap = await getDocs(collection(db, 'menus'));
    for (const docSnap of menusSnap.docs) {
      await deleteDoc(doc(db, 'menus', docSnap.id));
    }

    const catSnap = await getDocs(collection(db, 'categories'));
    for (const docSnap of catSnap.docs) {
      await deleteDoc(doc(db, 'categories', docSnap.id));
    }

    for (const cat of INITIAL_CATEGORIES) {
      await setDoc(doc(db, 'categories', cat.id), cat);
    }

    const seedBatchTs = Date.now();
    const runtimeHost = getRuntimeHost();
    for (let i = 0; i < EXACT_INITIAL_MENUS.length; i++) {
      const item = EXACT_INITIAL_MENUS[i];
      const menuId = `menu_${seedBatchTs}_${i + 1}`;
      await setDoc(doc(db, 'menus', menuId), {
        ...item,
        orderIndex: i,
        createdBy: 'admin-manual',
        updatedBy: 'admin-force-reset',
        createdSourceAppVersion: CURRENT_REVISION.revisionCode,
        createdHost: runtimeHost,
      });
    }

    await markMenusInitializedFlag();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'menus');
  }
}

// Subscribe to Shop Hero Banner
export function subscribeShopHeroBanner(
  onUpdate: (bannerUrl: string) => void
): () => void {
  const localBanner = localStorage.getItem('baan_steak_custom_hero');
  if (localBanner) {
    onUpdate(localBanner);
  }

  const settingsDocRef = doc(db, 'settings', 'shop');
  return onSnapshot(
    settingsDocRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.heroBannerUrl) {
          localStorage.setItem('baan_steak_custom_hero', data.heroBannerUrl);
          onUpdate(data.heroBannerUrl);
        }
      }
    },
    (err) => {
      console.warn('Could not subscribe to shop settings banner:', err);
    }
  );
}

// Update Shop Hero Banner
export async function updateShopHeroBanner(dataUrl: string): Promise<void> {
  localStorage.setItem('baan_steak_custom_hero', dataUrl);
  try {
    const settingsDocRef = doc(db, 'settings', 'shop');
    await setDoc(settingsDocRef, { heroBannerUrl: dataUrl }, { merge: true });
  } catch (err) {
    console.warn('Failed to sync banner to Firestore, saved locally:', err);
  }
}

// Reset Shop Hero Banner (never deletes settings/shop — merges default hero URL only)
export async function resetShopHeroBanner(): Promise<void> {
  localStorage.removeItem('baan_steak_custom_hero');
  try {
    const settingsDocRef = doc(db, 'settings', 'shop');
    await setDoc(
      settingsDocRef,
      { heroBannerUrl: '/IMG_20261007_161813.jpg', updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (err) {
    console.warn('Failed to reset hero banner in Firestore:', err);
  }
}

// Subscribe Daily Expenses Real-time from Firestore
export function subscribeDailyExpenses(
  onUpdate: (records: DailyExpenseRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const expRef = collection(db, 'daily_expenses');
  return onSnapshot(
    expRef,
    (snapshot) => {
      const list: DailyExpenseRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const items: DailyExpenseItem[] = Array.isArray(data.items)
          ? data.items.map((it: any) => ({
              id: String(it.id || `${Date.now()}_${Math.random()}`),
              category: String(it.category || 'อื่นๆ'),
              title: String(it.title || ''),
              amount: Math.max(0, Number(it.amount) || 0),
              note: it.note ? String(it.note) : '',
              createdAt: String(it.createdAt || new Date().toISOString()),
            }))
          : [];
        const totalExpense = items.reduce((s, it) => s + it.amount, 0);
        list.push({
          id: docSnap.id,
          dateKey: String(data.dateKey || docSnap.id),
          thaiDate: String(data.thaiDate || docSnap.id),
          items,
          totalExpense: Number(data.totalExpense) >= 0 ? Number(data.totalExpense) : totalExpense,
          updatedAt: String(data.updatedAt || ''),
        });
      });
      list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'daily_expenses');
    }
  );
}

// Format YYYY-MM-DD key to Thai readable date "13 / 11 / 2569"
export function formatDateKeyToThai(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return dateKey;
  return `${day} / ${month} / ${year + 543}`;
}

// Save or update itemized daily expenses for a given YYYY-MM-DD dateKey
export async function saveDailyExpenseRecord(
  dateKey: string,
  items: DailyExpenseItem[]
): Promise<void> {
  const cleanKey = dateKey.trim().slice(0, 20);
  if (!cleanKey) throw new Error('กรุณาระบุวันที่');

  const sanitizedItems: DailyExpenseItem[] = items
    .filter((it) => it.title.trim() !== '' || Number(it.amount) > 0)
    .map((it) => ({
      id: it.id || `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category: (it.category || 'อื่นๆ').trim().slice(0, 80),
      title: (it.title || 'รายจ่าย').trim().slice(0, 160),
      amount: Math.max(0, Number(it.amount) || 0),
      note: (it.note || '').trim().slice(0, 250),
      createdAt: it.createdAt || new Date().toISOString(),
    }));

  const totalExpense = sanitizedItems.reduce((sum, it) => sum + it.amount, 0);
  const expRef = doc(db, 'daily_expenses', cleanKey);

  try {
    await setDoc(expRef, {
      dateKey: cleanKey,
      thaiDate: formatDateKeyToThai(cleanKey),
      items: sanitizedItems,
      totalExpense,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `daily_expenses/${cleanKey}`);
  }
}


