import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Ban,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  Flame,
  Gift,
  ListChecks,
  Loader2,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Store,
  Timer,
  Truck,
  Trash2,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { DiningType, MenuItem, Order, OrderStatus, RestaurantTable, ShopSettings } from '../types';
import {
  adjustOrderPrepTime,
  cancelOrder,
  clearOrdersHistory,
  confirmOrderTransferPayment,
  deleteOrder,
  extractOrderTableIdentifier,
  getOrderCompletionSummary,
  isOrderHoldingTable,
  NEXT_ORDER_STATUS_MAP,
  normalizeOrderStatus,
  removeOrderLineItem,
  updateOrderStatus,
  updateTableStatus,
} from '../services/menuService';
import { audioAlert } from '../utils/audioAlert';
import {
  DEFAULT_SHOP_PREP_MINUTES,
  getDailyKitchenSpeedStats,
  getOrderTimingMetrics,
  isOrderItemCancelled,
} from '../utils/orderPrepUtils';
import { OrderReceiptModal } from './OrderReceiptModal';
import { AdminCreateOrderModal } from './AdminCreateOrderModal';
import { AdminAppendItemModal } from './AdminAppendItemModal';
import { CircularStatusStepper, OrderCompletionBadge } from './CircularStatusStepper';
import { OrderStatusModal } from './OrderStatusModal';
import { CheckBillModal } from './CheckBillModal';
import { TableDetailModal } from './TableDetailModal';
import { PromptPayPaymentModal } from './PromptPayPaymentModal';
import { Circular3DButton, Circle3DTone } from './Circular3DButton';
import { OrderItemEditorModal } from './OrderItemEditorModal';

interface AdminOrdersManagerProps {
  orders: Order[];
  menus?: MenuItem[];
  tables?: RestaurantTable[];
  settings?: ShopSettings;
  defaultPrepTimeMinutes?: number;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const ACTIVE_STATUS_FILTERS: Array<'ทั้งหมด' | 'รับออเดอร์' | 'กำลังทำ' | 'ส่งออเดอร์' | 'กำลังส่ง'> = [
  'ทั้งหมด',
  'รับออเดอร์',
  'กำลังทำ',
  'ส่งออเดอร์',
  'กำลังส่ง',
];

const STATUS_BADGE_STYLES: Record<
  OrderStatus,
  { bg: string; text: string; border: string; label: string }
> = {
  รับออเดอร์: {
    bg: 'bg-amber-100',
    text: 'text-amber-800',
    border: 'border-amber-300',
    label: '🟡 รับออเดอร์',
  },
  กำลังทำ: {
    bg: 'bg-blue-100',
    text: 'text-blue-800',
    border: 'border-blue-300',
    label: '🔵 กำลังทำ',
  },
  ส่งออเดอร์: {
    bg: 'bg-orange-100',
    text: 'text-orange-800',
    border: 'border-orange-300',
    label: '🚚 ส่งออเดอร์',
  },
  กำลังส่ง: {
    bg: 'bg-orange-100',
    text: 'text-orange-800',
    border: 'border-orange-300',
    label: '🚚 กำลังส่ง',
  },
  ส่งแล้ว: {
    bg: 'bg-emerald-100',
    text: 'text-emerald-800',
    border: 'border-emerald-300',
    label: '🟢 ส่งแล้ว',
  },
  เช็คบิล: {
    bg: 'bg-teal-100',
    text: 'text-teal-900',
    border: 'border-teal-400',
    label: '💰 เช็คบิลแล้ว',
  },
  ยกเลิก: {
    bg: 'bg-rose-100',
    text: 'text-rose-800',
    border: 'border-rose-300',
    label: '❌ ยกเลิก',
  },
};

// Render Delivery / Dining Type Badge: มาเอง, สั่งกลับบ้าน, นำส่ง, นัดรับ
export function renderDeliveryTypeBadge(deliveryType?: DiningType, tableNumber?: number | string) {
  if (deliveryType === 'สั่งกลับบ้าน') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-purple-100 text-purple-900 border border-purple-300 rounded-xl text-xs font-black whitespace-nowrap shadow-2xs">
        <ShoppingBag className="w-3.5 h-3.5 text-purple-700 shrink-0" />
        <span>🛍️ สั่งกลับบ้าน</span>
      </span>
    );
  }
  if (deliveryType === 'นัดรับอาหาร') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-400 text-stone-950 border-2 border-amber-600 rounded-xl text-xs font-black shadow-md ring-2 ring-amber-300 whitespace-nowrap animate-pulse">
        <MapPin className="w-3.5 h-3.5 text-stone-950 shrink-0 fill-amber-700" />
        <span>📍 นัดรับ (นัดหมายร้าน)</span>
      </span>
    );
  }
  if (deliveryType === 'มาทานที่ร้าน') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-xl text-xs font-black whitespace-nowrap shadow-2xs">
        <Store className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span>{tableNumber ? `🍽️ ทานที่ร้าน (โต๊ะ ${tableNumber})` : '🍽️ มาเอง (ทานร้าน)'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-100 text-sky-900 border border-sky-300 rounded-xl text-xs font-black whitespace-nowrap shadow-2xs">
      <Truck className="w-3.5 h-3.5 text-sky-700 shrink-0" />
      <span>🛵 นำส่ง (ส่งถึงบ้าน)</span>
    </span>
  );
}

export function renderPaymentBadge(order: Order) {
  if (order.paymentMethod === 'โอนชำระ' && order.paymentStatus === 'paid') {
    const amt = order.transferAmount ?? order.totalAmount;
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300 whitespace-nowrap">
        <span>📲 โอนแล้ว ฿{amt.toLocaleString()}</span>
      </span>
    );
  }
  if (order.paymentMethod === 'โอนชำระ') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap">
        <span>⏳ รอโอน ฿{order.totalAmount.toLocaleString()}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-stone-700 border border-stone-200 whitespace-nowrap">
      <span>💵 เงินสด</span>
    </span>
  );
}

