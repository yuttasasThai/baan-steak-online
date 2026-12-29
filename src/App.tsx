import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bell,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Link2,
  Lock,
  LogOut,
  Package,
  QrCode,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AdminCustomerHistory } from './components/AdminCustomerHistory';
import { AdminDailyExpensesManager } from './components/AdminDailyExpensesManager';
import { AdminLinkManagerModal } from './components/AdminLinkManagerModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminMenuCostManager } from './components/AdminMenuCostManager';
import { AdminMenuManager } from './components/AdminMenuManager';
import { AdminOrdersManager } from './components/AdminOrdersManager';
import { AdminSalesAnalytics } from './components/AdminSalesAnalytics';
import { AdminShopSettings } from './components/AdminShopSettings';
import * as AdminSourceCodeExporterModule from './components/AdminSourceCodeExporter';
import { AdminTableManager } from './components/AdminTableManager';
import { CustomerWebsite } from './components/CustomerWebsite';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';

// Safe export resolution to prevent any Vercel MISSING_EXPORT build failure
const AdminSourceCodeExporter: React.FC<{ onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void }> =
  (AdminSourceCodeExporterModule as any).AdminSourceCodeExporter ||
  (AdminSourceCodeExporterModule as any).default ||
  (({ onNotify }) => (
    <div className="p-6 bg-amber-50 border-2 border-amber-300 rounded-3xl text-center space-y-2 text-amber-950">
      <p className="font-bold text-sm">⚠️ ยังไม่พบโมดูล AdminSourceCodeExporter</p>
      <p className="text-xs text-amber-800">กรุณาอัปเดตไฟล์ <code>src/components/AdminSourceCodeExporter.tsx</code> บน GitHub</p>
    </div>
  ));

import { IncomingOrderModal } from './components/IncomingOrderModal';
import {
  audioAlert,
  hasTransferKeyAnnounced,
  markTransferKeyAnnounced,
} from './utils/audioAlert';
import {
  clearAdminMemoryToken,
  clearLegacyAdminStorage,
  getAdminMemoryToken,
  setAdminMemoryToken,
} from './utils/adminSession';
import { isOrderItemCancelled } from './utils/orderPrepUtils';
import { isFirestoreQuotaError } from './firebase';
import {
  cancelOrder,
  DEFAULT_SHOP_SETTINGS,
  ensureSpaghettiCategoryOnce,
  getCachedOrdersBackup,
  reconcileTablesWithOrders,
  SHOP_INFO,
  subscribeCategories,
  subscribeCustomers,
  subscribeDailyExpenses,
  subscribeMenus,
  subscribeOrders,
  subscribeShopSettings,
  subscribeTables,
  updateOrderStatus,
  updateShopSettings,
} from './services/menuService';
import {
  CategoryItem,
  CustomerRecord,
  DailyExpenseRecord,
  MenuItem,
  Order,
  OrderStatus,
  RestaurantTable,
  ShopSettings,
} from './types';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

// Helper to determine if current URL is targeting admin view (/admin, #admin, ?admin)
const checkIsAdminPath = (): boolean => {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  const h = window.location.hash.toLowerCase();
  const s = window.location.search.toLowerCase();
  return (
    p.startsWith('/admin') ||
    p.includes('admin') ||
    h.includes('admin') ||
    s.includes('admin')
  );
};

