import React, { useRef, useState } from 'react';
import {
  Check,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Package,
  RefreshCw,
  Sparkles,
  Star,
  Tag,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { compressImageFile, uploadImageToServer } from '../utils/imageCompressor';
import { CategoryItem, MenuItem } from '../types';
import { ImagePickerModal } from './ImagePickerModal';
import { DEFAULT_SHOP_PREP_MINUTES, getDefaultPrepTimeByCategory } from '../utils/orderPrepUtils';
import { sortCategories } from '../services/menuService';

interface MenuFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (
    data: Omit<MenuItem, 'id'>,
    showcaseFlags?: { isRecommended: boolean; isNewMenu: boolean }
  ) => Promise<void>;
  initialData?: MenuItem | null;
  isRecommendedInitial?: boolean;
  isNewMenuInitial?: boolean;
  categories: CategoryItem[];
  defaultPrepTimeMinutes?: number;
}

export const MenuFormModal: React.FC<MenuFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  isRecommendedInitial = false,
  isNewMenuInitial = false,
  categories,
  defaultPrepTimeMinutes = DEFAULT_SHOP_PREP_MINUTES,
}) => {
  const isEditing = Boolean(initialData);

  const [name, setName] = useState(initialData?.name || '');
  const [price, setPrice] = useState(initialData ? String(initialData.price) : '');
  const [cost, setCost] = useState(initialData && initialData.cost !== undefined ? String(initialData.cost) : '0');
  const [prepTimeMinutes, setPrepTimeMinutes] = useState(
    initialData && initialData.prepTimeMinutes ? String(initialData.prepTimeMinutes) : ''
  );
  const [category, setCategory] = useState(initialData?.category || (categories[0]?.name || 'สเต็ก'));
  const [imageUrl, setImageUrl] = useState(initialData?.imageUrl || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [isAvailable, setIsAvailable] = useState(initialData ? initialData.isAvailable : true);
  const [isPublished, setIsPublished] = useState(initialData ? initialData.isPublished : true);
  const [trackStock, setTrackStock] = useState(Boolean(initialData?.trackStock));
  const [stockCount, setStockCount] = useState(
    initialData && typeof initialData.stockCount === 'number' ? String(Math.max(0, initialData.stockCount)) : '10'
  );
  const [orderIndex, setOrderIndex] = useState(
    initialData ? String(Math.max(0, Number(initialData.orderIndex) || 0)) : '0'
  );
  const [isRecommended, setIsRecommended] = useState(isRecommendedInitial);
  const [isNewMenu, setIsNewMenu] = useState(isNewMenuInitial);

  // Phone Image selection states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState('');

  const sortedCategoryList = React.useMemo(() => {
    const base = sortCategories(categories || []);
    if (!base.some((c) => c.name.trim() === 'สปาเก็ตตี้')) {
      return sortCategories([
        ...base,
        { id: 'cat_spaghetti', name: 'สปาเก็ตตี้', orderIndex: 1 },
      ]);
    }
    return base;
  }, [categories]);

  // Synchronize form fields whenever modal opens or initialData changes
  React.useEffect(() => {
    if (isOpen) {
      setName(initialData?.name || '');
      setPrice(initialData ? String(initialData.price) : '');
      setCost(initialData && initialData.cost !== undefined ? String(initialData.cost) : '0');
      setPrepTimeMinutes(
        initialData && initialData.prepTimeMinutes ? String(initialData.prepTimeMinutes) : ''
      );
      setCategory(initialData?.category || (sortedCategoryList[0]?.name || 'สเต็ก'));
      setImageUrl(initialData?.imageUrl || '');
      setDescription(initialData?.description || '');
      setIsAvailable(initialData ? initialData.isAvailable : true);
      setIsPublished(initialData ? initialData.isPublished : true);
      setTrackStock(Boolean(initialData?.trackStock));
      setStockCount(
        initialData && typeof initialData.stockCount === 'number'
          ? String(Math.max(0, initialData.stockCount))
          : '10'
      );
      setOrderIndex(initialData ? String(Math.max(0, Number(initialData.orderIndex) || 0)) : '0');
      setIsRecommended(isRecommendedInitial);
      setIsNewMenu(isNewMenuInitial);
      setSelectedFile(null);
      setPreviewUrl(null);
      setErrorMsg('');
      setSubmitStatus('');
    }
  }, [isOpen, initialData, isRecommendedInitial, isNewMenuInitial, sortedCategoryList]);

  if (!isOpen) return null;

  // Handle phone image selection (Gallery / Camera / Files)
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('กรุณาเลือกไฟล์รูปภาพเท่านั้น');
      return;
    }

    try {
      setErrorMsg('');
      setSelectedFile(file);
      // Fast compress and preview
      const compressed = await compressImageFile(file, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.85,
        mimeType: 'image/jpeg',
      });
      setPreviewUrl(compressed.dataUrl);
    } catch (err) {
      console.warn('Compress failed, using object URL:', err);
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrl(objectUrl);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('กรุณากรอกชื่อเมนูอาหาร');
      return;
    }
    const numPrice = Number(price);
    if (isNaN(numPrice) || numPrice < 0) {
      setErrorMsg('กรุณากรอกราคาเป็นตัวเลข (0 บาทขึ้นไป)');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');

      let finalImageUrl = imageUrl.trim();

      // If a file from phone is selected, compress and store permanently in Firestore
      if (selectedFile) {
        setSubmitStatus('กำลังประมวลผลรูปภาพ...');
        try {
          const compressed = await compressImageFile(selectedFile, {
            maxWidth: 640,
            maxHeight: 640,
            quality: 0.78,
            mimeType: 'image/jpeg',
          });
          // Store compressed base64 directly in Firestore to guarantee images never disappear on publish
          finalImageUrl = compressed.dataUrl;
          // Optionally also mirror to server uploads
          uploadImageToServer(compressed.dataUrl, 'menu').catch(() => {});
        } catch (storageErr) {
          console.warn('Image processing warning:', storageErr);
        }
      }

      setSubmitStatus('กำลังบันทึกข้อมูลลง Firestore...');
      const numCost = Math.max(0, Number(cost) || 0);
      const parsedPrep = prepTimeMinutes.trim() ? Math.round(Number(prepTimeMinutes)) : 0;
      const parsedStock = Math.max(0, Math.floor(Number(stockCount) || 0));
      const finalIsAvailable = trackStock && parsedStock <= 0 ? false : isAvailable;
      await onSubmit(
        {
          name: name.trim().slice(0, 120),
          price: numPrice,
          cost: numCost,
          prepTimeMinutes: parsedPrep > 0 ? Math.max(1, Math.min(180, parsedPrep)) : 0,
          category: (category.trim() || 'สเต็ก').slice(0, 60),
          imageUrl: finalImageUrl,
          description: description.trim().slice(0, 800),
          isAvailable: finalIsAvailable,
          isPublished,
          trackStock,
          ...(trackStock ? { stockCount: parsedStock } : {}),
          orderIndex: Math.max(0, Number(orderIndex) || 0),
        },
        { isRecommended, isNewMenu }
      );

      onClose();
    } catch (err) {
      console.error('Submit error:', err);
      const rawMsg = err instanceof Error ? err.message : '';
      setErrorMsg(
        rawMsg
          ? `เกิดข้อผิดพลาดในการบันทึกข้อมูล (${rawMsg.slice(0, 120)})`
          : 'เกิดข้อผิดพลาดในการบันทึกข้อมูล'
      );
    } finally {
      setIsSubmitting(false);
      setSubmitStatus('');
    }
  };

  const displayImage = previewUrl || imageUrl;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-fadeIn text-stone-900">
        <div className="relative w-full max-w-lg max-h-[92vh] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-stone-200">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-stone-200 bg-stone-50">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-red-600 text-white flex items-center justify-center">
                {isEditing ? <Edit3 className="w-4 h-4" /> : <Utensils className="w-4 h-4" />}
              </div>
              <div>
                <h3 className="font-extrabold text-base leading-tight">
                  {isEditing ? 'แก้ไขรายการอาหาร (อัปเดตทับเมนูเดิม)' : 'เพิ่มเมนูอาหารใหม่'}
                </h3>
                {isEditing && (
                  <p className="text-[11px] text-stone-500 font-medium">
                    แก้ไขชื่อ, ราคา หรือเปลี่ยนรูปภาพได้ทันที
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-200"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form Body */}
          <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-3.5 flex-1 text-xs">
            {isEditing && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex items-start gap-2.5 text-xs text-amber-950 font-bold shadow-2xs">
                <Edit3 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="leading-tight">
                    กำลังแก้ไขเมนู: <span className="text-red-700 font-black">"{initialData?.name}"</span>
                  </div>
                  <p className="text-[11px] text-amber-800 font-normal mt-0.5">
                    💡 ท่านสามารถเปลี่ยนชื่อ, แก้ราคา, หรือเลือกรูปใหม่ได้ทันที เมื่อกดบันทึก ข้อมูลจะอัปเดตทับเมนูเดิมทันทีโดยไม่ต้องสร้างเมนูใหม่
                  </p>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                {errorMsg}
              </div>
            )}

            {/* Hidden native file input for phone gallery/photos */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileSelect}
            />

            {/* Photo Selector Area */}
            <div className="p-3 bg-stone-50 rounded-2xl border border-stone-200 space-y-2.5">
              <label className="block font-bold text-stone-800">
                รูปภาพอาหาร
              </label>

              <div className="flex gap-3 items-center">
                {/* Image Preview Box */}
                <div className="relative w-24 h-24 rounded-2xl bg-white border-2 border-stone-200 overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
                  {displayImage ? (
                    <>
                      <img
                        src={displayImage}
                        alt={name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {previewUrl && (
                        <div className="absolute inset-x-0 bottom-0 bg-red-600/90 text-white text-[9px] font-bold text-center py-0.5">
                          รูปใหม่
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-center p-2 text-stone-400 space-y-1">
                      <ImageIcon className="w-6 h-6 mx-auto stroke-1 text-stone-300" />
                      <span className="text-[10px] block font-medium">ยังไม่มีรูป</span>
                    </div>
                  )}
                </div>

                {/* Direct Action Buttons */}
                <div className="flex-1 space-y-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2.5 px-3 bg-red-600 hover:bg-red-700 active:scale-98 text-white font-extrabold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-2"
                  >
                    {isEditing ? (
                      <>
                        <RefreshCw className="w-4 h-4" />
                        <span>🔄 เปลี่ยนรูป</span>
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-4 h-4" />
                        <span>🖼️ เลือกรูปจากโทรศัพท์</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPickerOpen(true)}
                      className="flex-1 py-1.5 px-2 bg-white hover:bg-stone-100 text-stone-700 font-bold border border-stone-200 rounded-lg transition text-[11px]"
                    >
                      เลือกจากรูปของร้าน
                    </button>
                    {previewUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          setPreviewUrl(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="py-1.5 px-2 text-stone-500 hover:text-red-600 text-[11px] font-semibold"
                      >
                        ยกเลิกรูปนี้
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {previewUrl && (
                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-800 font-medium">
                  ✓ เลือกรูปเรียบร้อยแล้ว (ระบบจะอัปโหลดไปยัง Firebase Storage อัตโนมัติเมื่อกดบันทึก)
                </div>
              )}
            </div>

            {/* Name */}
            <div>
              <label className="block font-bold text-stone-700 mb-1">
                ชื่อเมนูอาหาร <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="เช่น สเต็กหมู, สเต็กไก่, สปาเก็ตตี้..."
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl font-medium focus:outline-none focus:border-red-500"
              />
            </div>

            {/* Price, Cost and Category */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  ราคาขาย (บาท) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="69"
                  className="w-full px-3 py-2.5 bg-stone-50 border border-stone-300 rounded-xl font-bold text-red-600 focus:outline-none focus:border-red-500 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  ต้นทุน/จาน (บาท)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2.5 bg-stone-50 border border-stone-300 rounded-xl font-bold text-stone-800 focus:outline-none focus:border-red-500 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">หมวดหมู่อาหาร</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl font-medium focus:outline-none focus:border-red-500"
                >
                  {sortedCategoryList.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {!sortedCategoryList.some((c) => c.name === category) && (
                    <option value={category}>{category}</option>
                  )}
                </select>
              </div>
            </div>

            {/* Prep Time Estimation */}
            <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-bold text-sky-950 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-600" />
                  <span>เวลาทำอาหารโดยประมาณ (นาที)</span>
                </label>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-sky-800 border border-sky-200">
                  ค่าอัตโนมัติ: {getDefaultPrepTimeByCategory(category, defaultPrepTimeMinutes)} นาที
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={prepTimeMinutes}
                  onChange={(e) => setPrepTimeMinutes(e.target.value)}
                  placeholder={`เว้นว่างเพื่อใช้ค่าอัตโนมัติ (${getDefaultPrepTimeByCategory(category, defaultPrepTimeMinutes)} นาที)`}
                  className="flex-1 px-3 py-2 bg-white border border-sky-300 rounded-xl font-bold text-sky-950 focus:outline-none focus:border-sky-500 tabular-nums"
                />
                {prepTimeMinutes && (
                  <button
                    type="button"
                    onClick={() => setPrepTimeMinutes('')}
                    className="px-2.5 py-2 bg-white hover:bg-stone-100 border border-stone-200 text-stone-600 rounded-xl font-bold text-[11px] cursor-pointer shrink-0"
                  >
                    ใช้อัตโนมัติ
                  </button>
                )}
              </div>
              <p className="text-[10px] text-sky-800">
                ใช้คำนวณเวลาเสร็จคาดการณ์และติดตามความเร็วในครัว (หากเว้นว่างจะใช้ค่ามาตรฐานตามหมวดหมู่)
              </p>
            </div>

            {/* Description (Saved in DB for admin reference) */}
            <div>
              <label className="block font-bold text-stone-700 mb-1">รายละเอียดอาหาร (บันทึกข้อมูลหลังบ้าน)</label>
              <textarea
                rows={2}
                maxLength={800}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="ระบุส่วนผสม หรือรายละเอียดอาหาร..."
                className="w-full px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:border-red-500"
              />
            </div>

            {/* Stock Management & Auto-Close */}
            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-amber-950">
                  <Package className="w-4 h-4 text-amber-600" />
                  <span>ระบบสต๊อกสินค้าและตัดสต๊อกอัตโนมัติ</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !trackStock;
                    setTrackStock(next);
                    if (next) {
                      const num = Math.max(0, Math.floor(Number(stockCount) || 0));
                      if (num === 0) setIsAvailable(false);
                    }
                  }}
                  className={`px-3 py-1 rounded-full font-bold text-[11px] border transition cursor-pointer ${
                    trackStock
                      ? 'bg-amber-600 text-white border-amber-700'
                      : 'bg-white text-stone-600 border-stone-300'
                  }`}
                >
                  {trackStock ? '✓ เปิดตัดสต๊อกอัตโนมัติ' : 'ไม่จำกัดสต๊อก'}
                </button>
              </div>

              {trackStock ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <label className="font-bold text-stone-700 shrink-0">จำนวนคงเหลือ (ที่):</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={stockCount}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setStockCount(raw);
                        const qty = Math.max(0, Math.floor(Number(raw) || 0));
                        if (qty <= 0) {
                          setIsAvailable(false);
                        } else if (!isAvailable) {
                          setIsAvailable(true);
                        }
                      }}
                      className="w-28 px-3 py-1.5 bg-white border border-amber-300 rounded-xl font-black text-amber-950 focus:outline-none focus:border-amber-500 tabular-nums"
                    />
                    <div className="flex items-center gap-1">
                      {[5, 10, 20, 30].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setStockCount(String(preset));
                            setIsAvailable(true);
                          }}
                          className="px-2 py-1 bg-white hover:bg-amber-100 border border-amber-200 rounded-lg text-[10px] font-bold text-amber-900 cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-900 leading-relaxed">
                    เมื่อลูกค้าหรือแอดมินสั่งเมนูนี้ ระบบจะตัดสต๊อกให้อัตโนมัติ และหากเหลือ <strong>0 ที่</strong> ระบบจะ<strong>ปิดสถานะเมนูนี้เป็นสินค้าหมดอัตโนมัติ</strong>
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-stone-600">
                  เปิดใช้งานหากต้องการจำกัดจำนวนจานต่อวัน และให้ระบบปิดเมนูอัตโนมัติทันทีเมื่อสต๊อกหมด
                </p>
              )}
            </div>

            {/* Switches: Availability & Published */}
            <div className="space-y-2 pt-2 border-t border-stone-100">
              {/* เปิด/ปิดการขาย */}
              <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200">
                <div>
                  <div className="font-bold text-stone-800">เปิด/ปิดการขาย</div>
                  <div className="text-[11px] text-stone-500">
                    {trackStock && Math.max(0, Math.floor(Number(stockCount) || 0)) <= 0
                      ? 'สต๊อกคงเหลือ 0 ที่ — กรุณาเพิ่มจำนวนสต๊อกด้านบนเพื่อเปิดขาย'
                      : isAvailable
                      ? 'พร้อมขาย ลูกค้าสามารถสั่งได้'
                      : 'สินค้าหมด หน้าเว็บลูกค้าจะขึ้น "สินค้าหมด" และกดสั่งไม่ได้'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={trackStock && Math.max(0, Math.floor(Number(stockCount) || 0)) <= 0}
                  onClick={() => setIsAvailable(!isAvailable)}
                  className={`px-3 py-1 rounded-full font-bold text-xs disabled:opacity-50 ${
                    isAvailable && !(trackStock && Math.max(0, Math.floor(Number(stockCount) || 0)) <= 0)
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-rose-100 text-rose-800 border border-rose-300'
                  }`}
                >
                  {isAvailable && !(trackStock && Math.max(0, Math.floor(Number(stockCount) || 0)) <= 0)
                    ? '🟢 พร้อมขาย'
                    : '🔴 สินค้าหมด'}
                </button>
              </div>

              {/* แสดงบนหน้าเว็บ */}
              <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200">
                <div>
                  <div className="font-bold text-stone-800">แสดงบนหน้าเว็บลูกค้า</div>
                  <div className="text-[11px] text-stone-500">
                    {isPublished ? 'แสดงให้ลูกค้าเห็น' : 'ซ่อนไว้ (ไม่แสดงบนเว็บ)'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPublished(!isPublished)}
                  className={`px-3 py-1 rounded-lg font-semibold text-xs ${
                    isPublished
                      ? 'bg-stone-200 text-stone-800'
                      : 'bg-stone-100 text-stone-400 line-through'
                  }`}
                >
                  {isPublished ? 'แสดง' : 'ซ่อน'}
                </button>
              </div>

              {/* แนะนำบนหน้าเว็บ & เมนูมาใหม่ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsRecommended((prev) => !prev)}
                  className={`flex items-center justify-between p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    isRecommended
                      ? 'bg-amber-50 border-amber-400 text-amber-950 shadow-2xs'
                      : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-amber-50/40'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Star
                      className={`w-4 h-4 shrink-0 ${
                        isRecommended ? 'fill-amber-500 text-amber-600' : 'text-stone-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-xs truncate">⭐ เมนูแนะนำ</div>
                      <div className="text-[10px] text-stone-500 truncate">
                        {isRecommended ? 'แสดงในแถบแนะนำหน้าเว็บ' : 'แตะเพื่อตั้งเป็นแนะนำ'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                      isRecommended
                        ? 'bg-amber-500 text-white'
                        : 'bg-stone-200 text-stone-600'
                    }`}
                  >
                    {isRecommended ? '✓ เปิด' : 'ปิด'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsNewMenu((prev) => !prev)}
                  className={`flex items-center justify-between p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    isNewMenu
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-950 shadow-2xs'
                      : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-emerald-50/40'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles
                      className={`w-4 h-4 shrink-0 ${
                        isNewMenu ? 'text-emerald-600' : 'text-stone-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-xs truncate">✨ เมนูมาใหม่</div>
                      <div className="text-[10px] text-stone-500 truncate">
                        {isNewMenu ? 'ติดป้ายเมนูมาใหม่หน้าเว็บ' : 'แตะเพื่อติดป้ายมาใหม่'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                      isNewMenu
                        ? 'bg-emerald-600 text-white'
                        : 'bg-stone-200 text-stone-600'
                    }`}
                  >
                    {isNewMenu ? '✓ เปิด' : 'ปิด'}
                  </span>
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-3 flex gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="flex-1 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl transition"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-2 py-3 bg-red-600 hover:bg-red-700 active:scale-98 disabled:bg-stone-300 text-white font-extrabold rounded-xl transition shadow-sm flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{submitStatus || 'กำลังบันทึก...'}</span>
                  </>
                ) : (
                  <span>{isEditing ? '💾 บันทึกการแก้ไข (อัปเดตทับเมนูเดิม)' : '➕ เพิ่มเมนูใหม่'}</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      <ImagePickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onSelect={(url: string) => {
          setImageUrl(url);
          setPreviewUrl(null);
          setSelectedFile(null);
        }}
        currentUrl={imageUrl}
      />
    </>
  );
};