// Format Date: e.g. "8 ต.ค. 2026"
export function formatOrderDate(isoString?: string): string {
  if (!isoString) return '-';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '-';
    const day = d.getDate();
    const thaiMonths = [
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
    const month = thaiMonths[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return '-';
  }
}

// Format Time: e.g. "22:08 น."
export function formatOrderTime(isoString?: string): string {
  if (!isoString) return '-';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '-';
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes} น.`;
  } catch {
    return '-';
  }
}

// Combined Date & Time format helper
export function formatOrderDateTime(isoString?: string): string {
  if (!isoString) return '-';
  return `${formatOrderDate(isoString)} ${formatOrderTime(isoString)}`;
}

export type OrderDateRangeFilter = 'all' | 'today' | 'yesterday' | '7days';

export function isOrderInDateRange(
  isoString: string | undefined,
  range: OrderDateRangeFilter
): boolean {
  if (range === 'all') return true;
  if (!isoString) return false;
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return false;

  const now = new Date();
  const orderDayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const sevenDaysStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();

  if (range === 'today') return orderDayStart === todayStart;
  if (range === 'yesterday') return orderDayStart === yesterdayStart;
  if (range === '7days') return orderDayStart >= sevenDaysStart && orderDayStart <= todayStart;
  return true;
}

const DATE_RANGE_OPTIONS: Array<{
  id: OrderDateRangeFilter;
  label: string;
  shortDesc: string;
}> = [
  { id: 'all', label: 'ทั้งหมด', shortDesc: 'ทุกวัน' },
  { id: 'today', label: 'วันนี้', shortDesc: 'เฉพาะวันนี้' },
  { id: 'yesterday', label: 'เมื่อวาน', shortDesc: 'เมื่อวานนี้' },
  { id: '7days', label: '7 วันล่าสุด', shortDesc: 'ย้อนหลัง 7 วัน' },
];

export const AdminOrdersManager: React.FC<AdminOrdersManagerProps> = ({
  orders,
  menus = [],
  tables = [],
  settings,
  defaultPrepTimeMinutes = DEFAULT_SHOP_PREP_MINUTES,
  onNotify,
}) => {
  const [selectedFilter, setSelectedFilter] = useState<
    'ทั้งหมด' | 'รับออเดอร์' | 'กำลังทำ' | 'ส่งออเดอร์' | 'กำลังส่ง'
  >('ทั้งหมด');
  const [viewTab, setViewTab] = useState<'all' | 'active' | 'archived' | 'checkedout' | 'cancelled'>('active');
  const [dateRange, setDateRange] = useState<OrderDateRangeFilter>('all');
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState<string>('ลูกค้ายกเลิก / ร้านพิจารณาไม่รับ');
  const [isCancelling, setIsCancelling] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // New order modal & append order modal states
  const [isCreateOrderModalOpen, setIsCreateOrderModalOpen] = useState(false);
  const [createOrderPresetTable, setCreateOrderPresetTable] = useState<string | undefined>(undefined);
  const [orderToAppend, setOrderToAppend] = useState<Order | null>(null);

  // Dedicated Popups: Circular Status Popup, Check-Bill Summary Popup, Real-time Table Popup, QR Payment Popup
  const [statusModalOrderId, setStatusModalOrderId] = useState<string | null>(null);
  const [checkBillOrderId, setCheckBillOrderId] = useState<string | null>(null);
  const [qrModalOrderId, setQrModalOrderId] = useState<string | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);

  // Audio alert state (global audio alert is managed in App.tsx)
  const [isAudioEnabled, setIsAudioEnabled] = useState(() => audioAlert.isEnabled());
  const [isAudioUnlocked, setIsAudioUnlocked] = useState(() => audioAlert.isAudioUnlocked());

  // Delete & Clear Order History states (Admin only)
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearScope, setClearScope] = useState<'all' | 'archived_and_cancelled' | 'active_only'>('all');
  const [resetCustomerStats, setResetCustomerStats] = useState(true);
  const [isClearing, setIsClearing] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [isDeletingSingle, setIsDeletingSingle] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [adjustingPrepId, setAdjustingPrepId] = useState<string | null>(null);
  const [confirmingTransferId, setConfirmingTransferId] = useState<string | null>(null);
  const [isDetailDockCollapsed, setIsDetailDockCollapsed] = useState(false);
  const [detailActionPopup, setDetailActionPopup] = useState<'advance-status' | 'confirm-transfer' | null>(null);
  const [transferPopupAmount, setTransferPopupAmount] = useState<string>('');
  const [isTransferFeedExpanded, setIsTransferFeedExpanded] = useState(false);

  // Per-item Add / Edit / Swap / Delete modal state & inline delete confirm inside Detail modal
  const [itemEditorTarget, setItemEditorTarget] = useState<{
    orderId: string;
    initialItemIndex: number | null;
    initialMode: 'list' | 'add';
  } | null>(null);
  const [detailDeletingItemIdx, setDetailDeletingItemIdx] = useState<number | null>(null);
  const [isDetailDeletingItem, setIsDetailDeletingItem] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return audioAlert.subscribeState(() => {
      setIsAudioEnabled(audioAlert.isEnabled());
      setIsAudioUnlocked(audioAlert.isAudioUnlocked());
    });
  }, []);

  const handleConfirmTransferPayment = async (order: Order, overrideAmount?: number) => {
    if (confirmingTransferId) return;
    audioAlert.unlock();
    setConfirmingTransferId(order.id);
    try {
      const targetAmount =
        typeof overrideAmount === 'number' && Number.isFinite(overrideAmount) && overrideAmount >= 0
          ? overrideAmount
          : order.totalAmount;
      const res = await confirmOrderTransferPayment(order, targetAmount, 'admin');
      const dedupKey = `${order.id}_${res.transferReportedAt}`;
      audioAlert.playTransferPaymentReceivedAlert({
        amount: res.transferAmount,
        order,
        dedupKey,
      });
      onNotify(
        `💰 ยืนยันรับโอน #${order.orderNumber} ยอด ฿${res.transferAmount.toLocaleString()} แล้ว`,
        'success'
      );
      setDetailActionPopup(null);
    } catch (err) {
      console.error('Confirm transfer error:', err);
      onNotify(
        err instanceof Error && err.message ? err.message : 'ไม่สามารถยืนยันยอดโอนได้',
        'error'
      );
    } finally {
      setConfirmingTransferId(null);
    }
  };

  const handleAdjustPrepTarget = async (order: Order, currentTarget: number, delta: number) => {
    const nextTarget = Math.max(1, Math.min(180, currentTarget + delta));
    if (nextTarget === currentTarget) return;
    setAdjustingPrepId(order.id);
    try {
      await adjustOrderPrepTime(order.id, nextTarget);
      onNotify(`⏱️ ปรับเวลาเป้าหมายออเดอร์ #${order.orderNumber} เป็น ${nextTarget} นาที`, 'info');
    } catch {
      onNotify('ไม่สามารถปรับเวลาทำอาหารได้', 'error');
    } finally {
      setAdjustingPrepId(null);
    }
  };

  const toggleAudio = () => {
    const next = !isAudioEnabled;
    if (next) {
      audioAlert.unlock();
    }
    setIsAudioEnabled(next);
    audioAlert.setEnabled(next);
    if (next) {
      audioAlert.triggerNewOrderAlert();
      onNotify('เปิดเสียงเตือน "มีออเดอร์เข้า" และ "เงินเข้าแล้ว" เรียบร้อย', 'info');
    } else {
      onNotify('ปิดเสียงเตือนแล้ว', 'info');
    }
  };

  const handleTestSound = () => {
    audioAlert.unlock();
    audioAlert.testVoiceAlert({ tableNumber: 1, deliveryType: 'มาทานที่ร้าน' }, 'รับออเดอร์');
    onNotify('📢 กำลังเล่นเสียงพูด: "ออเดอร์ของ โต๊ะที่ 1 ทานที่ร้าน รับออเดอร์"', 'info');
  };

  const handleTestTransferSound = () => {
    audioAlert.unlock();
    const res = audioAlert.playTransferPaymentReceivedAlert({
      amount: 350,
      bypassEnabledCheck: true,
      dedupKey: `test_transfer_${Date.now()}`,
    });
    if (!isAudioEnabled) {
      onNotify(
        '⚠️ ทดสอบเสียงดังแล้ว แต่ตอนนี้ "ปิดเสียงเตือนอยู่" — กดปุ่ม "เสียงเตือน: ปิดอยู่" ให้เป็นสีเขียวเพื่อให้ลูกค้าโอนจริงมีเสียงเตือนด้วยครับ',
        'info'
      );
      return;
    }
    if (!res.speechSupported) {
      onNotify(
        '⚠️ เบราว์เซอร์นี้ไม่รองรับเสียงพูดภาษาไทย กรุณาเปิดผ่าน Google Chrome และเปิดเสียงสื่อ (Media Volume)',
        'error'
      );
    } else if (!res.hasThaiVoice) {
      onNotify(
        '🔊 เล่นเสียงเตือนแล้ว (หากไม่ได้ยินเสียงพูดภาษาไทย ให้เปิด Google Chrome หรือเปิด TTS ภาษาไทย และเพิ่มเสียงสื่อ)',
        'info'
      );
    } else {
      onNotify('💰 กำลังเล่นเสียง: "เงินเข้าแล้ว ยอดโอน 350 บาท" (ปลดล็อกเสียงเบราว์เซอร์เรียบร้อย)', 'success');
    }
  };

  const handleReplayTransferSpeech = (order: Order) => {
    audioAlert.unlock();
    const amount = order.transferAmount ?? order.totalAmount;
    const res = audioAlert.playTransferPaymentReceivedAlert({
      amount,
      order,
      bypassEnabledCheck: true,
      dedupKey: `replay_${order.id}_${Date.now()}`,
    });
    if (!res.speechSupported) {
      onNotify('⚠️ เบราว์เซอร์นี้ไม่รองรับเสียงพูดภาษาไทย (เล่นเฉพาะเสียงติ๊งต่อง)', 'info');
    } else {
      onNotify(`🔊 เล่นเสียงแจ้งเงินเข้า: "เงินเข้าแล้ว ยอดโอน ${amount.toLocaleString()} บาท"`, 'success');
    }
  };

  const handleFreeTable = async (tableNumber: number | string) => {
    try {
      const rawNum = String(tableNumber).trim();
      const parsed = parseInt(rawNum, 10);
      const tableId = !isNaN(parsed) ? `table_${parsed}` : `table_${rawNum}`;
      await updateTableStatus(tableId, false);
      onNotify(`🟢 คืนสถานะ "โต๊ะ ${rawNum}" เป็นโต๊ะว่างเรียบร้อยแล้ว`, 'success');
    } catch {
      onNotify(`ไม่สามารถเปลี่ยนสถานะโต๊ะ ${tableNumber} ได้`, 'error');
    }
  };

  // Handle bulk order history clearing
  const handleExecuteClearOrders = async () => {
    setIsClearing(true);
    try {
      const res = await clearOrdersHistory({
        scope: clearScope,
        resetCustomerPoints: resetCustomerStats,
      });

      const scopeName =
        clearScope === 'all'
          ? 'ออเดอร์ทั้งหมด'
          : clearScope === 'archived_and_cancelled'
          ? 'ออเดอร์ส่งแล้วและยกเลิก'
          : 'ออเดอร์ที่ค้างอยู่';

      let msg = `🗑️ เคลียร์ประวัติ${scopeName}เรียบร้อยแล้ว (${res.deletedOrdersCount} รายการ)`;
      if (res.resetCustomersCount > 0) {
        msg += ` พร้อมรีเซ็ตแต้มสะสมลูกค้า ${res.resetCustomersCount} ราย`;
      }
      onNotify(msg, 'success');
      setShowClearModal(false);
    } catch (err) {
      console.error('Clear orders error:', err);
      onNotify('เกิดข้อผิดพลาดในการเคลียร์ประวัติออเดอร์', 'error');
    } finally {
      setIsClearing(false);
    }
  };

  // Handle single order permanent deletion
  const handleExecuteDeleteSingleOrder = async () => {
    if (!orderToDelete) return;
    setIsDeletingSingle(true);
    try {
      await deleteOrder(orderToDelete.id);
      onNotify(`🗑️ ลบออเดอร์ #${orderToDelete.orderNumber} ออกจากระบบเรียบร้อยแล้ว`, 'info');
      if (detailOrder?.id === orderToDelete.id) {
        setDetailOrder(null);
      }
      setOrderToDelete(null);
    } catch (err) {
      console.error('Delete single order error:', err);
      onNotify('เกิดข้อผิดพลาดในการลบออเดอร์', 'error');
    } finally {
      setIsDeletingSingle(false);
    }
  };

  // Normalize order statuses and sort newest first
  const normalizedOrders = useMemo(() => {
    return orders
      .map((o) => ({
        ...o,
        status: normalizeOrderStatus(o.status),
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders]);

  const speedStats = useMemo(
    () => getDailyKitchenSpeedStats(normalizedOrders, menus, defaultPrepTimeMinutes, nowMs),
    [normalizedOrders, menus, defaultPrepTimeMinutes, nowMs]
  );

  // Apply date-range filter to normalized orders for review tabs while keeping live table state intact
  const dateFilteredOrders = useMemo(() => {
    if (dateRange === 'all') return normalizedOrders;
    return normalizedOrders.filter((o) => isOrderInDateRange(o.createdAt, dateRange));
  }, [normalizedOrders, dateRange]);

  const totalLiveActiveCount = useMemo(() => {
    return normalizedOrders.filter(
      (o) =>
        o.status !== 'ส่งแล้ว' &&
        o.status !== 'เช็คบิล' &&
        o.status !== 'ยกเลิก' &&
        !o.isArchived &&
        !o.isCancelled
    ).length;
  }, [normalizedOrders]);

  // 1. Active Orders: NOT 'ส่งแล้ว', NOT 'เช็คบิล', NOT 'ยกเลิก' AND NOT isArchived
  const activeOrders = useMemo(() => {
    return dateFilteredOrders.filter(
      (o) =>
        o.status !== 'ส่งแล้ว' &&
        o.status !== 'เช็คบิล' &&
        o.status !== 'ยกเลิก' &&
        !o.isArchived &&
        !o.isCancelled
    );
  }, [dateFilteredOrders]);

  // 2. Archived / Delivered Orders awaiting checkout: status is 'ส่งแล้ว'
  const archivedOrders = useMemo(() => {
    return dateFilteredOrders.filter(
      (o) => o.status === 'ส่งแล้ว' && !o.isCancelled
    );
  }, [dateFilteredOrders]);

  // 2.5 Checked-out Orders: status is 'เช็คบิล'
  const checkedOutOrders = useMemo(() => {
    return dateFilteredOrders.filter(
      (o) => o.status === 'เช็คบิล' && !o.isCancelled
    );
  }, [dateFilteredOrders]);

  // 3. Cancelled Orders: status is 'ยกเลิก' or isCancelled
  const cancelledOrders = useMemo(() => {
    return dateFilteredOrders.filter(
      (o) => o.status === 'ยกเลิก' || o.isCancelled
    );
  }, [dateFilteredOrders]);

  // Per-range counts specifically for the currently active viewTab
  const currentTabDateCounts = useMemo(() => {
    const matchesCurrentTab = (o: Order) => {
      if (viewTab === 'all') return true;
      if (viewTab === 'active') {
        return (
          o.status !== 'ส่งแล้ว' &&
          o.status !== 'เช็คบิล' &&
          o.status !== 'ยกเลิก' &&
          !o.isArchived &&
          !o.isCancelled
        );
      }
      if (viewTab === 'archived') return o.status === 'ส่งแล้ว' && !o.isCancelled;
      if (viewTab === 'checkedout') return o.status === 'เช็คบิล' && !o.isCancelled;
      return o.status === 'ยกเลิก' || Boolean(o.isCancelled);
    };

    const tabOrders = normalizedOrders.filter(matchesCurrentTab);
    return {
      all: tabOrders.length,
      today: tabOrders.filter((o) => isOrderInDateRange(o.createdAt, 'today')).length,
      yesterday: tabOrders.filter((o) => isOrderInDateRange(o.createdAt, 'yesterday')).length,
      '7days': tabOrders.filter((o) => isOrderInDateRange(o.createdAt, '7days')).length,
    };
  }, [normalizedOrders, viewTab]);

  // Financial totals for selected historical tabs
  const allNonCancelledTotalAmount = useMemo(
    () =>
      dateFilteredOrders
        .filter((o) => o.status !== 'ยกเลิก' && !o.isCancelled)
        .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
    [dateFilteredOrders]
  );
  const archivedTotalAmount = useMemo(
    () => archivedOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
    [archivedOrders]
  );
  const checkedOutTotalAmount = useMemo(
    () => checkedOutOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
    [checkedOutOrders]
  );
  const cancelledTotalAmount = useMemo(
    () => cancelledOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
    [cancelledOrders]
  );

  // Apply active status filter
  const displayedActiveOrders = useMemo(() => {
    if (selectedFilter === 'ทั้งหมด') return activeOrders;
    return activeOrders.filter((o) => o.status === selectedFilter);
  }, [activeOrders, selectedFilter]);

  // Counts for filters
  const counts = useMemo(() => {
    return {
      ทั้งหมด: activeOrders.length,
      รับออเดอร์: activeOrders.filter((o) => o.status === 'รับออเดอร์').length,
      กำลังทำ: activeOrders.filter((o) => o.status === 'กำลังทำ').length,
      ส่งออเดอร์: activeOrders.filter((o) => o.status === 'ส่งออเดอร์' || o.status === 'กำลังส่ง').length,
      กำลังส่ง: activeOrders.filter((o) => o.status === 'กำลังส่ง').length,
      ส่งแล้ว: archivedOrders.length,
      เช็คบิล: checkedOutOrders.length,
      ยกเลิก: cancelledOrders.length,
    };
  }, [activeOrders, archivedOrders, checkedOutOrders, cancelledOrders]);

  // Live Real-time Map of active orders per table number
  const ordersByTableKey = useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const ord of normalizedOrders) {
      if (!isOrderHoldingTable(ord)) continue;
      const key = extractOrderTableIdentifier(ord);
      if (!key) continue;
      const parsed = parseInt(key, 10);
      const normKey = !isNaN(parsed) ? String(parsed) : key;
      const existing = map.get(normKey) || [];
      existing.push(ord);
      map.set(normKey, existing);
    }
    return map;
  }, [normalizedOrders]);

  // Live synced references for modals
  const liveDetailOrder = useMemo(
    () => (detailOrder ? normalizedOrders.find((o) => o.id === detailOrder.id) || detailOrder : null),
    [normalizedOrders, detailOrder]
  );

  const liveStatusModalOrder = useMemo(
    () => (statusModalOrderId ? normalizedOrders.find((o) => o.id === statusModalOrderId) || null : null),
    [normalizedOrders, statusModalOrderId]
  );

  const liveCheckBillOrder = useMemo(
    () => (checkBillOrderId ? normalizedOrders.find((o) => o.id === checkBillOrderId) || null : null),
    [normalizedOrders, checkBillOrderId]
  );

  const liveQrModalOrder = useMemo(
    () => (qrModalOrderId ? normalizedOrders.find((o) => o.id === qrModalOrderId) || null : null),
    [normalizedOrders, qrModalOrderId]
  );

  const liveItemEditorOrder = useMemo(
    () =>
      itemEditorTarget
        ? normalizedOrders.find((o) => o.id === itemEditorTarget.orderId) || null
        : null,
    [normalizedOrders, itemEditorTarget]
  );

  const liveSelectedTable = useMemo(
    () => (selectedTableId ? tables.find((t) => t.id === selectedTableId) || null : null),
    [tables, selectedTableId]
  );

  const liveSelectedTableOrders = useMemo(() => {
    if (!liveSelectedTable) return [];
    return ordersByTableKey.get(String(liveSelectedTable.number)) || [];
  }, [liveSelectedTable, ordersByTableKey]);

  const availableTablesCount = useMemo(
    () => tables.filter((t) => !t.isOccupied && !(ordersByTableKey.get(String(t.number))?.length)).length,
    [tables, ordersByTableKey]
  );

  // 2.6 Incoming Transfer Payments Monitor data (เฉพาะรายการที่เงินโอนเข้าแล้ว)
  const paidTransferOrders = useMemo(() => {
    return dateFilteredOrders
      .filter(
        (o) =>
          !o.isCancelled &&
          o.status !== 'ยกเลิก' &&
          o.paymentMethod === 'โอนชำระ' &&
          o.paymentStatus === 'paid'
      )
      .sort((a, b) => {
        const tsA = new Date(a.transferReportedAt || a.paidAt || a.checkedOutAt || a.createdAt).getTime();
        const tsB = new Date(b.transferReportedAt || b.paidAt || b.checkedOutAt || b.createdAt).getTime();
        return tsB - tsA;
      });
  }, [dateFilteredOrders]);

  const paidTransferSum = useMemo(
    () => paidTransferOrders.reduce((sum, o) => sum + (Number(o.transferAmount ?? o.totalAmount) || 0), 0),
    [paidTransferOrders]
  );

  const visiblePaidTransfers = useMemo(
    () => (isTransferFeedExpanded ? paidTransferOrders : paidTransferOrders.slice(0, 5)),
    [paidTransferOrders, isTransferFeedExpanded]
  );

  const getTransferSourceText = (order: Order): string => {
    if (order.paymentGateway === 'omise_promptpay') return 'Omise PromptPay QR';
    if (order.paymentGateway === 'slip_verify') return 'ตรวจสลิปอัตโนมัติ';
    if (order.paymentGateway === 'manual') return 'ร้าน/ลูกค้าแจ้งยืนยันโอน';
    if (order.paymentRef) return `PromptPay (${order.paymentRef})`;
    return 'โอนชำระ (PromptPay)';
  };

  // Handle strictly 1-way status change with voice alert
  const handleNextStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      setUpdatingId(order.id);
      await updateOrderStatus(order, nextStatus);

      // 🔊 เล่นเสียงเตือนพูดระบุสถานะออเดอร์ตามขั้นตอน:
      audioAlert.playOrderStatusAlert(
        {
          customerName: order.customerName,
          tableNumber: order.tableNumber,
          deliveryType: order.deliveryType,
          orderNumber: order.orderNumber,
          status: nextStatus,
        },
        nextStatus
      );

      if (nextStatus === 'เช็คบิล') {
        const hasTable = extractOrderTableIdentifier(order) !== '';
        onNotify(
          hasTable
            ? `💰 เช็คบิลออเดอร์ #${order.orderNumber} เรียบร้อย (อัปเดตโต๊ะเป็น "โต๊ะว่าง" แล้ว)`
            : `💰 เช็คบิลออเดอร์ #${order.orderNumber} เรียบร้อยแล้ว`,
          'success'
        );
        if (detailOrder?.id === order.id) {
          setDetailOrder(null);
        }
      } else if (nextStatus === 'ส่งแล้ว') {
        onNotify(
          `ออเดอร์ #${order.orderNumber} ส่งแล้ว และบันทึกประวัติลูกค้าเรียบร้อย (กด "เช็คบิล" ได้เมื่อชำระเงิน)`,
          'success'
        );
        if (detailOrder?.id === order.id) {
          setDetailOrder(null);
        }
      } else {
        onNotify(`อัปเดตสถานะเป็น "${nextStatus}" เรียบร้อย`, 'success');
      }
    } catch (err) {
      console.error('Update status error:', err);
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนสถานะได้';
      onNotify(msg, 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  // Confirm cancel order action with voice alert
  const handleConfirmCancel = async () => {
    if (!orderToCancel) return;
    try {
      setIsCancelling(true);
      await cancelOrder(orderToCancel, cancelReasonInput.trim() || 'ยกเลิกโดยทางร้าน');

      // 🔊 แจ้งเตือนเสียงยกเลิก
      audioAlert.playOrderStatusAlert(
        {
          customerName: orderToCancel.customerName,
          tableNumber: orderToCancel.tableNumber,
          deliveryType: orderToCancel.deliveryType,
          orderNumber: orderToCancel.orderNumber,
          status: 'ยกเลิก',
        },
        'ยกเลิก'
      );

      onNotify(
        `ยกเลิกออเดอร์ #${orderToCancel.orderNumber} เรียบร้อย (ลบออกจากรายการออเดอร์ และบันทึกประวัติเมนูเรียบร้อย)`,
        'info'
      );
      setOrderToCancel(null);
      if (detailOrder?.id === orderToCancel.id) {
        setDetailOrder(null);
      }
    } catch (err) {
      console.error('Cancel order error:', err);
      onNotify('เกิดข้อผิดพลาดในการยกเลิกออเดอร์', 'error');
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="space-y-4 text-stone-900 w-full max-w-full min-w-0">
      {/* 1. Header & Organized 3D Circular Order Controls */}
      <div className="bg-white rounded-3xl p-3.5 sm:p-5 border border-stone-200 shadow-xs flex flex-col gap-4 w-full max-w-full min-w-0 overflow-hidden">
        {/* Top Row: Title + Circular Command Dock */}
        <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-xl font-black text-stone-900 flex items-center gap-1.5">
                <ShoppingBag className="w-5 h-5 text-red-600 shrink-0" />
                <span>รายการออเดอร์</span>
              </h2>
              <span className="px-2.5 py-0.5 bg-red-100 text-red-700 text-xs font-black rounded-full shrink-0 tabular-nums">
                Active: {totalLiveActiveCount}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-stone-500 mt-0.5 leading-relaxed">
              จัดการบิลและรายเมนูด้วยปุ่มไอคอนวงกลม 3 มิติ • แตะไอคอนเพื่อเพิ่ม แก้ไข เปลี่ยนเมนู หรือเช็คบิล
            </p>
          </div>

          {/* 3D Circular Quick Command Dock */}
          <div className="flex flex-wrap items-start gap-2.5 sm:gap-3">
            <Circular3DButton
              icon={<Plus className="w-5 h-5 stroke-[3]" />}
              label="คีย์ออเดอร์"
              title="แอดมินคีย์ออเดอร์ใหม่ สั่งหน้าร้าน โต๊ะ หรือทางโทรศัพท์ (POS)"
              tone="red"
              size="md"
              onClick={() => {
                setCreateOrderPresetTable(undefined);
                setIsCreateOrderModalOpen(true);
              }}
            />
            <Circular3DButton
              icon={isAudioEnabled ? <Volume2 className="w-4.5 h-4.5" /> : <VolumeX className="w-4.5 h-4.5" />}
              label={isAudioEnabled ? 'เสียงเปิด' : 'เสียงปิด'}
              title={isAudioEnabled ? 'คลิกเพื่อปิดเสียงเตือนอัตโนมัติ' : 'คลิกเพื่อเปิดเสียงเตือนอัตโนมัติ'}
              tone={isAudioEnabled ? 'emerald' : 'pearl'}
              size="md"
              onClick={toggleAudio}
            />
            <Circular3DButton
              icon={<Bell className="w-4.5 h-4.5" />}
              label="ลองออเดอร์"
              title="ทดสอบเสียงเตือน 'มีออเดอร์เข้า'"
              tone="gold"
              size="md"
              onClick={handleTestSound}
            />
            <Circular3DButton
              icon={<Smartphone className="w-4.5 h-4.5" />}
              label="ลองเงินเข้า"
              title="ทดสอบเสียงเตือน 'เงินเข้าแล้ว ยอดโอน 350 บาท'"
              tone="teal"
              size="md"
              onClick={handleTestTransferSound}
            />
            <Circular3DButton
              icon={<Trash2 className="w-4.5 h-4.5" />}
              label="ลบประวัติ"
              title="ลบประวัติออเดอร์ หรือเคลียร์ออเดอร์ทดลอง"
              tone="rose"
              size="md"
              onClick={() => setShowClearModal(true)}
            />
          </div>
        </div>

        {/* Audio Status Banner (Only when audio disabled or browser autoplay locked) */}
        {!isAudioEnabled ? (
          <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
            <span>
              🔇 ตอนนี้ปิดเสียงเตือนอยู่ — กดปุ่มวงกลม &quot;เสียงปิด&quot; ด้านบนให้เป็นสีเขียว เพื่อให้เครื่องพูดแจ้งเมื่อมีออเดอร์หรือเงินเข้า
            </span>
          </div>
        ) : !isAudioUnlocked ? (
          <button
            type="button"
            onClick={() => {
              audioAlert.unlock();
              audioAlert.playChime('transfer');
              onNotify('🔊 ปลดล็อกเสียงเตือนบนเบราว์เซอร์เรียบร้อย พร้อมแจ้งเตือนเงินเข้าอัตโนมัติ', 'success');
            }}
            className="w-full text-left text-[11px] font-bold text-amber-950 bg-amber-100/80 hover:bg-amber-200/80 border border-amber-300 rounded-2xl px-3 py-2 transition flex items-center justify-between gap-2 cursor-pointer"
          >
            <span>
              🔊 แตะตรงนี้ 1 ครั้ง เพื่อปลดล็อกเสียงบน Chrome (จำเป็นสำหรับให้เสียงดังอัตโนมัติเมื่อลูกค้าโอนจากเครื่องอื่น)
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-900 text-white text-[10px] font-black whitespace-nowrap shrink-0">
              แตะเปิดเสียง
            </span>
          </button>
        ) : null}

        {/* Organized 3D Circular Filter Matrix: View Tabs + Date Range */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-3 border-t border-stone-100">
          {/* Group 1: View Switcher Circular Buttons */}
          <div className="bg-stone-50/80 rounded-2xl p-3 border border-stone-200/80 space-y-2.5">
            <div className="text-[11px] font-black text-stone-600 flex items-center justify-between">
              <span>หมวดหมู่รายการออเดอร์</span>
              <span className="text-[10px] font-bold text-stone-400">แตะเพื่อสลับดู</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 place-items-center">
              <Circular3DButton
                icon={<ListChecks className="w-4.5 h-4.5" />}
                label="ทั้งหมด"
                title="แสดงออเดอร์ทั้งหมดรวม รอจัดการ, ส่งแล้ว, เช็คบิลแล้ว และยกเลิกแล้ว"
                tone={viewTab === 'all' ? 'indigo' : 'pearl'}
                size="md"
                badge={dateFilteredOrders.length}
                active={viewTab === 'all'}
                onClick={() => setViewTab('all')}
              />
              <Circular3DButton
                icon={<Zap className="w-4.5 h-4.5" />}
                label="รอจัดการ"
                title="ออเดอร์ที่กำลังรอรับและกำลังดำเนินการ"
                tone={viewTab === 'active' ? 'red' : 'pearl'}
                size="md"
                badge={activeOrders.length}
                active={viewTab === 'active'}
                onClick={() => setViewTab('active')}
              />
              <Circular3DButton
                icon={<Archive className="w-4.5 h-4.5" />}
                label="ส่งแล้ว"
                title="ออเดอร์ที่จัดส่งแล้ว รอเช็คบิล"
                tone={viewTab === 'archived' ? 'emerald' : 'pearl'}
                size="md"
                badge={archivedOrders.length}
                active={viewTab === 'archived'}
                onClick={() => setViewTab('archived')}
              />
              <Circular3DButton
                icon={<Wallet className="w-4.5 h-4.5" />}
                label="เช็คบิลแล้ว"
                title="ออเดอร์ที่เช็คบิลและคืนสถานะโต๊ะว่างเรียบร้อยแล้ว"
                tone={viewTab === 'checkedout' ? 'teal' : 'pearl'}
                size="md"
                badge={checkedOutOrders.length}
                active={viewTab === 'checkedout'}
                onClick={() => setViewTab('checkedout')}
              />
              <Circular3DButton
                icon={<Ban className="w-4.5 h-4.5" />}
                label="ยกเลิกแล้ว"
                title="ออเดอร์ที่ยกเลิก"
                tone={viewTab === 'cancelled' ? 'obsidian' : 'pearl'}
                size="md"
                badge={cancelledOrders.length}
                active={viewTab === 'cancelled'}
                onClick={() => setViewTab('cancelled')}
              />
            </div>
          </div>

          {/* Group 2: Date-Range Filter Circular Buttons */}
          <div className="bg-stone-50/80 rounded-2xl p-3 border border-stone-200/80 space-y-2.5">
            <div className="text-[11px] font-black text-stone-600 flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-red-600" />
                <span>กรองช่วงเวลา</span>
              </span>
              {dateRange !== 'all' && (
                <button
                  type="button"
                  onClick={() => setDateRange('all')}
                  className="text-[10px] font-black text-red-600 hover:underline cursor-pointer"
                >
                  รีเซ็ตทั้งหมด
                </button>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2 place-items-center">
              {DATE_RANGE_OPTIONS.map((opt) => {
                const isSelected = dateRange === opt.id;
                const rangeCount = currentTabDateCounts[opt.id];
                const dateIcon =
                  opt.id === 'all' ? (
                    <Calendar className="w-4.5 h-4.5" />
                  ) : opt.id === 'today' ? (
                    <Clock className="w-4.5 h-4.5" />
                  ) : opt.id === 'yesterday' ? (
                    <RefreshCw className="w-4.5 h-4.5" />
                  ) : (
                    <Timer className="w-4.5 h-4.5" />
                  );
                return (
                  <Circular3DButton
                    key={opt.id}
                    icon={dateIcon}
                    label={opt.id === '7days' ? '7 วันล่าสุด' : opt.label}
                    title={opt.shortDesc}
                    tone={isSelected ? 'obsidian' : 'pearl'}
                    size="md"
                    badge={rangeCount}
                    active={isSelected}
                    onClick={() => setDateRange(opt.id)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 2.2 KITCHEN SERVICE-SPEED SLA SUMMARY BAR (ความเร็วครัววันนี้) */}
      <div className="bg-white rounded-2xl p-3 sm:p-3.5 border border-stone-200 shadow-xs space-y-2 w-full max-w-full min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-stone-900">
            <Timer className="w-4 h-4 text-red-600 shrink-0" />
            <span>ความเร็วครัววันนี้ (Service Speed)</span>
          </div>
          <span className="text-[11px] font-bold text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
            เกณฑ์มาตรฐานร้าน ~{defaultPrepTimeMinutes} น.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="px-2.5 py-1 rounded-xl bg-stone-100 text-stone-800 font-bold">
            กำลังทำ {speedStats.activeCount} ออเดอร์
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
            🟢 ทันเวลา {speedStats.onTrackCount}
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 font-bold">
            🟡 ใกล้ครบ {speedStats.warningCount}
          </span>
          <span
            className={`px-2.5 py-1 rounded-xl border font-bold ${
              speedStats.overdueCount > 0
                ? 'bg-rose-100 text-rose-800 border-rose-300 animate-pulse'
                : 'bg-stone-50 text-stone-600 border-stone-200'
            }`}
          >
            🔴 ล่าช้า {speedStats.overdueCount}
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-sky-50 text-sky-900 border border-sky-200 font-bold">
            ✅ เสร็จวันนี้ {speedStats.completedTodayCount}
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-stone-50 text-stone-800 border border-stone-200 font-bold">
            ⏱️ เฉลี่ยจริง ~{speedStats.avgActualPrepMinutes} น. • ทันเป้า {speedStats.onTimeRatePct}%
          </span>
        </div>
      </div>

      {/* 2.5 REAL-TIME TABLE STATUS BOARD IN ADMIN (Requirement 4) */}
      {tables.length > 0 && (
        <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-stone-200 shadow-xs space-y-2.5 w-full max-w-full min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <h3 className="text-xs sm:text-sm font-black text-stone-900 truncate">
                🍽️ สถานะโต๊ะแบบเรียลไทม์ (แตะโต๊ะเพื่อเพิ่มเมนู / อัปเดตสถานะ)
              </h3>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border shrink-0 ${
                availableTablesCount === 0
                  ? 'bg-rose-100 text-rose-800 border-rose-300'
                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
              }`}
            >
              ว่าง {availableTablesCount}/{tables.length} โต๊ะ
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
            {tables.map((tbl) => {
              const tblOrders = ordersByTableKey.get(String(tbl.number)) || [];
              const primaryOrd = tblOrders[0];
              const isBusy = tbl.isOccupied || tblOrders.length > 0;
              const ordSummary = primaryOrd ? getOrderCompletionSummary(primaryOrd) : null;

              return (
                <button
                  key={tbl.id}
                  type="button"
                  onClick={() => setSelectedTableId(tbl.id)}
                  className={`p-2.5 rounded-2xl border-2 text-left transition active:scale-[0.97] cursor-pointer flex flex-col justify-between gap-1.5 min-h-[76px] ${
                    isBusy
                      ? 'bg-rose-50/80 border-rose-300 hover:border-rose-500 shadow-2xs'
                      : 'bg-emerald-50/50 border-emerald-200 hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="font-black text-xs sm:text-sm text-stone-900 truncate">
                      {tbl.name}
                    </span>
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        isBusy ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'
                      }`}
                    />
                  </div>

                  {primaryOrd ? (
                    <div className="space-y-0.5 w-full">
                      <div className="text-[11px] font-black text-red-600 tabular-nums truncate">
                        ฿{primaryOrd.totalAmount.toLocaleString()}
                      </div>
                      {ordSummary && (
                        <div
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded-full inline-block ${
                            ordSummary.isAllCompleted
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {ordSummary.isAllCompleted
                            ? `✓ ครบ ${ordSummary.completedLines}/${ordSummary.totalLines}`
                            : `ได้ ${ordSummary.completedLines}/${ordSummary.totalLines}`}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      className={`text-[10px] font-bold ${
                        tbl.isOccupied ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {tbl.isOccupied ? '🔴 ล็อคเต็ม' : '🟢 ว่าง'}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2.6 LIVE INCOMING TRANSFERS MONITOR (เฉพาะรายการเงินเข้าและยอดรวม) */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-stone-200 shadow-xs space-y-3 w-full max-w-full min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-black text-stone-900 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>ยอดเงินโอนเข้าแล้ว</span>
            </h3>
          </div>

          <div className="flex items-baseline gap-2 shrink-0">
            <span className="text-lg sm:text-2xl font-black text-emerald-700 tabular-nums">
              ฿{paidTransferSum.toLocaleString()}
            </span>
            <span className="text-xs font-bold text-stone-500 tabular-nums">
              ({paidTransferOrders.length} รายการ)
            </span>
          </div>
        </div>

        {visiblePaidTransfers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50/50 p-4 text-center">
            <div className="text-xs font-bold text-stone-600">
              ยังไม่มีรายการเงินโอนเข้าในช่วงเวลานี้
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-stone-200 divide-y divide-stone-100 overflow-hidden bg-white">
            {visiblePaidTransfers.map((ord) => {
              const displayAmt = ord.transferAmount ?? ord.totalAmount;
              const eventTime = ord.transferReportedAt || ord.paidAt || ord.checkedOutAt || ord.createdAt;
              const targetTitle = ord.tableNumber
                ? `โต๊ะ ${ord.tableNumber}${ord.customerName ? ` · ${ord.customerName}` : ''}`
                : ord.customerName || 'ลูกค้า';

              return (
                <div
                  key={`tr_${ord.id}`}
                  className="p-2.5 sm:px-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-emerald-50/25 hover:bg-stone-50 transition"
                >
                  <button
                    type="button"
                    onClick={() => setDetailOrder(ord)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-black text-emerald-700 whitespace-nowrap">
                          เงินเข้าแล้ว
                        </span>
                        <span className="text-xs font-black text-stone-900 tabular-nums whitespace-nowrap">
                          #{ord.orderNumber}
                        </span>
                        <span className="text-xs font-bold text-stone-700 truncate">
                          {targetTitle}
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500 flex items-center gap-1.5 flex-wrap tabular-nums">
                        <span>{formatOrderDateTime(eventTime)}</span>
                        <span>•</span>
                        <span>{getTransferSourceText(ord)}</span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 ml-auto shrink-0">
                    <span className="text-sm font-black text-emerald-700 tabular-nums whitespace-nowrap">
                      +฿{displayAmt.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleReplayTransferSpeech(ord)}
                      className="px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      title="ฟังเสียงแจ้งเตือนเงินเข้าของรายการนี้อีกครั้ง"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>เสียง</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {paidTransferOrders.length > 5 && (
              <div className="p-2 bg-stone-50 text-center">
                <button
                  type="button"
                  onClick={() => setIsTransferFeedExpanded((prev) => !prev)}
                  className="text-xs font-bold text-stone-700 hover:text-stone-900 cursor-pointer"
                >
                  {isTransferFeedExpanded
                    ? 'ย่อรายการเงินเข้า'
                    : `แสดงทั้งหมด ${paidTransferOrders.length} รายการ (เพิ่มอีก ${
                        paidTransferOrders.length - 5
                      } รายการ)`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Status Filters (Modern 3D Circular Status Buttons for Active Orders) */}
      {viewTab === 'active' && (
        <div className="bg-white rounded-2xl p-3 sm:p-3.5 border border-stone-200 shadow-xs space-y-2.5 w-full min-w-0">
          <div className="text-[11px] font-black text-stone-600 flex items-center justify-between">
            <span>กรองตามสถานะออเดอร์</span>
            <span className="text-[10px] font-bold text-stone-400">
              กำลังแสดง: {selectedFilter} ({counts[selectedFilter]})
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2 sm:flex sm:flex-wrap sm:items-start sm:gap-4 place-items-center">
            {ACTIVE_STATUS_FILTERS.map((st) => {
              const count = counts[st];
              const isActive = selectedFilter === st;
              const statusIcon =
                st === 'ทั้งหมด' ? (
                  <ShoppingBag className="w-4.5 h-4.5" />
                ) : st === 'รับออเดอร์' ? (
                  <Bell className="w-4.5 h-4.5" />
                ) : st === 'กำลังทำ' ? (
                  <Flame className="w-4.5 h-4.5" />
                ) : st === 'ส่งออเดอร์' ? (
                  <CheckCircle2 className="w-4.5 h-4.5" />
                ) : (
                  <Truck className="w-4.5 h-4.5" />
                );
              const activeTone: Circle3DTone =
                st === 'ทั้งหมด'
                  ? 'red'
                  : st === 'รับออเดอร์'
                  ? 'amber'
                  : st === 'กำลังทำ'
                  ? 'sky'
                  : st === 'ส่งออเดอร์'
                  ? 'gold'
                  : 'teal';

              return (
                <Circular3DButton
                  key={st}
                  icon={statusIcon}
                  label={st}
                  title={`แสดงออเดอร์สถานะ: ${st} (${count} รายการ)`}
                  tone={isActive ? activeTone : 'pearl'}
                  size="md"
                  badge={count}
                  active={isActive}
                  onClick={() => setSelectedFilter(st)}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* 4. ORDERS HORIZONTAL SCROLLING TABLE (1 ออเดอร์ต่อ 1 แถว) */}
      {viewTab === 'active' && (
        displayedActiveOrders.length === 0 ? (
          <div className="p-10 text-center bg-white rounded-2xl border border-stone-200 text-stone-400 space-y-2.5 w-full">
            <Clock className="w-10 h-10 mx-auto text-stone-300" />
            <div className="text-sm font-bold text-stone-700">
              {dateRange === 'all' ? 'ไม่มีออเดอร์ในสถานะนี้' : 'ไม่พบออเดอร์ในช่วงวันที่ที่เลือก'}
            </div>
            <p className="text-xs text-stone-400">
              {dateRange === 'all'
                ? 'เมื่อลูกค้ากดสั่งอาหารผ่านหน้าเว็บ ออเดอร์ใหม่จะปรากฏขึ้นที่นี่ทันที'
                : 'ลองเปลี่ยนช่วงเวลาเป็น "ทั้งหมด" หรือเลือกแท็บ ส่งแล้ว / เช็คบิลแล้ว เพื่อดูประวัติ'}
            </p>
            {dateRange !== 'all' && (
              <button
                type="button"
                onClick={() => setDateRange('all')}
                className="px-3.5 py-1.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                แสดงทุกช่วงเวลา
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden w-full max-w-full min-w-0">
            {/* Scrollable table container */}
            <div className="overflow-x-auto max-w-full">
              <table className="w-full text-left text-xs border-collapse min-w-[980px]">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-700 font-extrabold text-[11px] uppercase tracking-wide">
                    <th className="py-3 px-3 w-10 text-center">#</th>
                    <th className="py-3 px-3 min-w-[110px]">เลขออเดอร์</th>
                    <th className="py-3 px-3 min-w-[95px]">วันที่</th>
                    <th className="py-3 px-3 min-w-[80px]">เวลา</th>
                    <th className="py-3 px-3 min-w-[110px]">ลูกค้า</th>
                    <th className="py-3 px-3 min-w-[120px]">เบอร์โทร</th>
                    <th className="py-3 px-3 min-w-[200px]">รายการออเดอร์</th>
                    <th className="py-3 px-3 min-w-[150px] text-center bg-amber-50/70 border-x border-amber-200 text-amber-950 font-black">
                      มาเอง,นำส่ง,นัดรับ
                    </th>
                    <th className="py-3 px-3 min-w-[100px] text-right">ยอดรวม</th>
                    <th className="py-3 px-3 min-w-[130px] text-center">สถานะ</th>
                    <th className="py-3 px-3 min-w-[440px] text-center">ปุ่มจัดการ (ไอคอนวงกลม 3 มิติ)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {displayedActiveOrders.map((order, idx) => {
                    const statusStyle =
                      STATUS_BADGE_STYLES[order.status] || STATUS_BADGE_STYLES['รับออเดอร์'];
                    const nextStatus = NEXT_ORDER_STATUS_MAP[order.status];
                    const timing = getOrderTimingMetrics(order, nowMs, menus, defaultPrepTimeMinutes);
                    const isOutOfZone =
                      Boolean(order.isOutOfDeliveryZone) ||
                      (typeof order.distanceKm === 'number' && order.distanceKm > 12);
                    const isPickup = order.deliveryType === 'นัดรับอาหาร';
                    const hasRewards =
                      Array.isArray(order.earnedRewardsNotice) &&
                      order.earnedRewardsNotice.length > 0;

                    return (
                      <tr
                        key={order.id}
                        className={`hover:bg-stone-50/80 transition group ${
                          isOutOfZone ? 'bg-amber-50/40' : ''
                        } ${
                          isPickup ? 'bg-amber-50/60 border-l-4 border-l-amber-500 font-medium' : ''
                        }`}
                      >
                        {/* Index */}
                        <td className="py-3.5 px-3 text-center font-bold text-stone-400">
                          {idx + 1}
                        </td>

                        {/* Order Number */}
                        <td className="py-3.5 px-3">
                          <button
                            type="button"
                            onClick={() => setDetailOrder(order)}
                            className="font-black text-red-600 hover:underline hover:text-red-700 text-left text-xs whitespace-nowrap cursor-pointer flex items-center gap-1"
                            title="กดดูรายละเอียดแบบเต็ม"
                          >
                            <span>#{order.orderNumber}</span>
                          </button>
                        </td>

                        {/* Date (e.g. 8 ต.ค. 2026) */}
                        <td className="py-3.5 px-3 text-stone-700 font-bold whitespace-nowrap">
                          {formatOrderDate(order.createdAt)}
                        </td>

                        {/* Time (e.g. 22:08 น.) */}
                        <td className="py-3.5 px-3 text-stone-600 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Clock className="w-3 h-3 text-stone-400" />
                            <span>{formatOrderTime(order.createdAt)}</span>
                          </span>
                        </td>

                        {/* Customer Name */}
                        <td className="py-3.5 px-3 font-extrabold text-stone-900 max-w-[130px] truncate" title={order.customerName}>
                          {order.customerName}
                        </td>

                        {/* Customer Phone (Callable) */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <a
                            href={`tel:${order.customerPhone}`}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-900 rounded-lg font-bold text-xs transition border border-stone-200"
                            title="กดเพื่อโทรออก"
                          >
                            <Phone className="w-3 h-3 text-red-600" />
                            <span>{order.customerPhone}</span>
                          </a>
                        </td>

                        {/* Items Summary (รายการออเดอร์) */}
                        <td className="py-3.5 px-3 max-w-[240px]">
                          <div className="space-y-1">
                            {order.items.map((it, i) => {
                              const cancelled = isOrderItemCancelled(it);
                              return (
                                <div
                                  key={i}
                                  className={`flex items-center gap-1 text-xs font-semibold leading-tight ${
                                    cancelled ? 'text-stone-400 line-through' : 'text-stone-800'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      cancelled ? 'bg-rose-400' : 'bg-red-500'
                                    }`}
                                  ></span>
                                  <span className="truncate max-w-[140px]">{it.name}</span>
                                  <span
                                    className={`font-black text-[12px] shrink-0 ${
                                      cancelled ? 'text-rose-400' : 'text-red-600'
                                    }`}
                                  >
                                    ×{it.quantity}
                                  </span>
                                  {cancelled && (
                                    <span className="no-underline text-[10px] font-black text-rose-700 bg-rose-50 px-1 rounded shrink-0">
                                      (ยกเลิก)
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </td>

                        {/* Delivery / Dining Type (มาเอง, นำส่ง, นัดรับ) */}
                        <td className={`py-3.5 px-3 text-center whitespace-nowrap ${
                          isPickup ? 'bg-amber-100/70 border-x border-amber-300' : ''
                        }`}>
                          {renderDeliveryTypeBadge(order.deliveryType, order.tableNumber)}
                        </td>

                        {/* Total Amount & Payment Badge */}
                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                          <div className="flex flex-col items-end gap-1">
                            <strong className="text-sm font-black text-red-600">
                              {order.totalAmount.toLocaleString()} บ.
                            </strong>
                            {renderPaymentBadge(order)}
                          </div>
                        </td>

                        {/* Status Circular Stepper & SLA Timer & Warnings */}
                        <td className="py-3.5 px-3 text-center">
                          <div className="flex flex-col items-center gap-1.5">
                            <CircularStatusStepper
                              compact
                              currentStatus={order.status}
                              onOpenModal={() => setStatusModalOrderId(order.id)}
                            />
                            <div className="flex items-center gap-1 flex-wrap justify-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border} whitespace-nowrap`}
                              >
                                {statusStyle.label}
                              </span>
                              <OrderCompletionBadge
                                order={order}
                                onClick={() => setStatusModalOrderId(order.id)}
                              />
                            </div>

                            {/* SLA Timer Badge & Quick -2/+2 Target Controls */}
                            <div className="flex items-center gap-1 flex-wrap justify-center">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${
                                  timing.speedState === 'overdue'
                                    ? 'bg-rose-100 text-rose-800 border-rose-300 animate-pulse'
                                    : timing.speedState === 'warning'
                                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                }`}
                              >
                                <Timer className="w-2.5 h-2.5" />
                                <span>
                                  {timing.speedState === 'overdue'
                                    ? `🔴 +${timing.overdueMinutes} น.`
                                    : timing.speedState === 'warning'
                                    ? '🟡 ใกล้ครบ'
                                    : '🟢 ทันเวลา'}{' '}
                                  ({timing.elapsedMinutes}/{timing.targetMinutes} น.)
                                </span>
                              </span>
                              <div className="inline-flex items-center gap-0.5 bg-stone-100 border border-stone-200 rounded-md px-0.5">
                                <button
                                  type="button"
                                  disabled={adjustingPrepId === order.id || timing.targetMinutes <= 2}
                                  onClick={() => handleAdjustPrepTarget(order, timing.targetMinutes, -2)}
                                  className="px-1 py-0.5 text-[10px] font-black text-stone-700 hover:bg-white rounded cursor-pointer disabled:opacity-40"
                                  title="ลดเป้าหมายเวลาลง 2 นาที"
                                >
                                  -2
                                </button>
                                <button
                                  type="button"
                                  disabled={adjustingPrepId === order.id || timing.targetMinutes >= 180}
                                  onClick={() => handleAdjustPrepTarget(order, timing.targetMinutes, 2)}
                                  className="px-1 py-0.5 text-[10px] font-black text-stone-700 hover:bg-white rounded cursor-pointer disabled:opacity-40"
                                  title="เพิ่มเป้าหมายเวลาอีก 2 นาที"
                                >
                                  +2
                                </button>
                              </div>
                            </div>

                            {/* เกิน 12 กม. Warning badge */}
                            {isOutOfZone && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-md text-[10px] font-black"
                                title="เกิน 12 กม. ร้านพิจารณารับหรือยกเลิก"
                              >
                                <AlertTriangle className="w-2.5 h-2.5 text-amber-700" />
                                <span>นอกเขต ({order.distanceKm ?? '>12'} กม.)</span>
                              </span>
                            )}

                            {/* Loyalty rewards earned badge */}
                            {hasRewards && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-md text-[10px] font-black"
                                title={order.earnedRewardsNotice?.join(', ')}
                              >
                                <Gift className="w-2.5 h-2.5 text-emerald-700" />
                                <span>มีสิทธิ์ของฟรี</span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Management Actions (Horizontal Modern 3D Circular Icon Row) */}
                        <td className="py-3.5 px-3">
                          <div className="flex items-start justify-center gap-2 whitespace-nowrap min-w-max">
                            {/* 1. ปุ่มเปลี่ยนเป็นสถานะถัดไปด่วน */}
                            {nextStatus && (
                              <Circular3DButton
                                icon={
                                  updatingId === order.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : order.status === 'รับออเดอร์' ? (
                                    <CheckCircle2 className="w-4.5 h-4.5" />
                                  ) : nextStatus === 'เช็คบิล' ? (
                                    <Wallet className="w-4.5 h-4.5" />
                                  ) : (
                                    <ChevronRight className="w-5 h-5 stroke-[2.75]" />
                                  )
                                }
                                label={
                                  order.status === 'รับออเดอร์'
                                    ? 'รับออเดอร์'
                                    : nextStatus === 'เช็คบิล'
                                    ? 'เช็คบิล'
                                    : nextStatus
                                }
                                title={
                                  order.status === 'รับออเดอร์'
                                    ? 'กดรับออเดอร์'
                                    : `เปลี่ยนเป็น ${nextStatus}`
                                }
                                tone={
                                  order.status === 'รับออเดอร์'
                                    ? 'emerald'
                                    : nextStatus === 'เช็คบิล'
                                    ? 'teal'
                                    : 'red'
                                }
                                size="md"
                                disabled={updatingId === order.id}
                                onClick={() =>
                                  nextStatus === 'เช็คบิล'
                                    ? setCheckBillOrderId(order.id)
                                    : handleNextStatus(order, nextStatus)
                                }
                              />
                            )}

                            {/* 2. อัปเดตสถานะรายเมนู */}
                            <Circular3DButton
                              icon={<ListChecks className="w-4.5 h-4.5" />}
                              label="รายเมนู"
                              title="เปิดหน้าต่างอัปเดตสถานะออเดอร์และติ๊กสถานะแต่ละรายการอาหาร"
                              tone="amber"
                              size="md"
                              onClick={() => setStatusModalOrderId(order.id)}
                            />

                            {/* 3. เพิ่ม / แก้ไข / เปลี่ยน / ลบ รายเมนู */}
                            <Circular3DButton
                              icon={<Pencil className="w-4.5 h-4.5" />}
                              label="แก้เมนู"
                              title="เพิ่ม แก้ไข เปลี่ยนเมนู หรือลบรายการอาหารในออเดอร์นี้"
                              tone="sky"
                              size="md"
                              onClick={() =>
                                setItemEditorTarget({
                                  orderId: order.id,
                                  initialItemIndex: null,
                                  initialMode: 'list',
                                })
                              }
                            />

                            {/* 4. สั่งอาหารเพิ่ม */}
                            <Circular3DButton
                              icon={<Plus className="w-4.5 h-4.5 stroke-[3]" />}
                              label="สั่งเพิ่ม"
                              title="เพิ่มเมนูอาหารหรือเครื่องดื่มลงในออเดอร์นี้"
                              tone="obsidian"
                              size="md"
                              onClick={() => setOrderToAppend(order)}
                            />

                            {/* 5. เช็คบิล (แสดงถ้าสถานะถัดไปไม่ใช่เช็คบิล เพื่อไม่ซ้ำปุ่มแรก) */}
                            {nextStatus !== 'เช็คบิล' && (
                              <Circular3DButton
                                icon={<Wallet className="w-4.5 h-4.5" />}
                                label="เช็คบิล"
                                title="เปิดหน้าต่างเช็คบิล สรุปรายการ เพิ่มเมนู และแก้ไขยอดล่าสุด"
                                tone="teal"
                                size="md"
                                disabled={updatingId === order.id}
                                onClick={() => setCheckBillOrderId(order.id)}
                              />
                            )}

                            {/* 6. ยืนยันยอดโอนเข้าด่วน */}
                            {order.paymentStatus !== 'paid' && !order.isCancelled && order.status !== 'ยกเลิก' && (
                              <Circular3DButton
                                icon={
                                  confirmingTransferId === order.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Smartphone className="w-4.5 h-4.5" />
                                  )
                                }
                                label="โอนเข้า"
                                title="ยืนยันว่าลูกค้าโอนชำระเข้าบัญชีแล้ว และแจ้งเตือนด้วยเสียง"
                                tone="emerald"
                                size="md"
                                disabled={confirmingTransferId === order.id}
                                onClick={() => handleConfirmTransferPayment(order)}
                              />
                            )}

                            {/* 7. คืนสถานะโต๊ะว่าง (สำหรับทานที่ร้าน) */}
                            {order.deliveryType === 'มาทานที่ร้าน' && order.tableNumber && (
                              <Circular3DButton
                                icon={<RefreshCw className="w-4.5 h-4.5" />}
                                label={`โต๊ะ ${order.tableNumber} ว่าง`}
                                title={`คืนสถานะโต๊ะ ${order.tableNumber} เป็น 'โต๊ะว่าง'`}
                                tone="indigo"
                                size="md"
                                onClick={() => handleFreeTable(order.tableNumber!)}
                              />
                            )}

                            {/* 8. พิมพ์ใบเสร็จ */}
                            <Circular3DButton
                              icon={<Printer className="w-4.5 h-4.5" />}
                              label="ใบเสร็จ"
                              title="พิมพ์ใบเสร็จออเดอร์นี้ (Thermal POS & A4)"
                              tone="gold"
                              size="md"
                              onClick={() => setReceiptOrder(order)}
                            />

                            {/* 9. ดูรายละเอียด */}
                            <Circular3DButton
                              icon={<Eye className="w-4.5 h-4.5" />}
                              label="ดูข้อมูล"
                              title="ดูรายละเอียดออเดอร์แบบเต็ม"
                              tone="pearl"
                              size="md"
                              onClick={() => setDetailOrder(order)}
                            />

                            {/* 10. ยกเลิกออเดอร์ */}
                            <Circular3DButton
                              icon={<Ban className="w-4.5 h-4.5" />}
                              label="ยกเลิก"
                              title="ยกเลิกออเดอร์นี้"
                              tone="rose"
                              size="md"
                              onClick={() => {
                                setOrderToCancel(order);
                                setCancelReasonInput('ลูกค้ายกเลิก / ร้านพิจารณาไม่รับ');
                              }}
                            />

                            {/* 11. ลบออเดอร์ */}
                            <Circular3DButton
                              icon={<Trash2 className="w-4.5 h-4.5" />}
                              label="ลบ"
                              title="ลบออเดอร์นี้ออกจากระบบ"
                              tone="crimson"
                              size="md"
                              onClick={() => setOrderToDelete(order)}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* 4.9 ALL ORDERS UNIFIED VIEW (แสดงออเดอร์ทั้งหมดรวม รอจัดการ, ส่งแล้ว, เช็คบิลแล้ว, ยกเลิกแล้ว) */}
      {viewTab === 'all' && (
        dateFilteredOrders.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-stone-200 text-stone-400 space-y-2.5">
            <ListChecks className="w-10 h-10 mx-auto text-stone-300" />
            <div className="text-sm font-bold text-stone-700">
              {dateRange === 'all' ? 'ยังไม่มีรายการออเดอร์ในระบบ' : 'ไม่มีรายการออเดอร์ในช่วงวันที่ที่เลือก'}
            </div>
            {dateRange !== 'all' && (
              <button
                type="button"
                onClick={() => setDateRange('all')}
                className="px-3.5 py-1.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                แสดงทุกช่วงเวลา
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-indigo-50 border border-indigo-200 p-3 rounded-xl text-xs text-indigo-950 flex flex-wrap items-center justify-between gap-2 font-medium">
              <div className="flex flex-wrap items-center gap-2">
                <ListChecks className="w-4 h-4 text-indigo-700 shrink-0" />
                <span>
                  รายการออเดอร์ทั้งหมด <strong>{dateFilteredOrders.length}</strong> รายการ
                  {dateRange !== 'all' && ` (${DATE_RANGE_OPTIONS.find((d) => d.id === dateRange)?.label})`}
                </span>
                <span className="text-stone-500">•</span>
                <span className="text-red-700 font-bold">รอจัดการ {activeOrders.length}</span>
                <span className="text-emerald-700 font-bold">ส่งแล้ว {archivedOrders.length}</span>
                <span className="text-teal-800 font-bold">เช็คบิล {checkedOutOrders.length}</span>
                <span className="text-rose-700 font-bold">ยกเลิก {cancelledOrders.length}</span>
              </div>
              <span className="font-black text-indigo-950 tabular-nums">
                ยอดรวม (ไม่รวมยกเลิก) ฿{allNonCancelledTotalAmount.toLocaleString()}
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[960px]">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-stone-700 font-extrabold text-[11px] uppercase">
                      <th className="py-3 px-3 w-10 text-center">#</th>
                      <th className="py-3 px-3 min-w-[115px]">เลขออเดอร์</th>
                      <th className="py-3 px-3 min-w-[90px]">วันที่ / เวลา</th>
                      <th className="py-3 px-3 min-w-[130px]">ลูกค้า / เบอร์</th>
                      <th className="py-3 px-3 min-w-[230px]">รายการอาหาร & สถานะรายเมนู</th>
                      <th className="py-3 px-3 min-w-[140px] text-center bg-amber-50/70 border-x border-amber-200 text-amber-950 font-black">
                        มาเอง,นำส่ง,นัดรับ
                      </th>
                      <th className="py-3 px-3 min-w-[100px] text-right">ยอดรวม</th>
                      <th className="py-3 px-3 min-w-[115px] text-center">สถานะ</th>
                      <th className="py-3 px-3 min-w-[220px] text-center">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {dateFilteredOrders.map((order, idx) => {
                      const isCancelled = Boolean(order.isCancelled || order.status === 'ยกเลิก');
                      const isCheckedOut = order.status === 'เช็คบิล' && !isCancelled;
                      const isDelivered = order.status === 'ส่งแล้ว' && !isCancelled;
                      const isTerminal = isCancelled || isCheckedOut;
                      const badge = STATUS_BADGE_STYLES[order.status] || STATUS_BADGE_STYLES['รับออเดอร์'];
                      return (
                        <tr
                          key={order.id}
                          className={`hover:bg-stone-50/80 transition ${
                            isCancelled
                              ? 'bg-rose-50/35 opacity-80'
                              : isCheckedOut
                              ? 'bg-teal-50/25'
                              : isDelivered
                              ? 'bg-emerald-50/20'
                              : ''
                          }`}
                        >
                          <td className="py-3 px-3 text-center font-bold text-stone-400">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono font-black text-stone-900">
                              #{order.orderNumber}
                            </div>
                            {order.hasAddition && !isTerminal && (
                              <span className="inline-block mt-0.5 text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                + มีสั่งเพิ่ม
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-bold text-stone-700">{formatOrderDate(order.createdAt)}</div>
                            <div className="text-[11px] text-stone-500">{formatOrderTime(order.createdAt)}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-stone-900">{order.customerName || '-'}</div>
                            <div className="text-[11px] text-stone-500">{order.customerPhone || '-'}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="space-y-1">
                              {(order.items || []).map((it, iIdx) => {
                                const itemCancelled = isOrderItemCancelled(it);
                                const itemSt = it.itemStatus || (isDelivered || isCheckedOut ? 'เสิร์ฟแล้ว' : 'รอทำ');
                                return (
                                  <div
                                    key={`${order.id}-all-it-${iIdx}`}
                                    className={`flex items-center justify-between gap-2 text-[11px] ${
                                      itemCancelled ? 'line-through text-stone-400' : 'text-stone-800'
                                    }`}
                                  >
                                    <span className="font-semibold truncate">
                                      • {it.name} <strong className="text-red-700">x{it.quantity}</strong>
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                        itemCancelled
                                          ? 'bg-rose-100 text-rose-700'
                                          : itemSt === 'เสิร์ฟแล้ว'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : itemSt === 'พร้อมเสิร์ฟ'
                                          ? 'bg-teal-100 text-teal-800'
                                          : itemSt === 'กำลังทำ'
                                          ? 'bg-blue-100 text-blue-800'
                                          : 'bg-amber-100 text-amber-800'
                                      }`}
                                    >
                                      {itemCancelled ? 'ยกเลิก' : itemSt}
                                    </span>
                                  </div>
                                );
                              })}
                              {!isCancelled && (
                                <div className="pt-0.5">
                                  <OrderCompletionBadge order={order} />
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center bg-amber-50/30 border-x border-amber-100">
                            {renderDeliveryTypeBadge(order.deliveryType, order.tableNumber)}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="font-black text-stone-900 tabular-nums">
                              ฿{(Number(order.totalAmount) || 0).toLocaleString()}
                            </div>
                            <div className="mt-1 flex justify-end">{renderPaymentBadge(order)}</div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-black border whitespace-nowrap ${badge.bg} ${badge.text} ${badge.border}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              {!isTerminal && (
                                <>
                                  <Circular3DButton
                                    icon={<ListChecks className="w-4 h-4" />}
                                    label="สถานะ"
                                    title="อัปเดตสถานะออเดอร์และรายเมนู"
                                    tone="indigo"
                                    size="sm"
                                    onClick={() => setStatusModalOrderId(order.id)}
                                  />
                                  <Circular3DButton
                                    icon={<Plus className="w-4 h-4" />}
                                    label="สั่งเพิ่ม"
                                    title="เพิ่มเมนูเข้าบิลนี้"
                                    tone="amber"
                                    size="sm"
                                    onClick={() => setOrderToAppend(order)}
                                  />
                                  <Circular3DButton
                                    icon={<Wallet className="w-4 h-4" />}
                                    label="เช็คบิล"
                                    title="เช็คบิลออเดอร์นี้"
                                    tone="teal"
                                    size="sm"
                                    onClick={() => setCheckBillOrderId(order.id)}
                                  />
                                </>
                              )}
                              <Circular3DButton
                                icon={<Printer className="w-4 h-4" />}
                                label="ใบเสร็จ"
                                title="พิมพ์ใบเสร็จ"
                                tone="gold"
                                size="sm"
                                onClick={() => setReceiptOrder(order)}
                              />
                              <Circular3DButton
                                icon={<Eye className="w-4 h-4" />}
                                label="ดูข้อมูล"
                                title="ดูรายละเอียดออเดอร์"
                                tone="pearl"
                                size="sm"
                                onClick={() => setDetailOrder(order)}
                              />
                              <Circular3DButton
                                icon={<Trash2 className="w-4 h-4" />}
                                label="ลบ"
                                title="ลบออเดอร์"
                                tone="crimson"
                                size="sm"
                                onClick={() => setOrderToDelete(order)}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}

      {/* 5. ARCHIVED / DELIVERED ORDERS VIEW (ตารางส่งแล้ว) */}
      {viewTab === 'archived' && (
        archivedOrders.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-stone-200 text-stone-400 space-y-2.5">
            <Archive className="w-10 h-10 mx-auto text-stone-300" />
            <div className="text-sm font-bold text-stone-700">
              {dateRange === 'all' ? 'ยังไม่มีออเดอร์ที่จัดส่งแล้ว' : 'ไม่มีออเดอร์ที่จัดส่งแล้วในช่วงวันที่ที่เลือก'}
            </div>
            <p className="text-xs text-stone-400">
              เมื่อเปลี่ยนสถานะออเดอร์เป็น "ส่งแล้ว" ข้อมูลจะถูกจัดเก็บไว้ที่นี่และนำไปคำนวณยอดขาย
            </p>
            {dateRange !== 'all' && (
              <button
                type="button"
                onClick={() => setDateRange('all')}
                className="px-3.5 py-1.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                แสดงทุกช่วงเวลา
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-xs text-emerald-800 flex flex-wrap items-center justify-between gap-2 font-medium">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  ออเดอร์ที่จัดส่งแล้ว <strong>{archivedOrders.length}</strong> รายการ
                  {dateRange !== 'all' && ` (${DATE_RANGE_OPTIONS.find((d) => d.id === dateRange)?.label})`}
                </span>
              </div>
              <span className="font-black text-emerald-900 tabular-nums">
                ยอดรวม ฿{archivedTotalAmount.toLocaleString()}
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[880px]">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-stone-700 font-extrabold text-[11px] uppercase">
                      <th className="py-3 px-3 w-10 text-center">#</th>
                      <th className="py-3 px-3 min-w-[110px]">เลขออเดอร์</th>
                      <th className="py-3 px-3 min-w-[95px]">วันที่</th>
                      <th className="py-3 px-3 min-w-[80px]">เวลา</th>
                      <th className="py-3 px-3 min-w-[120px]">ลูกค้า</th>
                      <th className="py-3 px-3 min-w-[120px]">เบอร์โทร</th>
                      <th className="py-3 px-3 min-w-[200px]">รายการออเดอร์</th>
                      <th className="py-3 px-3 min-w-[145px] text-center bg-amber-50/70 border-x border-amber-200 text-amber-950 font-black">
                        มาเอง,นำส่ง,นัดรับ
                      </th>
                      <th className="py-3 px-3 min-w-[100px] text-right">ยอดรวม</th>
                      <th className="py-3 px-3 min-w-[100px] text-center">สถานะ</th>
                      <th className="py-3 px-3 min-w-[300px] text-center">ปุ่มจัดการ (วงกลม 3 มิติ)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {archivedOrders.map((order, idx) => {
                      const isPickup = order.deliveryType === 'นัดรับอาหาร';
                      return (
                      <tr key={order.id} className={`hover:bg-stone-50/80 transition ${isPickup ? 'bg-amber-50/50' : ''}`}>
                        <td className="py-3 px-3 text-center text-stone-400 font-bold">{idx + 1}</td>
                        <td className="py-3 px-3 font-black text-stone-800">#{order.orderNumber}</td>
                        <td className="py-3 px-3 text-stone-700 font-bold">{formatOrderDate(order.createdAt)}</td>
                        <td className="py-3 px-3 text-stone-600">{formatOrderTime(order.createdAt)}</td>
                        <td className="py-3 px-3 font-extrabold text-stone-900">{order.customerName}</td>
                        <td className="py-3 px-3">
                          <a href={`tel:${order.customerPhone}`} className="text-stone-800 font-bold hover:underline">
                            {order.customerPhone}
                          </a>
                        </td>
                        <td className="py-3 px-3 text-stone-700 max-w-[220px]">
                          <div className="space-y-0.5">
                            {order.items.map((it, i) => {
                              const cancelled = isOrderItemCancelled(it);
                              return (
                                <div
                                  key={i}
                                  className={`text-xs truncate ${
                                    cancelled ? 'line-through text-stone-400' : 'text-stone-800'
                                  }`}
                                  title={`${it.name} ×${it.quantity}${cancelled ? ' (ยกเลิก)' : ''}`}
                                >
                                  • {it.name}{' '}
                                  <strong className={cancelled ? 'text-rose-400' : 'text-red-600'}>
                                    ×{it.quantity}
                                  </strong>
                                  {cancelled && <span className="ml-1 text-[10px] text-rose-600">(ยกเลิก)</span>}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        <td className={`py-3 px-3 text-center whitespace-nowrap ${isPickup ? 'bg-amber-100/60 border-x border-amber-300' : ''}`}>
                          {renderDeliveryTypeBadge(order.deliveryType, order.tableNumber)}
                        </td>
                        <td className="py-3 px-3 text-right font-black text-emerald-700">
                          {order.totalAmount.toLocaleString()} บ.
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                              🟢 ส่งแล้ว
                            </span>
                            {renderPaymentBadge(order)}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-start justify-center gap-2 whitespace-nowrap min-w-max">
                            <Circular3DButton
                              icon={<Wallet className="w-4.5 h-4.5" />}
                              label="เช็คบิล"
                              title="เปิดหน้าต่างเช็คบิล สรุปรายการ เพิ่มเมนู และแก้ไขยอดล่าสุด"
                              tone="teal"
                              size="md"
                              disabled={updatingId === order.id}
                              onClick={() => setCheckBillOrderId(order.id)}
                            />
                            <Circular3DButton
                              icon={<Pencil className="w-4.5 h-4.5" />}
                              label="แก้เมนู"
                              title="เพิ่ม แก้ไข เปลี่ยนเมนู หรือลบรายการอาหารในออเดอร์นี้"
                              tone="sky"
                              size="md"
                              onClick={() =>
                                setItemEditorTarget({
                                  orderId: order.id,
                                  initialItemIndex: null,
                                  initialMode: 'list',
                                })
                              }
                            />
                            <Circular3DButton
                              icon={<Plus className="w-4.5 h-4.5 stroke-[3]" />}
                              label="สั่งเพิ่ม"
                              title="สั่งอาหารเพิ่มในออเดอร์นี้"
                              tone="obsidian"
                              size="md"
                              onClick={() => setOrderToAppend(order)}
                            />
                            {order.paymentStatus !== 'paid' && !order.isCancelled && order.status !== 'ยกเลิก' && (
                              <Circular3DButton
                                icon={
                                  confirmingTransferId === order.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Smartphone className="w-4.5 h-4.5" />
                                  )
                                }
                                label="โอนเข้า"
                                title="ยืนยันว่าลูกค้าโอนชำระเข้าบัญชีแล้ว"
                                tone="emerald"
                                size="md"
                                disabled={confirmingTransferId === order.id}
                                onClick={() => handleConfirmTransferPayment(order)}
                              />
                            )}
                            <Circular3DButton
                              icon={<Printer className="w-4.5 h-4.5" />}
                              label="ใบเสร็จ"
                              title="พิมพ์ใบเสร็จออเดอร์นี้"
                              tone="gold"
                              size="md"
                              onClick={() => setReceiptOrder(order)}
                            />
                            <Circular3DButton
                              icon={<Eye className="w-4.5 h-4.5" />}
                              label="ดูข้อมูล"
                              title="ดูรายละเอียดออเดอร์"
                              tone="pearl"
                              size="md"
                              onClick={() => setDetailOrder(order)}
                            />
                            <Circular3DButton
                              icon={<Trash2 className="w-4.5 h-4.5" />}
                              label="ลบ"
                              title="ลบออเดอร์นี้ออกจากระบบถาวร"
                              tone="crimson"
                              size="md"
                              onClick={() => setOrderToDelete(order)}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}

      {/* 5.5 CHECKED-OUT ORDERS VIEW (ตารางเช็คบิลแล้ว) */}
      {viewTab === 'checkedout' && (
        checkedOutOrders.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-stone-200 text-stone-400 space-y-2.5">
            <Wallet className="w-10 h-10 mx-auto text-stone-300" />
            <div className="text-sm font-bold text-stone-700">
              {dateRange === 'all' ? 'ยังไม่มีออเดอร์ที่เช็คบิลแล้ว' : 'ไม่มีออเดอร์ที่เช็คบิลแล้วในช่วงวันที่ที่เลือก'}
            </div>
            <p className="text-xs text-stone-400">
              เมื่อกดปุ่ม "💰 เช็คบิล" ออเดอร์จะย้ายมาอยู่ที่นี่ พร้อมคืนสถานะโต๊ะเป็นโต๊ะว่างอัตโนมัติ
            </p>
            {dateRange !== 'all' && (
              <button
                type="button"
                onClick={() => setDateRange('all')}
                className="px-3.5 py-1.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                แสดงทุกช่วงเวลา
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-teal-50 border border-teal-200 p-3 rounded-xl text-xs text-teal-900 flex flex-wrap items-center justify-between gap-2 font-medium">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  ออเดอร์ที่เช็คบิลแล้ว <strong>{checkedOutOrders.length}</strong> รายการ
                  {dateRange !== 'all' && ` (${DATE_RANGE_OPTIONS.find((d) => d.id === dateRange)?.label})`}
                </span>
              </div>
              <span className="font-black text-teal-950 tabular-nums">
                ยอดรวม ฿{checkedOutTotalAmount.toLocaleString()}
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[880px]">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-stone-700 font-extrabold text-[11px] uppercase">
                      <th className="py-3 px-3 w-10 text-center">#</th>
                      <th className="py-3 px-3 min-w-[110px]">เลขออเดอร์</th>
                      <th className="py-3 px-3 min-w-[95px]">วันที่</th>
                      <th className="py-3 px-3 min-w-[80px]">เวลา</th>
                      <th className="py-3 px-3 min-w-[120px]">ลูกค้า</th>
                      <th className="py-3 px-3 min-w-[120px]">เบอร์โทร</th>
                      <th className="py-3 px-3 min-w-[200px]">รายการออเดอร์</th>
                      <th className="py-3 px-3 min-w-[145px] text-center bg-amber-50/70 border-x border-amber-200 text-amber-950 font-black">
                        มาเอง,นำส่ง,นัดรับ
                      </th>
                      <th className="py-3 px-3 min-w-[100px] text-right">ยอดรวม</th>
                      <th className="py-3 px-3 min-w-[110px] text-center">สถานะ</th>
                      <th className="py-3 px-3 min-w-[180px] text-center">ปุ่มจัดการ (วงกลม 3 มิติ)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {checkedOutOrders.map((order, idx) => {
                      const isPickup = order.deliveryType === 'นัดรับอาหาร';
                      return (
                      <tr key={order.id} className={`hover:bg-stone-50/80 transition ${isPickup ? 'bg-amber-50/50' : ''}`}>
                        <td className="py-3 px-3 text-center text-stone-400 font-bold">{idx + 1}</td>
                        <td className="py-3 px-3 font-black text-stone-800">#{order.orderNumber}</td>
                        <td className="py-3 px-3 text-stone-700 font-bold">{formatOrderDate(order.createdAt)}</td>
                        <td className="py-3 px-3 text-stone-600">{formatOrderTime(order.createdAt)}</td>
                        <td className="py-3 px-3 font-extrabold text-stone-900">{order.customerName}</td>
                        <td className="py-3 px-3">
                          <a href={`tel:${order.customerPhone}`} className="text-stone-800 font-bold hover:underline">
                            {order.customerPhone}
                          </a>
                        </td>
                        <td className="py-3 px-3 text-stone-700 max-w-[220px]">
                          <div className="space-y-0.5">
                            {order.items.map((it, i) => {
                              const cancelled = isOrderItemCancelled(it);
                              return (
                                <div
                                  key={i}
                                  className={`text-xs truncate ${
                                    cancelled ? 'line-through text-stone-400' : 'text-stone-800'
                                  }`}
                                  title={`${it.name} ×${it.quantity}${cancelled ? ' (ยกเลิก)' : ''}`}
                                >
                                  • {it.name}{' '}
                                  <strong className={cancelled ? 'text-rose-400' : 'text-red-600'}>
                                    ×{it.quantity}
                                  </strong>
                                  {cancelled && <span className="ml-1 text-[10px] text-rose-600">(ยกเลิก)</span>}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        <td className={`py-3 px-3 text-center whitespace-nowrap ${isPickup ? 'bg-amber-100/60 border-x border-amber-300' : ''}`}>
                          {renderDeliveryTypeBadge(order.deliveryType, order.tableNumber)}
                        </td>
                        <td className="py-3 px-3 text-right font-black text-teal-700 tabular-nums">
                          {order.totalAmount.toLocaleString()} บ.
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-100 text-teal-900 border border-teal-400">
                              💰 เช็คบิลแล้ว
                            </span>
                            {renderPaymentBadge(order)}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-start justify-center gap-2 whitespace-nowrap min-w-max">
                            <Circular3DButton
                              icon={<Printer className="w-4.5 h-4.5" />}
                              label="ใบเสร็จ"
                              title="พิมพ์ใบเสร็จออเดอร์นี้"
                              tone="gold"
                              size="md"
                              onClick={() => setReceiptOrder(order)}
                            />
                            <Circular3DButton
                              icon={<Eye className="w-4.5 h-4.5" />}
                              label="ดูข้อมูล"
                              title="ดูรายละเอียดออเดอร์"
                              tone="pearl"
                              size="md"
                              onClick={() => setDetailOrder(order)}
                            />
                            <Circular3DButton
                              icon={<Trash2 className="w-4.5 h-4.5" />}
                              label="ลบ"
                              title="ลบออเดอร์นี้ออกจากระบบถาวร"
                              tone="crimson"
                              size="md"
                              onClick={() => setOrderToDelete(order)}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}

      {/* 6. CANCELLED ORDERS VIEW (ตารางออเดอร์ที่ยกเลิก) */}
      {viewTab === 'cancelled' && (
        cancelledOrders.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-stone-200 text-stone-400 space-y-2.5">
            <Ban className="w-10 h-10 mx-auto text-stone-300" />
            <div className="text-sm font-bold text-stone-700">
              {dateRange === 'all' ? 'ไม่มีออเดอร์ที่ยกเลิก' : 'ไม่มีออเดอร์ที่ยกเลิกในช่วงวันที่ที่เลือก'}
            </div>
            <p className="text-xs text-stone-400">
              เมื่อกด "ยกเลิกออเดอร์" รายการจะถูกย้ายมาเก็บไว้ที่นี่ และนำรายการอาหารไปใช้วิเคราะห์เมนูขายดี
            </p>
            {dateRange !== 'all' && (
              <button
                type="button"
                onClick={() => setDateRange('all')}
                className="px-3.5 py-1.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                แสดงทุกช่วงเวลา
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-rose-50 border border-rose-200 p-3 rounded-xl text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2 font-medium">
              <div className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  ออเดอร์ที่ยกเลิก <strong>{cancelledOrders.length}</strong> รายการ
                  {dateRange !== 'all' && ` (${DATE_RANGE_OPTIONS.find((d) => d.id === dateRange)?.label})`}
                </span>
              </div>
              <span className="font-black text-rose-900 tabular-nums">
                ยอดรวม ฿{cancelledTotalAmount.toLocaleString()}
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[880px]">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-stone-700 font-extrabold text-[11px] uppercase">
                      <th className="py-3 px-3 w-10 text-center">#</th>
                      <th className="py-3 px-3 min-w-[110px]">เลขออเดอร์</th>
                      <th className="py-3 px-3 min-w-[95px]">วันที่</th>
                      <th className="py-3 px-3 min-w-[80px]">เวลา</th>
                      <th className="py-3 px-3 min-w-[120px]">ลูกค้า</th>
                      <th className="py-3 px-3 min-w-[120px]">เบอร์โทร</th>
                      <th className="py-3 px-3 min-w-[200px]">รายการออเดอร์</th>
                      <th className="py-3 px-3 min-w-[145px] text-center bg-amber-50/70 border-x border-amber-200 text-amber-950 font-black">
                        มาเอง,นำส่ง,นัดรับ
                      </th>
                      <th className="py-3 px-3 min-w-[100px] text-right">ยอดรวม</th>
                      <th className="py-3 px-3 min-w-[120px]">เหตุผลที่ยกเลิก</th>
                      <th className="py-3 px-3 min-w-[180px] text-center">ปุ่มจัดการ (วงกลม 3 มิติ)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {cancelledOrders.map((order, idx) => {
                      const isPickup = order.deliveryType === 'นัดรับอาหาร';
                      return (
                      <tr key={order.id} className={`hover:bg-stone-50/80 transition ${isPickup ? 'bg-amber-50/50' : ''}`}>
                        <td className="py-3 px-3 text-center text-stone-400 font-bold">{idx + 1}</td>
                        <td className="py-3 px-3 font-black text-stone-800">#{order.orderNumber}</td>
                        <td className="py-3 px-3 text-stone-700 font-bold">{formatOrderDate(order.createdAt)}</td>
                        <td className="py-3 px-3 text-stone-600">{formatOrderTime(order.createdAt)}</td>
                        <td className="py-3 px-3 font-extrabold text-stone-900">{order.customerName}</td>
                        <td className="py-3 px-3">
                          <a href={`tel:${order.customerPhone}`} className="text-stone-800 font-bold hover:underline">
                            {order.customerPhone}
                          </a>
                        </td>
                        <td className="py-3 px-3 text-stone-700 max-w-[220px]">
                          <div className="space-y-0.5">
                            {order.items.map((it, i) => {
                              const cancelled = isOrderItemCancelled(it);
                              return (
                                <div
                                  key={i}
                                  className={`text-xs truncate ${
                                    cancelled ? 'line-through text-stone-400' : 'text-stone-800'
                                  }`}
                                  title={`${it.name} ×${it.quantity}${cancelled ? ' (ยกเลิก)' : ''}`}
                                >
                                  • {it.name}{' '}
                                  <strong className={cancelled ? 'text-rose-400' : 'text-red-600'}>
                                    ×{it.quantity}
                                  </strong>
                                  {cancelled && <span className="ml-1 text-[10px] text-rose-600">(ยกเลิก)</span>}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        <td className={`py-3 px-3 text-center whitespace-nowrap ${isPickup ? 'bg-amber-100/60 border-x border-amber-300' : ''}`}>
                          {renderDeliveryTypeBadge(order.deliveryType, order.tableNumber)}
                        </td>
                        <td className="py-3 px-3 text-right font-black text-rose-700">
                          {order.totalAmount.toLocaleString()} บ.
                        </td>
                        <td className="py-3 px-3 text-stone-500 text-[11px]">
                          {order.cancelReason || 'ยกเลิกโดยทางร้าน'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-start justify-center gap-2 whitespace-nowrap min-w-max">
                            <Circular3DButton
                              icon={<Printer className="w-4.5 h-4.5" />}
                              label="ใบเสร็จ"
                              title="พิมพ์ใบเสร็จออเดอร์นี้"
                              tone="gold"
                              size="md"
                              onClick={() => setReceiptOrder(order)}
                            />
                            <Circular3DButton
                              icon={<Eye className="w-4.5 h-4.5" />}
                              label="ดูข้อมูล"
                              title="ดูรายละเอียดออเดอร์"
                              tone="pearl"
                              size="md"
                              onClick={() => setDetailOrder(order)}
                            />
                            <Circular3DButton
                              icon={<Trash2 className="w-4.5 h-4.5" />}
                              label="ลบ"
                              title="ลบออเดอร์นี้ออกจากระบบถาวร"
                              tone="crimson"
                              size="md"
                              onClick={() => setOrderToDelete(order)}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}

      {/* 7. CONFIRM CANCEL ORDER MODAL */}
      {orderToCancel && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn text-stone-900">
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-rose-200 p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <Ban className="w-5 h-5 text-rose-600" />
                <h3 className="text-base font-black text-stone-900">
                  ยืนยันการยกเลิกออเดอร์
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOrderToCancel(null)}
                className="p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-500 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 space-y-1.5 text-xs text-rose-900">
              <div className="font-bold text-sm">
                ออเดอร์ #{orderToCancel.orderNumber}
              </div>
              <div>ลูกค้า: <strong>{orderToCancel.customerName}</strong> ({orderToCancel.customerPhone})</div>
              <div>ยอดรวม: <strong>{orderToCancel.totalAmount.toLocaleString()} บาท</strong></div>
              <div className="pt-1.5 border-t border-rose-200 text-[11px] text-rose-700 leading-relaxed">
                ⚠️ เมื่อกดยืนยัน ออเดอร์นี้จะถูก<strong>ลบออกจากหน้ารายการออเดอร์</strong>ทันที
                โดยระบบจะ<strong>บันทึกประวัติรายการอาหารไว้สำหรับวิเคราะห์เมนูขายดี</strong> แต่จะ<strong>ไม่มีการสะสมแต้ม</strong>ให้ลูกค้า
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-stone-700">ระบุเหตุผลในการยกเลิก (ถ้ามี):</label>
              <input
                type="text"
                value={cancelReasonInput}
                onChange={(e) => setCancelReasonInput(e.target.value)}
                placeholder="เช่น ลูกค้ายกเลิก, นอกเขตบริการ, สินค้าหมด"
                className="w-full px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOrderToCancel(null)}
                disabled={isCancelling}
                className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                ไม่ยกเลิก (กลับไป)
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={isCancelling}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-98 disabled:bg-stone-300 text-white text-xs font-black rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isCancelling ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Ban className="w-4 h-4" />
                )}
                <span>ยืนยันยกเลิกออเดอร์</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. ORDER DETAILS MODAL (Collapsible Left 3D Circular Icon Dock + Clean Detail Panel + Action Popups) */}
      {liveDetailOrder && (() => {
        const isActiveDetailOrder =
          liveDetailOrder.status !== 'เช็คบิล' &&
          liveDetailOrder.status !== 'ยกเลิก' &&
          !liveDetailOrder.isCancelled;
        const nextDetailStatus = NEXT_ORDER_STATUS_MAP[liveDetailOrder.status];
        const canConfirmDetailTransfer =
          isActiveDetailOrder && liveDetailOrder.paymentStatus !== 'paid';

        type DockCircleTone = 'emerald' | 'red' | 'amber' | 'obsidian' | 'teal' | 'gold' | 'rose' | 'crimson';
        const circleToneClasses: Record<DockCircleTone, string> = {
          emerald:
            'bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 text-white shadow-[inset_0_2px_2px_rgba(255,255,255,0.65),inset_0_-3px_4px_rgba(0,0,0,0.22),0_5px_0_#047857,0_8px_14px_rgba(16,185,129,0.28)] active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.25),0_2px_0_#047857]',
          red:
            'bg-gradient-to-b from-rose-400 via-red-500 to-red-700 text-white shadow-[inset_0_2px_2px_rgba(255,255,255,0.6),inset_0_-3px_4px_rgba(0,0,0,0.24),0_5px_0_#991b1b,0_8px_14px_rgba(220,38,38,0.28)] active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.25),0_2px_0_#991b1b]',
          amber:
            'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 text-stone-950 shadow-[inset_0_2px_2px_rgba(255,255,255,0.8),inset_0_-3px_4px_rgba(0,0,0,0.18),0_5px_0_#b45309,0_8px_14px_rgba(245,158,11,0.26)] active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.2),0_2px_0_#b45309]',
          obsidian:
            'bg-gradient-to-b from-stone-600 via-stone-800 to-stone-950 text-amber-300 shadow-[inset_0_2px_2px_rgba(255,255,255,0.35),inset_0_-3px_4px_rgba(0,0,0,0.45),0_5px_0_#1c1917,0_8px_14px_rgba(28,25,23,0.32)] active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.4),0_2px_0_#1c1917]',
          teal:
            'bg-gradient-to-b from-teal-300 via-teal-500 to-emerald-700 text-white shadow-[inset_0_2px_2px_rgba(255,255,255,0.65),inset_0_-3px_4px_rgba(0,0,0,0.22),0_5px_0_#0f766e,0_8px_14px_rgba(13,148,136,0.28)] active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.25),0_2px_0_#0f766e]',
          gold:
            'bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 text-stone-950 shadow-[inset_0_2px_2px_rgba(255,255,255,0.85),inset_0_-3px_4px_rgba(0,0,0,0.18),0_5px_0_#c2410c,0_8px_14px_rgba(249,115,22,0.25)] active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.2),0_2px_0_#c2410c]',
          rose:
            'bg-gradient-to-b from-rose-200 via-rose-400 to-rose-600 text-white shadow-[inset_0_2px_2px_rgba(255,255,255,0.7),inset_0_-3px_4px_rgba(0,0,0,0.2),0_5px_0_#be123c,0_8px_14px_rgba(225,29,72,0.22)] active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.22),0_2px_0_#be123c]',
          crimson:
            'bg-gradient-to-b from-red-400 via-rose-600 to-rose-800 text-white shadow-[inset_0_2px_2px_rgba(255,255,255,0.55),inset_0_-3px_4px_rgba(0,0,0,0.3),0_5px_0_#881337,0_8px_14px_rgba(159,18,57,0.26)] active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.3),0_2px_0_#881337]',
        };

        const dockItems: Array<{
          key: string;
          label: string;
          title: string;
          tone: DockCircleTone;
          icon: React.ReactNode;
          disabled?: boolean;
          onClick: () => void;
        }> = [];

        if (isActiveDetailOrder && nextDetailStatus) {
          dockItems.push({
            key: 'next-status',
            label:
              liveDetailOrder.status === 'รับออเดอร์'
                ? 'รับออเดอร์'
                : nextDetailStatus === 'เช็คบิล'
                ? 'เช็คบิล'
                : nextDetailStatus,
            title:
              liveDetailOrder.status === 'รับออเดอร์'
                ? 'กดรับออเดอร์ (เริ่มทำ)'
                : `เปลี่ยนสถานะเป็น ${nextDetailStatus}`,
            tone:
              liveDetailOrder.status === 'รับออเดอร์'
                ? 'emerald'
                : nextDetailStatus === 'เช็คบิล'
                ? 'teal'
                : 'red',
            icon:
              liveDetailOrder.status === 'รับออเดอร์' ? (
                <CheckCircle2 className="w-5 h-5 drop-shadow-2xs" />
              ) : nextDetailStatus === 'เช็คบิล' ? (
                <Wallet className="w-5 h-5 drop-shadow-2xs" />
              ) : (
                <ChevronRight className="w-5 h-5 stroke-[2.75] drop-shadow-2xs" />
              ),
            disabled: updatingId === liveDetailOrder.id,
            onClick: () => {
              if (nextDetailStatus === 'เช็คบิล') {
                setCheckBillOrderId(liveDetailOrder.id);
              } else {
                setDetailActionPopup('advance-status');
              }
            },
          });
        }

        if (isActiveDetailOrder) {
          dockItems.push(
            {
              key: 'item-status',
              label: 'รายเมนู',
              title: 'อัปเดตสถานะรายเมนู (เปิด Popup)',
              tone: 'amber',
              icon: <ListChecks className="w-5 h-5 drop-shadow-2xs" />,
              onClick: () => setStatusModalOrderId(liveDetailOrder.id),
            },
            {
              key: 'edit-items',
              label: 'แก้เมนู',
              title: 'เพิ่ม แก้ไข เปลี่ยนเมนู หรือลบรายการอาหาร',
              tone: 'teal',
              icon: <Pencil className="w-5 h-5 drop-shadow-2xs" />,
              onClick: () =>
                setItemEditorTarget({
                  orderId: liveDetailOrder.id,
                  initialItemIndex: null,
                  initialMode: 'list',
                }),
            },
            {
              key: 'append-item',
              label: 'สั่งเพิ่ม',
              title: 'สั่งอาหารเพิ่มลงในออเดอร์ (เปิด Popup)',
              tone: 'obsidian',
              icon: <Plus className="w-5 h-5 stroke-[3] drop-shadow-2xs" />,
              onClick: () => setOrderToAppend(liveDetailOrder),
            }
          );
          if (nextDetailStatus !== 'เช็คบิล') {
            dockItems.push({
              key: 'check-bill',
              label: 'เช็คบิล',
              title: 'เช็คบิล / สรุปยอด (เปิด Popup)',
              tone: 'teal',
              icon: <Wallet className="w-5 h-5 drop-shadow-2xs" />,
              disabled: updatingId === liveDetailOrder.id,
              onClick: () => setCheckBillOrderId(liveDetailOrder.id),
            });
          }
        }

        if (canConfirmDetailTransfer) {
          dockItems.push(
            {
              key: 'qr-pay',
              label: 'QR รับเงิน',
              title: 'สร้าง QR Code พร้อมเพย์ให้ลูกค้าสแกนและตรวจสอบยอดเข้า (เปิด Popup)',
              tone: 'teal',
              icon: <QrCode className="w-5 h-5 drop-shadow-2xs" />,
              onClick: () => setQrModalOrderId(liveDetailOrder.id),
            },
            {
              key: 'confirm-transfer',
              label: 'ยืนยันโอน',
              title: 'ยืนยันลูกค้าโอนเงินเข้าแล้ว (เปิด Popup)',
              tone: 'emerald',
              icon: <Smartphone className="w-5 h-5 drop-shadow-2xs" />,
              disabled: confirmingTransferId === liveDetailOrder.id,
              onClick: () => {
                setTransferPopupAmount(String(liveDetailOrder.totalAmount));
                setDetailActionPopup('confirm-transfer');
              },
            }
          );
        }

        dockItems.push({
          key: 'print-receipt',
          label: 'ใบเสร็จ',
          title: 'พิมพ์ใบเสร็จ (เปิด Popup)',
          tone: 'gold',
          icon: <Printer className="w-5 h-5 drop-shadow-2xs" />,
          onClick: () => setReceiptOrder(liveDetailOrder),
        });

        if (isActiveDetailOrder) {
          dockItems.push({
            key: 'cancel-order',
            label: 'ยกเลิก',
            title: 'ยกเลิกออเดอร์ (เปิด Popup)',
            tone: 'rose',
            icon: <Ban className="w-5 h-5 drop-shadow-2xs" />,
            onClick: () => {
              setOrderToCancel(liveDetailOrder);
              setCancelReasonInput('ลูกค้ายกเลิก / ร้านพิจารณาไม่รับ');
            },
          });
        }

        dockItems.push({
          key: 'delete-order',
          label: 'ลบออก',
          title: 'ลบออเดอร์ถาวร (เปิด Popup)',
          tone: 'crimson',
          icon: <Trash2 className="w-5 h-5 drop-shadow-2xs" />,
          onClick: () => setOrderToDelete(liveDetailOrder),
        });

        return (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-xs animate-fadeIn text-stone-900">
            <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-stone-200 flex max-h-[90vh]">
              {/* Left Vertical 3D Circular Icon Rail (Collapsible Top-to-Bottom) */}
              {!isDetailDockCollapsed && (
                <aside
                  aria-label="แถบเมนูคำสั่งออเดอร์ 3 มิติ"
                  className="w-[72px] sm:w-[82px] shrink-0 bg-stone-100/95 border-r border-stone-200/90 flex flex-col items-center py-3 px-1.5 gap-3 overflow-y-auto scrollbar-none"
                >
                  {/* Collapse / Hide Rail Button */}
                  <button
                    type="button"
                    onClick={() => setIsDetailDockCollapsed(true)}
                    aria-label="เก็บซ่อนเมนูด้านซ้าย"
                    title="เก็บซ่อนเมนูไอคอนด้านซ้าย"
                    className="group flex flex-col items-center gap-1 shrink-0 cursor-pointer focus-visible:outline-none"
                  >
                    <span className="w-11 h-11 rounded-full bg-gradient-to-b from-white via-stone-100 to-stone-200 border border-stone-300/90 text-stone-700 flex items-center justify-center shadow-[inset_0_2px_2px_rgba(255,255,255,0.95),inset_0_-2px_3px_rgba(0,0,0,0.08),0_4px_0_#a8a29e,0_6px_12px_rgba(0,0,0,0.12)] group-hover:brightness-105 group-active:translate-y-[3px] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.12),0_1px_0_#a8a29e] transition-all duration-150">
                      <PanelLeftClose className="w-4.5 h-4.5" />
                    </span>
                    <span className="text-[10px] font-bold text-stone-600 leading-none whitespace-nowrap">
                      เก็บซ่อน
                    </span>
                  </button>

                  <div className="w-9 h-px bg-stone-300/80 shrink-0" />

                  {/* Vertical 3D Circular Action Buttons (Top to Bottom) */}
                  <div className="flex flex-col items-center gap-3.5 pb-2">
                    {dockItems.map((action) => (
                      <button
                        key={action.key}
                        type="button"
                        disabled={action.disabled}
                        onClick={action.onClick}
                        title={action.title}
                        aria-label={action.title}
                        className="group flex flex-col items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none"
                      >
                        <span
                          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all duration-150 group-hover:brightness-105 group-active:translate-y-[3px] ${circleToneClasses[action.tone]}`}
                        >
                          {action.icon}
                        </span>
                        <span className="text-[10px] font-bold text-stone-700 leading-none text-center whitespace-nowrap max-w-[66px] truncate">
                          {action.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </aside>
              )}

              {/* Right Panel: Order Information */}
              <div className="flex-1 min-w-0 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
                {/* Header */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isDetailDockCollapsed && (
                      <button
                        type="button"
                        onClick={() => setIsDetailDockCollapsed(false)}
                        aria-label="แสดงเมนูไอคอนด้านซ้าย"
                        title="เปิดแถบเมนู 3 มิติ"
                        className="group shrink-0 flex flex-col items-center gap-0.5 cursor-pointer focus-visible:outline-none"
                      >
                        <span className="w-11 h-11 rounded-full bg-gradient-to-b from-red-400 via-red-500 to-red-700 text-white flex items-center justify-center shadow-[inset_0_2px_2px_rgba(255,255,255,0.65),inset_0_-3px_4px_rgba(0,0,0,0.22),0_4px_0_#991b1b,0_6px_12px_rgba(220,38,38,0.28)] group-hover:brightness-105 group-active:translate-y-[2px] group-active:shadow-[inset_0_2px_3px_rgba(0,0,0,0.25),0_1px_0_#991b1b] transition-all duration-150">
                          <PanelLeftOpen className="w-5 h-5" />
                        </span>
                      </button>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-black text-red-600 truncate">
                        รายละเอียดออเดอร์ #{liveDetailOrder.orderNumber}
                      </h3>
                      <p className="text-[11px] text-stone-500 truncate">
                        {formatOrderDateTime(liveDetailOrder.createdAt)}
                        {isDetailDockCollapsed ? ' · แตะไอคอนเพื่อเปิดเมนู' : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailActionPopup(null);
                      setDetailOrder(null);
                    }}
                    aria-label="ปิดหน้าต่างรายละเอียด"
                    className="w-10 h-10 shrink-0 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-500 flex items-center justify-center transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* นัดรับอาหาร Highlight Banner */}
                {liveDetailOrder.deliveryType === 'นัดรับอาหาร' && (
                  <div className="bg-amber-100 border-2 border-amber-400 p-3 rounded-2xl text-xs text-amber-950 flex items-center justify-between gap-2 shadow-xs animate-fadeIn">
                    <div className="flex items-center gap-2 font-black min-w-0">
                      <MapPin className="w-5 h-5 text-amber-800 shrink-0 fill-amber-600" />
                      <div className="min-w-0">
                        <div className="text-xs font-black text-amber-950">📍 ออเดอร์นี้เป็น: นัดรับอาหาร</div>
                        <div className="text-[11px] text-amber-900 font-medium">ลูกค้านัดหมายมารับอาหาร (โทรนัดหมายเพื่อนัดรับ)</div>
                      </div>
                    </div>
                    <a
                      href={`tel:${liveDetailOrder.customerPhone}`}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-stone-950 font-black rounded-xl text-xs flex items-center gap-1 shadow-xs shrink-0"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>โทร</span>
                    </a>
                  </div>
                )}

                {/* Customer & Address Detail */}
                <div className="space-y-2 text-xs">
                  <div className="flex flex-wrap justify-between items-center gap-2 bg-stone-50 p-3 rounded-2xl border border-stone-100">
                    <div className="min-w-0">
                      <div className="text-stone-500 text-[11px]">ชื่อลูกค้า</div>
                      <div className="font-bold text-sm text-stone-900 break-words">{liveDetailOrder.customerName}</div>
                    </div>
                    <div>
                      <a
                        href={`tel:${liveDetailOrder.customerPhone}`}
                        className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 font-bold rounded-xl border border-red-200 transition flex items-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{liveDetailOrder.customerPhone}</span>
                      </a>
                    </div>
                  </div>

                  {/* Delivery / Dining Type */}
                  <div className="flex flex-wrap justify-between items-center gap-2 bg-stone-50 p-3 rounded-2xl border border-stone-100">
                    <span className="text-stone-600 font-bold">รูปแบบการรับอาหาร:</span>
                    <div>{renderDeliveryTypeBadge(liveDetailOrder.deliveryType, liveDetailOrder.tableNumber)}</div>
                  </div>

                  {/* Delivery Address */}
                  <div className="bg-stone-50 p-3 rounded-2xl border border-stone-100 space-y-2">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-stone-800">ที่อยู่จัดส่ง:</div>
                        <div className="text-stone-600 mt-0.5 leading-relaxed break-words">
                          {liveDetailOrder.address || '(ลูกค้าไม่ได้ระบุข้อความที่อยู่)'}
                        </div>
                      </div>
                    </div>

                    {/* GPS with Google Maps Link */}
                    {liveDetailOrder.gps ? (
                      <div className="pt-2 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-emerald-700 font-medium">
                          {typeof liveDetailOrder.distanceKm === 'number'
                            ? `ระยะทาง ${liveDetailOrder.distanceKm} กม. • `
                            : ''}
                          พิกัด: {liveDetailOrder.gps.lat.toFixed(5)}, {liveDetailOrder.gps.lng.toFixed(5)}
                        </span>
                        <a
                          href={`https://www.google.com/maps?q=${liveDetailOrder.gps.lat},${liveDetailOrder.gps.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold transition flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>เปิดแผนที่</span>
                        </a>
                      </div>
                    ) : (
                      <div className="text-[11px] text-stone-400 pt-1">
                        (ไม่มีพิกัด GPS ใช้ที่อยู่ข้อความข้างต้น)
                      </div>
                    )}
                  </div>
                </div>

                {/* Out of zone / Rewards banner if applicable */}
                {((typeof liveDetailOrder.distanceKm === 'number' && liveDetailOrder.distanceKm > 12) || liveDetailOrder.isOutOfDeliveryZone) && (
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-2xl text-xs text-amber-900 flex items-start gap-2 font-medium">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>ออเดอร์นี้อยู่นอกเขตบริการ (ระยะทาง {liveDetailOrder.distanceKm ?? '>12'} กม.)</strong>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        ร้านสามารถพิจารณาว่าจะจัดส่งให้เป็นพิเศษ หรือกดไอคอน <strong>"ยกเลิก"</strong> ด้านซ้าย
                      </p>
                    </div>
                  </div>
                )}

                {liveDetailOrder.earnedRewardsNotice && liveDetailOrder.earnedRewardsNotice.length > 0 && (
                  <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-2xl text-xs text-emerald-900 space-y-1">
                    <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                      <Gift className="w-4 h-4 text-emerald-600" />
                      <span>สิทธิ์ของฟรีที่ลูกค้าได้รับจากแต้มสะสม:</span>
                    </div>
                    <ul className="list-disc list-inside text-[11px] text-emerald-700 space-y-0.5">
                      {liveDetailOrder.earnedRewardsNotice.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Items Breakdown Table (with Per-Item Add / Edit / Swap / Delete Controls) */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-stone-800">
                    <span>ตารางรายการเมนู ({liveDetailOrder.items.length} รายการ):</span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {isActiveDetailOrder && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setItemEditorTarget({
                                orderId: liveDetailOrder.id,
                                initialItemIndex: null,
                                initialMode: 'add',
                              })
                            }
                            className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                          >
                            <Plus className="w-3 h-3 stroke-[3]" />
                            <span>เพิ่มเมนู</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setItemEditorTarget({
                                orderId: liveDetailOrder.id,
                                initialItemIndex: null,
                                initialMode: 'list',
                              })
                            }
                            className="px-2.5 py-1 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>จัดการ/เปลี่ยนเมนู</span>
                          </button>
                        </>
                      )}
                      <span className="text-[11px] font-semibold text-stone-600 flex items-center gap-1">
                        <span>สถานะ:</span>
                        <span className="font-black text-stone-900">{liveDetailOrder.status}</span>
                      </span>
                    </div>
                  </div>
                  <div className="bg-stone-50 rounded-2xl border border-stone-200 overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-stone-100 text-stone-700 font-extrabold text-[11px] border-b border-stone-200">
                          <th className="py-2 px-2.5">รายการเมนู</th>
                          <th className="py-2 px-1 text-center w-10">จน.</th>
                          <th className="py-2 px-1.5 text-right w-14">ราคา</th>
                          <th className="py-2 px-2 text-right w-14">รวม</th>
                          {isActiveDetailOrder && (
                            <th className="py-2 px-2 text-center w-20">แก้/ลบ</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200/60">
                        {liveDetailOrder.items.map((it, idx) => {
                          const cancelled = isOrderItemCancelled(it);
                          return (
                            <React.Fragment key={idx}>
                              <tr className={cancelled ? 'bg-rose-50/40 text-stone-400' : 'hover:bg-white/60'}>
                                <td className={`py-2 px-2.5 font-bold break-words ${cancelled ? 'line-through text-stone-400' : 'text-stone-900'}`}>
                                  {it.name}
                                  {cancelled && (
                                    <span className="ml-1 inline-block text-[10px] font-black text-rose-700 bg-rose-100 px-1 py-0.2 rounded">
                                      ยกเลิก
                                    </span>
                                  )}
                                </td>
                                <td className={`py-2 px-1 text-center font-black tabular-nums ${cancelled ? 'text-rose-400' : 'text-red-600'}`}>
                                  ×{it.quantity}
                                </td>
                                <td className={`py-2 px-1.5 text-right tabular-nums ${cancelled ? 'line-through text-stone-400' : 'text-stone-600'}`}>
                                  {cancelled ? '0' : `${it.price.toLocaleString()}`}
                                </td>
                                <td className={`py-2 px-2 text-right font-bold tabular-nums ${cancelled ? 'line-through text-stone-400' : 'text-stone-900'}`}>
                                  {cancelled ? '0' : `${(it.price * it.quantity).toLocaleString()}`}
                                </td>
                                {isActiveDetailOrder && (
                                  <td className="py-2 px-2 text-center">
                                    <div className="inline-flex items-center justify-center gap-1.5">
                                      {!cancelled && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setItemEditorTarget({
                                              orderId: liveDetailOrder.id,
                                              initialItemIndex: idx,
                                              initialMode: 'list',
                                            })
                                          }
                                          title="เปลี่ยนเมนู / แก้จำนวน"
                                          className="w-7 h-7 rounded-full bg-gradient-to-b from-sky-300 via-sky-500 to-blue-700 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_2px_0_#1d4ed8] active:translate-y-[1px] flex items-center justify-center cursor-pointer"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDetailDeletingItemIdx(
                                            detailDeletingItemIdx === idx ? null : idx
                                          )
                                        }
                                        title="ลบรายการนี้"
                                        className="w-7 h-7 rounded-full bg-gradient-to-b from-red-400 via-rose-600 to-rose-800 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_2px_0_#881337] active:translate-y-[1px] flex items-center justify-center cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                              {isActiveDetailOrder && detailDeletingItemIdx === idx && (
                                <tr className="bg-rose-50">
                                  <td colSpan={5} className="p-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950">
                                      <span className="font-bold">
                                        ยืนยันลบ <strong>"{it.name} ×{it.quantity}"</strong> ออกจากบิล?
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={isDetailDeletingItem}
                                          onClick={() => setDetailDeletingItemIdx(null)}
                                          className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 text-stone-700 font-bold cursor-pointer"
                                        >
                                          ยกเลิก
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isDetailDeletingItem}
                                          onClick={async () => {
                                            try {
                                              setIsDetailDeletingItem(true);
                                              const res = await removeOrderLineItem({
                                                order: liveDetailOrder,
                                                itemIndex: idx,
                                              });
                                              setDetailDeletingItemIdx(null);
                                              if (res.isWholeOrderCancelled) {
                                                onNotify(
                                                  `🗑️ ลบ "${res.removedItemName}" (รายการสุดท้าย) — ยกเลิกออเดอร์ #${liveDetailOrder.orderNumber} แล้ว`,
                                                  'info'
                                                );
                                                setDetailOrder(null);
                                              } else {
                                                onNotify(
                                                  `🗑️ ลบ "${res.removedItemName}" แล้ว (ยอดรวม ฿${res.newTotal.toLocaleString()})`,
                                                  'success'
                                                );
                                              }
                                            } catch (err) {
                                              const msg =
                                                err instanceof Error
                                                  ? err.message
                                                  : 'ไม่สามารถลบรายการได้';
                                              onNotify(msg, 'error');
                                            } finally {
                                              setIsDetailDeletingItem(false);
                                            }
                                          }}
                                          className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-black flex items-center gap-1 cursor-pointer disabled:bg-stone-300"
                                        >
                                          {isDetailDeletingItem && (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          )}
                                          <span>ยืนยันลบ</span>
                                        </button>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Calculation: Subtotal, Delivery Fee, Total */}
                <div className="bg-stone-50 p-3 rounded-2xl border border-stone-100 space-y-1.5 text-xs">
                  <div className="flex justify-between text-stone-600 tabular-nums">
                    <span>ค่าอาหาร:</span>
                    <span>{liveDetailOrder.subtotal.toLocaleString()} บาท</span>
                  </div>
                  <div className="flex justify-between text-stone-600 tabular-nums">
                    <span className="truncate pr-2">ค่าจัดส่ง ({liveDetailOrder.deliveryArea || 'ตามระยะทาง GPS'}):</span>
                    <span className="shrink-0">{liveDetailOrder.deliveryFee.toLocaleString()} บาท</span>
                  </div>
                  <div className="flex justify-between text-sm font-black text-red-600 pt-1.5 border-t border-stone-200 tabular-nums">
                    <span>ยอดรวมที่ต้องเก็บ:</span>
                    <span className="text-base">{liveDetailOrder.totalAmount.toLocaleString()} บาท</span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-stone-200/70">
                    <span className="text-stone-600 font-bold">การชำระเงิน:</span>
                    {renderPaymentBadge(liveDetailOrder)}
                  </div>
                </div>

                {/* Compact Close Button */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailActionPopup(null);
                      setDetailOrder(null);
                    }}
                    className="w-full py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    ปิดหน้าต่าง
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 8.5 ACTION POPUP MODALS TRIGGERED FROM LEFT 3D CIRCULAR ICON DOCK */}
      {liveDetailOrder && detailActionPopup === 'advance-status' && NEXT_ORDER_STATUS_MAP[liveDetailOrder.status] && (() => {
        const targetStatus = NEXT_ORDER_STATUS_MAP[liveDetailOrder.status]!;
        const currentBadge = STATUS_BADGE_STYLES[liveDetailOrder.status];
        const targetBadge = STATUS_BADGE_STYLES[targetStatus];
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-fadeIn text-stone-900">
            <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-stone-200 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                      liveDetailOrder.status === 'รับออเดอร์'
                        ? 'bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 text-white shadow-[inset_0_2px_2px_rgba(255,255,255,0.65),0_4px_0_#047857]'
                        : 'bg-gradient-to-b from-rose-400 via-red-500 to-red-700 text-white shadow-[inset_0_2px_2px_rgba(255,255,255,0.6),0_4px_0_#991b1b]'
                    }`}
                  >
                    {liveDetailOrder.status === 'รับออเดอร์' ? (
                      <CheckCircle2 className="w-6 h-6" />
                    ) : (
                      <ChevronRight className="w-6 h-6 stroke-[2.75]" />
                    )}
                  </span>
                  <div>
                    <h4 className="text-sm font-black text-stone-900">
                      {liveDetailOrder.status === 'รับออเดอร์'
                        ? 'ยืนยันกดรับออเดอร์'
                        : `อัปเดตสถานะเป็น "${targetStatus}"`}
                    </h4>
                    <p className="text-xs text-stone-500">
                      ออเดอร์ #{liveDetailOrder.orderNumber} · {liveDetailOrder.customerName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailActionPopup(null)}
                  className="p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3.5 flex items-center justify-center gap-2.5 text-xs">
                <span className={`px-2.5 py-1 rounded-lg font-bold border ${currentBadge.bg} ${currentBadge.text} ${currentBadge.border}`}>
                  {currentBadge.label}
                </span>
                <ArrowRight className="w-4 h-4 text-stone-400 shrink-0" />
                <span className={`px-2.5 py-1 rounded-lg font-black border ${targetBadge.bg} ${targetBadge.text} ${targetBadge.border}`}>
                  {targetBadge.label}
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDetailActionPopup(null)}
                  disabled={updatingId === liveDetailOrder.id}
                  className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
                <button
                  type="button"
                  disabled={updatingId === liveDetailOrder.id}
                  onClick={async () => {
                    await handleNextStatus(liveDetailOrder, targetStatus);
                    setDetailActionPopup(null);
                  }}
                  className={`flex-1 py-2.5 text-white text-xs font-black rounded-xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer disabled:bg-stone-300 ${
                    liveDetailOrder.status === 'รับออเดอร์'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {updatingId === liveDetailOrder.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    {liveDetailOrder.status === 'รับออเดอร์' ? 'กดรับออเดอร์เลย' : `ยืนยันเป็น ${targetStatus}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {liveDetailOrder && detailActionPopup === 'confirm-transfer' && (() => {
        const parsedTransfer = Math.max(0, Number(transferPopupAmount) || 0);
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-fadeIn text-stone-900">
            <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-emerald-200 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="w-12 h-12 rounded-full bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 text-white flex items-center justify-center shrink-0 shadow-[inset_0_2px_2px_rgba(255,255,255,0.65),0_4px_0_#047857]">
                    <Smartphone className="w-6 h-6" />
                  </span>
                  <div>
                    <h4 className="text-sm font-black text-stone-900">
                      ยืนยันลูกค้าโอนเงินเข้าแล้ว
                    </h4>
                    <p className="text-xs text-stone-500">
                      ออเดอร์ #{liveDetailOrder.orderNumber} · {liveDetailOrder.customerName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailActionPopup(null)}
                  className="p-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 space-y-2.5 text-xs">
                <label className="block font-bold text-emerald-950">
                  ระบุยอดเงินที่โอนเข้าบัญชี (บาท):
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={transferPopupAmount}
                    onChange={(e) => setTransferPopupAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl text-base font-black text-emerald-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-700">
                    บาท
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  เมื่อกดยืนยัน ระบบจะบันทึกยอดโอนและเล่นเสียงแจ้งเตือน "เงินเข้าแล้ว ยอดโอน {parsedTransfer.toLocaleString()} บาท" ทันที
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDetailActionPopup(null)}
                  disabled={confirmingTransferId === liveDetailOrder.id}
                  className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
                <button
                  type="button"
                  disabled={confirmingTransferId === liveDetailOrder.id}
                  onClick={() => handleConfirmTransferPayment(liveDetailOrder, parsedTransfer)}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer disabled:bg-stone-300"
                >
                  {confirmingTransferId === liveDetailOrder.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>ยืนยันยอด ฿{parsedTransfer.toLocaleString()}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: Clear Orders History (ล้างประวัติออเดอร์สำหรับเริ่มร้านจริง) */}
      {showClearModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4 my-auto animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-stone-900">
                    ลบประวัติ / เคลียร์ออเดอร์ทดลอง
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    สำหรับ Admin เพื่อเริ่มต้นใช้งานจริงและเคลียร์ข้อมูลทดสอบ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className="text-stone-400 hover:text-stone-700 p-1 rounded-xl transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-rose-50 border border-rose-200 p-3 rounded-2xl text-xs text-rose-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-rose-700">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>คำเตือน: ข้อมูลที่ลบแล้วจะไม่สามารถกู้คืนได้</span>
              </div>
              <p className="text-[11px] text-rose-800 leading-relaxed">
                การลบนี้จะนำข้อมูลออกจากฐานข้อมูลจริง เพื่อให้ระบบสะอาด พร้อมสำหรับรับออเดอร์จากลูกค้าตัวจริง
              </p>
            </div>

            {/* Scope Selection */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-stone-800">
                เลือกขอบเขตออเดอร์ที่ต้องการลบ:
              </label>

              <div className="space-y-2 text-xs">
                <label className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition ${
                  clearScope === 'all'
                    ? 'bg-rose-50/70 border-rose-400 text-rose-950 shadow-xs ring-1 ring-rose-400'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}>
                  <input
                    type="radio"
                    name="clearScope"
                    value="all"
                    checked={clearScope === 'all'}
                    onChange={() => setClearScope('all')}
                    className="mt-0.5 accent-rose-600"
                  />
                  <div>
                    <span className="font-black block">🔴 ลบออเดอร์ทั้งหมดในระบบ (แนะนำสำหรับเปิดร้านใหม่)</span>
                    <span className="text-[11px] text-stone-500 block mt-0.5">
                      ล้างทั้งออเดอร์ที่ค้างอยู่ ({activeOrders.length}), ออเดอร์ส่งแล้ว ({archivedOrders.length}) และยกเลิก ({cancelledOrders.length}) รวม {orders.length} รายการ
                    </span>
                  </div>
                </label>

                <label className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition ${
                  clearScope === 'active_only'
                    ? 'bg-amber-50/70 border-amber-400 text-amber-950 shadow-xs ring-1 ring-amber-400'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}>
                  <input
                    type="radio"
                    name="clearScope"
                    value="active_only"
                    checked={clearScope === 'active_only'}
                    onChange={() => setClearScope('active_only')}
                    className="mt-0.5 accent-amber-600"
                  />
                  <div>
                    <span className="font-black block">🟡 ลบเฉพาะออเดอร์ที่ค้างอยู่ (Active Orders)</span>
                    <span className="text-[11px] text-stone-500 block mt-0.5">
                      ลบเฉพาะออเดอร์ที่ยังไม่เสร็จ ({activeOrders.length} รายการ)
                    </span>
                  </div>
                </label>

                <label className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition ${
                  clearScope === 'archived_and_cancelled'
                    ? 'bg-emerald-50/70 border-emerald-400 text-emerald-950 shadow-xs ring-1 ring-emerald-400'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}>
                  <input
                    type="radio"
                    name="clearScope"
                    value="archived_and_cancelled"
                    checked={clearScope === 'archived_and_cancelled'}
                    onChange={() => setClearScope('archived_and_cancelled')}
                    className="mt-0.5 accent-emerald-600"
                  />
                  <div>
                    <span className="font-black block">🟢 ลบเฉพาะประวัติเก่า (ส่งแล้ว & ยกเลิก)</span>
                    <span className="text-[11px] text-stone-500 block mt-0.5">
                      ลบออเดอร์ที่ส่งแล้ว ({archivedOrders.length}) และยกเลิก ({cancelledOrders.length}) รวม {archivedOrders.length + cancelledOrders.length} รายการ
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Reset Customer Loyalty Checkbox */}
            <label className="flex items-start gap-2.5 p-3 bg-stone-50 rounded-2xl border border-stone-200 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={resetCustomerStats}
                onChange={(e) => setResetCustomerStats(e.target.checked)}
                className="mt-0.5 rounded accent-red-600"
              />
              <div className="space-y-0.5">
                <span className="font-bold text-stone-900 block">
                  รีเซ็ตประวัติสะสมแต้มของลูกค้าทดลอง (เบอร์โทรและแต้มสะสม)
                </span>
                <span className="text-[11px] text-stone-500 block">
                  ล้างข้อมูลจำนวนครั้งที่สั่งและสิทธิ์ของฟรี เพื่อให้ลูกค้านับคะแนนใหม่ตั้งแต่ 0
                </span>
              </div>
            </label>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                disabled={isClearing}
                className="flex-1 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleExecuteClearOrders}
                disabled={isClearing}
                className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 active:scale-98 disabled:bg-stone-400 text-white text-xs font-black rounded-xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isClearing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังล้างข้อมูล...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>ยืนยันลบประวัติถาวร</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Delete Single Order Confirmation */}
      {orderToDelete && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-stone-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-stone-900">
                  ลบออเดอร์ #{orderToDelete.orderNumber}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  ลูกค้า: {orderToDelete.customerName} ({orderToDelete.totalAmount.toLocaleString()} บ.)
                </p>
              </div>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 p-3 rounded-2xl border border-stone-200">
              คุณต้องการลบออเดอร์นี้ออกจากฐานข้อมูลถาวรใช่หรือไม่? (การกระทำนี้ไม่สามารถย้อนกลับได้)
            </p>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setOrderToDelete(null)}
                disabled={isDeletingSingle}
                className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleExecuteDeleteSingleOrder}
                disabled={isDeletingSingle}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-98 disabled:bg-stone-400 text-white text-xs font-black rounded-xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isDeletingSingle ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>กำลังลบ...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ลบออเดอร์นี้</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. ORDER RECEIPT PRINT MODAL */}
      <OrderReceiptModal
        order={receiptOrder}
        isOpen={Boolean(receiptOrder)}
        onClose={() => setReceiptOrder(null)}
        onNotify={onNotify}
      />

      {/* 10. ADMIN CREATE ORDER MODAL (POS) */}
      <AdminCreateOrderModal
        isOpen={isCreateOrderModalOpen}
        onClose={() => {
          setIsCreateOrderModalOpen(false);
          setCreateOrderPresetTable(undefined);
        }}
        menus={menus}
        tables={tables}
        defaultPrepTimeMinutes={defaultPrepTimeMinutes}
        initialTableNumber={createOrderPresetTable}
        initialDiningType={createOrderPresetTable ? 'มาทานที่ร้าน' : undefined}
        onNotify={onNotify}
      />

      {/* 11. ADMIN APPEND ITEM MODAL */}
      <AdminAppendItemModal
        isOpen={Boolean(orderToAppend)}
        onClose={() => setOrderToAppend(null)}
        order={orderToAppend}
        menus={menus}
        defaultPrepTimeMinutes={defaultPrepTimeMinutes}
        onNotify={onNotify}
      />

      {/* 12. CIRCULAR ORDER & PER-ITEM STATUS POPUP MODAL (Requirement 5) */}
      <OrderStatusModal
        isOpen={Boolean(liveStatusModalOrder)}
        order={liveStatusModalOrder}
        menus={menus}
        defaultPrepTimeMinutes={defaultPrepTimeMinutes}
        onClose={() => setStatusModalOrderId(null)}
        onOpenCheckBill={(ord) => {
          setStatusModalOrderId(null);
          setCheckBillOrderId(ord.id);
        }}
        onOpenAppendItem={(ord) => {
          setStatusModalOrderId(null);
          setOrderToAppend(ord);
        }}
        onNotify={onNotify}
      />

      {/* 13. CHECK-BILL SUMMARY & EDITABLE TOTAL POPUP MODAL (Requirement 3) */}
      <CheckBillModal
        isOpen={Boolean(liveCheckBillOrder)}
        order={liveCheckBillOrder}
        menus={menus}
        defaultPrepTimeMinutes={defaultPrepTimeMinutes}
        promptPayNumber={settings?.promptPayNumber}
        onClose={() => {
          setCheckBillOrderId(null);
          if (detailOrder && liveCheckBillOrder?.id === detailOrder.id) {
            setDetailOrder(null);
          }
        }}
        onNotify={onNotify}
        onPrintAfterCheckout={(checkedOutOrd) => setReceiptOrder(checkedOutOrd)}
      />

      {/* 14. INTERACTIVE REAL-TIME TABLE DETAIL POPUP MODAL (Requirement 4) */}
      <TableDetailModal
        isOpen={Boolean(liveSelectedTable)}
        table={liveSelectedTable}
        tableOrders={liveSelectedTableOrders}
        menus={menus}
        defaultPrepTimeMinutes={defaultPrepTimeMinutes}
        onClose={() => setSelectedTableId(null)}
        onOpenCreateOrderForTable={(tblNum) => {
          setCreateOrderPresetTable(String(tblNum));
          setIsCreateOrderModalOpen(true);
        }}
        onOpenCheckBill={(ord) => setCheckBillOrderId(ord.id)}
        onPrintOrder={(ord) => setReceiptOrder(ord)}
        onNotify={onNotify}
      />

      {/* 15. PROMPTPAY QR CODE & GATEWAY COLLECTION MODAL */}
      <PromptPayPaymentModal
        isOpen={Boolean(liveQrModalOrder)}
        onClose={() => setQrModalOrderId(null)}
        order={liveQrModalOrder}
        settings={settings}
        isAdminMode={true}
        onNotify={onNotify}
      />

      {/* 16. ORDER PER-ITEM ADD / EDIT / SWAP / DELETE MODAL */}
      <OrderItemEditorModal
        isOpen={Boolean(itemEditorTarget && liveItemEditorOrder)}
        onClose={() => setItemEditorTarget(null)}
        order={liveItemEditorOrder}
        menus={menus}
        initialItemIndex={itemEditorTarget?.initialItemIndex ?? null}
        initialMode={itemEditorTarget?.initialMode ?? 'list'}
        defaultPrepTimeMinutes={defaultPrepTimeMinutes}
        onNotify={onNotify}
      />
    </div>
  );
};
