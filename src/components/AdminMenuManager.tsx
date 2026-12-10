import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Layers,
  Loader2,
  Lock,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import { CategoryItem, MenuItem, Order, ShopSettings } from '../types';
import { compressImageFile } from '../utils/imageCompressor';
import {
  isOrderItemCancelled,
  resolveMenuPrepTimeMinutes,
} from '../utils/orderPrepUtils';
import {
  addCategory,
  addMenuItem,
  cleanupLegacyAutoSeededMenus,
  deleteMenuItem,
  initializeBaanSteakMenu,
  isSpaghettiMenuName,
  mergeCategoriesWithMenus,
  normalizeMenuImageUrl,
  reclassifySpaghettiMenus,
  reorderMenuItem,
  reorderMenusByCategoryAndPrice,
  SHOP_INFO,
  sortMenus,
  toggleMenuItemAvailability,
  toggleMenuItemPublish,
  updateMenuItem,
  updateMenuStock,
  updateShopSettings,
} from '../services/menuService';
import { getMenuStockStatus, normalizeStockCount } from '../utils/stockUtils';
import { CategoryManagerModal } from './CategoryManagerModal';
import { MenuFormModal } from './MenuFormModal';
import { AdminLinkManagerModal } from './AdminLinkManagerModal';

interface AdminMenuManagerProps {
  menus: MenuItem[];
  categories: CategoryItem[];
  settings?: ShopSettings;
  orders?: Order[];
  isLoading: boolean;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const AdminMenuManager: React.FC<AdminMenuManagerProps> = ({
  menus,
  categories,
  settings,
  orders = [],
  isLoading,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ทั้งหมด');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<MenuItem | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isCleaningMockDrinks, setIsCleaningMockDrinks] = useState(false);
  const [isRecommendedExpanded, setIsRecommendedExpanded] = useState(true);
  const [showcaseTargetType, setShowcaseTargetType] = useState<'recommended' | 'new'>('recommended');
  const [selectedAddRecId, setSelectedAddRecId] = useState('');
  const [stagedShowcaseItems, setStagedShowcaseItems] = useState<
    Array<{ menuId: string; tag: 'recommended' | 'new' }>
  >([]);
  const [isSavingRecommended, setIsSavingRecommended] = useState(false);

  // Link Generator Modal state
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkModalTab, setLinkModalTab] = useState<'admin' | 'user'>('user');

  // Quick inline edit for price & stock
  const [inlinePriceId, setInlinePriceId] = useState<string | null>(null);
  const [inlinePriceVal, setInlinePriceVal] = useState<string>('');
  const [inlineStockId, setInlineStockId] = useState<string | null>(null);
  const [inlineStockVal, setInlineStockVal] = useState<string>('');
  const [updatingStockId, setUpdatingStockId] = useState<string | null>(null);
  const [stockFilter, setStockFilter] = useState<'all' | 'tracked' | 'low_or_out'>('all');

  // Quick photo upload from phone/camera
  const [quickPhotoMenu, setQuickPhotoMenu] = useState<MenuItem | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<string | null>(null);
  const quickPhotoInputRef = useRef<HTMLInputElement>(null);

  const handleTriggerQuickPhoto = (item: MenuItem) => {
    setQuickPhotoMenu(item);
    if (quickPhotoInputRef.current) {
      quickPhotoInputRef.current.value = '';
      quickPhotoInputRef.current.click();
    }
  };

  const handleQuickPhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !quickPhotoMenu) return;

    if (!file.type.startsWith('image/')) {
      onNotify('กรุณาเลือกไฟล์รูปภาพเท่านั้น', 'error');
      return;
    }

