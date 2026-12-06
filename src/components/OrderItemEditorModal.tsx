import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { MenuItem, Order, OrderItem } from '../types';
import {
  appendItemsToOrder,
  getCategoryPriorityIndex,
  normalizeMenuImageUrl,
  normalizeOrderStatus,
  removeOrderLineItem,
  updateOrderLineItem,
} from '../services/menuService';
import { isOrderItemCancelled, resolveMenuPrepTimeMinutes } from '../utils/orderPrepUtils';
import { getMenuStockStatus } from '../utils/stockUtils';
import { Circular3DButton } from './Circular3DButton';

interface OrderItemEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  menus: MenuItem[];
  initialItemIndex?: number | null;
  initialMode?: 'list' | 'add';
  defaultPrepTimeMinutes?: number;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const OrderItemEditorModal: React.FC<OrderItemEditorModalProps> = ({
  isOpen,
  onClose,
  order,
  menus,
  initialItemIndex = null,
  initialMode = 'list',
  defaultPrepTimeMinutes,
  onNotify,
}) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [isAddingMode, setIsAddingMode] = useState(false);

  // Edit / Swap state
  const [selectedReplacement, setSelectedReplacement] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editQty, setEditQty] = useState(1);
  const [swapSearch, setSwapSearch] = useState('');
  const [swapCategory, setSwapCategory] = useState('ทั้งหมด');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Delete inline confirm state
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState<number | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);

  // Add item state
  const [addSearch, setAddSearch] = useState('');
  const [addCategory, setAddCategory] = useState('ทั้งหมด');
  const [addQuantities, setAddQuantities] = useState<Record<string, number>>({});
  const [customAddName, setCustomAddName] = useState('');
  const [customAddPrice, setCustomAddPrice] = useState('');
  const [customAddQty, setCustomAddQty] = useState(1);
  const [isSavingAdd, setIsSavingAdd] = useState(false);

  const hydrateEditForm = (item: OrderItem) => {
    const matched = menus.find((m) => m.id === item.menuId) || null;
    setSelectedReplacement(matched);
    setEditName(item.name || '');
    setEditPrice(String(Number(item.price) || 0));
    setEditQty(Math.max(1, Number(item.quantity) || 1));
    setSwapSearch('');
    setSwapCategory('ทั้งหมด');
  };

  useEffect(() => {
    if (!isOpen || !order) {
      setEditingIndex(null);
      setIsAddingMode(false);
      setConfirmDeleteIndex(null);
      setAddQuantities({});
      setCustomAddName('');
      setCustomAddPrice('');
      setCustomAddQty(1);
      return;
    }

    setConfirmDeleteIndex(null);
    if (
      typeof initialItemIndex === 'number' &&
      initialItemIndex >= 0 &&
      initialItemIndex < order.items.length &&
      !isOrderItemCancelled(order.items[initialItemIndex])
    ) {
      setIsAddingMode(false);
      setEditingIndex(initialItemIndex);
      hydrateEditForm(order.items[initialItemIndex]);
    } else if (initialMode === 'add') {
      setEditingIndex(null);
      setIsAddingMode(true);
    } else {
      setEditingIndex(null);
      setIsAddingMode(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, order?.id, initialItemIndex, initialMode]);

  const categories = useMemo(
    () =>
      Array.from(new Set(menus.map((m) => m.category)))
        .filter(Boolean)
        .sort((a, b) => getCategoryPriorityIndex(a) - getCategoryPriorityIndex(b)),
    [menus]
  );

  const filteredSwapMenus = useMemo(() => {
    const q = swapSearch.trim().toLowerCase();
    return menus.filter((m) => {
      const catOk = swapCategory === 'ทั้งหมด' || m.category === swapCategory;
      const searchOk = !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [menus, swapCategory, swapSearch]);

  const filteredAddMenus = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return menus.filter((m) => {
      const catOk = addCategory === 'ทั้งหมด' || m.category === addCategory;
      const searchOk = !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [menus, addCategory, addSearch]);

  if (!isOpen || !order) return null;

  const normStatus = normalizeOrderStatus(order.status);
  const isLocked =
    Boolean(order.isCancelled) || normStatus === 'ยกเลิก' || normStatus === 'เช็คบิล';

  const activeItemsCount = order.items.filter((it) => !isOrderItemCancelled(it)).length;
  const editingItem =
    editingIndex !== null && order.items[editingIndex] ? order.items[editingIndex] : null;

  const handleOpenEditRow = (idx: number) => {
    const item = order.items[idx];
    if (!item || isOrderItemCancelled(item)) return;
    setConfirmDeleteIndex(null);
    setIsAddingMode(false);
    setEditingIndex(idx);
    hydrateEditForm(item);
  };

  const handlePickReplacementMenu = (menu: MenuItem) => {
    const stock = getMenuStockStatus(menu);
    const isSameMenu = editingItem?.menuId === menu.id;
    if (!isSameMenu && stock.isOutOfStock) {
      onNotify(`❌ "${menu.name}" สินค้าหมด ไม่สามารถเปลี่ยนเป็นเมนูนี้ได้`, 'error');
      return;
    }
    setSelectedReplacement(menu);
    setEditName(menu.name);
    setEditPrice(String(menu.price));
  };

  const handleSaveEdit = async () => {
    if (isLocked || editingIndex === null || !editingItem || isSavingEdit) return;
    const parsedPrice = Math.max(0, Number(editPrice) || 0);
    const cleanName = editName.trim() || editingItem.name;
    const safeQty = Math.max(1, Math.round(editQty));
    const isSwapped = Boolean(selectedReplacement && selectedReplacement.id !== editingItem.menuId);

    try {
      setIsSavingEdit(true);
      const res = await updateOrderLineItem({
        order,
        itemIndex: editingIndex,
        replacementMenu: isSwapped && selectedReplacement
          ? {
              menuId: selectedReplacement.id,
              name: cleanName,
              price: parsedPrice,
              prepTimeMinutes: resolveMenuPrepTimeMinutes(selectedReplacement, defaultPrepTimeMinutes),
            }
          : undefined,
        nextName: cleanName,
        nextPrice: parsedPrice,
        nextQuantity: safeQty,
      });

      onNotify(
        res.didSwapMenu
          ? `🔄 เปลี่ยนเมนู "${res.previousItemName}" → "${res.updatedItemName}" ×${safeQty} แล้ว (ยอดบิล ฿${res.newTotal.toLocaleString()})`
          : `✏️ อัปเดต "${res.updatedItemName}" ×${safeQty} แล้ว (ยอดบิล ฿${res.newTotal.toLocaleString()})`,
        'success'
      );
      setEditingIndex(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถแก้ไขรายการเมนูได้';
      onNotify(msg, 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDeleteItem = async (idx: number) => {
    if (isLocked || isDeletingItem) return;
    try {
      setIsDeletingItem(true);
      const res = await removeOrderLineItem({ order, itemIndex: idx });
      setConfirmDeleteIndex(null);
      if (editingIndex === idx) {
        setEditingIndex(null);
      }
      if (res.isWholeOrderCancelled) {
        onNotify(
          `🗑️ ลบ "${res.removedItemName}" (รายการสุดท้าย) — ยกเลิกออเดอร์ #${order.orderNumber} และคืนโต๊ะให้อัตโนมัติ`,
          'info'
        );
        onClose();
      } else {
        onNotify(
          `🗑️ ลบเมนู "${res.removedItemName}" ออกจากออเดอร์แล้ว (ยอดรวมใหม่ ฿${res.newTotal.toLocaleString()})`,
          'success'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถลบรายการเมนูได้';
      onNotify(msg, 'error');
    } finally {
      setIsDeletingItem(false);
    }
  };

  const handleAddQtyDelta = (menu: MenuItem, delta: number) => {
    const stock = getMenuStockStatus(menu);
    if (delta > 0 && stock.isOutOfStock) {
      onNotify(`❌ "${menu.name}" สินค้าหมด`, 'error');
      return;
    }
    const cur = addQuantities[menu.id] || 0;
    const next = cur + delta;
    if (delta > 0 && stock.maxOrderableQty !== null && next > stock.maxOrderableQty) {
      onNotify(`📦 "${menu.name}" คงเหลือ ${stock.maxOrderableQty} ที่`, 'error');
      return;
    }
    setAddQuantities((prev) => {
      const copy = { ...prev };
      if (next <= 0) {
        delete copy[menu.id];
      } else {
        copy[menu.id] = next;
      }
      return copy;
    });
  };

  const selectedAddList = Object.entries(addQuantities)
    .map(([menuId, qty]) => {
      const m = menus.find((x) => x.id === menuId);
      return m ? { menu: m, qty } : null;
    })
    .filter(Boolean) as Array<{ menu: MenuItem; qty: number }>;

  const hasCustomAdd = Boolean(customAddName.trim() && Number(customAddPrice) >= 0 && customAddQty >= 1);

  const handleConfirmAddItems = async () => {
    if (isLocked || isSavingAdd) return;
    const itemsToAdd: Array<{
      menuId: string;
      name: string;
      price: number;
      quantity: number;
      prepTimeMinutes?: number;
    }> = selectedAddList.map((entry) => ({
      menuId: entry.menu.id,
      name: entry.menu.name,
      price: entry.menu.price,
      quantity: entry.qty,
      prepTimeMinutes: resolveMenuPrepTimeMinutes(entry.menu, defaultPrepTimeMinutes),
    }));

    if (customAddName.trim()) {
      const customPriceNum = Math.max(0, Number(customAddPrice) || 0);
      itemsToAdd.push({
        menuId: `custom_${Date.now()}`,
        name: customAddName.trim(),
        price: customPriceNum,
        quantity: Math.max(1, Math.round(customAddQty)),
        prepTimeMinutes: defaultPrepTimeMinutes || 10,
      });
    }

    if (itemsToAdd.length === 0) {
      onNotify('กรุณาเลือกเมนูที่ต้องการเพิ่มลงในออเดอร์', 'error');
      return;
    }

    try {
      setIsSavingAdd(true);
      const res = await appendItemsToOrder(
        order.id,
        itemsToAdd,
        'แอดมินเพิ่มรายการเมนู'
      );
      onNotify(
        `➕ เพิ่ม ${itemsToAdd.length} เมนูลงในออเดอร์ #${order.orderNumber} แล้ว (ยอดใหม่ ฿${res.newTotal.toLocaleString()})`,
        'success'
      );
      setAddQuantities({});
      setCustomAddName('');
      setCustomAddPrice('');
      setCustomAddQty(1);
      setIsAddingMode(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเพิ่มเมนูได้';
      onNotify(msg, 'error');
    } finally {
      setIsSavingAdd(false);
    }
  };

  // Preview new order total when editing an item
  const previewEditTotal = (() => {
    if (!editingItem || editingIndex === null) return order.totalAmount;
    const oldLineTotal = (Number(editingItem.price) || 0) * Math.max(1, Number(editingItem.quantity) || 1);
    const newLineTotal = Math.max(0, Number(editPrice) || 0) * Math.max(1, Math.round(editQty));
    return Math.max(0, order.totalAmount - oldLineTotal + newLineTotal);
  })();

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-xs animate-fadeIn text-stone-900">
      <div className="w-full max-w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-stone-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {(editingIndex !== null || isAddingMode) && (
              <button
                type="button"
                onClick={() => {
                  setEditingIndex(null);
                  setIsAddingMode(false);
                }}
                aria-label="กลับไปหน้ารายการเมนูทั้งหมด"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4 text-white" />
              </button>
            )}
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black flex items-center gap-2 truncate">
                <Utensils className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {editingIndex !== null
                    ? 'เปลี่ยนเมนู / แก้ไขรายการ'
                    : isAddingMode
                    ? 'เพิ่มรายการเมนูใหม่'
                    : `จัดการรายเมนู ออเดอร์ #${order.orderNumber}`}
                </span>
              </h3>
              <p className="text-xs text-stone-300 truncate mt-0.5">
                ลูกค้า: <strong className="text-white">{order.customerName}</strong> • ยอดปัจจุบัน{' '}
                <strong className="text-amber-300 tabular-nums">฿{order.totalAmount.toLocaleString()}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างจัดการเมนู"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer transition"
          >
            <X className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Locked Warning if order already checked out / cancelled */}
        {isLocked && (
          <div className="mx-4 mt-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              ออเดอร์นี้อยู่ในสถานะ "{normStatus}" แล้ว ไม่สามารถเพิ่ม แก้ไข หรือลบรายการได้
            </span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 bg-stone-50/70">
          {/* MODE A: LIST ALL ITEMS */}
          {editingIndex === null && !isAddingMode && (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-sm font-black text-stone-900">
                    รายการอาหารในออเดอร์ ({order.items.length} รายการ)
                  </div>
                  <div className="text-[11px] text-stone-500">
                    แตะปุ่มวงกลมเพื่อเปลี่ยนเป็นเมนูอื่น แก้จำนวน/ราคา หรือลบรายการ
                  </div>
                </div>
                {!isLocked && (
                  <Circular3DButton
                    icon={<Plus className="w-5 h-5 stroke-[3]" />}
                    label="เพิ่มเมนู"
                    title="เพิ่มรายการเมนูใหม่ลงในออเดอร์นี้"
                    tone="emerald"
                    size="md"
                    onClick={() => setIsAddingMode(true)}
                  />
                )}
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-2xs overflow-hidden">
                {order.items.map((item, idx) => {
                  const cancelled = isOrderItemCancelled(item);
                  const isConfirmingDel = confirmDeleteIndex === idx;
                  const isLastActive = !cancelled && activeItemsCount <= 1;

                  return (
                    <div
                      key={`${item.menuId}_${idx}`}
                      className={`p-3.5 space-y-2.5 transition ${
                        cancelled ? 'bg-rose-50/50 opacity-75' : 'hover:bg-stone-50/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span
                            className={`w-9 h-9 rounded-full font-black text-xs flex items-center justify-center shrink-0 tabular-nums ${
                              cancelled
                                ? 'bg-rose-200 text-rose-800'
                                : 'bg-red-100 text-red-700 border border-red-200'
                            }`}
                          >
                            ×{item.quantity}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-sm font-black truncate ${
                                cancelled ? 'line-through text-stone-400' : 'text-stone-900'
                              }`}
                            >
                              {item.name}
                            </div>
                            <div className="text-[11px] text-stone-500 font-semibold tabular-nums flex items-center gap-2 flex-wrap">
                              <span>
                                ฿{item.price.toLocaleString()} / ที่ • รวม{' '}
                                <strong className="text-stone-800">
                                  ฿{(item.price * item.quantity).toLocaleString()}
                                </strong>
                              </span>
                              {cancelled ? (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-black">
                                  ยกเลิกแล้ว
                                </span>
                              ) : (
                                item.itemStatus && (
                                  <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-bold">
                                    {item.itemStatus}
                                  </span>
                                )
                              )}
                            </div>
                          </div>
                        </div>

                        {!isLocked && (
                          <div className="flex items-center gap-2 shrink-0">
                            {!cancelled && (
                              <Circular3DButton
                                icon={<Pencil className="w-4 h-4" />}
                                label="เปลี่ยน/แก้"
                                title="เปลี่ยนเมนู แก้จำนวน หรือแก้ราคา"
                                tone="sky"
                                size="sm"
                                onClick={() => handleOpenEditRow(idx)}
                              />
                            )}
                            <Circular3DButton
                              icon={<Trash2 className="w-4 h-4" />}
                              label="ลบ"
                              title="ลบรายการนี้ออกจากออเดอร์"
                              tone="crimson"
                              size="sm"
                              onClick={() =>
                                setConfirmDeleteIndex(isConfirmingDel ? null : idx)
                              }
                            />
                          </div>
                        )}
                      </div>

                      {isConfirmingDel && !isLocked && (
                        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-300 flex flex-wrap items-center justify-between gap-2 animate-fadeIn">
                          <div className="text-xs text-rose-900 font-bold leading-snug">
                            ยืนยันลบ <strong>"{item.name} ×{item.quantity}"</strong> ออกจากบิล?
                            {isLastActive && (
                              <span className="block text-[11px] text-rose-700 mt-0.5">
                                ⚠️ นี่คือรายการสุดท้าย หากลบจะยกเลิกออเดอร์และคืนสถานะโต๊ะอัตโนมัติ
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteIndex(null)}
                              disabled={isDeletingItem}
                              className="px-3 py-1.5 rounded-xl bg-white border border-stone-300 text-stone-700 text-xs font-bold cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteItem(idx)}
                              disabled={isDeletingItem}
                              className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer shadow-xs disabled:bg-stone-300"
                            >
                              {isDeletingItem && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              <span>ยืนยันลบ</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* MODE B: EDIT / SWAP SINGLE ITEM */}
          {editingIndex !== null && editingItem && (
            <div className="space-y-4">
              {/* Current Item vs New Preview */}
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-2">
                <div className="text-[11px] font-black text-amber-900 uppercase tracking-wide flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>สรุปการเปลี่ยน / แก้ไขเมนู</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-xl bg-white border border-amber-200 text-stone-600 line-through">
                    {editingItem.name} ×{editingItem.quantity} (฿
                    {(editingItem.price * editingItem.quantity).toLocaleString()})
                  </span>
                  <ArrowRight className="w-4 h-4 text-amber-700 shrink-0" />
                  <span className="px-2.5 py-1 rounded-xl bg-stone-900 text-amber-300 font-black">
                    {editName || editingItem.name} ×{editQty} (฿
                    {((Number(editPrice) || 0) * editQty).toLocaleString()})
                  </span>
                </div>
                <div className="text-xs font-bold text-stone-700 tabular-nums">
                  ยอดรวมออเดอร์ใหม่:{' '}
                  <strong className="text-emerald-700 text-sm">
                    ฿{previewEditTotal.toLocaleString()}
                  </strong>
                </div>
              </div>

              {/* Quick Edit Name, Quantity (3D Circular Stepper), Unit Price */}
              <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 shadow-2xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-stone-700 mb-1">
                      ชื่อเมนูในบิล
                    </label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-black text-stone-700 mb-1">
                      ราคาต่อหน่วย (บาท)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={editPrice}
                      onChange={(e) => setEditPrice(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm font-black tabular-nums focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                  <span className="text-xs font-black text-stone-800">จำนวน (จาน/แก้ว):</span>
                  <div className="flex items-center gap-3">
                    <Circular3DButton
                      icon={<Minus className="w-4 h-4 stroke-[3]" />}
                      label="ลด"
                      tone="pearl"
                      size="sm"
                      disabled={editQty <= 1}
                      onClick={() => setEditQty((q) => Math.max(1, q - 1))}
                    />
                    <span className="w-10 text-center text-lg font-black text-stone-900 tabular-nums">
                      {editQty}
                    </span>
                    <Circular3DButton
                      icon={<Plus className="w-4 h-4 stroke-[3]" />}
                      label="เพิ่ม"
                      tone="red"
                      size="sm"
                      onClick={() => setEditQty((q) => q + 1)}
                    />
                  </div>
                </div>
              </div>

              {/* Swap Dish Picker */}
              <div className="bg-white rounded-2xl border border-stone-200 p-3.5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs font-black text-stone-900">
                    🔄 หรือเลือกเมนูใหม่เพื่อสลับแทนรายการเดิม:
                  </div>
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={swapSearch}
                      onChange={(e) => setSwapSearch(e.target.value)}
                      placeholder="ค้นหาชื่อเมนูที่จะเปลี่ยน..."
                      className="w-full pl-8 pr-3 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-red-500"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setSwapCategory('ทั้งหมด')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                      swapCategory === 'ทั้งหมด'
                        ? 'bg-red-600 text-white'
                        : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                    }`}
                  >
                    ทั้งหมด
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSwapCategory(cat)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                        swapCategory === cat
                          ? 'bg-red-600 text-white'
                          : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {filteredSwapMenus.map((m) => {
                    const stock = getMenuStockStatus(m);
                    const isSelected = selectedReplacement?.id === m.id;
                    const disabled = editingItem.menuId !== m.id && stock.isOutOfStock;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => handlePickReplacementMenu(m)}
                        className={`p-2 rounded-xl border text-left flex items-center gap-2.5 transition cursor-pointer ${
                          isSelected
                            ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-300'
                            : disabled
                            ? 'bg-stone-100 border-stone-200 opacity-50 cursor-not-allowed'
                            : 'bg-stone-50/70 border-stone-200 hover:bg-white hover:border-red-300'
                        }`}
                      >
                        <img
                          src={normalizeMenuImageUrl(m.imageUrl, m.name)}
                          alt={m.name}
                          className="w-10 h-10 rounded-lg object-cover shrink-0 bg-stone-200"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-stone-900 truncate">{m.name}</div>
                          <div className="text-[11px] font-bold text-red-600 tabular-nums flex items-center gap-1.5">
                            <span>฿{m.price.toLocaleString()}</span>
                            {stock.isTracked && (
                              <span
                                className={`text-[10px] px-1.5 rounded-full ${
                                  stock.isOutOfStock
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-emerald-100 text-emerald-700'
                                }`}
                              >
                                {stock.label}
                              </span>
                            )}
                          </div>
                        </div>
                        {isSelected && (
                          <span className="w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* MODE C: ADD ITEMS */}
          {isAddingMode && (
            <div className="space-y-3.5">
              {/* Quick Custom Item Entry */}
              <div className="bg-white rounded-2xl border border-stone-200 p-3.5 space-y-2.5 shadow-2xs">
                <div className="text-xs font-black text-stone-800">
                  ➕ เพิ่มเมนูพิเศษ / รายการด่วน (หรือเลือกจากรายการด้านล่าง)
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={customAddName}
                    onChange={(e) => setCustomAddName(e.target.value)}
                    placeholder="ชื่อเมนูพิเศษ (ถ้ามี)"
                    className="col-span-12 sm:col-span-6 px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs font-bold focus:outline-none focus:border-red-500"
                  />
                  <input
                    type="number"
                    min="0"
                    value={customAddPrice}
                    onChange={(e) => setCustomAddPrice(e.target.value)}
                    placeholder="ราคา (฿)"
                    className="col-span-6 sm:col-span-3 px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs font-bold tabular-nums focus:outline-none focus:border-red-500"
                  />
                  <input
                    type="number"
                    min="1"
                    value={customAddQty}
                    onChange={(e) => setCustomAddQty(Math.max(1, Number(e.target.value) || 1))}
                    placeholder="จำนวน"
                    className="col-span-6 sm:col-span-3 px-3 py-2 bg-stone-50 border border-stone-300 rounded-xl text-xs font-bold tabular-nums focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              {/* Search & Category Menu Picker */}
              <div className="bg-white rounded-2xl border border-stone-200 p-3.5 space-y-3 shadow-2xs">
                <div className="relative">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={addSearch}
                    onChange={(e) => setAddSearch(e.target.value)}
                    placeholder="ค้นหาเมนูที่ต้องการเพิ่ม..."
                    className="w-full pl-9 pr-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-red-500"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setAddCategory('ทั้งหมด')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                      addCategory === 'ทั้งหมด'
                        ? 'bg-red-600 text-white'
                        : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                    }`}
                  >
                    ทั้งหมด
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setAddCategory(cat)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                        addCategory === cat
                          ? 'bg-red-600 text-white'
                          : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="divide-y divide-stone-100 max-h-64 overflow-y-auto pr-1">
                  {filteredAddMenus.map((m) => {
                    const qty = addQuantities[m.id] || 0;
                    const stock = getMenuStockStatus(m);
                    return (
                      <div key={m.id} className="py-2 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <img
                            src={normalizeMenuImageUrl(m.imageUrl, m.name)}
                            alt={m.name}
                            className="w-10 h-10 rounded-lg object-cover shrink-0 bg-stone-200"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-black text-stone-900 truncate">
                              {m.name}
                            </div>
                            <div className="text-[11px] font-bold text-red-600 tabular-nums">
                              ฿{m.price.toLocaleString()}
                              {stock.isOutOfStock && (
                                <span className="ml-1.5 text-[10px] text-rose-600">• หมด</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {qty > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleAddQtyDelta(m, -1)}
                                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-6 text-center text-xs font-black tabular-nums">
                                {qty}
                              </span>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={stock.isOutOfStock}
                            onClick={() => handleAddQtyDelta(m, 1)}
                            className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-700 disabled:bg-stone-300 text-white flex items-center justify-center cursor-pointer shadow-2xs"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[3]" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 bg-white border-t border-stone-200 flex items-center justify-between gap-2 shrink-0">
          {editingIndex !== null ? (
            <>
              <button
                type="button"
                onClick={() => setEditingIndex(null)}
                disabled={isSavingEdit}
                className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold cursor-pointer"
              >
                ย้อนกลับ
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isSavingEdit || isLocked}
                className="flex-1 py-2.5 px-4 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-700 hover:to-blue-700 text-white rounded-xl text-xs sm:text-sm font-black shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:bg-stone-300"
              >
                {isSavingEdit ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 stroke-[3]" />
                )}
                <span>บันทึกการเปลี่ยน/แก้ไขเมนู</span>
              </button>
            </>
          ) : isAddingMode ? (
            <>
              <button
                type="button"
                onClick={() => setIsAddingMode(false)}
                disabled={isSavingAdd}
                className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold cursor-pointer"
              >
                ย้อนกลับ
              </button>
              <button
                type="button"
                onClick={handleConfirmAddItems}
                disabled={isSavingAdd || isLocked || (selectedAddList.length === 0 && !hasCustomAdd)}
                className="flex-1 py-2.5 px-4 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white rounded-xl text-xs sm:text-sm font-black shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:bg-stone-300"
              >
                {isSavingAdd ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4 stroke-[3]" />
                )}
                <span>ยืนยันเพิ่มเมนูเข้าออเดอร์</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-black cursor-pointer"
            >
              เสร็จสิ้น / ปิดหน้าต่าง
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
