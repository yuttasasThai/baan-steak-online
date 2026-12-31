import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  Globe,
  HelpCircle,
  Link2,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  PhoneCall,
  QrCode,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  Truck,
  Volume2,
  Zap,
} from 'lucide-react';
import { ShopSettings } from '../types';
import { updateShopSettings } from '../services/menuService';
import { sendTestNotification } from '../services/notificationService';
import { AdminHeroImageManager } from './AdminHeroImageManager';
import { AdminLinkManagerModal } from './AdminLinkManagerModal';
import { PromptPayPaymentModal } from './PromptPayPaymentModal';
import {
  CURRENT_REVISION,
  getExportRunSequence,
  getRevisionFileName,
  incrementExportRunSequence,
} from '../revisionInfo';
import { DEFAULT_SHOP_PREP_MINUTES } from '../utils/orderPrepUtils';
import { audioAlert } from '../utils/audioAlert';
import { normalizePromptPayTarget } from '../utils/promptpayQr';
import { buildShopClosedNotice } from '../utils/thaiDate';

interface AdminShopSettingsProps {
  settings: ShopSettings;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onNavigateToExport?: () => void;
}

export const AdminShopSettings: React.FC<AdminShopSettingsProps> = ({
  settings,
  onNotify,
  onNavigateToExport,
}) => {
  // Store status: Open / Closed & closure overlay messages
  const [isOpen, setIsOpen] = useState<boolean>(settings.isOpen !== false);
  const [regularClosedMessage, setRegularClosedMessage] = useState<string>(
    settings.regularClosedMessage || 'ร้านปิดทุกวันอังคารและวันเสาร์'
  );
  const [holidayClosedEnabled, setHolidayClosedEnabled] = useState<boolean>(
    Boolean(settings.holidayClosedEnabled)
  );
  const [holidayClosedTitle, setHolidayClosedTitle] = useState<string>(
    settings.holidayClosedTitle || 'ประกาศหยุดร้านช่วงเทศกาล'
  );
  const [holidayClosedStartDate, setHolidayClosedStartDate] = useState<string>(
    settings.holidayClosedStartDate || ''
  );
  const [holidayClosedEndDate, setHolidayClosedEndDate] = useState<string>(
    settings.holidayClosedEndDate || ''
  );
  const [holidayReopenDate, setHolidayReopenDate] = useState<string>(
    settings.holidayReopenDate || ''
  );

  // Hide admin button in customer top navigation bar
  const [hideAdminButton, setHideAdminButton] = useState<boolean>(
    Boolean(settings.hideAdminButtonInCustomerView)
  );

  // Link copy state
  const [copiedType, setCopiedType] = useState<'customer' | 'admin' | null>(null);

  // Link & QR Generator Modal state
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkModalInitialTab, setLinkModalInitialTab] = useState<'admin' | 'user'>('user');

  // Store phone
  const [phone, setPhone] = useState(settings.phone || '085-045-1606');

  // LINE OA Settings
  const [lineEnabled, setLineEnabled] = useState<boolean>(settings.lineEnabled !== false);
  const [lineName, setLineName] = useState(
    settings.lineName || settings.lineOaName || 'บ้าน สเต็กออนไลน์'
  );
  const [lineUrl, setLineUrl] = useState(
    settings.lineUrl || 'https://line.me/ti/p/~0850451606'
  );
  const [lineId, setLineId] = useState(settings.lineId || '@baansteak');

  // LINE Official Account & Webhook Notification Settings (Replacing deprecated LINE Notify)
  const [lineNotifyEnabled, setLineNotifyEnabled] = useState<boolean>(
    Boolean(settings.lineNotifyEnabled)
  );
  const [activeNotifyTab, setActiveNotifyTab] = useState<'line_oa' | 'webhook' | 'legacy_notify'>(
    settings.lineChannelAccessToken
      ? 'line_oa'
      : settings.webhookUrl
      ? 'webhook'
      : settings.lineNotifyToken
      ? 'legacy_notify'
      : 'line_oa'
  );
  // LINE Official Account (Messaging API)
  const [lineChannelAccessToken, setLineChannelAccessToken] = useState<string>(
    settings.lineChannelAccessToken || ''
  );
  const [lineDestinationId, setLineDestinationId] = useState<string>(
    settings.lineDestinationId || ''
  );
  const [showChannelTokenText, setShowChannelTokenText] = useState(false);
  const [showOaGuide, setShowOaGuide] = useState(false);

  // Webhook URL (Discord, Telegram, Google Apps Script, Make)
  const [webhookUrl, setWebhookUrl] = useState<string>(
    settings.webhookUrl || ''
  );
  const [showWebhookGuide, setShowWebhookGuide] = useState(false);

  // Legacy LINE Notify Token (Sunsetting March 31, 2025)
  const [lineNotifyToken, setLineNotifyToken] = useState<string>(
    settings.lineNotifyToken || ''
  );
  const [showTokenGuide, setShowTokenGuide] = useState(false);
  const [showTokenText, setShowTokenText] = useState(false);

  const [lineNotifySendOnCreate, setLineNotifySendOnCreate] = useState<boolean>(
    settings.lineNotifySendOnCreate !== false
  );
  const [isTestingNotification, setIsTestingNotification] = useState(false);

  // GPS Coordinates (พิกัด บ้านสเต็กออนไลน์ ประยูรพืชผล อ.ชุมแพ จ.ขอนแก่น 40130)
  const [shopLatitude, setShopLatitude] = useState<string>(
    settings.shopLatitude?.toString() || '16.5373606'
  );
  const [shopLongitude, setShopLongitude] = useState<string>(
    settings.shopLongitude?.toString() || '102.102266'
  );

  // Kitchen standard prep time (minutes)
  const [defaultPrepTimeMinutes, setDefaultPrepTimeMinutes] = useState<string>(
    String(settings.defaultPrepTimeMinutes || DEFAULT_SHOP_PREP_MINUTES)
  );

  // PromptPay & Bank Transfer settings
  const [promptPayNumber, setPromptPayNumber] = useState<string>(settings.promptPayNumber || '');
  const [bankName, setBankName] = useState<string>(settings.bankName || '');
  const [bankAccountNumber, setBankAccountNumber] = useState<string>(settings.bankAccountNumber || '');
  const [bankAccountName, setBankAccountName] = useState<string>(settings.bankAccountName || '');
  const [paymentGatewayMode, setPaymentGatewayMode] = useState<'auto' | 'omise_promptpay' | 'promptpay_qr'>(
    settings.paymentGatewayMode || 'auto'
  );
  const [isQrPreviewOpen, setIsQrPreviewOpen] = useState(false);
  const [exportRunSeq, setExportRunSeq] = useState(() => getExportRunSequence());
  const [gatewayEnvStatus, setGatewayEnvStatus] = useState<{
    omiseConfigured: boolean;
    isOmiseTestMode: boolean;
    slipVerifyConfigured: boolean;
    slipVerifyProvider: 'slipok' | 'thunder' | null;
    slipOkKeyPresent?: boolean;
    slipOkUrlPresent?: boolean;
    slipOkPartialMissing?: boolean;
    webhookConfigured: boolean;
    webhookEndpointPath: string;
  } | null>(null);
  const [gatewayCheckState, setGatewayCheckState] = useState<
    'loading' | 'ok' | 'no_backend' | 'server_error'
  >('loading');

  const fetchGatewayConfigStatus = async (showToast = false) => {
    setGatewayCheckState('loading');
    try {
      const r = await fetch(`/api/payments/gateway-config?t=${Date.now()}`, {
        cache: 'no-store',
      });
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      if (!r.ok) {
        setGatewayCheckState(r.status === 404 ? 'no_backend' : 'server_error');
        if (showToast) {
          onNotify(
            r.status === 404
              ? 'ยังไม่พบ /api บน Vercel กรุณาอัปโหลด api/index.ts, api/_apiRoutes.ts และ vercel.json'
              : `Server API ตอบกลับรหัส ${r.status} กรุณาตรวจสอบ Vercel Function Logs`,
            'error'
          );
        }
        return;
      }
      if (!ct.includes('application/json')) {
        setGatewayCheckState('no_backend');
        if (showToast) {
          onNotify(
            'Vercel ยังส่งหน้าเว็บแทน API — กรุณาอัปโหลด vercel.json, api/index.ts และ api/_apiRoutes.ts ล่าสุดขึ้น GitHub',
            'error'
          );
        }
        return;
      }
      const data = await r.json();
      if (data?.success) {
        setGatewayEnvStatus(data);
        setGatewayCheckState('ok');
        if (showToast) {
          onNotify(
            data.slipVerifyConfigured
              ? `🟢 เชื่อมต่อระบบตรวจสลิป (${data.slipVerifyProvider}) สำเร็จแล้ว!`
              : 'API ทำงานแล้ว แต่ยังไม่พบคีย์ SLIPOK_API_KEY / SLIPOK_API_URL บน Production (ลองตรวจและกด Redeploy)',
            data.slipVerifyConfigured ? 'success' : 'info'
          );
        }
      } else {
        setGatewayCheckState('server_error');
      }
    } catch {
      setGatewayCheckState('no_backend');
      if (showToast) {
        onNotify('ไม่สามารถเชื่อมต่อ /api/payments/gateway-config ได้', 'error');
      }
    }
  };

  useEffect(() => {
    void fetchGatewayConfigStatus(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof settings.shopLatitude === 'number' && !isNaN(settings.shopLatitude)) {
      setShopLatitude(settings.shopLatitude.toString());
    }
    if (typeof settings.shopLongitude === 'number' && !isNaN(settings.shopLongitude)) {
      setShopLongitude(settings.shopLongitude.toString());
    }
    if (typeof settings.defaultPrepTimeMinutes === 'number' && settings.defaultPrepTimeMinutes > 0) {
      setDefaultPrepTimeMinutes(String(settings.defaultPrepTimeMinutes));
    }
    setPromptPayNumber(settings.promptPayNumber || '');
    setBankName(settings.bankName || '');
    setBankAccountNumber(settings.bankAccountNumber || '');
    setBankAccountName(settings.bankAccountName || '');
    setPaymentGatewayMode(settings.paymentGatewayMode || 'auto');
  }, [
    settings.shopLatitude,
    settings.shopLongitude,
    settings.defaultPrepTimeMinutes,
    settings.promptPayNumber,
    settings.bankName,
    settings.bankAccountNumber,
    settings.bankAccountName,
    settings.paymentGatewayMode,
  ]);

  useEffect(() => {
    setIsOpen(settings.isOpen !== false);
  }, [settings.isOpen]);

  useEffect(() => {
    setRegularClosedMessage(settings.regularClosedMessage || 'ร้านปิดทุกวันอังคารและวันเสาร์');
    setHolidayClosedEnabled(Boolean(settings.holidayClosedEnabled));
    setHolidayClosedTitle(settings.holidayClosedTitle || 'ประกาศหยุดร้านช่วงเทศกาล');
    setHolidayClosedStartDate(settings.holidayClosedStartDate || '');
    setHolidayClosedEndDate(settings.holidayClosedEndDate || '');
    setHolidayReopenDate(settings.holidayReopenDate || '');
  }, [
    settings.regularClosedMessage,
    settings.holidayClosedEnabled,
    settings.holidayClosedTitle,
    settings.holidayClosedStartDate,
    settings.holidayClosedEndDate,
    settings.holidayReopenDate,
  ]);

  const [isSaving, setIsSaving] = useState(false);
  const [isSavingClosure, setIsSavingClosure] = useState(false);
  const [closureSavedJustNow, setClosureSavedJustNow] = useState(false);

  const buildSanitizedClosurePayload = () => ({
    regularClosedMessage:
      (regularClosedMessage.trim() || 'ร้านปิดทุกวันอังคารและวันเสาร์').slice(0, 200),
    holidayClosedEnabled,
    holidayClosedTitle:
      (holidayClosedTitle.trim() || 'ประกาศหยุดร้านช่วงเทศกาล').slice(0, 160),
    holidayClosedStartDate: holidayClosedStartDate.trim().slice(0, 20),
    holidayClosedEndDate: holidayClosedEndDate.trim().slice(0, 20),
    holidayReopenDate: holidayReopenDate.trim().slice(0, 20),
  });

  const savedRegularMsg = settings.regularClosedMessage || 'ร้านปิดทุกวันอังคารและวันเสาร์';
  const savedHolidayEnabled = Boolean(settings.holidayClosedEnabled);
  const savedHolidayTitle = settings.holidayClosedTitle || 'ประกาศหยุดร้านช่วงเทศกาล';
  const savedStartDate = settings.holidayClosedStartDate || '';
  const savedEndDate = settings.holidayClosedEndDate || '';
  const savedReopenDate = settings.holidayReopenDate || '';

  const isClosureDirty =
    regularClosedMessage !== savedRegularMsg ||
    holidayClosedEnabled !== savedHolidayEnabled ||
    holidayClosedTitle !== savedHolidayTitle ||
    holidayClosedStartDate !== savedStartDate ||
    holidayClosedEndDate !== savedEndDate ||
    holidayReopenDate !== savedReopenDate;

  // Save closure message & holiday dates directly to Firestore
  const handleSaveClosureSettings = async (overrideIsOpen?: boolean) => {
    setIsSavingClosure(true);
    try {
      const payload = buildSanitizedClosurePayload();
      if (
        payload.holidayClosedEnabled &&
        payload.holidayClosedStartDate &&
        payload.holidayClosedEndDate &&
        payload.holidayClosedEndDate < payload.holidayClosedStartDate
      ) {
        onNotify('วันที่สิ้นสุดการหยุดต้องไม่ก่อนวันที่เริ่มหยุด', 'error');
        setIsSavingClosure(false);
        return;
      }

      const finalIsOpen = typeof overrideIsOpen === 'boolean' ? overrideIsOpen : isOpen;
      await updateShopSettings({
        ...payload,
        ...(typeof overrideIsOpen === 'boolean' ? { isOpen: overrideIsOpen } : {}),
      });
      if (typeof overrideIsOpen === 'boolean') {
        setIsOpen(overrideIsOpen);
      }
      setClosureSavedJustNow(true);
      setTimeout(() => setClosureSavedJustNow(false), 3500);

      if (finalIsOpen && payload.holidayClosedEnabled) {
        onNotify(
          '✅ บันทึกข้อความหยุดร้านช่วงเทศกาลเรียบร้อย (จะแสดงทับภาพหน้าปกเมื่อกดปุ่ม "ร้านปิด")',
          'success'
        );
      } else if (!finalIsOpen) {
        onNotify('✅ บันทึกข้อความปิดร้านและแสดงบนหน้าเว็บเรียบร้อยแล้ว', 'success');
      } else {
        onNotify('✅ บันทึกข้อความวันหยุดประจำเรียบร้อยแล้ว', 'success');
      }
    } catch (err) {
      console.error('Save closure settings error:', err);
      const errMsg = err instanceof Error ? err.message : '';
      onNotify(
        errMsg.includes('Quota')
          ? 'โควตาฐานข้อมูลเต็มชั่วคราว กรุณาลองใหม่พรุ่งนี้'
          : 'เกิดข้อผิดพลาดในการบันทึกข้อความปิดร้าน กรุณาลองใหม่อีกครั้ง',
        'error'
      );
    } finally {
      setIsSavingClosure(false);
    }
  };

  // Quick toggle store status directly (also persists current closure draft so edits are never lost)
  const handleQuickToggleStore = async (newStatus: boolean) => {
    try {
      setIsOpen(newStatus);
      await updateShopSettings({
        isOpen: newStatus,
        ...buildSanitizedClosurePayload(),
      });
      if (newStatus) {
        onNotify('🟢 เปิดร้านเรียบร้อย (ลูกค้าสามารถสั่งอาหารได้แล้ว)', 'success');
      } else {
        onNotify('🔴 ปิดร้านเรียบร้อย (แสดงข้อความแจ้งปิดร้านทับภาพหน้าปกแล้ว)', 'info');
      }
    } catch (err) {
      onNotify('ไม่สามารถเปลี่ยนสถานะร้านได้', 'error');
    }
  };

  // Test sending notification via LINE OA, Webhook, or LINE Notify
  const handleTestNotification = async () => {
    const hasOa = Boolean(lineChannelAccessToken.trim() && lineDestinationId.trim());
    const hasWebhook = Boolean(webhookUrl.trim());
    const hasNotify = Boolean(lineNotifyToken.trim());

    if (!hasOa && !hasWebhook && !hasNotify) {
      onNotify('กรุณาระบุ Channel Access Token + Destination ID ของ LINE OA หรือ Webhook URL ก่อนกดทดสอบ', 'error');
      return;
    }
    try {
      setIsTestingNotification(true);
      onNotify('กำลังส่งข้อความทดสอบแจ้งเตือน...', 'info');
      const res = await sendTestNotification({
        channelAccessToken: lineChannelAccessToken.trim(),
        destinationId: lineDestinationId.trim(),
        webhookUrl: webhookUrl.trim(),
        lineNotifyToken: lineNotifyToken.trim(),
        shopName: settings.name || 'บ้าน สเต็กออนไลน์',
      });
      if (res.success) {
        onNotify(res.message || '✅ เชื่อมต่อและส่งข้อความทดสอบสำเร็จเรียบร้อย!', 'success');
      } else {
        onNotify(`❌ ${res.error || 'ส่งข้อความทดสอบไม่สำเร็จ'}`, 'error');
      }
    } catch (err: unknown) {
      const errText = err instanceof Error ? err.message : String(err);
      onNotify(`เกิดข้อผิดพลาดในการทดสอบ: ${errText}`, 'error');
    } finally {
      setIsTestingNotification(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const lat = parseFloat(shopLatitude);
      const lng = parseFloat(shopLongitude);
      if (isNaN(lat) || isNaN(lng)) {
        onNotify('กรุณาระบุพิกัด Latitude และ Longitude เป็นตัวเลขที่ถูกต้อง', 'error');
        setIsSaving(false);
        return;
      }

      const parsedPrepDefault = Math.max(
        1,
        Math.min(120, Math.round(Number(defaultPrepTimeMinutes) || DEFAULT_SHOP_PREP_MINUTES))
      );

      await updateShopSettings({
        isOpen,
        phone: phone.trim() || '085-045-1606',
        lineName: lineName.trim() || 'บ้าน สเต็กออนไลน์',
        lineOaName: lineName.trim() || 'บ้าน สเต็กออนไลน์',
        lineUrl: lineUrl.trim() || 'https://line.me/ti/p/~0850451606',
        lineId: lineId.trim(),
        lineEnabled,
        shopLatitude: lat,
        shopLongitude: lng,
        hideAdminButtonInCustomerView: hideAdminButton,
        lineNotifyEnabled,
        notificationProvider: activeNotifyTab === 'legacy_notify' ? 'line_notify' : activeNotifyTab,
        lineChannelAccessToken: lineChannelAccessToken.trim(),
        lineDestinationId: lineDestinationId.trim(),
        webhookUrl: webhookUrl.trim(),
        lineNotifyToken: lineNotifyToken.trim(),
        lineNotifySendOnCreate,
        defaultPrepTimeMinutes: parsedPrepDefault,
        promptPayNumber: promptPayNumber.trim(),
        bankName: bankName.trim(),
        bankAccountNumber: bankAccountNumber.trim(),
        bankAccountName: bankAccountName.trim(),
        paymentGatewayMode,
        ...buildSanitizedClosurePayload(),
      });

      onNotify('บันทึกการตั้งค่าร้าน, LINE Official Account และระบบแจ้งเตือนเรียบร้อยแล้ว', 'success');
    } catch (err) {
      console.error('Save error:', err);
      onNotify('เกิดข้อผิดพลาดในการบันทึกข้อมูล กรุณาลองใหม่อีกครั้ง', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyLink = async (url: string, type: 'customer' | 'admin') => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedType(type);
      onNotify(
        type === 'customer'
          ? '📋 คัดลอกลิงก์สำหรับลูกค้าเรียบร้อยแล้ว พร้อมส่งให้ลูกค้าสั่งอาหารได้เลย'
          : '📋 คัดลอกลิงก์ Admin หลังร้านเรียบร้อยแล้ว แนะนำให้บุ๊กมาร์กไว้สำหรับร้านค้า',
        'success'
      );
      setTimeout(() => setCopiedType(null), 3000);
    } catch {
      onNotify('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกจากกล่องข้อความ', 'info');
    }
  };

  // Convert private dev URL (ais-dev-*) to public shared URL (ais-pre-*) automatically
  const currentOrigin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://ais-pre-jhw4ercvam7jfd7tgqjxkr-954826957106.asia-east1.run.app';

  const publishedOrigin = currentOrigin.includes('ais-dev-')
    ? currentOrigin.replace('ais-dev-', 'ais-pre-')
    : currentOrigin;

  const customerUrl = `${publishedOrigin}/`;
  const adminUrl = `${publishedOrigin}/admin`;
  const adminHashUrl = `${publishedOrigin}/#admin`;

  return (
    <div className="space-y-5 text-stone-900 max-w-2xl mx-auto">
      {/* Header Card */}
      <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-stone-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-red-600" />
            <span>ตั้งค่าร้านค้า & LINE OA</span>
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            จัดการสถานะเปิด/ปิดร้าน, ลิงก์แชร์ลูกค้า/แอดมิน, ช่องทาง LINE OA, เบอร์โทร และพิกัดร้าน
          </p>
        </div>
      </div>

      {/* 0. ลิงก์ระบบแยกสำหรับลูกค้า และ ร้านค้า (Publish Links) */}
      <div className="bg-white rounded-2xl p-5 border-2 border-red-100 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2 text-sm font-black text-stone-900">
            <Link2 className="w-4 h-4 text-red-600" />
            <span>🔗 ลิงก์แชร์และใช้งาน (แยกลิงก์ลูกค้า และ ลิงก์ร้านค้า)</span>
          </div>
          <span className="px-2.5 py-0.5 bg-red-50 text-red-700 rounded-full text-[11px] font-bold border border-red-200">
            ใช้งานแยกกันได้ทันที
          </span>
        </div>

        {/* Interactive Link & QR Generator Modal Trigger Banner */}
        <div className="bg-gradient-to-r from-red-50 via-rose-50 to-amber-50 border border-red-200 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shadow-2xs">
          <div className="space-y-0.5">
            <div className="font-extrabold text-xs sm:text-sm text-stone-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-red-600" />
              <span>ตัวสร้างลิงก์สำหรับ Admin และ ลิงก์สำหรับลูกค้า (User Link)</span>
            </div>
            <div className="text-[11px] text-stone-600">
              สร้างลิงก์เฉพาะเจาะจง (ระบุเลขโต๊ะ, เดลิเวอรี่, หรือนัดรับ) พร้อม QR Code คมชัดและปุ่มแชร์เข้า LINE 1 คลิก
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLinkModalInitialTab('admin');
                setIsLinkModalOpen(true);
              }}
              className="flex-1 sm:flex-none px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>สร้างลิงก์ Admin</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLinkModalInitialTab('user');
                setIsLinkModalOpen(true);
              }}
              className="flex-1 sm:flex-none px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs active:scale-95"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>สร้างลิงก์สำหรับลูกค้า (User Link)</span>
            </button>
          </div>
        </div>

        <div className="p-3 bg-amber-50 rounded-xl border border-amber-300 text-xs text-amber-950 space-y-1">
          <div className="font-black text-amber-900 flex items-center gap-1.5">
            <span>📢 คำแนะนำสำหรับการใช้งานลิงก์จริง:</span>
          </div>
          <p className="leading-relaxed">
            1. <strong>ต้องกดปุ่ม "Publish" (มุมขวาบนของ AI Studio) เสมอ</strong> เมื่อมีการแก้ไขหรือพัฒนาฟีเจอร์ใหม่ เพื่อให้ระบบอัปเดตโค้ดล่าสุดขึ้นสู่ลิงก์สาธารณะ
          </p>
          <p className="leading-relaxed">
            2. ลิงก์สาธารณะที่ลูกค้าและเครื่องภายนอกเข้าได้ คือลิงก์ที่ขึ้นต้นด้วย <strong>ais-pre-</strong> (ด้านล่างนี้) ส่วนลิงก์ที่ขึ้นต้นด้วย <em>ais-dev-</em> จะเป็นลิงก์ส่วนตัวของห้องนักพัฒนาเท่านั้น
          </p>
        </div>

        <p className="text-xs text-stone-600 leading-relaxed">
          ท่านสามารถคัดลอกลิงก์ที่ระบบสร้างให้ด้านล่าง เพื่อนำไปแชร์ให้ลูกค้าและบุ๊กมาร์กสำหรับทางร้านได้เลยครับ:
        </p>

        {/* 1. ลิงก์สำหรับลูกค้า */}
        <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-emerald-900 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-700" />
              <span>1. ลิงก์สำหรับลูกค้า (หน้าสั่งอาหาร)</span>
            </span>
            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-300">
              สำหรับแชร์ให้ลูกค้า
            </span>
          </div>
          <div className="flex items-center gap-1.5 w-full min-w-0">
            <input
              type="text"
              readOnly
              value={customerUrl}
              className="w-full min-w-0 flex-1 px-3 py-2 bg-white border border-emerald-300 rounded-xl text-xs font-mono text-stone-700 select-all focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleCopyLink(customerUrl, 'customer')}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs shrink-0 cursor-pointer"
            >
              {copiedType === 'customer' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-white" />
                  <span>คัดลอกแล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>คัดลอกลิงก์</span>
                </>
              )}
            </button>
            <a
              href={customerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 bg-white hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-xl transition shrink-0"
              title="เปิดดูหน้าลูกค้าในแท็บใหม่"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <p className="text-[11px] text-emerald-800 leading-relaxed">
            💡 นำลิงก์นี้ไปแปะใน <strong>LINE OA</strong>, <strong>Facebook</strong>, โพสต์โซเชียล หรือทำ <strong>QR Code หน้าร้าน</strong> ลูกค้าจะเข้าสู่หน้าสั่งอาหารโดยตรง
          </p>
        </div>

        {/* 2. ลิงก์สำหรับทางร้าน / Admin */}
        <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-stone-900 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-red-600" />
              <span>2. ลิงก์เฉพาะทางร้าน / Admin (ระบบหลังร้าน)</span>
            </span>
            <span className="text-[10px] bg-red-100 text-red-800 font-bold px-2 py-0.5 rounded-full border border-red-200">
              สำหรับเจ้าของร้าน
            </span>
          </div>

          {/* ลิงก์หลัก /admin */}
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-stone-600">ลิงก์หลัก (แบบ URL สวยงาม):</div>
            <div className="flex items-center gap-1.5 w-full min-w-0">
              <input
                type="text"
                readOnly
                value={adminUrl}
                className="w-full min-w-0 flex-1 px-3 py-2 bg-white border border-stone-300 rounded-xl text-xs font-mono text-stone-700 select-all focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleCopyLink(adminUrl, 'admin')}
                className="px-3 py-2 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-xs shrink-0 cursor-pointer"
              >
                {copiedType === 'admin' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-white" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>คัดลอกลิงก์</span>
                  </>
                )}
              </button>
              <a
                href={adminUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 rounded-xl transition shrink-0"
                title="เปิดหน้าร้านค้าในแท็บใหม่"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* ลิงก์สำรอง /#admin */}
          <div className="space-y-1 pt-1 border-t border-stone-200">
            <div className="text-[11px] font-bold text-stone-600">
              ลิงก์สำรอง (แบบ Hash <code>/#admin</code> เปิดได้ 100% บนมือถือทุกรุ่นและเบราว์เซอร์ LINE):
            </div>
            <div className="flex items-center gap-1.5 w-full min-w-0">
              <input
                type="text"
                readOnly
                value={adminHashUrl}
                className="w-full min-w-0 flex-1 px-3 py-1.5 bg-white border border-stone-300 rounded-xl text-xs font-mono text-stone-700 select-all focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleCopyLink(adminHashUrl, 'admin')}
                className="px-2.5 py-1.5 bg-stone-800 hover:bg-stone-900 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>คัดลอกลิงก์สำรอง</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-stone-600 leading-relaxed">
            🔒 บันทึกหรือบุ๊กมาร์ก (Bookmark) หน้านี้ไว้ในมือถือเพื่อเปิดดูออเดอร์ใหม่แบบ Real-time, เปลี่ยนสถานะอาหาร, เปิด/ปิดร้าน และดูยอดขาย
          </p>
        </div>

        {/* 3. ตัวเลือกซ่อนปุ่ม Admin บนหน้าลูกค้า */}
        <div className="pt-2 border-t border-stone-100">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={hideAdminButton}
              onChange={(e) => setHideAdminButton(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded-md text-red-600 border-stone-300 focus:ring-red-500 cursor-pointer"
            />
            <div className="text-xs">
              <span className="font-bold text-stone-800">
                ซ่อนปุ่ม "ระบบ Admin" บนแถบด้านบนของหน้าเว็บลูกค้า
              </span>
              <p className="text-[11px] text-stone-500 leading-relaxed mt-0.5">
                (เมื่อติ๊กเลือก ลูกค้าที่เข้าเว็บจะไม่เห็นปุ่มเข้าระบบหลังร้านเลย ช่วยให้หน้าเว็บเป็นหน้าสั่งอาหารของลูกค้า 100% โดยทางร้านจะเข้าจัดการร้านผ่านลิงก์ <code>/admin</code> เท่านั้น)
              </p>
            </div>
          </label>
        </div>
      </div>

      {/* 0.5. ส่งออก Source Code สำหรับ GitHub และ Vercel บนมือถือ Android */}
      <div className="bg-gradient-to-r from-stone-900 to-stone-800 rounded-2xl p-5 text-white shadow-sm space-y-3.5 border border-stone-700">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-red-600 flex items-center justify-center">
              <FileArchive className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-sm font-black flex items-center gap-1.5">
                <span>ดาวน์โหลด Source Code (ZIP สำหรับ GitHub & Vercel)</span>
              </div>
              <p className="text-[11px] text-stone-300">
                รองรับการอัปโหลดด้วยมือถือ Android 100% มีไฟล์ <code>vercel.json</code> พร้อมคู่มือ
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 bg-red-600/60 rounded-full text-[10px] font-black border border-red-400">
            {CURRENT_REVISION.revisionCode}
          </span>
        </div>

        <div className="p-3 bg-stone-800/90 rounded-xl border border-stone-700 text-xs text-stone-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="space-y-0.5 text-left w-full sm:w-auto">
            <span className="font-bold text-amber-300 flex items-center gap-1">
              <span>🏷️ รันเลข Revision &amp; รอบดาวน์โหลด (#{String(exportRunSeq).padStart(2, '0')}):</span>
            </span>
            <p className="text-[11px] font-mono text-stone-300 truncate max-w-sm">
              {getRevisionFileName(CURRENT_REVISION.revisionCode, { runSeq: exportRunSeq })}
            </p>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                const targetName = getRevisionFileName(CURRENT_REVISION.revisionCode, { runSeq: exportRunSeq });
                const url = `/api/export-source?rev=${encodeURIComponent(CURRENT_REVISION.revisionCode)}&seq=${exportRunSeq}&t=${Date.now()}`;
                const link = document.createElement('a');
                link.href = url;
                link.download = targetName;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                const nextSeq = incrementExportRunSequence();
                setExportRunSeq(nextSeq);
                onNotify(`📥 เริ่มดาวน์โหลด ${targetName} แล้ว (รอบถัดไปจะเป็น r${String(nextSeq).padStart(2, '0')})`, 'success');
              }}
              className="flex-1 sm:flex-initial px-4 py-2 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ดาวน์โหลด ZIP</span>
            </button>
            {onNavigateToExport && (
              <button
                type="button"
                onClick={onNavigateToExport}
                className="px-3 py-2 bg-stone-700 hover:bg-stone-600 text-stone-200 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                ดูคู่มือ & ปรับ Revision
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Hero Image Manager Component */}
      <AdminHeroImageManager settings={settings} onNotify={onNotify} />

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1. Store Open / Closed Status Card */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <div className="flex items-center gap-2 text-sm font-bold text-stone-800">
              <Store className="w-4 h-4 text-red-600" />
              <span>สถานะร้านค้า (เปิด / ปิด)</span>
            </div>
            <div
              className={`px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 ${
                isOpen
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-100 text-rose-800 border border-rose-200'
              }`}
            >
              <span>{isOpen ? '🟢 ร้านเปิด' : '🔴 ร้านปิด'}</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-600 space-y-1">
            <p>
              • <strong>ร้านเปิด:</strong> ลูกค้าสามารถกดสั่งอาหารและสร้างออเดอร์ใหม่ได้ตามปกติ
            </p>
            <p>
              • <strong>ร้านปิด:</strong> หน้าเว็บจะแสดงป้าย "ร้านปิด" และไม่อนุญาตให้สร้างออเดอร์ใหม่ พร้อมข้อความเตือน "ขณะนี้ร้านปิด ยังไม่สามารถสั่งอาหารได้"
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleQuickToggleStore(true)}
              className={`py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition ${
                isOpen
                  ? 'bg-emerald-600 text-white shadow-md ring-2 ring-emerald-400/50'
                  : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-300'
              }`}
            >
              <span className="text-base">🟢</span>
              <span>ร้านเปิด</span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickToggleStore(false)}
              className={`py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition ${
                !isOpen
                  ? 'bg-rose-600 text-white shadow-md ring-2 ring-rose-400/50'
                  : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-300'
              }`}
            >
              <span className="text-base">🔴</span>
              <span>ร้านปิด</span>
            </button>
          </div>

          {/* Regular closed message + Holiday/Festival closure notice settings */}
          <div className="pt-3 border-t border-stone-100 space-y-3">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                ข้อความวันหยุดประจำ (แสดงทับภาพหน้าปกเมื่อกดปิดร้าน)
              </label>
              <input
                type="text"
                value={regularClosedMessage}
                onChange={(e) => setRegularClosedMessage(e.target.value)}
                placeholder="ร้านปิดทุกวันอังคารและวันเสาร์"
                className="w-full px-3 py-2 text-sm bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
              <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                <span className="text-xs sm:text-sm font-black text-amber-950">
                  กำหนดข้อความร้านปิดช่วงเทศกาล (แสดงตำแหน่งเดียวกับข้อความร้านปิด)
                </span>
                <input
                  type="checkbox"
                  checked={holidayClosedEnabled}
                  onChange={(e) => setHolidayClosedEnabled(e.target.checked)}
                  className="w-4 h-4 accent-red-600 cursor-pointer shrink-0"
                />
              </label>

              <div className={`space-y-2.5 ${holidayClosedEnabled ? '' : 'opacity-60'}`}>
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">
                    หัวข้อประกาศหยุดช่วงเทศกาล
                  </label>
                  <input
                    type="text"
                    value={holidayClosedTitle}
                    onChange={(e) => setHolidayClosedTitle(e.target.value)}
                    placeholder="เช่น ร้านหยุดช่วงเทศกาลสงกรานต์"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-amber-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      ร้านหยุด วันที่
                    </label>
                    <input
                      type="date"
                      value={holidayClosedStartDate}
                      onChange={(e) => setHolidayClosedStartDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-amber-300 rounded-xl focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      ถึง วันที่
                    </label>
                    <input
                      type="date"
                      value={holidayClosedEndDate}
                      onChange={(e) => setHolidayClosedEndDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-amber-300 rounded-xl focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      จะเปิดวันที่
                    </label>
                    <input
                      type="date"
                      value={holidayReopenDate}
                      onChange={(e) => setHolidayReopenDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-amber-300 rounded-xl focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Live mini preview of the closed cover overlay box */}
            {(() => {
              const previewNotice = buildShopClosedNotice({
                regularClosedMessage,
                holidayClosedEnabled,
                holidayClosedTitle,
                holidayClosedStartDate,
                holidayClosedEndDate,
                holidayReopenDate,
              });
              return (
                <div className="rounded-2xl border border-stone-300 bg-stone-800 px-4 py-3 text-center text-white space-y-1">
                  <div className="text-[10px] font-bold text-stone-300">
                    ตัวอย่างกล่องข้อความที่จะวางทับภาพหน้าปก (เมื่อกดปุ่มร้านปิด)
                  </div>
                  <div className="text-lg sm:text-xl font-black tracking-tight">
                    {previewNotice.heading}
                  </div>
                  {previewNotice.subline && (
                    <div className="text-xs sm:text-sm font-extrabold text-amber-200">
                      {previewNotice.subline}
                    </div>
                  )}
                  {previewNotice.reopenLine && (
                    <div className="text-xs sm:text-sm font-black text-emerald-300">
                      {previewNotice.reopenLine}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Dedicated Save / OK actions right inside the closure settings card */}
            <div className="space-y-2 pt-1">
              {isOpen && holidayClosedEnabled && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] sm:text-xs font-bold text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    ตอนนี้ร้านยังอยู่ในสถานะ <strong>"ร้านเปิด"</strong> — กดปุ่ม{' '}
                    <strong>"บันทึกและปิดร้าน"</strong> หรือปุ่ม{' '}
                    <strong>"ร้านปิด"</strong> ด้านบน เพื่อให้ข้อความหยุดร้านแสดงทับภาพหน้าปกทันที
                  </span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={isSavingClosure}
                  onClick={() => handleSaveClosureSettings()}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 active:scale-98 disabled:bg-stone-300 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                >
                  {isSavingClosure ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>กำลังบันทึก...</span>
                    </>
                  ) : closureSavedJustNow && !isClosureDirty ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>บันทึกเรียบร้อยแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>บันทึกการตั้งค่า / ตกลง</span>
                    </>
                  )}
                </button>

                {isOpen && (
                  <button
                    type="button"
                    disabled={isSavingClosure}
                    onClick={() => handleSaveClosureSettings(false)}
                    className="py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-black active:scale-98 disabled:bg-stone-300 text-amber-200 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap"
                  >
                    <span>บันทึกและปิดร้าน</span>
                  </button>
                )}
              </div>

              <div className="text-[11px] font-semibold flex items-center justify-between px-1">
                {isClosureDirty ? (
                  <span className="text-amber-700">
                    ● มีการแก้ไขที่ยังไม่บันทึก กรุณากด "บันทึกการตั้งค่า / ตกลง"
                  </span>
                ) : (
                  <span className="text-emerald-700">
                    ✓ ซิงก์กับหน้าเว็บแล้ว ({isOpen ? 'กำลังเปิดร้าน' : 'กำลังแสดงข้อความปิดร้าน'})
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. LINE OA Settings Card */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <div className="flex items-center gap-2 text-sm font-bold text-stone-800">
              <MessageCircle className="w-4 h-4 text-[#06C755]" />
              <span>💬 ตั้งค่า LINE OA</span>
            </div>
            {/* Toggle Show/Hide on Customer website */}
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <span className="text-xs font-semibold text-stone-600">
                {lineEnabled ? 'แสดงปุ่ม LINE' : 'ซ่อนปุ่ม LINE'}
              </span>
              <input
                type="checkbox"
                checked={lineEnabled}
                onChange={(e) => setLineEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#06C755] cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                ชื่อ LINE OA (แสดงบนปุ่มหน้าลูกค้า)
              </label>
              <input
                type="text"
                required
                value={lineName}
                onChange={(e) => setLineName(e.target.value)}
                placeholder="บ้าน สเต็กออนไลน์"
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-sm font-medium focus:outline-none focus:border-[#06C755] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                LINE OA URL (ลิงก์สำหรับกดเพิ่มเพื่อนหรือแชท)
              </label>
              <input
                type="url"
                required
                value={lineUrl}
                onChange={(e) => setLineUrl(e.target.value)}
                placeholder="https://line.me/ti/p/~0850451606"
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-sm font-medium focus:outline-none focus:border-[#06C755] focus:bg-white"
              />
              <p className="text-[11px] text-stone-500 mt-1">
                * เมื่อลูกค้ากดปุ่ม จะเปิดลิงก์ URL นี้จริงทันที
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                LINE OA ID (ข้อมูลเพิ่มเติม)
              </label>
              <input
                type="text"
                value={lineId}
                onChange={(e) => setLineId(e.target.value)}
                placeholder="@baansteak หรือ 0850451606"
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-sm font-medium focus:outline-none focus:border-[#06C755] focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* 2.5 LINE Official Account & Webhook Notification Service Card (Updated for LINE Notify Sunset) */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#06C755] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <span>🔔 แจ้งเตือนออเดอร์เข้าผ่าน LINE OA & Webhook</span>
                  {lineNotifyEnabled && (
                    <span className="flex h-2 w-2 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-stone-500">
                  ส่งข้อความเตือนเข้ามือถือเจ้าของร้านทันทีเมื่อมีลูกค้าสั่งอาหารใหม่
                </p>
              </div>
            </div>

            {/* Toggle Enable/Disable Switch */}
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <span className={`text-xs font-bold ${lineNotifyEnabled ? 'text-[#06C755]' : 'text-stone-400'}`}>
                {lineNotifyEnabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
              </span>
              <input
                type="checkbox"
                checked={lineNotifyEnabled}
                onChange={(e) => setLineNotifyEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#06C755] cursor-pointer"
              />
            </label>
          </div>

          {/* LINE Notify Deprecation Official Announcement Banner */}
          <div className="p-3.5 bg-amber-50/90 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-1.5 leading-relaxed">
            <div className="flex items-center gap-1.5 font-bold text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>ประกาศสำคัญ: บริการ LINE Notify สิ้นสุดการให้บริการ (31 มี.ค. 2568)</span>
            </div>
            <p className="text-[11px] text-amber-900/90">
              ทาง LINE Corporation ประกาศยุติการให้บริการ <strong>LINE Notify</strong> อย่างเป็นทางการ และแนะนำให้เปลี่ยนไปใช้ <strong>LINE Official Account (Messaging API)</strong> หรือช่องทาง <strong>Webhook สากล (Discord / Telegram / Google Apps Script)</strong> ซึ่งระบบบ้านสเต็กได้อัปเกรดรองรับครบถ้วนแล้วครับ
            </p>
          </div>

          {/* Provider Tabs */}
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-100 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveNotifyTab('line_oa')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer ${
                  activeNotifyTab === 'line_oa'
                    ? 'bg-white text-stone-900 shadow-xs border border-stone-200/60'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <span>🟢 LINE OA</span>
                <span className="text-[10px] text-emerald-600 bg-emerald-50 px-1 py-0.2 rounded font-normal">
                  แนะนำ
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveNotifyTab('webhook')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer ${
                  activeNotifyTab === 'webhook'
                    ? 'bg-white text-stone-900 shadow-xs border border-stone-200/60'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <span>🟣 Discord / Webhook</span>
                <span className="text-[10px] text-indigo-600 bg-indigo-50 px-1 py-0.2 rounded font-normal">
                  ฟรี 100%
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveNotifyTab('legacy_notify')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer ${
                  activeNotifyTab === 'legacy_notify'
                    ? 'bg-white text-stone-900 shadow-xs border border-stone-200/60'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <span>🟡 LINE Notify</span>
                <span className="text-[10px] text-stone-500 bg-stone-200 px-1 py-0.2 rounded font-normal">
                  เดิม
                </span>
              </button>
            </div>

            {/* TAB 1: LINE Official Account Messaging API */}
            {activeNotifyTab === 'line_oa' && (
              <div className="space-y-3 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-stone-800">
                      LINE OA Channel Access Token (Long-Lived)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowOaGuide(!showOaGuide)}
                      className="text-[11px] text-[#06C755] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>วิธีตั้งค่า LINE OA ใน 3 นาที</span>
                      {showOaGuide ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>

                  <div className="relative">
                    <input
                      type={showChannelTokenText ? 'text' : 'password'}
                      value={lineChannelAccessToken}
                      onChange={(e) => setLineChannelAccessToken(e.target.value)}
                      placeholder="วาง Channel Access Token ที่นี่ (เช่น eyJhbGci...)"
                      className="w-full pl-3.5 pr-10 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs font-mono text-stone-800 focus:outline-none focus:border-[#06C755] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowChannelTokenText(!showChannelTokenText)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 cursor-pointer"
                      title={showChannelTokenText ? 'ซ่อนรหัส' : 'แสดงรหัส'}
                    >
                      {showChannelTokenText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-800 mb-1">
                    Destination ID (User ID ส่วนตัว หรือ Group ID ของร้าน)
                  </label>
                  <input
                    type="text"
                    value={lineDestinationId}
                    onChange={(e) => setLineDestinationId(e.target.value)}
                    placeholder="เช่น U1a2b3c4d5e6f... (Your user ID ในหน้า LINE Developers)"
                    className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs font-mono text-stone-800 focus:outline-none focus:border-[#06C755] focus:bg-white"
                  />
                  <p className="text-[11px] text-stone-500 mt-1">
                    * เป็น ID ผู้รับข้อความ (ดูได้ในแท็บ Basic settings หัวข้อ <code>Your user ID</code>)
                  </p>
                </div>

                {/* Step by step guide for LINE OA Messaging API */}
                {showOaGuide && (
                  <div className="mt-2.5 p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-xl text-xs text-emerald-950 space-y-2 leading-relaxed">
                    <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <span>📌 ขั้นตอนการเปิดใช้งาน LINE Messaging API (ฟรี 100%):</span>
                    </div>
                    <ol className="list-decimal pl-4 space-y-1.5 text-stone-700">
                      <li>
                        เปิดเว็บ <a href="https://developers.line.biz" target="_blank" rel="noopener noreferrer" className="text-emerald-700 font-bold underline inline-flex items-center gap-0.5">developers.line.biz <ExternalLink className="w-3 h-3 inline" /></a> แล้วกด <strong>"Log in"</strong> ด้วยบัญชี LINE ที่เป็นแอดมิน LINE OA ของร้าน
                      </li>
                      <li>กดสร้าง <strong>Provider</strong> (เช่น <code>บ้านสเต็กออนไลน์</code>)</li>
                      <li>กดสร้าง <strong>Channel</strong> เลือกประเภท <strong>"Messaging API"</strong> (หรือเชื่อมกับบัญชี LINE OA เดิมของร้านได้ทันที)</li>
                      <li>
                        <strong>เอา Token:</strong> ไปที่แท็บ <strong>Messaging API</strong> เลื่อนลงล่างสุดในหัวข้อ <em>Channel access token</em> กดปุ่ม <strong>Issue</strong> เพื่อออก Token แล้วคัดลอกมาวางในช่อง <code>Channel Access Token</code> ด้านบน
                      </li>
                      <li>
                        <strong>เอา User ID:</strong> ไปที่แท็บ <strong>Basic settings</strong> เลื่อนลงมาดูหัวข้อ <em>Your user ID</em> (จะขึ้นต้นด้วย U...) คัดลอกมาวางในช่อง <code>Destination ID</code>
                      </li>
                      <li>
                        <strong>เปิดรับข้อความ:</strong> สแกน QR Code เพื่อเป็นเพื่อนกับ LINE OA ของคุณ และพิมพ์ข้อความทักทายไปในแชท 1 คำ เพื่อเปิดให้บอทส่งข้อความหาคุณได้ เป็นอันเสร็จสิ้น!
                      </li>
                    </ol>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Discord / Universal Webhook */}
            {activeNotifyTab === 'webhook' && (
              <div className="space-y-3 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-stone-800">
                      Webhook URL (Discord, Telegram, Make, Zapier, Google Apps Script)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowWebhookGuide(!showWebhookGuide)}
                      className="text-[11px] text-indigo-600 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>วิธีสร้าง Discord Webhook ใน 10 วินาที</span>
                      {showWebhookGuide ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>

                  <input
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://discord.com/api/webhooks/... หรือ Webhook URL"
                    className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs font-mono text-stone-800 focus:outline-none focus:border-indigo-500 focus:bg-white"
                  />
                  <p className="text-[11px] text-stone-500 mt-1">
                    * แนะนำ <strong>Discord Webhook</strong>: ใช้งานฟรี 100% ไม่มีหมดอายุ และส่งเสียงเตือนเข้าแอป Discord บนมือถือได้ตลอด 24 ชั่วโมง
                  </p>
                </div>

                {/* Discord Guide */}
                {showWebhookGuide && (
                  <div className="mt-2.5 p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-xl text-xs text-indigo-950 space-y-2 leading-relaxed">
                    <div className="font-bold text-indigo-900 flex items-center gap-1.5">
                      <span>🟣 วิธีสร้าง Discord Webhook ส่งแจ้งเตือนฟรีไม่จำกัด:</span>
                    </div>
                    <ol className="list-decimal pl-4 space-y-1.5 text-stone-700">
                      <li>เปิดแอป <strong>Discord</strong> บนคอมพิวเตอร์หรือมือถือ แล้วสร้าง Server ส่วนตัวสำหรับร้าน</li>
                      <li>คลิกรูปเฟืองข้างห้องแชท (Edit Channel) → เลือกเมนู <strong>Integrations</strong></li>
                      <li>กดปุ่ม <strong>Create Webhook</strong> (หรือ Webhooks) ตั้งชื่อว่า <code>บ้านสเต็ก ออเดอร์</code></li>
                      <li>กดปุ่ม <strong>Copy Webhook URL</strong> แล้วนำมาวางในช่องด้านบนนี้</li>
                      <li>ติดตั้งแอป Discord ในมือถือเพื่อรับเสียงเตือนเมื่อมีออเดอร์ใหม่เข้าได้ทันที!</li>
                    </ol>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Legacy LINE Notify */}
            {activeNotifyTab === 'legacy_notify' && (
              <div className="space-y-3 pt-1">
                <div className="p-2.5 bg-stone-100 rounded-xl text-[11px] text-stone-600 border border-stone-200">
                  ⚠️ สำหรับท่านที่ยังมี <strong>LINE Notify Token</strong> เดิมที่เคยออกไว้ก่อนการปิดรับสมัคร Token ใหม่ ยังสามารถใช้ส่งข้อความต่อได้จนถึงวันที่ <strong>31 มีนาคม 2568</strong> ครับ
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-stone-800">
                      LINE Notify Access Token เดิม
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowTokenGuide(!showTokenGuide)}
                      className="text-[11px] text-stone-600 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>ข้อมูล LINE Notify</span>
                      {showTokenGuide ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>

                  <div className="relative">
                    <input
                      type={showTokenText ? 'text' : 'password'}
                      value={lineNotifyToken}
                      onChange={(e) => setLineNotifyToken(e.target.value)}
                      placeholder="วาง LINE Notify Token เดิมที่นี่..."
                      className="w-full pl-3.5 pr-10 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs font-mono text-stone-800 focus:outline-none focus:border-[#06C755] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTokenText(!showTokenText)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 cursor-pointer"
                      title={showTokenText ? 'ซ่อนรหัส' : 'แสดงรหัส'}
                    >
                      {showTokenText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {showTokenGuide && (
                    <div className="mt-2.5 p-3.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-700 space-y-1.5 leading-relaxed">
                      <p>
                        LINE Corporation ประกาศปิดให้บริการ LINE Notify วันที่ 31 มีนาคม 2568 และปิดการออก Token ใหม่แล้ว แนะนำให้เลือกแท็บ <strong>"LINE OA"</strong> หรือ <strong>"Discord / Webhook"</strong> เพื่อความเสถียรในระยะยาวครับ
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Checkbox: send on new order */}
            <div className="pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={lineNotifySendOnCreate}
                  onChange={(e) => setLineNotifySendOnCreate(e.target.checked)}
                  className="w-4 h-4 accent-[#06C755] rounded-md cursor-pointer"
                />
                <span className="text-xs font-semibold text-stone-700">
                  ส่งข้อความแจ้งเตือนทันทีเมื่อมีออเดอร์ใหม่เข้ามา (New Order Received)
                </span>
              </label>
            </div>

            {/* Test Notification Button */}
            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                disabled={
                  isTestingNotification ||
                  (!lineChannelAccessToken.trim() && !webhookUrl.trim() && !lineNotifyToken.trim())
                }
                onClick={handleTestNotification}
                className="px-4 py-2.5 bg-[#06C755] hover:bg-[#05b34c] active:scale-95 disabled:bg-stone-300 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:cursor-not-allowed"
              >
                {isTestingNotification ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>กำลังทดสอบส่งข้อความ...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>🧪 ทดสอบส่งแจ้งเตือนเข้า LINE OA / Webhook</span>
                  </>
                )}
              </button>

              <span className="text-[11px] text-stone-500 text-center sm:text-left">
                (กดเพื่อทดสอบว่า LINE OA หรือ Webhook เชื่อมต่อและส่งข้อความเข้าแชทได้จริง)
              </span>
            </div>
          </div>
        </div>

        {/* 3. Shop Phone Contact Card */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-stone-100 text-sm font-bold text-stone-800">
            <PhoneCall className="w-4 h-4 text-red-600" />
            <span>เบอร์โทรศัพท์ร้าน</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              เบอร์โทรศัพท์ร้าน (แสดงให้ลูกค้าโทรสั่งอาหาร)
            </label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="085-045-1606"
              className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-sm font-medium focus:outline-none focus:border-red-500 focus:bg-white"
            />
            <p className="text-[11px] text-stone-500 mt-1">
              * แสดงเฉพาะเบอร์ 085-045-1606 และปุ่มโทรใช้ tel:0850451606
            </p>
          </div>
        </div>

        {/* 4. Shop GPS Coordinates Card */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-stone-100">
            <div className="flex items-center gap-2 text-sm font-bold text-stone-800">
              <MapPin className="w-4 h-4 text-red-600" />
              <span>พิกัด GPS ร้านค้า (จุดคำนวณระยะทางจัดส่ง)</span>
            </div>
            <a
              href={
                Math.abs(parseFloat(shopLatitude) - 16.5373606) < 0.0001 &&
                Math.abs(parseFloat(shopLongitude) - 102.102266) < 0.0001
                  ? 'https://maps.app.goo.gl/mWeWfq28mnEAXro17'
                  : `https://www.google.com/maps?q=${shopLatitude},${shopLongitude}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>ตรวจดูใน Google Maps</span>
            </a>
          </div>

          <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 leading-relaxed space-y-2">
            <div>
              <strong>คำชี้แจง:</strong> พิกัดนี้คือจุดศูนย์กลางของร้าน (<strong>บ้านสเต็กออนไลน์ ประยูรพืชผล ต.ชุมแพ อ.ชุมแพ จ.ขอนแก่น 40130</strong>) ที่ใช้คำนวณระยะทางจริงไปยัง GPS ของลูกค้า
            </div>
            <button
              type="button"
              onClick={async () => {
                setShopLatitude('16.5373606');
                setShopLongitude('102.102266');
                try {
                  await updateShopSettings({
                    shopLatitude: 16.5373606,
                    shopLongitude: 102.102266,
                  });
                  onNotify('📍 อัปเดตหมุดร้านเป็น "บ้านสเต็กออนไลน์ ประยูรพืชผล (16.5373606, 102.102266)" เรียบร้อยแล้ว', 'success');
                } catch {
                  onNotify('ตั้งค่าพิกัดบนหน้าจอแล้ว กดบันทึกการตั้งค่าเพื่อซิงก์', 'info');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 rounded-lg font-bold text-[11px] transition cursor-pointer shadow-2xs"
            >
              <MapPin className="w-3.5 h-3.5 text-red-600" />
              <span>ใช้หมุดปักร้านล่าสุด (16.5373606, 102.102266)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Latitude (ละติจูดร้าน)
              </label>
              <input
                type="number"
                step="any"
                required
                value={shopLatitude}
                onChange={(e) => setShopLatitude(e.target.value)}
                placeholder="16.5373606"
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-sm font-mono font-medium focus:outline-none focus:border-red-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Longitude (ลองจิจูดร้าน)
              </label>
              <input
                type="number"
                step="any"
                required
                value={shopLongitude}
                onChange={(e) => setShopLongitude(e.target.value)}
                placeholder="102.102266"
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-sm font-mono font-medium focus:outline-none focus:border-red-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* 5. GPS Rate Table Card */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-stone-100 text-sm font-bold text-stone-800">
            <Truck className="w-4 h-4 text-red-600" />
            <span>เกณฑ์คำนวณค่าจัดส่งตามระยะทาง GPS</span>
          </div>

          <div className="divide-y divide-stone-100 text-xs">
            <div className="py-2 flex justify-between items-center font-medium">
              <span>0 - 2 กิโลเมตร</span>
              <span className="font-bold text-emerald-600">ฟรี 0 บาท</span>
            </div>
            <div className="py-2 flex justify-between items-center font-medium">
              <span>มากกว่า 2 - 4 กิโลเมตร</span>
              <span className="font-bold text-stone-900">20 บาท</span>
            </div>
            <div className="py-2 flex justify-between items-center font-medium">
              <span>มากกว่า 4 - 5 กิโลเมตร</span>
              <span className="font-bold text-stone-900">30 บาท</span>
            </div>
            <div className="py-2 flex justify-between items-center font-medium">
              <span>มากกว่า 5 - 6 กิโลเมตร</span>
              <span className="font-bold text-stone-900">40 บาท</span>
            </div>
            <div className="py-2 flex justify-between items-center font-medium">
              <span>มากกว่า 6 - 10 กิโลเมตร</span>
              <span className="font-bold text-stone-900">50 บาท</span>
            </div>
            <div className="py-2 flex justify-between items-center font-medium">
              <span>มากกว่า 10 - 12 กิโลเมตร</span>
              <span className="font-bold text-stone-900">80 บาท</span>
            </div>
            <div className="py-2 flex justify-between items-center font-medium">
              <span>มากกว่า 12 กิโลเมตรขึ้นไป</span>
              <span className="font-bold text-stone-900">100 บาท</span>
            </div>
          </div>
        </div>

        {/* 5.5 Kitchen Service-Speed SLA Settings Card */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between pb-2 border-b border-stone-100">
            <div className="flex items-center gap-2 text-sm font-bold text-stone-800">
              <Clock className="w-4 h-4 text-sky-600" />
              <span>เวลาทำอาหารมาตรฐานของร้าน (Kitchen Service Speed)</span>
            </div>
            <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 tabular-nums">
              {defaultPrepTimeMinutes || DEFAULT_SHOP_PREP_MINUTES} นาที/ออเดอร์
            </span>
          </div>

          <p className="text-xs text-stone-600 leading-relaxed">
            ใช้เป็นเวลาเป้าหมายตั้งต้นสำหรับเมนูอาหารจานหลัก (ส่วนเครื่องดื่ม/สลัด/ของทานเล่น/สปาเก็ตตี้จะปรับอัตโนมัติตามความเหมาะสม หรือกำหนดเวลาเฉพาะรายเมนูได้ในหน้าจัดการเมนู) เพื่อแจ้งเตือนสี 🟢 ทันเวลา / 🟡 ใกล้ครบเวลา / 🔴 ล่าช้า ในหน้าจอครัว
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            {[8, 10, 12, 15, 20].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDefaultPrepTimeMinutes(String(preset))}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  Number(defaultPrepTimeMinutes) === preset
                    ? 'bg-sky-600 text-white border-sky-700 shadow-2xs'
                    : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                }`}
              >
                {preset} นาที{preset === 12 ? ' (มาตรฐาน)' : ''}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 max-w-xs">
            <input
              type="number"
              min="1"
              max="120"
              value={defaultPrepTimeMinutes}
              onChange={(e) => setDefaultPrepTimeMinutes(e.target.value)}
              className="w-28 px-3.5 py-2 bg-stone-50 border border-stone-300 rounded-xl text-sm font-black text-sky-900 focus:outline-none focus:border-sky-500 focus:bg-white tabular-nums"
            />
            <span className="text-xs font-semibold text-stone-600">นาที (ค่าแนะนำ 10-15 นาที)</span>
          </div>
        </div>

        {/* 5.6 PromptPay QR, Payment Gateway & Voice Alert Card */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-100">
            <div className="flex items-center gap-2 text-sm font-bold text-stone-800">
              <CreditCard className="w-4 h-4 text-emerald-600" />
              <span>พร้อมเพย์ QR Code, Payment Gateway &amp; เสียงเงินเข้า</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsQrPreviewOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>ดูตัวอย่าง QR รับเงิน</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  audioAlert.playTransferPaymentReceivedAlert({
                    amount: 350,
                    bypassEnabledCheck: true,
                    dedupKey: `test_${Date.now()}`,
                  });
                  onNotify('🔊 ทดสอบเสียงแจ้งเตือน: "เงินเข้าแล้ว ยอดโอน 350 บาท"', 'success');
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>🔊 ทดสอบเสียง &quot;เงินเข้าแล้ว&quot;</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-stone-600 leading-relaxed">
            ระบบจะสร้าง <strong>QR Code พร้อมเพย์ (แบบกำหนดยอดโอนเองได้)</strong> ให้ลูกค้าสแกนจ่ายทันทีหลังสั่งซื้อ และเมื่อ Payment Gateway ได้รับเงิน หรือกดยืนยันยอดโอน เครื่องร้านจะส่งเสียงพูดทันทีว่า <strong>&quot;เงินเข้าแล้ว ยอดโอน ... บาท&quot;</strong>
          </p>

          {/* Gateway Connection Status Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className={`p-3 rounded-xl border ${normalizePromptPayTarget(promptPayNumber) ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
              <div className="font-black text-stone-900 flex items-center justify-between">
                <span>1. พร้อมเพย์ QR ร้าน</span>
                <span>{normalizePromptPayTarget(promptPayNumber) ? '🟢 พร้อม' : '🟡 รอกรอกเบอร์'}</span>
              </div>
              <p className="text-[11px] text-stone-600 mt-1">
                สร้าง QR พร้อมเพย์จากเบอร์พร้อมเพย์ร้าน (ให้ลูกค้ากรอกยอดโอนเองได้)
              </p>
            </div>

            <div className={`p-3 rounded-xl border ${gatewayEnvStatus?.omiseConfigured ? 'bg-emerald-50 border-emerald-200' : 'bg-stone-50 border-stone-200'}`}>
              <div className="font-black text-stone-900 flex items-center justify-between">
                <span>2. Omise PromptPay</span>
                <span>
                  {gatewayEnvStatus?.omiseConfigured
                    ? gatewayEnvStatus.isOmiseTestMode
                      ? '🟢 Test Mode'
                      : '🟢 Live'
                    : '⚪ ยังไม่เชื่อม'}
                </span>
              </div>
              <p className="text-[11px] text-stone-600 mt-1">
                ตั้งค่า <code className="font-mono bg-white px-1 rounded">OMISE_SECRET_KEY</code> ใน Secrets เพื่อเช็กเงินเข้าอัตโนมัติ 100%
              </p>
            </div>

            <div
              className={`p-3 rounded-xl border ${
                gatewayCheckState === 'no_backend' || gatewayCheckState === 'server_error'
                  ? 'bg-rose-50 border-rose-300'
                  : gatewayEnvStatus?.slipVerifyConfigured
                  ? 'bg-emerald-50 border-emerald-200'
                  : gatewayEnvStatus?.slipOkPartialMissing
                  ? 'bg-amber-50 border-amber-300'
                  : 'bg-stone-50 border-stone-200'
              }`}
            >
              <div className="font-black text-stone-900 flex items-center justify-between gap-1">
                <span>3. ตรวจสลิป (SlipOK/Thunder)</span>
                <span className="shrink-0">
                  {gatewayCheckState === 'loading'
                    ? '⏳ กำลังตรวจ...'
                    : gatewayCheckState === 'no_backend'
                    ? '🔴 ไม่พบ /api'
                    : gatewayCheckState === 'server_error'
                    ? '🔴 API ขัดข้อง'
                    : gatewayEnvStatus?.slipVerifyConfigured
                    ? `🟢 ${gatewayEnvStatus.slipVerifyProvider}`
                    : gatewayEnvStatus?.slipOkPartialMissing
                    ? gatewayEnvStatus.slipOkKeyPresent && !gatewayEnvStatus.slipOkUrlPresent
                      ? '🟡 ขาด URL สาขา'
                      : '🟡 ขาด API Key'
                    : '⚪ ยังไม่พบคีย์'}
                </span>
              </div>
              <p className="text-[11px] text-stone-600 mt-1 leading-relaxed">
                {gatewayCheckState === 'no_backend' ? (
                  <span className="text-rose-800 font-bold">
                    เว็บยังไม่มีฟังก์ชัน <code className="font-mono bg-white px-1 rounded">api/index.ts</code>,{' '}
                    <code className="font-mono bg-white px-1 rounded">api/_apiRoutes.ts</code> หรือ{' '}
                    <code className="font-mono bg-white px-1 rounded">vercel.json</code> บน GitHub
                  </span>
                ) : gatewayCheckState === 'ok' && !gatewayEnvStatus?.slipVerifyConfigured && !gatewayEnvStatus?.slipOkPartialMissing ? (
                  <span className="text-amber-900 font-semibold">
                    API พร้อมแล้ว แต่ยังไม่พบ <code className="font-mono bg-white px-1 rounded">SLIPOK_API_KEY</code> +{' '}
                    <code className="font-mono bg-white px-1 rounded">SLIPOK_API_URL</code> ใน Production (กรุณา Save ให้ถูกช่องแล้วกด{' '}
                    <strong>Redeploy</strong>)
                  </span>
                ) : (
                  <>
                    ตั้งค่า <code className="font-mono bg-white px-1 rounded">SLIPOK_API_KEY</code> +{' '}
                    <code className="font-mono bg-white px-1 rounded">SLIPOK_API_URL</code> (หรือ{' '}
                    <code className="font-mono bg-white px-1 rounded">THUNDER_API_KEY</code>) ใน Vercel → Settings →{' '}
                    <strong>Environment Variables</strong>
                  </>
                )}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-[10px] text-stone-500 font-mono truncate">
                  https://api.slipok.com/api/line/apikey/รหัสสาขา
                </span>
                <button
                  type="button"
                  onClick={() => void fetchGatewayConfigStatus(true)}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-stone-100 border border-stone-300 text-[10px] font-bold text-stone-700 cursor-pointer"
                >
                  <RefreshCw className="w-2.5 h-2.5" />
                  <span>เช็กใหม่</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                เบอร์พร้อมเพย์ / เลขประจำตัวพร้อมเพย์ (สำคัญสำหรับสร้าง QR)
              </label>
              <input
                type="text"
                maxLength={40}
                value={promptPayNumber}
                onChange={(e) => setPromptPayNumber(e.target.value)}
                placeholder="เช่น 0850451606"
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl font-mono font-semibold focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                โหมดการทำงาน QR ชำระเงิน
              </label>
              <select
                value={paymentGatewayMode}
                onChange={(e) => setPaymentGatewayMode(e.target.value as 'auto' | 'omise_promptpay' | 'promptpay_qr')}
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl font-semibold focus:outline-none focus:border-emerald-500 focus:bg-white"
              >
                <option value="auto">อัตโนมัติ (QR พร้อมเพย์ร้าน กำหนดยอดโอนเองได้)</option>
                <option value="omise_promptpay">Omise PromptPay Gateway เท่านั้น (ล็อกยอดอัตโนมัติ)</option>
                <option value="promptpay_qr">PromptPay QR พร้อมเพย์ร้าน (+ ตรวจสลิปถ้าตั้งค่า)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                ชื่อธนาคาร (ถ้ามี)
              </label>
              <input
                type="text"
                maxLength={80}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="เช่น กสิกรไทย / ไทยพาณิชย์ / กรุงไทย"
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl font-medium focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                เลขที่บัญชีธนาคาร
              </label>
              <input
                type="text"
                maxLength={40}
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                placeholder="เช่น 123-4-56789-0"
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl font-mono font-semibold focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-stone-700 mb-1">
                ชื่อบัญชี
              </label>
              <input
                type="text"
                maxLength={120}
                value={bankAccountName}
                onChange={(e) => setBankAccountName(e.target.value)}
                placeholder="เช่น บจก./คุณ บ้านสเต็กออนไลน์"
                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-300 rounded-xl font-medium focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-[11px] text-stone-600 space-y-1">
            <div className="font-bold text-stone-800">Webhook Endpoint URL (สำหรับวางใน Omise Dashboard):</div>
            <div className="font-mono text-emerald-800 bg-white px-2.5 py-1.5 rounded-lg border border-stone-200 break-all select-all">
              {typeof window !== 'undefined' ? `${window.location.origin}/api/payments/webhook` : '/api/payments/webhook'}
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3.5 px-4 bg-red-600 hover:bg-red-700 active:scale-98 disabled:bg-stone-300 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-sm transition"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'กำลังบันทึกข้อมูล...' : 'บันทึกการตั้งค่าร้านและ LINE OA'}</span>
          </button>
        </div>
      </form>

      {/* Link Generator Modal */}
      <AdminLinkManagerModal
        isOpen={isLinkModalOpen}
        onClose={() => setIsLinkModalOpen(false)}
        onNotify={onNotify}
        initialTab={linkModalInitialTab}
      />

      {/* Preview PromptPay QR Modal */}
      <PromptPayPaymentModal
        isOpen={isQrPreviewOpen}
        onClose={() => setIsQrPreviewOpen(false)}
        amountFallback={350}
        settings={{
          ...settings,
          promptPayNumber: promptPayNumber.trim(),
          bankName: bankName.trim(),
          bankAccountNumber: bankAccountNumber.trim(),
          bankAccountName: bankAccountName.trim(),
          paymentGatewayMode,
        }}
        isAdminMode={true}
        isPreviewOnly={true}
        onNotify={onNotify}
      />
    </div>
  );
};
