import { MenuItem } from '../types';

export interface MenuStockStatus {
  isTracked: boolean;
  stockCount: number | null;
  isOutOfStock: boolean;
  maxOrderableQty: number | null;
  label: string;
}

export interface StockDeductionComputation {
  shouldUpdate: boolean;
  nextStockCount?: number;
  nextIsAvailable: boolean;
  autoClosed: boolean;
}

export function normalizeStockCount(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

export function getMenuStockStatus(
  menu: Pick<MenuItem, 'isAvailable' | 'trackStock' | 'stockCount'>
): MenuStockStatus {
  const isTracked = Boolean(menu.trackStock);
  if (!isTracked) {
    return {
      isTracked: false,
      stockCount: null,
      isOutOfStock: !menu.isAvailable,
      maxOrderableQty: menu.isAvailable ? null : 0,
      label: menu.isAvailable ? 'พร้อมขาย' : 'สินค้าหมด',
    };
  }

  const stockCount = normalizeStockCount(menu.stockCount);
  const isOutOfStock = !menu.isAvailable || stockCount <= 0;
  return {
    isTracked: true,
    stockCount,
    isOutOfStock,
    maxOrderableQty: isOutOfStock ? 0 : stockCount,
    label: isOutOfStock ? 'สินค้าหมด' : `เหลือ ${stockCount} ที่`,
  };
}

export function aggregateMenuQuantities(
  items: Array<{
    menuId?: string;
    name?: string;
    quantity?: number;
    isCancelled?: boolean;
    itemStatus?: string;
  }>
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const it of items || []) {
    if (!it || it.isCancelled || it.itemStatus === 'ยกเลิก') continue;
    const menuId = typeof it.menuId === 'string' ? it.menuId.trim() : '';
    if (!menuId || menuId.startsWith('custom_')) continue;
    const qty = Math.max(0, Math.floor(Number(it.quantity) || 0));
    if (qty <= 0) continue;
    totals.set(menuId, (totals.get(menuId) || 0) + qty);
  }
  return totals;
}

export function computeStockAfterOrder(
  menu: Pick<MenuItem, 'name' | 'isAvailable' | 'trackStock' | 'stockCount'>,
  requestedQty: number
): StockDeductionComputation {
  const qty = Math.max(0, Math.floor(Number(requestedQty) || 0));
  if (menu.isAvailable === false) {
    throw new Error(`เมนู "${menu.name}" สินค้าหมด ไม่สามารถสั่งได้`);
  }

  if (!menu.trackStock) {
    return {
      shouldUpdate: false,
      nextIsAvailable: true,
      autoClosed: false,
    };
  }

  const currentStock = normalizeStockCount(menu.stockCount);
  if (currentStock <= 0) {
    throw new Error(`เมนู "${menu.name}" สินค้าหมดสต๊อกแล้ว`);
  }
  if (qty > currentStock) {
    throw new Error(
      `เมนู "${menu.name}" เหลือสต๊อกเพียง ${currentStock} ที่ (ไม่สามารถสั่ง ${qty} ที่ได้)`
    );
  }

  const nextStockCount = Math.max(0, currentStock - qty);
  const autoClosed = nextStockCount <= 0;
  return {
    shouldUpdate: true,
    nextStockCount,
    nextIsAvailable: !autoClosed,
    autoClosed,
  };
}

export function validateOrderStockAvailability(
  items: Array<{ menuId: string; name: string; quantity: number }>,
  menus: MenuItem[]
): { ok: true } | { ok: false; error: string } {
  const qtyByMenuId = aggregateMenuQuantities(items);
  const menuMap = new Map(menus.map((m) => [m.id, m]));

  for (const [menuId, qty] of qtyByMenuId.entries()) {
    const menu = menuMap.get(menuId);
    if (!menu) continue;
    try {
      computeStockAfterOrder(menu, qty);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'สต๊อกสินค้าไม่เพียงพอ',
      };
    }
  }
  return { ok: true };
}