export function App() {
  // Main view: 'customer' or 'admin' initialized from URL
  const [currentView, setCurrentView] = useState<'customer' | 'admin'>(() =>
    checkIsAdminPath() ? 'admin' : 'customer'
  );
  const [adminTab, setAdminTab] = useState<
    'orders' | 'menus' | 'menu-costs' | 'expenses' | 'tables' | 'customers' | 'analytics' | 'settings' | 'export'
  >('orders');

  // Admin authentication state (persisted via server-issued HttpOnly cookie until explicit logout)
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(false);
  const [isCheckingAdminSession, setIsCheckingAdminSession] = useState<boolean>(true);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  // Link & QR Generator Modal state
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkModalInitialTab, setLinkModalInitialTab] = useState<'admin' | 'user'>('user');

  // Firestore real-time state
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [dailyExpenses, setDailyExpenses] = useState<DailyExpenseRecord[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [tablesLoaded, setTablesLoaded] = useState(false);
  const [firestoreQuotaExceeded, setFirestoreQuotaExceeded] = useState(false);
  const [usingCachedOrdersFallback, setUsingCachedOrdersFallback] = useState(false);
  const lastReconcileSignatureRef = useRef<string>('');

  const handleQuotaErrorIfNeeded = (error: unknown) => {
    if (!isFirestoreQuotaError(error)) return;
    setFirestoreQuotaExceeded(true);
    setOrders((prev) => {
      if (prev.length > 0) return prev;
      const cached = getCachedOrdersBackup();
      if (cached.length > 0) {
        setUsingCachedOrdersFallback(true);
        setOrdersLoaded(true);
        return cached;
      }
      return prev;
    });
  };

  // Toast notification system
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  };

  // 1. Shared Public Firestore Subscriptions (kept alive once without tearing down across tab switches)
  useEffect(() => {
    let isMounted = true;

    const unsubMenus = subscribeMenus(
      (items) => {
        if (!isMounted) return;
        setMenus(items);
        setIsLoading(false);
        setFirestoreQuotaExceeded(false);
      },
      (error) => {
        console.error('Menus error:', error);
        if (isMounted) {
          handleQuotaErrorIfNeeded(error);
          setIsLoading(false);
        }
      }
    );

    const unsubCategories = subscribeCategories(
      (items) => {
        if (!isMounted) return;
        setCategories(items);
      },
      (error) => {
        console.error('Categories error:', error);
        if (isMounted) handleQuotaErrorIfNeeded(error);
      }
    );

    void ensureSpaghettiCategoryOnce();

    const unsubSettings = subscribeShopSettings((s) => {
      if (!isMounted) return;
      setSettings(s);
    });

    const unsubTables = subscribeTables((tblList) => {
      if (!isMounted) return;
      setTables(tblList);
      setTablesLoaded(true);
    });

    return () => {
      isMounted = false;
      unsubMenus();
      unsubCategories();
      unsubSettings();
      unsubTables();
    };
  }, []);

  // 2. Orders & Admin-only Subscriptions (limits customer reads to recent 40 orders; full history + customers/expenses only when Admin logged in)
  useEffect(() => {
    let isMounted = true;

    const unsubOrders = subscribeOrders(
      (items) => {
        if (!isMounted) return;
        setOrders(items);
        setOrdersLoaded(true);
        setUsingCachedOrdersFallback(false);
        setFirestoreQuotaExceeded(false);
      },
      (error) => {
        console.error('Orders error:', error);
        if (isMounted) handleQuotaErrorIfNeeded(error);
      },
      isAdminLoggedIn
        ? { cacheToLocalStorage: true }
        : { limitCount: 40, cacheToLocalStorage: false }
    );

    let unsubCustomers: (() => void) | null = null;
    let unsubExpenses: (() => void) | null = null;

    if (isAdminLoggedIn) {
      unsubCustomers = subscribeCustomers(
        (items) => {
          if (!isMounted) return;
          setCustomers(items);
        },
        (error) => {
          console.error('Customers error:', error);
          if (isMounted) handleQuotaErrorIfNeeded(error);
        }
      );

      unsubExpenses = subscribeDailyExpenses(
        (records) => {
          if (!isMounted) return;
          setDailyExpenses(records);
        },
        (err) => {
          console.warn('Daily expenses error:', err);
          if (isMounted) handleQuotaErrorIfNeeded(err);
        }
      );
    }

    return () => {
      isMounted = false;
      unsubOrders();
      if (unsubCustomers) unsubCustomers();
      if (unsubExpenses) unsubExpenses();
    };
  }, [isAdminLoggedIn]);

  // Reconcile stale occupied tables once both orders and tables have loaded (Admin session only)
  useEffect(() => {
    if (!isAdminLoggedIn || !ordersLoaded || !tablesLoaded || tables.length === 0) return;
    const occupiedSummary = tables
      .filter((t) => t.isOccupied && t.occupiedSource !== 'manual')
      .map((t) => t.id)
      .join(',');
    if (!occupiedSummary) return;

    const sig = `${occupiedSummary}::${orders.length}::${orders.filter((o) => !o.isArchived && !o.isCancelled).length}`;
    if (lastReconcileSignatureRef.current === sig) return;
    lastReconcileSignatureRef.current = sig;

    reconcileTablesWithOrders(tables, orders).catch((err) => {
      console.warn('Auto table reconcile warning:', err);
    });
  }, [isAdminLoggedIn, ordersLoaded, tablesLoaded, tables, orders]);

  // 8. Pending Incoming Orders (status === 'รับออเดอร์', not cancelled, not archived)
  const pendingIncomingOrders = useMemo(() => {
    return orders
      .filter(
        (o) => (o.status === 'รับออเดอร์' || !o.status) && !o.isCancelled && !o.isArchived
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders]);

  // 8.1 All Active Orders currently in progress (รับออเดอร์, กำลังทำ, ส่งออเดอร์, กำลังส่ง)
  const allActiveOrders = useMemo(() => {
    return orders
      .filter(
        (o) =>
          !o.isCancelled &&
          !o.isArchived &&
          o.status !== 'ส่งแล้ว' &&
          o.status !== 'เช็คบิล' &&
          o.status !== 'ยกเลิก'
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders]);

  // Incoming Order Modal & Repeating Audio Loop States
  const [isIncomingModalOpen, setIsIncomingModalOpen] = useState(false);
  const [isSoundEnabled, setIsSoundEnabled] = useState(() => audioAlert.isEnabled());
  const prevPendingCountRef = useRef<number | null>(null);
  const prevPendingSigRef = useRef<string | null>(null);
  const hasSeededTransferKeysRef = useRef(false);

  // Sync live menu catalog into audio alert service for accurate drink/food unit speech
  useEffect(() => {
    audioAlert.setMenusCatalog(menus);
  }, [menus]);

  useEffect(() => {
    return audioAlert.subscribeState(() => {
      const enabled = audioAlert.isEnabled();
      setIsSoundEnabled(enabled);
      if (!enabled) {
        audioAlert.stopRepeatingOrderAlert();
      }
    });
  }, []);

  // Global real-time transfer payment received voice announcement ("เงินเข้าแล้ว ยอดโอน X บาท")
  // Placed before incoming-order loop so transfer speech gets priority when a paid transfer order arrives
  useEffect(() => {
    if (!ordersLoaded) return;

    const getTransferDedupKey = (o: Order) =>
      `${o.id}_${o.transferReportedAt || o.paidAt || o.checkedOutAt || o.transferAmount || o.totalAmount}`;
    const getPosDedupKey = (o: Order) =>
      `pos_${o.orderNumber}_${o.transferAmount ?? o.totalAmount}`;

    if (!hasSeededTransferKeysRef.current) {
      orders.forEach((o) => {
        if (o.paymentMethod === 'โอนชำระ' && o.paymentStatus === 'paid') {
          markTransferKeyAnnounced(getTransferDedupKey(o));
          markTransferKeyAnnounced(getPosDedupKey(o));
        }
      });
      hasSeededTransferKeysRef.current = true;
      return;
    }

    orders.forEach((o) => {
      if (o.isCancelled || o.status === 'ยกเลิก') return;
      if (o.paymentMethod !== 'โอนชำระ' || o.paymentStatus !== 'paid') return;

      const tKey = getTransferDedupKey(o);
      const posKey = getPosDedupKey(o);
      if (hasTransferKeyAnnounced(tKey) || hasTransferKeyAnnounced(posKey)) {
        return;
      }

      if (currentView !== 'admin') {
        // Pure customer device: don't announce or queue;
        // If Admin is testing on Customer View, keep unannounced so it plays right when switching back to Admin
        if (!isAdminLoggedIn) {
          markTransferKeyAnnounced(tKey);
          markTransferKeyAnnounced(posKey);
        }
        return;
      }

      const transferTs = o.transferReportedAt || o.paidAt || o.checkedOutAt || o.createdAt;
      const ageMs = transferTs ? Date.now() - new Date(transferTs).getTime() : 0;
      if (Number.isFinite(ageMs) && ageMs > 10 * 60 * 1000) {
        markTransferKeyAnnounced(tKey);
        markTransferKeyAnnounced(posKey);
        return;
      }

      const amount = o.transferAmount ?? o.totalAmount;
      markTransferKeyAnnounced(posKey);
      const alertRes = audioAlert.playTransferPaymentReceivedAlert({
        amount,
        order: o,
        dedupKey: tKey,
      });
      if (alertRes.reason === 'disabled') {
        notify(
          `💰 เงินเข้าแล้ว! ยอดโอน ฿${amount.toLocaleString()} (#${o.orderNumber}) — 🔇 เสียงเตือนปิดอยู่ (กดปุ่มเปิดเสียงด้านบนเพื่อให้เครื่องพูดแจ้ง)`,
          'info'
        );
      } else {
        notify(
          `💰 เงินเข้าแล้ว! ยอดโอน ฿${amount.toLocaleString()} (#${o.orderNumber})`,
          'success'
        );
      }
    });
  }, [orders, ordersLoaded, currentView, isAdminLoggedIn]);

  // Global repeating audio alert loop & auto-popup modal for incoming orders
  useEffect(() => {
    // Only alert when in Admin view
    if (currentView !== 'admin') {
      audioAlert.stopRepeatingOrderAlert();
      return;
    }

    if (pendingIncomingOrders.length > 0) {
      const currentSig = pendingIncomingOrders
        .map((o) => `${o.id}:${o.lastAdditionAt || o.createdAt}:${o.items?.length || 0}`)
        .join('|');
      // Auto pop up modal when new orders arrive, additions happen, or on first mount in admin view with pending orders
      if (
        prevPendingCountRef.current === null ||
        pendingIncomingOrders.length > prevPendingCountRef.current ||
        (prevPendingSigRef.current !== null && currentSig !== prevPendingSigRef.current)
      ) {
        setIsIncomingModalOpen(true);
      }
      prevPendingSigRef.current = currentSig;

      // Start/update repeating voice audio loop until accepted
      audioAlert.updateRepeatingOrders(
        pendingIncomingOrders.map((o) => ({
          customerName: o.customerName,
          tableNumber: o.tableNumber,
          deliveryType: o.deliveryType,
          orderNumber: o.orderNumber,
          status: o.status || 'รับออเดอร์',
          hasAddition: o.hasAddition,
          lastAdditionAt: o.lastAdditionAt,
          lastAdditionItems: (o.lastAdditionItems || []).filter((it) => !isOrderItemCancelled(it)),
          items: (o.items || []).filter((it) => !isOrderItemCancelled(it)),
        }))
      );
    } else {
      // All pending orders accepted: stop looping audio and close modal
      audioAlert.stopRepeatingOrderAlert();
      setIsIncomingModalOpen(false);
      prevPendingSigRef.current = '';
    }

    prevPendingCountRef.current = pendingIncomingOrders.length;
  }, [pendingIncomingOrders, currentView]);

  const handleToggleSound = () => {
    const next = !isSoundEnabled;
    setIsSoundEnabled(next);
    audioAlert.setEnabled(next);
    if (!next) {
      audioAlert.stopRepeatingOrderAlert();
      notify('ปิดเสียงเตือนชั่วคราวแล้ว', 'info');
    } else {
      notify('เปิดเสียงเตือน "มีออเดอร์เข้า" แล้ว', 'info');
      if (pendingIncomingOrders.length > 0 && currentView === 'admin') {
        audioAlert.startRepeatingOrderAlert(
          pendingIncomingOrders.map((o) => ({
            customerName: o.customerName,
            tableNumber: o.tableNumber,
            deliveryType: o.deliveryType,
            orderNumber: o.orderNumber,
            status: o.status || 'รับออเดอร์',
            hasAddition: o.hasAddition,
            lastAdditionAt: o.lastAdditionAt,
            lastAdditionItems: (o.lastAdditionItems || []).filter((it) => !isOrderItemCancelled(it)),
            items: (o.items || []).filter((it) => !isOrderItemCancelled(it)),
          }))
        );
      }
    }
  };

  const handleUpdateOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await updateOrderStatus(order, nextStatus);
      // 🔊 เล่นเสียงเตือนสถานะ: "ออเดอร์ของ (โต๊ะที่.../คุณ... ทานที่ร้าน/กลับบ้าน/ส่งที่บ้าน) + สถานะออเดอร์"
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
      notify(
        `✅ อัปเดตสถานะออเดอร์ #${order.orderNumber} เป็น "${nextStatus}" เรียบร้อย`,
        'success'
      );
    } catch (err) {
      console.error('Update order status error:', err);
      notify('ไม่สามารถเปลี่ยนสถานะออเดอร์ได้', 'error');
    }
  };

  const handleAcceptOrder = async (order: Order) => {
    try {
      await updateOrderStatus(order, 'กำลังทำ');
      audioAlert.playOrderStatusAlert(
        {
          customerName: order.customerName,
          tableNumber: order.tableNumber,
          deliveryType: order.deliveryType,
          orderNumber: order.orderNumber,
          status: 'กำลังทำ',
        },
        'กำลังทำ'
      );
      notify(
        `✅ รับออเดอร์ #${order.orderNumber} เรียบร้อยแล้ว (สถานะเปลี่ยนเป็น: กำลังทำ)`,
        'success'
      );
    } catch (err) {
      console.error('Accept order error:', err);
      notify('ไม่สามารถเปลี่ยนสถานะออเดอร์ได้', 'error');
    }
  };

  const handleAcceptAllOrders = async () => {
    try {
      for (const ord of pendingIncomingOrders) {
        await updateOrderStatus(ord, 'กำลังทำ');
      }
      audioAlert.playOrderStatusAlert(undefined, 'รับออเดอร์ทั้งหมดแล้ว');
      notify(
        `✅ รับออเดอร์ทั้งหมด ${pendingIncomingOrders.length} รายการเรียบร้อยแล้ว`,
        'success'
      );
      setIsIncomingModalOpen(false);
    } catch (err) {
      console.error('Accept all orders error:', err);
      notify('เกิดข้อผิดพลาดในการรับออเดอร์ทั้งหมด', 'error');
    }
  };

  const handleCancelOrder = async (order: Order, reason?: string) => {
    try {
      await cancelOrder(order, reason || 'ร้านไม่สะดวกรับ');
      audioAlert.playOrderStatusAlert(
        {
          customerName: order.customerName,
          tableNumber: order.tableNumber,
          deliveryType: order.deliveryType,
          orderNumber: order.orderNumber,
          status: 'ยกเลิก',
        },
        'ยกเลิก'
      );
      notify(`ยกเลิกออเดอร์ #${order.orderNumber} เรียบร้อย`, 'info');
    } catch (err) {
      console.error('Cancel order error:', err);
      notify('ไม่สามารถยกเลิกออเดอร์ได้', 'error');
    }
  };

  const verifyAdminSession = useCallback(async (options?: { initialCheck?: boolean }) => {
    clearLegacyAdminStorage();
    const memToken = getAdminMemoryToken();
    try {
      const resp = await fetch('/api/admin/verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(memToken ? { Authorization: `Bearer ${memToken}` } : {}),
        },
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        if (data.valid) {
          if (data.token) {
            setAdminMemoryToken(data.token);
          }
          setIsAdminLoggedIn(true);
          return true;
        }
      }
      if (resp.status === 401 || resp.status === 403) {
        clearAdminMemoryToken();
        setIsAdminLoggedIn(false);
        return false;
      }
    } catch {
      // Do not force logout during transient network/offline interruptions
    } finally {
      if (options?.initialCheck) {
        setIsCheckingAdminSession(false);
      }
    }
    return false;
  }, []);

  // Verify persistent HttpOnly admin session on mount and slide-refresh on resume/online
  useEffect(() => {
    void verifyAdminSession({ initialCheck: true });

    const handleResumeCheck = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void verifyAdminSession();
    };

    window.addEventListener('online', handleResumeCheck);
    window.addEventListener('focus', handleResumeCheck);
    document.addEventListener('visibilitychange', handleResumeCheck);

    return () => {
      window.removeEventListener('online', handleResumeCheck);
      window.removeEventListener('focus', handleResumeCheck);
      document.removeEventListener('visibilitychange', handleResumeCheck);
    };
  }, [verifyAdminSession]);

  // View navigation helper that updates browser URL
  const navigateToView = (view: 'customer' | 'admin') => {
    setCurrentView(view);
    try {
      if (typeof window !== 'undefined') {
        if (view === 'admin') {
          if (!window.location.pathname.startsWith('/admin')) {
            window.history.pushState(null, '', '/admin');
          }
        } else {
          if (window.location.pathname !== '/' && !window.location.pathname.startsWith('/customer')) {
            window.history.pushState(null, '', '/');
          }
        }
      }
    } catch {
      // fallback
    }
  };

  // Sync URL when browser back/forward or hash changes
  useEffect(() => {
    const handleUrlChange = () => {
      const onAdmin = checkIsAdminPath();
      if (onAdmin) {
        setCurrentView('admin');
        if (!isCheckingAdminSession && !isAdminLoggedIn) {
          setIsLoginModalOpen(true);
        }
      } else {
        setCurrentView('customer');
      }
    };

    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);

    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, [isCheckingAdminSession, isAdminLoggedIn]);

  // Prompt login only after initial persistent-cookie verification finishes
  useEffect(() => {
    if (!isCheckingAdminSession && currentView === 'admin' && !isAdminLoggedIn) {
      setIsLoginModalOpen(true);
    } else if (isAdminLoggedIn && isLoginModalOpen) {
      setIsLoginModalOpen(false);
    }
  }, [isCheckingAdminSession, currentView, isAdminLoggedIn, isLoginModalOpen]);

  const handleLogout = async () => {
    const token = getAdminMemoryToken();
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      // Continue local cleanup even if offline
    }
    clearAdminMemoryToken();
    clearLegacyAdminStorage();
    setIsAdminLoggedIn(false);
    navigateToView('customer');
    notify('ออกจากระบบ Admin เรียบร้อย', 'info');
  };

  const handleOpenAdmin = async () => {
    if (isAdminLoggedIn) {
      navigateToView('admin');
      return;
    }
    const valid = await verifyAdminSession({ initialCheck: true });
    if (valid) {
      navigateToView('admin');
    } else {
      setIsLoginModalOpen(true);
    }
  };

  const pendingOrdersCount = orders.filter((o) => o.status === 'รับออเดอร์').length;

  const totalUniqueCustomersCount = useMemo(() => {
    const phones = new Set<string>();
    customers.forEach((c) => {
      const clean = c.phone?.replace(/[^0-9]/g, '');
      if (clean) phones.add(clean);
    });
    orders.forEach((o) => {
      const clean = o.customerPhone?.replace(/[^0-9]/g, '');
      if (clean) phones.add(clean);
    });
    return Math.max(phones.size, customers.length);
  }, [customers, orders]);

  const handleToggleStoreStatus = async () => {
    if (!isAdminLoggedIn) {
      handleOpenAdmin();
      return;
    }
    const next = settings.isOpen === false;
    await updateShopSettings({ isOpen: next });
    notify(
      next ? '🟢 เปิดร้านเรียบร้อย (ลูกค้าสั่งอาหารได้แล้ว)' : '🔴 ปิดร้านเรียบร้อย (ระบบงดรับออเดอร์ใหม่)',
      next ? 'success' : 'info'
    );
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-stone-100 text-stone-900 flex flex-col font-['Prompt',sans-serif]">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-stone-200 shadow-xs w-full">
        <div className="max-w-4xl w-full mx-auto px-2.5 sm:px-4 py-2 sm:py-0 sm:h-16 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 min-w-0">
          {/* Logo / Shop Name */}
          <div
            onClick={() => navigateToView('customer')}
            className="flex items-center gap-2 cursor-pointer min-w-0 shrink"
            title="กลับไปหน้าหลัก"
          >
            <img
              src="/pwa-192x192.png?v=23010"
              alt={SHOP_INFO.name}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shadow-xs shrink-0 border border-amber-400/70 bg-black"
            />
            <div className="min-w-0">
              <div className="font-extrabold text-sm sm:text-base leading-tight text-red-600 truncate">
                {SHOP_INFO.name}
              </div>
              <div className="text-[9px] sm:text-[10px] text-stone-500 font-medium truncate">
                {SHOP_INFO.slogan} • อ.ชุมแพ
              </div>
            </div>
          </div>

          {/* Top Switcher: Customer vs Admin */}
          <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-2 min-w-0 max-w-full ml-auto">
            <PWAInstallButton />
            {/* Store Status Quick Toggle (Always visible in header) */}
            <button
              type="button"
              onClick={handleToggleStoreStatus}
              className={`px-2 sm:px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-bold border transition flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs ${
                settings.isOpen !== false
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                  : 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
              }`}
              title="คลิกเพื่อสลับสถานะเปิด/ปิดร้าน (สำหรับร้านค้า)"
            >
              <span>{settings.isOpen !== false ? '🟢 ร้านเปิด' : '🔴 ร้านปิด'}</span>
            </button>

            {currentView === 'admin' && isAdminLoggedIn ? (
              <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-2 min-w-0">
                {/* 🚨 ปุ่มเปิดหน้าต่างเด้งออเดอร์ทั้งหมดแบบเรียลไทม์ */}
                <button
                  type="button"
                  onClick={() => setIsIncomingModalOpen(true)}
                  className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-black transition cursor-pointer flex items-center gap-1 shadow-xs shrink-0 ${
                    pendingIncomingOrders.length > 0
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200'
                  }`}
                  title="เปิดหน้าต่างเด้งออเดอร์ทั้งหมด และดูสถานะเรียลไทม์ รับออเดอร์, กำลังทำ, ส่งออเดอร์"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline sm:inline">หน้าต่างออเดอร์ ({allActiveOrders.length})</span>
                  <span className="xs:hidden sm:hidden">ออเดอร์ ({allActiveOrders.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLinkModalInitialTab('user');
                    setIsLinkModalOpen(true);
                  }}
                  className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] sm:text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs shrink-0"
                  title="เปิดตัวสร้างลิงก์สำหรับ Admin และ ลิงก์สำหรับลูกค้า (User Link)"
                >
                  <Link2 className="w-3.5 h-3.5 text-red-600" />
                  <span className="hidden md:inline">สร้างลิงก์ Admin / User</span>
                  <span className="md:hidden">ลิงก์</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateToView('customer')}
                  className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] sm:text-xs font-bold transition cursor-pointer shrink-0"
                >
                  <span className="hidden sm:inline">ดูหน้าเว็บลูกค้า</span>
                  <span className="sm:hidden">หน้าเว็บ</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-1.5 rounded-xl text-stone-500 hover:text-red-600 hover:bg-stone-100 cursor-pointer shrink-0"
                  title="ออกจากระบบ"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : isAdminLoggedIn ? (
              // If admin is already logged in and previewing customer view
              <button
                type="button"
                onClick={() => navigateToView('admin')}
                className="flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 bg-stone-900 text-white hover:bg-stone-800 text-[11px] sm:text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
                title="กลับหน้าระบบ Admin"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span>แอดมิน</span>
                {pendingOrdersCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {pendingOrdersCount}
                  </span>
                )}
              </button>
            ) : (
              // When on customer view and not logged in: display Admin button
              <button
                type="button"
                onClick={handleOpenAdmin}
                className="flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] sm:text-xs font-bold rounded-xl transition cursor-pointer border border-stone-200 shadow-2xs shrink-0"
                title="เข้าสู่ระบบ Admin สำหรับร้านค้า"
              >
                <Lock className="w-3.5 h-3.5 text-stone-600" />
                <span>Admin</span>
              </button>
            )}
          </div>
        </div>

        {/* Secondary Subnav for Admin Tabs */}
        {currentView === 'admin' && isAdminLoggedIn && (
          <div className="bg-stone-50 border-t border-stone-200">
            <div className="max-w-4xl mx-auto px-4 flex items-center gap-2 py-2 overflow-x-auto scrollbar-none">
              <button
                onClick={() => setAdminTab('orders')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  adminTab === 'orders'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>รายการออเดอร์</span>
                {orders.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 bg-white/20 rounded-full text-[10px]">
                    {orders.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setAdminTab('menus')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  adminTab === 'menus'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>จัดการรายการอาหาร</span>
                <span className="ml-1 px-1.5 py-0.2 bg-white/20 rounded-full text-[10px]">
                  {menus.length}
                </span>
              </button>

              <button
                onClick={() => setAdminTab('tables')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  adminTab === 'tables'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
                title="จัดการจำนวนโต๊ะ และสถานะโต๊ะว่าง/เต็ม สำหรับลูกค้าทานที่ร้าน"
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>โต๊ะอาหาร (ทานที่ร้าน)</span>
                <span
                  className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    tables.length > 0 && tables.every((t) => t.isOccupied)
                      ? 'bg-rose-500 text-white'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  {tables.filter((t) => !t.isOccupied).length}/{tables.length} ว่าง
                </span>
              </button>

              <button
                onClick={() => setAdminTab('customers')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  adminTab === 'customers'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>ประวัติลูกค้า</span>
                <span className="ml-1 px-1.5 py-0.2 bg-white/20 rounded-full text-[10px]">
                  {totalUniqueCustomersCount}
                </span>
              </button>

              <button
                onClick={() => setAdminTab('analytics')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  adminTab === 'analytics'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>วิเคราะห์ยอดขาย</span>
              </button>

              <button
                onClick={() => setAdminTab('menu-costs')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  adminTab === 'menu-costs'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
                title="บันทึกต้นทุนต่อจานของแต่ละเมนูเพื่อคำนวณกำไร"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>ต้นทุนเมนู</span>
              </button>

              <button
                onClick={() => setAdminTab('expenses')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  adminTab === 'expenses'
                    ? 'bg-[#107C41] text-white shadow-xs'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
                title="ตาราง Excel สรุปรายจ่ายประจำวันและกำไรสุทธิ"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>รายจ่ายประจำวัน (Excel)</span>
              </button>

              <button
                onClick={() => setAdminTab('settings')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  adminTab === 'settings'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>ตั้งค่าร้าน & LINE OA</span>
              </button>

              <button
                onClick={() => {
                  setLinkModalInitialTab('user');
                  setIsLinkModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 cursor-pointer shadow-2xs"
                title="สร้างลิงก์สำหรับ Admin และ ลิงก์สำหรับลูกค้า"
              >
                <Link2 className="w-3.5 h-3.5 text-red-600" />
                <span>สร้างลิงก์ร้าน & QR</span>
              </button>

              <button
                onClick={() => setAdminTab('export')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  adminTab === 'export'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>ดาวน์โหลดโค้ด (GitHub/Vercel)</span>
                <span className="px-1.5 py-0.2 bg-amber-400 text-stone-900 rounded-full text-[9px] font-black">
                  Android
                </span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Sticky Alert Banner if modal is minimized and pending orders are waiting */}
      {currentView === 'admin' && isAdminLoggedIn && pendingIncomingOrders.length > 0 && !isIncomingModalOpen && (
        <div className="sticky top-16 z-30 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white px-3 sm:px-4 py-2.5 shadow-md border-b-2 border-amber-300 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 animate-pulse w-full">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg sm:text-xl shrink-0">🚨</span>
            <div className="truncate">
              <span className="font-black text-xs sm:text-sm">
                มี {pendingIncomingOrders.length} ออเดอร์เข้าค้างรับ!
              </span>
              <span className="ml-1.5 text-xs text-amber-200 font-bold hidden sm:inline">
                ({pendingIncomingOrders[0].tableNumber
                  ? `โต๊ะ ${pendingIncomingOrders[0].tableNumber}`
                  : pendingIncomingOrders[0].deliveryType || 'ออเดอร์ใหม่'})
                {isSoundEnabled ? ' • 🔊 กำลังเตือนซ้ำจนกว่าจะกดรับ' : ' • 🔇 ปิดเสียงอยู่'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              onClick={handleToggleSound}
              className="px-2.5 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer"
              title={isSoundEnabled ? 'ปิดเสียงเตือนชั่วคราว' : 'เปิดเสียงเตือน'}
            >
              {isSoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isSoundEnabled ? 'ปิดเสียง' : 'เปิดเสียง'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsIncomingModalOpen(true)}
              className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-black rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1 ring-2 ring-white"
            >
              <span>👉 เปิดรับออเดอร์</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-2.5 sm:px-4 py-3 sm:py-4 min-w-0">
        {firestoreQuotaExceeded && (
          <div className="mb-4 p-4 rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 shadow-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-black text-xs sm:text-sm text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>⚠️ โควตาการอ่านข้อมูลฟรีรายวันของ Firestore เต็มชั่วคราว (ข้อมูลยังไม่หายครับ!)</span>
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1 rounded-xl bg-amber-900 hover:bg-amber-950 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                ลองโหลดใหม่อีกครั้ง
              </button>
            </div>
            <p className="text-xs text-amber-900 leading-relaxed">
              ประวัติออเดอร์และเมนูทั้งหมดของคุณ<strong>ยังอยู่ครบ 100% ในฐานข้อมูล ไม่ได้ถูกลบ</strong> แต่โควตาการอ่านฟรีรายวันเต็มชั่วคราว (จะรีเซ็ตใหม่อัตโนมัติในวันถัดไป){' '}
              {usingCachedOrdersFallback && '• กำลังแสดงข้อมูลออเดอร์ล่าสุดจากแคชในเครื่องชั่วคราว'}
            </p>
          </div>
        )}
        {currentView === 'customer' ? (
          <CustomerWebsite
            menus={menus}
            categories={categories}
            settings={settings}
            tables={tables}
            orders={orders}
            onNotify={notify}
            onOpenAdminLogin={handleOpenAdmin}
            isAdmin={isAdminLoggedIn}
            onToggleShopOpen={handleToggleStoreStatus}
          />
        ) : !isAdminLoggedIn ? (
          <div className="max-w-md mx-auto my-8 p-6 bg-white rounded-3xl border border-stone-200 shadow-sm text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            {isCheckingAdminSession ? (
              <div className="space-y-1.5">
                <h2 className="text-base font-extrabold text-stone-900">
                  กำลังตรวจสอบสิทธิ์ผู้ดูแลระบบ...
                </h2>
                <p className="text-xs text-stone-500">
                  กรุณารอสักครู่ ระบบกำลังกู้คืนสถานะการเข้าสู่ระบบของคุณ
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1">
                  <h2 className="text-base font-extrabold text-stone-900">
                    กรุณาเข้าสู่ระบบ Admin
                  </h2>
                  <p className="text-xs text-stone-500">
                    เมื่อเข้าสู่ระบบแล้ว ระบบจะจำสถานะไว้ให้อัตโนมัติจนกว่าคุณจะกดออกจากระบบ
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsLoginModalOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    เข้าสู่ระบบ Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToView('customer')}
                    className="px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold transition cursor-pointer"
                  >
                    กลับหน้าสั่งอาหาร
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {adminTab === 'orders' && (
              <AdminOrdersManager
                orders={orders}
                menus={menus}
                tables={tables}
                settings={settings}
                defaultPrepTimeMinutes={settings.defaultPrepTimeMinutes}
                onNotify={notify}
              />
            )}
            {adminTab === 'menus' && (
              <AdminMenuManager
                menus={menus}
                categories={categories}
                settings={settings}
                orders={orders}
                isLoading={isLoading}
                onNotify={notify}
              />
            )}
            {adminTab === 'tables' && (
              <AdminTableManager tables={tables} orders={orders} onNotify={notify} />
            )}
            {adminTab === 'customers' && (
              <AdminCustomerHistory
                customers={customers}
                orders={orders}
                onNotify={notify}
              />
            )}
            {adminTab === 'analytics' && (
              <AdminSalesAnalytics
                orders={orders}
                menus={menus}
                dailyExpenses={dailyExpenses}
              />
            )}
            {adminTab === 'menu-costs' && (
              <AdminMenuCostManager menus={menus} onNotify={notify} />
            )}
            {adminTab === 'expenses' && (
              <AdminDailyExpensesManager
                orders={orders}
                menus={menus}
                dailyExpenses={dailyExpenses}
                onNotify={notify}
              />
            )}
            {adminTab === 'settings' && (
              <AdminShopSettings
                settings={settings}
                onNotify={notify}
                onNavigateToExport={() => setAdminTab('export')}
              />
            )}
            {adminTab === 'export' && (
              <AdminSourceCodeExporter onNotify={notify} />
            )}
          </div>
        )}
      </main>

      {/* Admin Login Modal */}
      <AdminLoginModal
        isOpen={isLoginModalOpen}
        onClose={() => {
          setIsLoginModalOpen(false);
          if (!isAdminLoggedIn && checkIsAdminPath()) {
            navigateToView('customer');
          }
        }}
        onLoginSuccess={() => {
          setIsAdminLoggedIn(true);
          setIsLoginModalOpen(false);
          navigateToView('admin');
          notify('เข้าสู่ระบบ Admin สำเร็จ (จำสถานะไว้จนกว่าจะกดออกจากระบบ)', 'success');
        }}
      />

      {/* Admin & Customer Link / QR Generator Modal */}
      <AdminLinkManagerModal
        isOpen={isLinkModalOpen}
        onClose={() => setIsLinkModalOpen(false)}
        onNotify={notify}
        initialTab={linkModalInitialTab}
        categories={categories}
      />

      {/* 🚨 Incoming & Active Orders Popup Modal (เด้งขึ้นมาเห็นรายการออเดอร์ทั้งหมด และสถานะเรียลไทม์ รับออเดอร์, กำลังทำ, ส่งออเดอร์) */}
      <IncomingOrderModal
        isOpen={isIncomingModalOpen && currentView === 'admin' && isAdminLoggedIn}
        orders={allActiveOrders}
        pendingOrders={pendingIncomingOrders}
        menus={menus}
        defaultPrepTimeMinutes={settings.defaultPrepTimeMinutes}
        promptPayNumber={settings.promptPayNumber}
        onAcceptOrder={handleAcceptOrder}
        onUpdateStatus={handleUpdateOrderStatus}
        onAcceptAllOrders={handleAcceptAllOrders}
        onCancelOrder={handleCancelOrder}
        onNotify={notify}
        onClose={() => setIsIncomingModalOpen(false)}
        isSoundEnabled={isSoundEnabled}
        onToggleSound={handleToggleSound}
      />

      {/* Toast Notifications */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-2xl shadow-xl border text-xs font-semibold animate-fadeIn ${
              toast.type === 'error'
                ? 'bg-rose-600 text-white border-rose-700'
                : toast.type === 'info'
                ? 'bg-stone-800 text-white border-stone-900'
                : 'bg-emerald-600 text-white border-emerald-700'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 leading-snug">{toast.message}</div>
            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="text-white/80 hover:text-white p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <OfflineIndicator />
    </div>
  );
}

export default App;