    try {
      setIsUploadingPhoto(quickPhotoMenu.id);
      onNotify(`กำลังปรับขนาดและอัปโหลดรูปภาพ "${quickPhotoMenu.name}"...`, 'info');

      const compressed = await compressImageFile(file, {
        maxWidth: 640,
        maxHeight: 640,
        quality: 0.78,
        mimeType: 'image/jpeg',
      });

      await updateMenuItem(quickPhotoMenu.id, {
        imageUrl: compressed.dataUrl,
      });

      onNotify(`📸 อัปเดตรูปภาพเมนู "${quickPhotoMenu.name}" สำเร็จ เรียลไทม์ทันที`, 'success');
    } catch (err) {
      console.error('Quick photo upload failed:', err);
      onNotify('เกิดข้อผิดพลาดในการเปลี่ยนรูปภาพ', 'error');
    } finally {
      setIsUploadingPhoto(null);
      setQuickPhotoMenu(null);
    }
  };

  const [isReordering, setIsReordering] = useState(false);
  const [togglingAvailId, setTogglingAvailId] = useState<string | null>(null);
  const [isSeparatingSpaghetti, setIsSeparatingSpaghetti] = useState(false);

  // Sort categories (สเต็ก -> สปาเก็ตตี้ -> สลัด -> ของทานเล่น -> เครื่องดื่ม)
  // and menus by category then price ascending (ราคาน้อยอยู่บน -> ราคาแพงอยู่ล่าง)
  const sortedCategories = mergeCategoriesWithMenus(categories, menus);
  const sortedMenus = sortMenus(menus, sortedCategories);
  const autoSeededMockDrinks = sortedMenus.filter((m) => /^menu_drink_\d+$/.test(m.id));
  const hasSpaghettiCategory = categories.some((c) => c.name.trim() === 'สปาเก็ตตี้');
  const uncategorizedSpaghettiMenus = sortedMenus.filter(
    (m) => isSpaghettiMenuName(m.name) && m.category.trim() !== 'สปาเก็ตตี้'
  );

  // Weekly Recommended Menus Calculation & Handlers
  const isManualRecommended = settings?.recommendedMenuMode === 'manual';

  const autoRecommendedMenus = React.useMemo(() => {
    const publishedAvail = sortedMenus.filter((m) => m.isPublished && m.isAvailable);
    if (publishedAvail.length === 0) return [];
    const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const validOrders = orders.filter((o) => !o.isCancelled && o.status !== 'ยกเลิก');
    const recentOrders = validOrders.filter((o) => {
      const t = o.createdAt ? new Date(o.createdAt).getTime() : 0;
      return !isNaN(t) && t >= sevenDaysAgoMs;
    });
    const sourceOrders = recentOrders.length > 0 ? recentOrders : validOrders;
    const qtyByMenuId: Record<string, number> = {};
    const qtyByName: Record<string, number> = {};
    for (const ord of sourceOrders) {
      if (!Array.isArray(ord.items)) continue;
      for (const it of ord.items) {
        if (isOrderItemCancelled(it)) continue;
        const q = Number(it.quantity) || 1;
        if (it.menuId) qtyByMenuId[it.menuId] = (qtyByMenuId[it.menuId] || 0) + q;
        if (it.name) qtyByName[it.name] = (qtyByName[it.name] || 0) + q;
      }
    }
    const getSold = (m: MenuItem) => (qtyByMenuId[m.id] || 0) + (qtyByName[m.name] || 0);
    const bestSellers = [...publishedAvail].filter((m) => getSold(m) > 0).sort((a, b) => getSold(b) - getSold(a));
    const newest = [...publishedAvail].sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB !== tA ? tB - tA : b.id.localeCompare(a.id);
    });
    const out: MenuItem[] = [];
    const seen = new Set<string>();
    const maxSlots = Math.min(6, publishedAvail.length);
    let bIdx = 0;
    let nIdx = 0;
    let turn: 'b' | 'n' = bestSellers.length > 0 ? 'b' : 'n';
    for (let i = 0; i < publishedAvail.length * 3 && out.length < maxSlots; i++) {
      if (turn === 'b') {
        while (bIdx < bestSellers.length && seen.has(bestSellers[bIdx].id)) bIdx++;
        if (bIdx < bestSellers.length) {
          seen.add(bestSellers[bIdx].id);
          out.push(bestSellers[bIdx++]);
        }
        turn = 'n';
      } else {
        while (nIdx < newest.length && seen.has(newest[nIdx].id)) nIdx++;
        if (nIdx < newest.length) {
          seen.add(newest[nIdx].id);
          out.push(newest[nIdx++]);
        }
        turn = bestSellers.length > 0 ? 'b' : 'n';
      }
    }
    return out;
  }, [sortedMenus, orders]);

  const manualRecommendedIds = React.useMemo(
    () => (Array.isArray(settings?.recommendedMenuIds) ? settings.recommendedMenuIds : []),
    [settings?.recommendedMenuIds]
  );
  const manualNewIds = React.useMemo(
    () => (Array.isArray(settings?.newMenuIds) ? settings.newMenuIds : []),
    [settings?.newMenuIds]
  );

  const confirmedRecommendedMenus = React.useMemo(() => {
    const byId = new Map(sortedMenus.map((m) => [m.id, m]));
    return manualRecommendedIds
      .map((id) => byId.get(id))
      .filter((m): m is MenuItem => Boolean(m));
  }, [manualRecommendedIds, sortedMenus]);

  const confirmedNewMenus = React.useMemo(() => {
    const byId = new Map(sortedMenus.map((m) => [m.id, m]));
    return manualNewIds
      .map((id) => byId.get(id))
      .filter((m): m is MenuItem => Boolean(m));
  }, [manualNewIds, sortedMenus]);

  const manualRecommendedIdSet = React.useMemo(
    () => new Set(manualRecommendedIds),
    [manualRecommendedIds]
  );
  const manualNewIdSet = React.useMemo(() => new Set(manualNewIds), [manualNewIds]);

  const activeRecommendedMenus = isManualRecommended
    ? confirmedRecommendedMenus
    : autoRecommendedMenus;

  const stagedIdForCurrentTargetSet = React.useMemo(
    () =>
      new Set(
        stagedShowcaseItems
          .filter((it) => it.tag === showcaseTargetType)
          .map((it) => it.menuId)
      ),
    [stagedShowcaseItems, showcaseTargetType]
  );

  const availableToRecommend = sortedMenus.filter((m) =>
    showcaseTargetType === 'recommended'
      ? !manualRecommendedIdSet.has(m.id)
      : !manualNewIdSet.has(m.id)
  );

  const saveShowcaseSettings = async (
    nextRecommendedIds: string[],
    nextNewIds: string[],
    nextMode: 'manual' | 'auto' = 'manual'
  ) => {
    try {
      setIsSavingRecommended(true);
      await updateShopSettings({
        recommendedMenuMode: nextMode,
        recommendedMenuIds: nextRecommendedIds,
        newMenuIds: nextNewIds,
      });
    } catch (err) {
      console.error('Update showcase menus error:', err);
      onNotify('ไม่สามารถบันทึกเมนูแนะนำ/เมนูมาใหม่ได้', 'error');
      throw err;
    } finally {
      setIsSavingRecommended(false);
    }
  };

  const handleStageMenu = (menuId: string, tag: 'recommended' | 'new') => {
    if (!menuId) return;
    const existsInPublished =
      tag === 'recommended' ? manualRecommendedIdSet.has(menuId) : manualNewIdSet.has(menuId);
    if (existsInPublished) {
      onNotify(
        tag === 'recommended'
          ? 'เมนูนี้อยู่ในรายการแนะนำบนหน้าเว็บแล้ว'
          : 'เมนูนี้อยู่ในรายการเมนูมาใหม่บนหน้าเว็บแล้ว',
        'info'
      );
      return;
    }
    setStagedShowcaseItems((prev) => {
      const idx = prev.findIndex((it) => it.menuId === menuId && it.tag === tag);
      if (idx >= 0) {
        return prev.filter((_, i) => i !== idx);
      }
      return [...prev, { menuId, tag }];
    });
  };

  const handleConfirmPublishShowcase = async () => {
    const combinedQueue = [...stagedShowcaseItems];
    if (selectedAddRecId) {
      const alreadyQueued = combinedQueue.some(
        (it) => it.menuId === selectedAddRecId && it.tag === showcaseTargetType
      );
      if (!alreadyQueued) {
        combinedQueue.push({ menuId: selectedAddRecId, tag: showcaseTargetType });
      }
    }

    if (combinedQueue.length === 0) {
      onNotify('กรุณาเลือกเมนูที่ต้องการเพิ่มเป็นเมนูแนะนำหรือเมนูมาใหม่ก่อนกดยืนยัน', 'info');
      return;
    }

    const nextRec = [...manualRecommendedIds];
    const nextNew = [...manualNewIds];
    let addedRecCount = 0;
    let addedNewCount = 0;

    for (const entry of combinedQueue) {
      if (entry.tag === 'recommended') {
        if (!nextRec.includes(entry.menuId)) {
          nextRec.push(entry.menuId);
          addedRecCount++;
        }
      } else {
        if (!nextNew.includes(entry.menuId)) {
          nextNew.push(entry.menuId);
          addedNewCount++;
        }
      }
    }

    await saveShowcaseSettings(nextRec, nextNew, 'manual');
    setStagedShowcaseItems([]);
    setSelectedAddRecId('');

    const parts: string[] = [];
    if (addedRecCount > 0) parts.push(`เมนูแนะนำ ${addedRecCount} รายการ`);
    if (addedNewCount > 0) parts.push(`เมนูมาใหม่ ${addedNewCount} รายการ`);
    onNotify(
      parts.length > 0
        ? `✅ ยืนยันเพิ่ม ${parts.join(' และ ')} ลงหน้าเว็บลูกค้าเรียบร้อยแล้ว`
        : '✅ อัปเดตรายการแนะนำและเมนูมาใหม่ลงหน้าเว็บแล้ว',
      'success'
    );
  };

  const handleToggleShowcaseMenu = async (
    menuId: string,
    tag: 'recommended' | 'new'
  ) => {
    const menuName = menus.find((m) => m.id === menuId)?.name || 'เมนู';
    if (tag === 'recommended') {
      const isAlready = manualRecommendedIdSet.has(menuId);
      const nextRec = isAlready
        ? manualRecommendedIds.filter((id) => id !== menuId)
        : [...manualRecommendedIds, menuId];
      await saveShowcaseSettings(nextRec, manualNewIds, 'manual');
      onNotify(
        isAlready
          ? `นำ "${menuName}" ออกจากเมนูแนะนำหน้าเว็บแล้ว`
          : `✅ ยืนยันเพิ่ม "${menuName}" เป็น ⭐ เมนูแนะนำ ลงหน้าเว็บแล้ว`,
        isAlready ? 'info' : 'success'
      );
    } else {
      const isAlready = manualNewIdSet.has(menuId);
      const nextNew = isAlready
        ? manualNewIds.filter((id) => id !== menuId)
        : [...manualNewIds, menuId];
      await saveShowcaseSettings(manualRecommendedIds, nextNew, 'manual');
      onNotify(
        isAlready
          ? `นำ "${menuName}" ออกจากเมนูมาใหม่หน้าเว็บแล้ว`
          : `✅ ยืนยันเพิ่ม "${menuName}" เป็น ✨ เมนูมาใหม่ ลงหน้าเว็บแล้ว`,
        isAlready ? 'info' : 'success'
      );
    }
  };

  const handleRemoveRecommended = async (menuId: string, tag: 'recommended' | 'new' = 'recommended') => {
    const menuName = menus.find((m) => m.id === menuId)?.name || 'เมนู';
    if (tag === 'recommended') {
      const nextRec = manualRecommendedIds.filter((id) => id !== menuId);
      await saveShowcaseSettings(nextRec, manualNewIds, 'manual');
      onNotify(`ลบ "${menuName}" ออกจากเมนูแนะนำแล้ว`, 'info');
    } else {
      const nextNew = manualNewIds.filter((id) => id !== menuId);
      await saveShowcaseSettings(manualRecommendedIds, nextNew, 'manual');
      onNotify(`ลบ "${menuName}" ออกจากเมนูมาใหม่แล้ว`, 'info');
    }
  };

  const handleSwitchShowcaseTag = async (menuId: string, fromTag: 'recommended' | 'new') => {
    const menuName = menus.find((m) => m.id === menuId)?.name || 'เมนู';
    if (fromTag === 'recommended') {
      const nextRec = manualRecommendedIds.filter((id) => id !== menuId);
      const nextNew = manualNewIds.includes(menuId) ? manualNewIds : [...manualNewIds, menuId];
      await saveShowcaseSettings(nextRec, nextNew, 'manual');
      onNotify(`ย้าย "${menuName}" ไปแสดงเป็น ✨ เมนูมาใหม่ บนหน้าเว็บแล้ว`, 'success');
    } else {
      const nextNew = manualNewIds.filter((id) => id !== menuId);
      const nextRec = manualRecommendedIds.includes(menuId)
        ? manualRecommendedIds
        : [...manualRecommendedIds, menuId];
      await saveShowcaseSettings(nextRec, nextNew, 'manual');
      onNotify(`ย้าย "${menuName}" ไปแสดงเป็น ⭐ เมนูแนะนำ บนหน้าเว็บแล้ว`, 'success');
    }
  };

  const handleMoveRecommended = async (
    index: number,
    direction: 'up' | 'down',
    tag: 'recommended' | 'new' = 'recommended'
  ) => {
    const source = tag === 'recommended' ? [...manualRecommendedIds] : [...manualNewIds];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= source.length) return;
    [source[index], source[targetIdx]] = [source[targetIdx], source[index]];
    if (tag === 'recommended') {
      await saveShowcaseSettings(source, manualNewIds, 'manual');
    } else {
      await saveShowcaseSettings(manualRecommendedIds, source, 'manual');
    }
  };

  const handleResetAutoRecommended = async () => {
    setStagedShowcaseItems([]);
    setSelectedAddRecId('');
    await saveShowcaseSettings([], [], 'auto');
    onNotify('🔄 กลับไปใช้ระบบแนะนำเมนูขายดี/ใหม่ล่าสุดอัตโนมัติแล้ว', 'success');
  };

  const handleClearAllRecommended = async () => {
    setStagedShowcaseItems([]);
    setSelectedAddRecId('');
    await saveShowcaseSettings([], [], 'manual');
    onNotify('ซ่อน/ล้างรายการเมนูแนะนำและเมนูมาใหม่หน้าเว็บแล้ว', 'info');
  };

  const trackedStockMenus = sortedMenus.filter((m) => Boolean(m.trackStock));
  const lowOrOutStockMenus = sortedMenus.filter((m) => {
    const status = getMenuStockStatus(m);
    return !m.isAvailable || (status.isTracked && (status.stockCount ?? 0) <= 5);
  });

  const filteredMenus = sortedMenus.filter((m) => {
    const matchSearch =
      m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.description && m.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchCat = selectedCategory === 'ทั้งหมด' || m.category === selectedCategory;
    if (!matchSearch || !matchCat) return false;
    if (stockFilter === 'tracked') return Boolean(m.trackStock);
    if (stockFilter === 'low_or_out') {
      const status = getMenuStockStatus(m);
      return !m.isAvailable || (status.isTracked && (status.stockCount ?? 0) <= 5);
    }
    return true;
  });

  const handleAutoReorder = async () => {
    try {
      setIsReordering(true);
      await reorderMenusByCategoryAndPrice(sortedCategories);
      onNotify('⚡ จัดเรียงลำดับเมนู (อาหารราคาถูก->แพง และเครื่องดื่มไว้ด้านล่าง) ใน Firestore เรียบร้อยแล้ว', 'success');
    } catch (err) {
      console.error('Auto reorder error:', err);
      onNotify('เกิดข้อผิดพลาดในการจัดเรียงเมนู', 'error');
    } finally {
      setIsReordering(false);
    }
  };

  const handleAdjustStock = async (item: MenuItem, delta: number) => {
    if (updatingStockId === item.id) return;
    const current = item.trackStock ? normalizeStockCount(item.stockCount) : Math.max(0, normalizeStockCount(item.stockCount ?? 10));
    const nextQty = Math.max(0, current + delta);
    try {
      setUpdatingStockId(item.id);
      await updateMenuStock(item.id, nextQty, true);
      if (nextQty === 0) {
        onNotify(`📦 "${item.name}" สต๊อกหมด (0 ที่) — ปิดการขายอัตโนมัติแล้ว`, 'info');
      } else {
        onNotify(`📦 อัปเดตสต๊อก "${item.name}" เหลือ ${nextQty} ที่ (พร้อมขาย)`, 'success');
      }
    } catch (err) {
      console.error('Update stock error:', err);
      onNotify(`ไม่สามารถอัปเดตสต๊อก "${item.name}" ได้`, 'error');
    } finally {
      setUpdatingStockId((prev) => (prev === item.id ? null : prev));
    }
  };

  const handleSaveInlineStock = async (item: MenuItem) => {
    if (updatingStockId === item.id) return;
    const parsed = Math.max(0, Math.floor(Number(inlineStockVal)));
    if (isNaN(parsed)) {
      setInlineStockId(null);
      return;
    }
    try {
      setUpdatingStockId(item.id);
      await updateMenuStock(item.id, parsed, true);
      if (parsed === 0) {
        onNotify(`📦 "${item.name}" ตั้งสต๊อกเป็น 0 ที่ — ปิดการขายอัตโนมัติแล้ว`, 'info');
      } else {
        onNotify(`📦 อัปเดตสต๊อก "${item.name}" เป็น ${parsed} ที่ (พร้อมขาย)`, 'success');
      }
    } catch (err) {
      console.error('Save inline stock error:', err);
      onNotify(`ไม่สามารถบันทึกสต๊อก "${item.name}" ได้`, 'error');
    } finally {
      setUpdatingStockId((prev) => (prev === item.id ? null : prev));
      setInlineStockId(null);
    }
  };

  const handleToggleTrackStock = async (item: MenuItem) => {
    if (updatingStockId === item.id) return;
    try {
      setUpdatingStockId(item.id);
      if (item.trackStock) {
        await updateMenuItem(item.id, { trackStock: false });
        onNotify(`ยกเลิกการจำกัดสต๊อก "${item.name}" แล้ว (ขายได้ไม่จำกัด)`, 'info');
      } else {
        const defaultCount =
          typeof item.stockCount === 'number' && !isNaN(item.stockCount)
            ? Math.max(0, Math.floor(item.stockCount))
            : item.isAvailable
            ? 10
            : 0;
        await updateMenuStock(item.id, defaultCount, true);
        onNotify(`📦 เปิดตัดสต๊อกอัตโนมัติ "${item.name}" (คงเหลือ ${defaultCount} ที่)`, 'success');
      }
    } catch (err) {
      console.error('Toggle trackStock error:', err);
      onNotify(`ไม่สามารถตั้งค่าสต๊อก "${item.name}" ได้`, 'error');
    } finally {
      setUpdatingStockId((prev) => (prev === item.id ? null : prev));
    }
  };

  const handleToggleAvail = async (item: MenuItem) => {
    if (togglingAvailId === item.id) return;
    if (item.trackStock && !item.isAvailable && normalizeStockCount(item.stockCount) <= 0) {
      onNotify(
        `📦 "${item.name}" ตั้งตัดสต๊อกไว้และคงเหลือ 0 ที่ — กรุณาเพิ่มสต๊อกก่อนเปิดขาย`,
        'error'
      );
      setInlineStockId(item.id);
      setInlineStockVal('10');
      return;
    }
    try {
      setTogglingAvailId(item.id);
      const next = await toggleMenuItemAvailability(item.id, item.isAvailable);
      if (next) {
        onNotify(`🟢 "${item.name}" พร้อมขาย (ลูกค้าสามารถสั่งได้)`, 'success');
      } else {
        onNotify(
          `🔴 "${item.name}" สินค้าหมด (หน้าเว็บลูกค้าจะขึ้น "สินค้าหมด" และห้ามเพิ่มลงตะกร้า)`,
          'info'
        );
      }
    } catch (err) {
      console.error('Toggle availability error:', item.id, item.name, err);
      const rawMsg = err instanceof Error ? err.message : '';
      onNotify(
        `ไม่สามารถเปลี่ยนสถานะของ "${item.name}" ได้${rawMsg ? ` (${rawMsg.slice(0, 80)})` : ''}`,
        'error'
      );
    } finally {
      setTogglingAvailId((prev) => (prev === item.id ? null : prev));
    }
  };

  const handleSeparateSpaghettiCategory = async () => {
    try {
      setIsSeparatingSpaghetti(true);
      if (!hasSpaghettiCategory) {
        await addCategory('สปาเก็ตตี้', 1, 'cat_spaghetti');
      }
      const movedCount = await reclassifySpaghettiMenus(
        uncategorizedSpaghettiMenus.map((m) => m.id)
      );
      if (movedCount > 0) {
        onNotify(
          `🍝 แยกหมวดหมู่ "สปาเก็ตตี้" และย้าย ${movedCount} เมนูสปาเก็ตตี้เข้าหมวดเรียบร้อยแล้ว`,
          'success'
        );
      } else {
        onNotify('🍝 เพิ่มหมวดหมู่ "สปาเก็ตตี้" เรียบร้อยแล้ว สามารถเลือกจัดหมวดให้เมนูที่ต้องการได้ทันที', 'success');
      }
    } catch (err) {
      console.error('Separate spaghetti error:', err);
      onNotify('ไม่สามารถสร้างหมวดหมู่สปาเก็ตตี้ได้', 'error');
    } finally {
      setIsSeparatingSpaghetti(false);
    }
  };

  const handleTogglePub = async (item: MenuItem) => {
    try {
      const next = await toggleMenuItemPublish(item.id, item.isPublished);
      if (next) {
        onNotify(`แสดง "${item.name}" บนหน้าเว็บลูกค้าแล้ว`, 'success');
      } else {
        onNotify(`ซ่อน "${item.name}" จากหน้าเว็บลูกค้าแล้ว`, 'success');
      }
    } catch (err) {
      onNotify('ไม่สามารถเปลี่ยนการแสดงผลได้', 'error');
    }
  };

  const handleReorder = async (item: MenuItem, dir: 'up' | 'down') => {
    try {
      await reorderMenuItem(item, dir, menus);
      onNotify('จัดลำดับเรียบร้อย', 'success');
    } catch (err) {
      onNotify('ไม่สามารถจัดลำดับได้', 'error');
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    try {
      await deleteMenuItem(itemToDelete.id);
      onNotify(`ลบเมนู "${itemToDelete.name}" เรียบร้อย`, 'success');
      setItemToDelete(null);
    } catch (err) {
      onNotify('ไม่สามารถลบได้', 'error');
    }
  };

  const handleSaveInlinePrice = async (item: MenuItem) => {
    const p = Number(inlinePriceVal);
    if (!isNaN(p) && p >= 0) {
      await updateMenuItem(item.id, { price: p });
      onNotify(`อัปเดตราคาเป็น ${p} บาทเรียบร้อย`, 'success');
    }
    setInlinePriceId(null);
  };

  const handleCleanupAutoSeededDrinks = async () => {
    if (autoSeededMockDrinks.length === 0) return;
    try {
      setIsCleaningMockDrinks(true);
      const count = await cleanupLegacyAutoSeededMenus(autoSeededMockDrinks.map((m) => m.id));
      onNotify(
        `🧹 ลบเมนูเครื่องดื่มตัวอย่างที่ระบบเดิมสร้างอัตโนมัติออกแล้ว ${count} รายการ (เมนูของร้านยังอยู่ครบทั้งหมด)`,
        'success'
      );
    } catch (err) {
      console.error('Cleanup legacy drinks error:', err);
      onNotify('ไม่สามารถลบเมนูตัวอย่างอัตโนมัติได้', 'error');
    } finally {
      setIsCleaningMockDrinks(false);
    }
  };

  const handleConfirmResetToBaanSteakExact = async () => {
    try {
      setIsResetting(true);
      await initializeBaanSteakMenu(true, 'CONFIRM_ADMIN_FORCE_RESET');
      setIsResetConfirmOpen(false);
      onNotify('รีเซ็ตเป็นเมนูเริ่มต้นเรียบร้อยแล้ว', 'success');
    } catch (err) {
      onNotify('เกิดข้อผิดพลาดในการรีเซ็ต', 'error');
    } finally {
      setIsResetting(false);
    }
  };

  const handleFormSubmit = async (
    data: Omit<MenuItem, 'id'>,
    showcaseFlags?: { isRecommended: boolean; isNewMenu: boolean }
  ) => {
    let targetMenuId = editingItem?.id || '';
    if (editingItem) {
      await updateMenuItem(editingItem.id, data);
      onNotify(`แก้ไขเมนู "${data.name}" เรียบร้อย`, 'success');
    } else {
      targetMenuId = await addMenuItem(data);
      onNotify(`เพิ่มเมนูใหม่ "${data.name}" เรียบร้อย`, 'success');
    }

    if (targetMenuId && showcaseFlags) {
      const prevRec = manualRecommendedIdSet.has(targetMenuId);
      const prevNew = manualNewIdSet.has(targetMenuId);
      if (showcaseFlags.isRecommended !== prevRec || showcaseFlags.isNewMenu !== prevNew) {
        const nextRec = showcaseFlags.isRecommended
          ? Array.from(new Set([...manualRecommendedIds, targetMenuId]))
          : manualRecommendedIds.filter((id) => id !== targetMenuId);
        const nextNew = showcaseFlags.isNewMenu
          ? Array.from(new Set([...manualNewIds, targetMenuId]))
          : manualNewIds.filter((id) => id !== targetMenuId);
        await saveShowcaseSettings(nextRec, nextNew, 'manual');
      }
    }
  };

  return (
    <div className="space-y-4 text-stone-900">
      {/* Hidden native input for quick mobile photo uploads */}
      <input
        ref={quickPhotoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleQuickPhotoFileChange}
      />

      {/* Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-stone-900">จัดการรายการอาหาร</h2>
            <span className="text-xs px-2 py-0.5 bg-red-100 text-red-700 font-bold rounded-md">
              {SHOP_INFO.name}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            เพิ่ม แก้ไขราคา เปลี่ยนรูป เปิด/ปิดการขาย หรือจัดลำดับเมนูในฐานข้อมูล Firestore
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleAutoReorder}
            disabled={isReordering}
            className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs disabled:opacity-50"
            title="จัดเรียงเมนูอัตโนมัติ: เมนูอาหารเรียงจากราคาถูกไปแพง และจัดเครื่องดื่มไว้ด้านล่าง"
          >
            <Zap className={`w-3.5 h-3.5 text-amber-600 ${isReordering ? 'animate-spin' : ''}`} />
            <span>⚡ จัดเรียงลำดับเมนู (ถูก-&gt;แพง)</span>
          </button>

          <button
            onClick={() => setIsCategoryModalOpen(true)}
            className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl flex items-center gap-1.5 transition"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>จัดการหมวดหมู่</span>
          </button>

          <button
            type="button"
            onClick={() => setIsResetConfirmOpen(true)}
            disabled={isResetting}
            className="px-3 py-2 bg-stone-100 hover:bg-rose-50 hover:text-rose-700 text-stone-600 border border-stone-200 font-bold text-xs rounded-xl flex items-center gap-1.5 transition"
            title="คำเตือน: รีเซ็ตล้างเมนูทั้งหมดกลับเป็นชุดเริ่มต้น"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
            <span>รีเซ็ตเมนูเริ่มต้น</span>
          </button>

          <button
            onClick={() => {
              setEditingItem(null);
              setIsFormOpen(true);
            }}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-sm flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>เพิ่มเมนูอาหารใหม่</span>
          </button>
        </div>
      </div>

      {/* Real-time Sync Banner & Quick Link Generators */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-emerald-950 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Zap className="w-5 h-5 fill-white" />
          </div>
          <div>
            <div className="font-extrabold text-emerald-900 text-xs sm:text-sm flex items-center gap-2">
              <span>ระบบ Real-Time Menu Sync กำลังทำงาน</span>
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
            </div>
            <div className="text-emerald-700 text-xs font-medium mt-0.5">
              เมื่อแก้ไขราคา เพิ่มเมนู หรือสลับสถานะของหมด ลิงก์ของลูกค้าทุกคนจะเห็นข้อมูลใหม่ทันทีแบบ Real-Time จาก Firestore โดยไม่ต้องรีเฟรชหน้าเว็บ
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setLinkModalTab('admin');
              setIsLinkModalOpen(true);
            }}
            className="px-3 py-2 bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            title="สร้างลิงก์สำหรับ Admin เข้าจัดการร้าน"
          >
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>สร้างลิงก์ Admin</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLinkModalTab('user');
              setIsLinkModalOpen(true);
            }}
            className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs active:scale-95"
            title="สร้างลิงก์สำหรับลูกค้า สั่งอาหารแยกตามโต๊ะ หรือเดลิเวอรี่"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>สร้างลิงก์สำหรับลูกค้า (User Link)</span>
          </button>
        </div>
      </div>

      {/* Helper Banner for Spaghetti Category Separation */}
      {(!hasSpaghettiCategory || uncategorizedSpaghettiMenus.length > 0) && (
        <div className="bg-orange-50 border-2 border-orange-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-orange-950 shadow-xs">
          <div className="flex items-start gap-2.5">
            <span className="text-xl shrink-0 leading-none mt-0.5">🍝</span>
            <div className="text-xs leading-relaxed">
              <div className="font-extrabold text-orange-950">
                {!hasSpaghettiCategory
                  ? 'ยังไม่มีหมวดหมู่ "สปาเก็ตตี้" ในรายการหมวดหมู่หลัก'
                  : `พบเมนูสปาเก็ตตี้ ${uncategorizedSpaghettiMenus.length} รายการ ที่ยังอยู่ในหมวดอื่น`}
              </div>
              <div className="text-orange-800 mt-0.5">
                {uncategorizedSpaghettiMenus.length > 0
                  ? `เมนูที่พบ: ${uncategorizedSpaghettiMenus.map((m) => `"${m.name}"`).join(', ')}`
                  : 'กดปุ่มเพื่อแยกหมวดหมู่ "สปาเก็ตตี้" ให้ลูกค้าเลือกดูเฉพาะเมนูเส้นได้สะดวก'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSeparateSpaghettiCategory}
            disabled={isSeparatingSpaghetti}
            className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
          >
            {isSeparatingSpaghetti && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {uncategorizedSpaghettiMenus.length > 0
                ? `🍝 แยกเข้าหมวด "สปาเก็ตตี้" (${uncategorizedSpaghettiMenus.length})`
                : '🍝 เพิ่มหมวด "สปาเก็ตตี้"'}
            </span>
          </button>
        </div>
      )}

      {/* Alert Banner when legacy auto-injected mock drinks exist in Firestore */}
      {autoSeededMockDrinks.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-950 shadow-xs">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <div className="font-extrabold text-amber-900">
                พบเมนูเครื่องดื่มตัวอย่าง {autoSeededMockDrinks.length} รายการ ที่ระบบเวอร์ชันเดิมสร้างอัตโนมัติ:
              </div>
              <div className="text-amber-800 mt-0.5">
                {autoSeededMockDrinks.map((d) => `"${d.name}"`).join(', ')} (เมนูที่ร้านเพิ่มเองจะไม่ถูกลบ)
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCleanupAutoSeededDrinks}
            disabled={isCleaningMockDrinks}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
          >
            {isCleaningMockDrinks ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>ลบเมนูตัวอย่างอัตโนมัติออก ({autoSeededMockDrinks.length})</span>
          </button>
        </div>
      )}

      {/* Weekly Recommended & New Menus Manager (เลือก + กดยืนยันเพิ่มลงหน้าเว็บได้เอง) */}
      <div className="bg-gradient-to-br from-amber-50/90 via-white to-emerald-50/50 rounded-2xl border-2 border-amber-200/90 shadow-xs overflow-hidden">
        <div className="p-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setIsRecommendedExpanded(!isRecommendedExpanded)}
            className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-black text-stone-900">
                  ⭐ เมนูแนะนำ & ✨ เมนูมาใหม่ (แสดงหน้าเว็บลูกค้า)
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                    isManualRecommended
                      ? 'bg-red-100 text-red-800 border-red-200'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  }`}
                >
                  {isManualRecommended
                    ? `แนะนำ ${confirmedRecommendedMenus.length} • มาใหม่ ${confirmedNewMenus.length}`
                    : `โหมดอัตโนมัติ (${autoRecommendedMenus.length} รายการ)`}
                </span>
              </div>
              <p className="text-[11px] text-stone-600 mt-0.5">
                เลือกเมนูที่ต้องการตั้งเป็น <strong>เมนูแนะนำ</strong> หรือ <strong>เมนูมาใหม่</strong> แล้วกดปุ่ม <strong>"ยืนยันเพิ่มลงหน้าเว็บ"</strong> เพื่ออัปเดตให้ลูกค้าเห็นทันที
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIsRecommendedExpanded(!isRecommendedExpanded)}
            className="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:bg-stone-50 shrink-0 cursor-pointer"
            aria-label="พับ/กางส่วนจัดการเมนูแนะนำและเมนูมาใหม่"
          >
            {isRecommendedExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {isRecommendedExpanded && (
          <div className="px-4 pb-4 pt-2 border-t border-amber-200/60 space-y-3">
            {/* Step 1: Select Showcase Type (เมนูแนะนำ / เมนูมาใหม่) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-xl border border-stone-200 sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setShowcaseTargetType('recommended');
                    setSelectedAddRecId('');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    showcaseTargetType === 'recommended'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-stone-600 hover:bg-white'
                  }`}
                >
                  <Star className="w-3.5 h-3.5 fill-current" />
                  <span>⭐ เพิ่มเข้า "เมนูแนะนำ"</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowcaseTargetType('new');
                    setSelectedAddRecId('');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    showcaseTargetType === 'new'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-stone-600 hover:bg-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>✨ เพิ่มเข้า "เมนูมาใหม่"</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {isManualRecommended && (
                  <button
                    type="button"
                    disabled={isSavingRecommended}
                    onClick={handleResetAutoRecommended}
                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl flex items-center gap-1 cursor-pointer transition"
                    title="ให้ระบบเลือกเมนูขายดี/ใหม่ล่าสุดให้อัตโนมัติ"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>กลับไปใช้อัตโนมัติ</span>
                  </button>
                )}
                {(confirmedRecommendedMenus.length > 0 || confirmedNewMenus.length > 0) && (
                  <button
                    type="button"
                    disabled={isSavingRecommended}
                    onClick={handleClearAllRecommended}
                    className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl flex items-center gap-1 cursor-pointer transition"
                    title="ล้างรายการเมนูแนะนำและเมนูมาใหม่ทั้งหมด"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ล้างหน้าเว็บ</span>
                  </button>
                )}
              </div>
            </div>

            {/* Step 2: Dropdown Picker + Queue + Explicit Confirm Button */}
            <div className="bg-white rounded-2xl p-3 border border-amber-200/90 space-y-2.5 shadow-2xs">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <select
                  value={selectedAddRecId}
                  onChange={(e) => setSelectedAddRecId(e.target.value)}
                  disabled={isSavingRecommended || availableToRecommend.length === 0}
                  className="flex-1 px-3 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs font-bold text-stone-800 focus:outline-none focus:border-red-500"
                >
                  <option value="">
                    {availableToRecommend.length > 0
                      ? showcaseTargetType === 'recommended'
                        ? '-- เลือกเมนูสำหรับ "⭐ เมนูแนะนำ" --'
                        : '-- เลือกเมนูสำหรับ "✨ เมนูมาใหม่" --'
                      : 'เพิ่มครบทุกเมนูแล้ว'}
                  </option>
                  {availableToRecommend.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.price} บ. • {m.category})
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!selectedAddRecId || isSavingRecommended}
                    onClick={() => {
                      if (selectedAddRecId) {
                        handleStageMenu(selectedAddRecId, showcaseTargetType);
                        setSelectedAddRecId('');
                      }
                    }}
                    className="px-3 py-2.5 bg-stone-100 hover:bg-stone-200 disabled:opacity-40 text-stone-800 border border-stone-300 font-bold text-xs rounded-xl flex items-center gap-1 cursor-pointer transition"
                    title="เพิ่มเข้าคิวเพื่อเลือกต่อหลายเมนูพร้อมกัน"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เลือกเพิ่มอีก</span>
                  </button>

                  <button
                    type="button"
                    disabled={
                      isSavingRecommended || (!selectedAddRecId && stagedShowcaseItems.length === 0)
                    }
                    onClick={handleConfirmPublishShowcase}
                    className={`px-4 py-2.5 font-black text-xs rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-sm transition active:scale-95 disabled:bg-stone-300 disabled:cursor-not-allowed text-white ${
                      showcaseTargetType === 'new' && !stagedShowcaseItems.some((s) => s.tag === 'recommended')
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    {isSavingRecommended ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4 stroke-[3]" />
                    )}
                    <span>
                      ยืนยันเพิ่มลงหน้าเว็บ
                      {(() => {
                        const extra =
                          selectedAddRecId &&
                          !stagedShowcaseItems.some(
                            (it) => it.menuId === selectedAddRecId && it.tag === showcaseTargetType
                          )
                            ? 1
                            : 0;
                        const totalCount = stagedShowcaseItems.length + extra;
                        return totalCount > 0 ? ` (${totalCount})` : '';
                      })()}
                    </span>
                  </button>
                </div>
              </div>

              {/* Multi-select Quick Menu Chips */}
              {availableToRecommend.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-stone-500">
                    หรือแตะเลือกหลายเมนูพร้อมกันด้านล่าง แล้วกดปุ่ม "ยืนยันเพิ่มลงหน้าเว็บ" ครั้งเดียว:
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                    {availableToRecommend.map((m) => {
                      const isStaged = stagedIdForCurrentTargetSet.has(m.id);
                      return (
                        <button
                          key={`chip_${showcaseTargetType}_${m.id}`}
                          type="button"
                          onClick={() => handleStageMenu(m.id, showcaseTargetType)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition flex items-center gap-1 cursor-pointer ${
                            isStaged
                              ? showcaseTargetType === 'new'
                                ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                : 'bg-amber-500 text-white border-amber-600 shadow-2xs'
                              : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                          }`}
                        >
                          {isStaged ? (
                            <Check className="w-3 h-3 stroke-[3]" />
                          ) : (
                            <Plus className="w-3 h-3 text-stone-400" />
                          )}
                          <span>{m.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Staged Queue Summary Bar */}
              {stagedShowcaseItems.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-black text-amber-950">
                      รอยืนยันเพิ่มลงหน้าเว็บ ({stagedShowcaseItems.length}):
                    </span>
                    {stagedShowcaseItems.map((entry) => {
                      const menuObj = menus.find((m) => m.id === entry.menuId);
                      if (!menuObj) return null;
                      return (
                        <span
                          key={`staged_${entry.tag}_${entry.menuId}`}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            entry.tag === 'new'
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : 'bg-amber-100 text-amber-950 border-amber-300'
                          }`}
                        >
                          <span>
                            {entry.tag === 'new' ? '✨ มาใหม่:' : '⭐ แนะนำ:'} {menuObj.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleStageMenu(entry.menuId, entry.tag)}
                            className="ml-0.5 text-stone-500 hover:text-rose-600 font-black cursor-pointer"
                            title="เอาออกจากคิว"
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setStagedShowcaseItems([])}
                    className="text-[11px] font-bold text-stone-500 hover:text-rose-600 underline shrink-0 self-end sm:self-center cursor-pointer"
                  >
                    ล้างคิว
                  </button>
                </div>
              )}
            </div>

            {/* Auto Mode Info Notice */}
            {!isManualRecommended && (
              <div className="bg-emerald-50/90 rounded-xl px-3.5 py-2.5 border border-emerald-200 text-[11px] text-emerald-900 flex items-center justify-between gap-2 flex-wrap">
                <span>
                  🤖 <strong>ขณะนี้หน้าเว็บใช้โหมดอัตโนมัติ</strong> (เลือกจากเมนูขายดีและใหม่ล่าสุดให้เอง) — หากต้องการกำหนดเอง ให้เลือกเมนูด้านบนแล้วกด <strong>"ยืนยันเพิ่มลงหน้าเว็บ"</strong> ได้เลย
                </span>
              </div>
            )}

            {/* Published Lists Split: เมนูแนะนำ & เมนูมาใหม่ */}
            {isManualRecommended && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {/* 1) เมนูแนะนำ */}
                <div className="bg-white/90 rounded-xl p-3 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                      <span>⭐ เมนูแนะนำบนหน้าเว็บ ({confirmedRecommendedMenus.length})</span>
                    </span>
                  </div>
                  {confirmedRecommendedMenus.length === 0 ? (
                    <div className="p-3 rounded-lg border border-dashed border-stone-300 text-center text-[11px] text-stone-500">
                      ยังไม่มีรายการในหมวด "⭐ เมนูแนะนำ"
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {confirmedRecommendedMenus.map((rec, rIdx) => (
                        <div
                          key={`rec_mgr_${rec.id}`}
                          className="flex items-center justify-between gap-2 bg-amber-50/40 rounded-xl p-2 border border-amber-200"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                              {rIdx + 1}
                            </span>
                            <img
                              src={normalizeMenuImageUrl(rec.imageUrl, rec.name)}
                              alt={rec.name}
                              className="w-9 h-9 rounded-lg object-cover border border-stone-200 shrink-0"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = normalizeMenuImageUrl('', rec.name);
                              }}
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-xs text-stone-900 truncate">{rec.name}</div>
                              <div className="text-[11px] text-stone-500">
                                <span className="font-black text-red-600">{rec.price} บ.</span> • {rec.category}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={rIdx === 0 || isSavingRecommended}
                              onClick={() => handleMoveRecommended(rIdx, 'up', 'recommended')}
                              className="p-1 text-stone-400 hover:text-stone-800 disabled:opacity-25 rounded-lg hover:bg-white cursor-pointer"
                              title="เลื่อนขึ้น"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={rIdx === confirmedRecommendedMenus.length - 1 || isSavingRecommended}
                              onClick={() => handleMoveRecommended(rIdx, 'down', 'recommended')}
                              className="p-1 text-stone-400 hover:text-stone-800 disabled:opacity-25 rounded-lg hover:bg-white cursor-pointer"
                              title="เลื่อนลง"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSavingRecommended}
                              onClick={() => handleSwitchShowcaseTag(rec.id, 'recommended')}
                              className="px-1.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[10px] font-bold cursor-pointer"
                              title="ย้ายไปเป็นเมนูมาใหม่"
                            >
                              → มาใหม่
                            </button>
                            <button
                              type="button"
                              disabled={isSavingRecommended}
                              onClick={() => handleRemoveRecommended(rec.id, 'recommended')}
                              className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg cursor-pointer"
                              title="ลบออกจากเมนูแนะนำ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2) เมนูมาใหม่ */}
                <div className="bg-white/90 rounded-xl p-3 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                      <span>✨ เมนูมาใหม่บนหน้าเว็บ ({confirmedNewMenus.length})</span>
                    </span>
                  </div>
                  {confirmedNewMenus.length === 0 ? (
                    <div className="p-3 rounded-lg border border-dashed border-stone-300 text-center text-[11px] text-stone-500">
                      ยังไม่มีรายการในหมวด "✨ เมนูมาใหม่"
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {confirmedNewMenus.map((itemNew, nIdx) => (
                        <div
                          key={`new_mgr_${itemNew.id}`}
                          className="flex items-center justify-between gap-2 bg-emerald-50/40 rounded-xl p-2 border border-emerald-200"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                              {nIdx + 1}
                            </span>
                            <img
                              src={normalizeMenuImageUrl(itemNew.imageUrl, itemNew.name)}
                              alt={itemNew.name}
                              className="w-9 h-9 rounded-lg object-cover border border-stone-200 shrink-0"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = normalizeMenuImageUrl('', itemNew.name);
                              }}
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-xs text-stone-900 truncate">{itemNew.name}</div>
                              <div className="text-[11px] text-stone-500">
                                <span className="font-black text-red-600">{itemNew.price} บ.</span> • {itemNew.category}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={nIdx === 0 || isSavingRecommended}
                              onClick={() => handleMoveRecommended(nIdx, 'up', 'new')}
                              className="p-1 text-stone-400 hover:text-stone-800 disabled:opacity-25 rounded-lg hover:bg-white cursor-pointer"
                              title="เลื่อนขึ้น"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={nIdx === confirmedNewMenus.length - 1 || isSavingRecommended}
                              onClick={() => handleMoveRecommended(nIdx, 'down', 'new')}
                              className="p-1 text-stone-400 hover:text-stone-800 disabled:opacity-25 rounded-lg hover:bg-white cursor-pointer"
                              title="เลื่อนลง"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSavingRecommended}
                              onClick={() => handleSwitchShowcaseTag(itemNew.id, 'new')}
                              className="px-1.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg text-[10px] font-bold cursor-pointer"
                              title="ย้ายไปเป็นเมนูแนะนำ"
                            >
                              → แนะนำ
                            </button>
                            <button
                              type="button"
                              disabled={isSavingRecommended}
                              onClick={() => handleRemoveRecommended(itemNew.id, 'new')}
                              className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg cursor-pointer"
                              title="ลบออกจากเมนูมาใหม่"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filter and Search */}
      <div className="bg-white rounded-2xl p-3 border border-stone-200 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาชื่ออาหาร..."
            className="w-full pl-9 pr-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-red-500 focus:bg-white"
          />
        </div>

        <div className="w-full sm:w-auto min-w-0 flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setSelectedCategory('ทั้งหมด')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
              selectedCategory === 'ทั้งหมด'
                ? 'bg-red-600 text-white'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            ทั้งหมด ({menus.length})
          </button>
          {sortedCategories.map((c) => {
            const countInCat = menus.filter((m) => m.category.trim() === c.name.trim()).length;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedCategory(c.name)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  selectedCategory === c.name
                    ? 'bg-red-600 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {c.name} ({countInCat})
              </button>
            );
          })}
        </div>
      </div>

      {/* Stock Quick Filter Strip */}
      <div className="bg-amber-50/70 rounded-2xl px-3.5 py-2.5 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-bold text-amber-950">
          <Package className="w-4 h-4 text-amber-600 shrink-0" />
          <span>ระบบสต๊อกอัตโนมัติ:</span>
          <span className="text-stone-600 font-medium">
            คีย์สต๊อกแล้ว {trackedStockMenus.length} เมนู • เหลือน้อย/หมด {lowOrOutStockMenus.length} เมนู
          </span>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setStockFilter('all')}
            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer transition ${
              stockFilter === 'all'
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
            }`}
          >
            ทุกสถานะสต๊อก
          </button>
          <button
            type="button"
            onClick={() => setStockFilter('tracked')}
            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer transition ${
              stockFilter === 'tracked'
                ? 'bg-amber-600 text-white'
                : 'bg-white text-amber-900 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            📦 เปิดนับสต๊อก ({trackedStockMenus.length})
          </button>
          <button
            type="button"
            onClick={() => setStockFilter('low_or_out')}
            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer transition ${
              stockFilter === 'low_or_out'
                ? 'bg-rose-600 text-white'
                : 'bg-white text-rose-800 border border-rose-200 hover:bg-rose-50'
            }`}
          >
            ⚠️ ใกล้หมด/หมดแล้ว ({lowOrOutStockMenus.length})
          </button>
        </div>
      </div>

      {/* Menus Table / List */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-16 text-center text-stone-400 text-sm">กำลังโหลดข้อมูลเมนู...</div>
        ) : filteredMenus.length === 0 ? (
          <div className="py-16 text-center text-stone-400 text-sm space-y-2">
            <div>ไม่พบรายการอาหาร</div>
            {menus.length === 0 && (
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(true)}
                className="text-xs text-red-600 font-bold underline"
              >
                คลิกเพื่อนำเข้าเมนูเริ่มต้นของร้าน
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Cards View (Visible on phones & tablets) */}
            <div className="block md:hidden divide-y divide-stone-100">
              {filteredMenus.map((item, idx) => (
                <div key={item.id} className="p-4 space-y-3 bg-white">
                  <div className="flex items-start gap-3">
                    {/* Food Photo with Camera Icon */}
                    <div
                      onClick={() => handleTriggerQuickPhoto(item)}
                      title="แตะเพื่อเปลี่ยนรูปภาพเมนูนี้"
                      className="relative w-16 h-16 rounded-2xl bg-stone-100 overflow-hidden border border-stone-200 shrink-0 cursor-pointer shadow-xs active:scale-95 transition"
                    >
                      {isUploadingPhoto === item.id ? (
                        <div className="w-full h-full flex items-center justify-center bg-black/60 text-white">
                          <Loader2 className="w-5 h-5 animate-spin" />
                        </div>
                      ) : (
                        <>
                          <img
                            src={normalizeMenuImageUrl(item.imageUrl, item.name)}
                            alt={item.name}
                            className={`w-full h-full object-cover ${!item.isAvailable ? 'grayscale opacity-75' : ''}`}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = normalizeMenuImageUrl('', item.name);
                            }}
                          />
                          <div className="absolute inset-0 bg-black/25 flex items-center justify-center text-white opacity-80">
                            <Camera className="w-4 h-4" />
                          </div>
                        </>
                      )}
                    </div>

                    {/* Food Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1">
                        <h4 className="font-extrabold text-sm text-stone-900 truncate">{item.name}</h4>
                        <span className="text-sm font-black text-red-600 shrink-0">{item.price} บาท</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 text-[10px] font-bold">
                          {item.category}
                        </span>
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-bold tabular-nums">
                          <Clock className="w-2.5 h-2.5 text-sky-600" />
                          <span>~{resolveMenuPrepTimeMinutes(item, settings?.defaultPrepTimeMinutes)} นาที</span>
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.isAvailable ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {item.isAvailable ? '🟢 พร้อมขาย' : '🔴 หมด'}
                        </span>
                        {item.trackStock && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border tabular-nums ${
                              normalizeStockCount(item.stockCount) === 0
                                ? 'bg-rose-50 text-rose-700 border-rose-300'
                                : normalizeStockCount(item.stockCount) <= 5
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            📦 เหลือ {normalizeStockCount(item.stockCount)} ที่
                          </span>
                        )}
                        {/^menu_drink_\d+$/.test(item.id) && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            ตัวอย่างระบบเดิม
                          </span>
                        )}
                        <span className="text-[10px] text-stone-400">
                          {item.isPublished ? 'แสดงบนเว็บ' : 'ซ่อน'}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-[11px] text-stone-500 line-clamp-1 mt-1">{item.description}</p>
                      )}
                    </div>
                  </div>

                  {/* Mobile Inline Stock Editor */}
                  <div className="flex items-center justify-between gap-2 p-2.5 bg-amber-50/70 rounded-xl border border-amber-200 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Package className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span className="font-bold text-amber-950 truncate">
                        {item.trackStock ? 'สต๊อกคงเหลือ' : 'นับสต๊อกอัตโนมัติ'}
                      </span>
                    </div>
                    {item.trackStock ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={updatingStockId === item.id || normalizeStockCount(item.stockCount) <= 0}
                          onClick={() => handleAdjustStock(item, -1)}
                          className="w-7 h-7 rounded-lg bg-white border border-stone-300 text-stone-700 font-black flex items-center justify-center disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        {inlineStockId === item.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              value={inlineStockVal}
                              onChange={(e) => setInlineStockVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveInlineStock(item);
                                if (e.key === 'Escape') setInlineStockId(null);
                              }}
                              className="w-14 px-1.5 py-1 bg-white border border-amber-500 rounded-lg text-center font-black tabular-nums"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveInlineStock(item)}
                              className="px-2 py-1 bg-amber-600 text-white rounded-lg font-bold"
                            >
                              ✓
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setInlineStockId(item.id);
                              setInlineStockVal(String(normalizeStockCount(item.stockCount)));
                            }}
                            className="min-w-[44px] px-2 py-1 bg-white border border-amber-300 rounded-lg font-black text-amber-950 text-center tabular-nums cursor-pointer"
                            title="แตะเพื่อพิมพ์จำนวนสต๊อก"
                          >
                            {normalizeStockCount(item.stockCount)}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={updatingStockId === item.id}
                          onClick={() => handleAdjustStock(item, 1)}
                          className="w-7 h-7 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-black flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={updatingStockId === item.id}
                          onClick={() => handleToggleTrackStock(item)}
                          className="ml-1 px-2 py-1 rounded-lg bg-white border border-stone-300 text-[10px] font-bold text-stone-600 cursor-pointer"
                        >
                          ปิดนับ
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingStockId === item.id}
                        onClick={() => handleToggleTrackStock(item)}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[11px] cursor-pointer"
                      >
                        + เปิดคีย์สต๊อก
                      </button>
                    )}
                  </div>

                  {/* Primary Edit Buttons for Mobile */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(item);
                        setIsFormOpen(true);
                      }}
                      className="py-2.5 px-3 bg-amber-50 hover:bg-amber-100 active:scale-95 text-amber-950 font-extrabold text-xs rounded-xl border-2 border-amber-300 shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                      <span>✏️ แก้ไขเมนู (ชื่อ/ราคา/รูป)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTriggerQuickPhoto(item)}
                      className="py-2.5 px-3 bg-stone-100 hover:bg-stone-200 active:scale-95 text-stone-800 font-bold text-xs rounded-xl border border-stone-200 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-stone-600" />
                      <span>📸 เปลี่ยนรูปภาพ</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-0.5 text-xs">
                    <button
                      type="button"
                      disabled={togglingAvailId === item.id}
                      onClick={() => handleToggleAvail(item)}
                      className={`flex-1 py-1.5 px-2 rounded-xl font-bold border transition flex items-center justify-center gap-1 disabled:opacity-60 cursor-pointer ${
                        item.isAvailable
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-rose-50 text-rose-800 border-rose-300'
                      }`}
                    >
                      {togglingAvailId === item.id && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>
                        {item.isAvailable ? '🟢 พร้อมขาย (แตะเพื่อตั้งเป็นหมด)' : '🔴 หมด (แตะเพื่อตั้งเป็นพร้อมขาย)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isSavingRecommended}
                      onClick={() => handleToggleShowcaseMenu(item.id, 'recommended')}
                      className={`py-1.5 px-2 rounded-xl font-bold border flex items-center gap-1 transition cursor-pointer shrink-0 ${
                        manualRecommendedIdSet.has(item.id)
                          ? 'bg-amber-100 text-amber-900 border-amber-400'
                          : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-amber-50'
                      }`}
                      title={
                        manualRecommendedIdSet.has(item.id)
                          ? 'ลบออกจากเมนูแนะนำหน้าเว็บ'
                          : 'ยืนยันเพิ่มเข้าเมนูแนะนำหน้าเว็บ'
                      }
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          manualRecommendedIdSet.has(item.id)
                            ? 'fill-amber-500 text-amber-600'
                            : 'text-stone-400'
                        }`}
                      />
                      <span>{manualRecommendedIdSet.has(item.id) ? 'แนะนำแล้ว' : 'แนะนำ'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSavingRecommended}
                      onClick={() => handleToggleShowcaseMenu(item.id, 'new')}
                      className={`py-1.5 px-2 rounded-xl font-bold border flex items-center gap-1 transition cursor-pointer shrink-0 ${
                        manualNewIdSet.has(item.id)
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
                          : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-emerald-50'
                      }`}
                      title={
                        manualNewIdSet.has(item.id)
                          ? 'ลบออกจากเมนูมาใหม่หน้าเว็บ'
                          : 'ยืนยันเพิ่มเข้าเมนูมาใหม่หน้าเว็บ'
                      }
                    >
                      <Sparkles
                        className={`w-3.5 h-3.5 ${
                          manualNewIdSet.has(item.id) ? 'text-emerald-600' : 'text-stone-400'
                        }`}
                      />
                      <span>{manualNewIdSet.has(item.id) ? 'มาใหม่แล้ว' : 'มาใหม่'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setItemToDelete(item)}
                      className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-stone-200"
                      title="ลบเมนู"
                    >
                      <Trash2 className="w-4 h-4 text-rose-500" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold">
                    <th className="py-3 px-3 w-14 text-center">ลำดับ</th>
                    <th className="py-3 px-3 min-w-[200px]">ชื่ออาหาร</th>
                    <th className="py-3 px-3">หมวดหมู่</th>
                    <th className="py-3 px-3">ราคา (บาท)</th>
                    <th className="py-3 px-3 text-center">สต๊อก (ที่)</th>
                    <th className="py-3 px-3 text-center">เปิด/ปิดการขาย</th>
                    <th className="py-3 px-3 text-center">แสดงบนเว็บ</th>
                    <th className="py-3 px-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredMenus.map((item, idx) => (
                    <tr
                      key={item.id}
                      className={`hover:bg-stone-50/80 transition ${
                        !item.isAvailable ? 'bg-rose-50/30' : ''
                      }`}
                    >
                      {/* Reorder */}
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            onClick={() => handleReorder(item, 'up')}
                            disabled={idx === 0}
                            className="p-1 text-stone-400 hover:text-stone-800 disabled:opacity-20"
                            title="เลื่อนขึ้น"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleReorder(item, 'down')}
                            disabled={idx === filteredMenus.length - 1}
                            className="p-1 text-stone-400 hover:text-stone-800 disabled:opacity-20"
                            title="เลื่อนลง"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* Food Photo and Name */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {/* Interactive Photo Thumbnail */}
                          <div
                            onClick={() => handleTriggerQuickPhoto(item)}
                            title="แตะเพื่อเปลี่ยนรูปภาพเมนูนี้จากโทรศัพท์ทันที"
                            className="relative w-12 h-12 rounded-xl bg-stone-100 overflow-hidden border border-stone-200 shrink-0 cursor-pointer group shadow-2xs hover:border-red-400 transition"
                          >
                            {isUploadingPhoto === item.id ? (
                              <div className="w-full h-full flex items-center justify-center bg-black/60 text-white">
                                <Loader2 className="w-5 h-5 animate-spin text-white" />
                              </div>
                            ) : item.imageUrl ? (
                              <>
                                <img
                                  src={normalizeMenuImageUrl(item.imageUrl, item.name)}
                                  alt={item.name}
                                  referrerPolicy="no-referrer"
                                  className={`w-full h-full object-cover transition group-hover:scale-105 ${
                                    !item.isAvailable ? 'grayscale brightness-75' : ''
                                  }`}
                                  onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    (e.currentTarget as HTMLImageElement).src = normalizeMenuImageUrl('', item.name);
                                  }}
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                                  <Camera className="w-4 h-4" />
                                </div>
                              </>
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 group-hover:text-red-600">
                                <Camera className="w-4 h-4" />
                                <span className="text-[8px] font-bold">ใส่รูป</span>
                              </div>
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="font-bold text-stone-900 text-sm truncate flex items-center gap-1.5">
                              <span>{item.name}</span>
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-bold tabular-nums shrink-0">
                                <Clock className="w-2.5 h-2.5 text-sky-600" />
                                <span>~{resolveMenuPrepTimeMinutes(item, settings?.defaultPrepTimeMinutes)} นาที</span>
                              </span>
                              {/^menu_drink_\d+$/.test(item.id) && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                                  ตัวอย่างระบบเดิม
                                </span>
                              )}
                            </div>
                            {item.description && (
                              <div className="text-[11px] text-stone-500 line-clamp-1">
                                {item.description}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-600 font-medium">
                          {item.category}
                        </span>
                      </td>

                      {/* Price with inline click-to-edit */}
                      <td className="py-3 px-3">
                        {inlinePriceId === item.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={inlinePriceVal}
                              onChange={(e) => setInlinePriceVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveInlinePrice(item);
                                if (e.key === 'Escape') setInlinePriceId(null);
                              }}
                              className="w-16 px-1.5 py-1 bg-white border border-red-500 rounded text-xs font-bold"
                              autoFocus
                            />
                            <button
                              onClick={() => handleSaveInlinePrice(item)}
                              className="p-1 bg-red-600 text-white rounded font-bold"
                            >
                              ✓
                            </button>
                          </div>
                        ) : (
                          <div
                            onClick={() => {
                              setInlinePriceId(item.id);
                              setInlinePriceVal(String(item.price));
                            }}
                            className="font-extrabold text-sm text-red-600 cursor-pointer hover:underline"
                            title="คลิกเพื่อแก้ไขราคาด่วน"
                          >
                            {item.price} บาท
                          </div>
                        )}
                      </td>

                      {/* Stock with inline -1 / edit / +1 */}
                      <td className="py-3 px-3 text-center">
                        {item.trackStock ? (
                          <div className="inline-flex flex-col items-center gap-1">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={updatingStockId === item.id || normalizeStockCount(item.stockCount) <= 0}
                                onClick={() => handleAdjustStock(item, -1)}
                                className="w-6 h-6 rounded-md bg-stone-100 hover:bg-stone-200 border border-stone-300 text-stone-700 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                                title="ลดสต๊อก 1"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              {inlineStockId === item.id ? (
                                <div className="flex items-center gap-0.5">
                                  <input
                                    type="number"
                                    min="0"
                                    value={inlineStockVal}
                                    onChange={(e) => setInlineStockVal(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleSaveInlineStock(item);
                                      if (e.key === 'Escape') setInlineStockId(null);
                                    }}
                                    className="w-14 px-1 py-0.5 bg-white border border-amber-500 rounded text-xs font-black text-center tabular-nums"
                                    autoFocus
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveInlineStock(item)}
                                    className="px-1.5 py-0.5 bg-amber-600 text-white rounded text-[10px] font-bold"
                                  >
                                    ✓
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlineStockId(item.id);
                                    setInlineStockVal(String(normalizeStockCount(item.stockCount)));
                                  }}
                                  title="คลิกเพื่อพิมพ์แก้ไขจำนวนสต๊อก"
                                  className={`min-w-[40px] px-2 py-0.5 rounded-md border font-black text-xs tabular-nums cursor-pointer ${
                                    normalizeStockCount(item.stockCount) === 0
                                      ? 'bg-rose-50 text-rose-700 border-rose-300'
                                      : normalizeStockCount(item.stockCount) <= 5
                                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                                      : 'bg-amber-50 text-amber-950 border-amber-200'
                                  }`}
                                >
                                  {normalizeStockCount(item.stockCount)}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={updatingStockId === item.id}
                                onClick={() => handleAdjustStock(item, 1)}
                                className="w-6 h-6 rounded-md bg-amber-600 hover:bg-amber-700 text-white flex items-center justify-center cursor-pointer"
                                title="เพิ่มสต๊อก 1"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              disabled={updatingStockId === item.id}
                              onClick={() => handleToggleTrackStock(item)}
                              className="text-[10px] text-stone-400 hover:text-stone-700 underline cursor-pointer"
                            >
                              ปิดนับสต๊อก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={updatingStockId === item.id}
                            onClick={() => handleToggleTrackStock(item)}
                            className="px-2 py-1 rounded-lg bg-stone-50 hover:bg-amber-50 border border-stone-200 hover:border-amber-300 text-stone-600 hover:text-amber-900 text-[11px] font-semibold cursor-pointer transition"
                            title="คลิกเพื่อเปิดคีย์สต๊อกและตัดอัตโนมัติ"
                          >
                            ไม่จำกัด (+ตั้งสต๊อก)
                          </button>
                        )}
                      </td>

                      {/* Toggle: เปิด/ปิดการขาย */}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          disabled={togglingAvailId === item.id}
                          onClick={() => handleToggleAvail(item)}
                          className={`px-3 py-1 rounded-full font-bold text-xs transition inline-flex items-center gap-1 disabled:opacity-60 cursor-pointer ${
                            item.isAvailable
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200'
                              : 'bg-rose-100 text-rose-800 border border-rose-300 hover:bg-rose-200'
                          }`}
                        >
                          {togglingAvailId === item.id && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>{item.isAvailable ? '🟢 พร้อมขาย' : '🔴 สินค้าหมด'}</span>
                        </button>
                      </td>

                      {/* Toggle: แสดงบนเว็บลูกค้า */}
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => handleTogglePub(item)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
                            item.isPublished
                              ? 'text-stone-700 bg-stone-100 hover:bg-stone-200'
                              : 'text-stone-400 bg-stone-50 line-through'
                          }`}
                        >
                          {item.isPublished ? 'แสดงบนเว็บ' : 'ซ่อนไว้'}
                        </button>
                      </td>

                      {/* Edit and Delete */}
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isSavingRecommended}
                            onClick={() => handleToggleShowcaseMenu(item.id, 'recommended')}
                            className={`px-2 py-1.5 rounded-xl font-bold border transition flex items-center gap-1 text-xs cursor-pointer ${
                              manualRecommendedIdSet.has(item.id)
                                ? 'bg-amber-100 text-amber-900 border-amber-400'
                                : 'bg-white text-stone-600 border-stone-200 hover:bg-amber-50'
                            }`}
                            title={
                              manualRecommendedIdSet.has(item.id)
                                ? 'ลบออกจากเมนูแนะนำหน้าเว็บ'
                                : 'ยืนยันเพิ่มเข้าเมนูแนะนำหน้าเว็บ'
                            }
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                manualRecommendedIdSet.has(item.id)
                                  ? 'fill-amber-500 text-amber-600'
                                  : 'text-stone-400'
                              }`}
                            />
                            <span>{manualRecommendedIdSet.has(item.id) ? 'แนะนำ' : '+แนะนำ'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSavingRecommended}
                            onClick={() => handleToggleShowcaseMenu(item.id, 'new')}
                            className={`px-2 py-1.5 rounded-xl font-bold border transition flex items-center gap-1 text-xs cursor-pointer ${
                              manualNewIdSet.has(item.id)
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
                                : 'bg-white text-stone-600 border-stone-200 hover:bg-emerald-50'
                            }`}
                            title={
                              manualNewIdSet.has(item.id)
                                ? 'ลบออกจากเมนูมาใหม่หน้าเว็บ'
                                : 'ยืนยันเพิ่มเข้าเมนูมาใหม่หน้าเว็บ'
                            }
                          >
                            <Sparkles
                              className={`w-3.5 h-3.5 ${
                                manualNewIdSet.has(item.id) ? 'text-emerald-600' : 'text-stone-400'
                              }`}
                            />
                            <span>{manualNewIdSet.has(item.id) ? 'มาใหม่' : '+มาใหม่'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItem(item);
                              setIsFormOpen(true);
                            }}
                            className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 active:scale-95 text-amber-950 font-bold border border-amber-300 rounded-xl transition flex items-center gap-1 text-xs cursor-pointer shadow-2xs"
                            title="แก้ไขชื่อเมนู, ราคา หรือเปลี่ยนรูปภาพ"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                            <span>แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTriggerQuickPhoto(item)}
                            className="p-1.5 text-stone-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition"
                            title="เปลี่ยนรูปภาพจากโทรศัพท์"
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setItemToDelete(item)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                            title="ลบ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn text-stone-900">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl space-y-3 border border-stone-200">
            <h3 className="font-bold text-base text-red-600">ยืนยันการลบเมนู</h3>
            <p className="text-xs text-stone-600">
              ต้องการลบเมนู <strong>"{itemToDelete.name}"</strong> ออกจากฐานข้อมูลหรือไม่?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setItemToDelete(null)}
                className="px-3.5 py-2 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold"
              >
                ยกเลิก
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm"
              >
                ยืนยันการลบ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Two-Step Reset Confirmation Modal */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn text-stone-900">
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl space-y-3 border-2 border-rose-300">
            <div className="flex items-center gap-2 text-rose-600">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h3 className="font-extrabold text-base">คำเตือน: ล้างและรีเซ็ตเมนูทั้งหมด</h3>
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">
              การกดปุ่มนี้จะ <strong className="text-rose-600">ลบรายการเมนูและราคาปัจจุบันทั้งหมด</strong> ที่ร้านแก้ไขไว้ แล้วแทนที่ด้วยเมนูเริ่มต้นจากเทมเพลต (สเต็กไก่ 59 บ., เกี๊ยวน้ำ, เกี๊ยวทอด ฯลฯ)
            </p>
            <p className="text-[11px] text-stone-500">
              หากไม่ต้องการล้างเมนูที่ร้านตั้งไว้ กรุณากด "ยกเลิก"
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                disabled={isResetting}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmResetToBaanSteakExact}
                disabled={isResetting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm cursor-pointer flex items-center gap-1.5"
              >
                {isResetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>ยืนยันล้างและรีเซ็ต</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Form Modal */}
      <MenuFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingItem(null);
        }}
        onSubmit={handleFormSubmit}
        initialData={editingItem}
        isRecommendedInitial={editingItem ? manualRecommendedIdSet.has(editingItem.id) : false}
        isNewMenuInitial={editingItem ? manualNewIdSet.has(editingItem.id) : false}
        categories={categories}
        defaultPrepTimeMinutes={settings?.defaultPrepTimeMinutes}
      />

      {/* Category Manager Modal */}
      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        categories={categories}
        onNotify={onNotify}
      />

      {/* Link Generator Modal */}
      <AdminLinkManagerModal
        isOpen={isLinkModalOpen}
        onClose={() => setIsLinkModalOpen(false)}
        onNotify={onNotify}
        initialTab={linkModalTab}
        categories={categories}
      />
    </div>
  );
};
