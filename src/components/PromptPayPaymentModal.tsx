import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { Order, ShopSettings } from '../types';
import {
  attachOrderPaymentSession,
  confirmOrderTransferPayment,
} from '../services/menuService';
import { audioAlert } from '../utils/audioAlert';
import { buildPromptPayPayload } from '../utils/promptpayQr';

interface GatewayConfigStatus {
  omiseConfigured: boolean;
  isOmiseTestMode: boolean;
  slipVerifyConfigured: boolean;
  slipVerifyProvider: 'slipok' | 'thunder' | null;
  webhookConfigured: boolean;
}

interface PromptPayPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  order?: Order | null;
  amountFallback?: number;
  settings?: ShopSettings;
  isAdminMode?: boolean;
  isPreviewOnly?: boolean;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const PromptPayPaymentModal: React.FC<PromptPayPaymentModalProps> = ({
  isOpen,
  onClose,
  order,
  amountFallback = 0,
  settings,
  isAdminMode = false,
  isPreviewOnly = false,
  onNotify,
}) => {
  const [qrImageSrc, setQrImageSrc] = useState<string>('');
  const [provider, setProvider] = useState<'omise_promptpay' | 'promptpay_emv'>('promptpay_emv');
  const [chargeId, setChargeId] = useState<string | undefined>(undefined);
  const [gatewayConfig, setGatewayConfig] = useState<GatewayConfigStatus | null>(null);
  const [isLoadingQr, setIsLoadingQr] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [isVerifyingSlip, setIsVerifyingSlip] = useState(false);
  const [isManualReporting, setIsManualReporting] = useState(false);
  const [isTestConfirming, setIsTestConfirming] = useState(false);
  const [localPaidConfirmed, setLocalPaidConfirmed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const confirmingRef = useRef(false);

  const amount = useMemo(() => {
    if (order) return Math.max(0, Number(order.totalAmount) || 0);
    return Math.max(0, Number(amountFallback) || 0);
  }, [order, amountFallback]);

  const isPaid = Boolean(
    localPaidConfirmed || (order && order.paymentMethod === 'โอนชำระ' && order.paymentStatus === 'paid')
  );

  const promptPayDisplay = (settings?.promptPayNumber || '').trim();
  const bankAccountDisplay = (settings?.bankAccountNumber || '').trim();

  const buildOrFetchQr = async () => {
    if (!isOpen || amount <= 0) return;
    setIsLoadingQr(true);
    setQrError(null);

    try {
      if (isPreviewOnly || !order?.id) {
        const cfgRes = await fetch('/api/payments/gateway-config').catch(() => null);
        if (cfgRes?.ok) {
          const cfg = await cfgRes.json();
          setGatewayConfig(cfg);
        }
        const payload = buildPromptPayPayload(promptPayDisplay);
        if (!payload) {
          setQrImageSrc('');
          setQrError('กรุณากรอกเบอร์พร้อมเพย์ร้าน 10 หลัก (หรือเลขประจำตัว 13 หลัก) ก่อนสร้าง QR Code');
          return;
        }
        const dataUrl = await QRCode.toDataURL(payload, { width: 340, margin: 2 });
        setProvider('promptpay_emv');
        setChargeId(undefined);
        setQrImageSrc(dataUrl);
        return;
      }

      const resp = await fetch('/api/payments/create-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          orderNumber: order.orderNumber,
          amount,
          promptPayNumber: promptPayDisplay,
          preferredMode: settings?.paymentGatewayMode || 'auto',
          lockAmount: false,
        }),
      });
      const data = await resp.json().catch(() => ({}));

      if (typeof data.omiseConfigured === 'boolean') {
        setGatewayConfig({
          omiseConfigured: data.omiseConfigured,
          isOmiseTestMode: Boolean(data.isOmiseTestMode),
          slipVerifyConfigured: Boolean(data.slipVerifyConfigured),
          slipVerifyProvider: data.slipVerifyProvider || null,
          webhookConfigured: Boolean(data.webhookConfigured),
        });
      }

      if (!resp.ok || !data.success) {
        // Fallback to local open-amount EMVCo QR if promptPayNumber is valid
        const localPayload = buildPromptPayPayload(promptPayDisplay);
        if (localPayload) {
          const dataUrl = await QRCode.toDataURL(localPayload, { width: 340, margin: 2 });
          setProvider('promptpay_emv');
          setQrImageSrc(dataUrl);
          return;
        }
        setQrImageSrc('');
        setQrError(data.error || 'ไม่สามารถสร้าง QR พร้อมเพย์ได้ (กรุณาตั้งค่าเบอร์พร้อมเพย์ร้าน)');
        return;
      }

      if (data.provider === 'omise_promptpay' && data.qrImageUrl) {
        setProvider('omise_promptpay');
        setChargeId(data.chargeId);
        setQrImageSrc(data.qrImageUrl);
        attachOrderPaymentSession(order.id, {
          paymentGateway: 'omise_promptpay',
          paymentChargeId: data.chargeId,
          paymentQrPayload: data.qrImageUrl,
        });
      } else if (data.qrPayload) {
        const dataUrl = await QRCode.toDataURL(String(data.qrPayload), {
          width: 340,
          margin: 2,
          errorCorrectionLevel: 'M',
        });
        setProvider('promptpay_emv');
        setChargeId(undefined);
        setQrImageSrc(dataUrl);
        attachOrderPaymentSession(order.id, {
          paymentGateway: 'promptpay_qr',
          paymentQrPayload: String(data.qrPayload),
        });
      }
    } catch (err) {
      console.error('QR generation failed:', err);
      const localPayload = buildPromptPayPayload(promptPayDisplay);
      if (localPayload) {
        const dataUrl = await QRCode.toDataURL(localPayload, { width: 340, margin: 2 });
        setProvider('promptpay_emv');
        setQrImageSrc(dataUrl);
      } else {
        setQrError('เกิดข้อผิดพลาดในการสร้าง QR Code');
      }
    } finally {
      setIsLoadingQr(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setLocalPaidConfirmed(false);
      confirmingRef.current = false;
      return;
    }
    buildOrFetchQr();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, order?.id, amount, promptPayDisplay]);

  // Automatic real-time polling against Payment Gateway (/api/payments/check-status)
  useEffect(() => {
    if (!isOpen || isPreviewOnly || !order?.id || isPaid) return;

    let cancelled = false;
    const pollStatus = async () => {
      if (cancelled || confirmingRef.current) return;
      try {
        const qs = new URLSearchParams({ orderId: order.id });
        if (chargeId) qs.set('chargeId', chargeId);
        const resp = await fetch(`/api/payments/check-status?${qs.toString()}`);
        if (!resp.ok) return;
        const data = await resp.json().catch(() => ({}));
        if (data.paid && !cancelled && !confirmingRef.current) {
          confirmingRef.current = true;
          setLocalPaidConfirmed(true);
          const resolvedAmount = Number(data.amount) > 0 ? Number(data.amount) : order.totalAmount;
          const res = await confirmOrderTransferPayment(order, resolvedAmount, 'gateway', {
            paymentGateway: data.provider === 'omise_promptpay' ? 'omise_promptpay' : 'promptpay_qr',
            paymentChargeId: data.chargeId || chargeId,
            paymentRef: data.paymentRef || data.chargeId,
          });
          if (isAdminMode) {
            audioAlert.playTransferPaymentReceivedAlert({
              amount: res.transferAmount,
              order,
              dedupKey: `${order.id}_${res.transferReportedAt}`,
            });
          }
          onNotify(
            `💰 ชำระเงินสำเร็จ! ระบบรับยอดโอน ฿${resolvedAmount.toLocaleString()} เรียบร้อย`,
            'success'
          );
        }
      } catch {
        // retry on next interval
      }
    };

    const interval = window.setInterval(pollStatus, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isOpen, isPreviewOnly, order, chargeId, isPaid, onNotify]);

  if (!isOpen) return null;

  const handleCopyPromptPay = () => {
    const val = promptPayDisplay || bankAccountDisplay;
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedAccount(true);
    onNotify(`คัดลอกเลขบัญชี ${val} แล้ว`, 'info');
    setTimeout(() => setCopiedAccount(false), 2000);
  };

  const handleDownloadQr = () => {
    if (!qrImageSrc) return;
    const link = document.createElement('a');
    link.href = qrImageSrc;
    link.download = `promptpay-${order?.orderNumber || 'qr'}.png`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSlipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !order) return;

    if (!file.type.startsWith('image/')) {
      onNotify('กรุณาเลือกไฟล์รูปภาพสลิปเท่านั้น', 'error');
      return;
    }
    if (isAdminMode) {
      audioAlert.unlock();
    }

    setIsVerifyingSlip(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
        reader.readAsDataURL(file);
      });

      const resp = await fetch('/api/payments/verify-slip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          expectedAmount: order.totalAmount,
          slipBase64: base64,
        }),
      });
      const data = await resp.json().catch(() => ({}));

      if (!resp.ok || !data.verified) {
        onNotify(data.error || 'ตรวจสอบสลิปไม่ผ่าน', 'error');
        return;
      }

      confirmingRef.current = true;
      setLocalPaidConfirmed(true);
      const res = await confirmOrderTransferPayment(order, Number(data.amount) || order.totalAmount, 'gateway', {
        paymentGateway: 'slip_verify',
        paymentRef: data.transRef,
      });
      if (isAdminMode) {
        audioAlert.playTransferPaymentReceivedAlert({
          amount: res.transferAmount,
          order,
          dedupKey: `${order.id}_${res.transferReportedAt}`,
        });
      }
      onNotify(
        `✅ ตรวจสลิปสำเร็จ! ยอดเงินเข้า ฿${(Number(data.amount) || order.totalAmount).toLocaleString()}`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการตรวจสลิป', 'error');
    } finally {
      setIsVerifyingSlip(false);
    }
  };

  const handleManualFallbackConfirm = async () => {
    if (!order || isManualReporting) return;
    if (isAdminMode) {
      audioAlert.unlock();
    }
    setIsManualReporting(true);
    try {
      confirmingRef.current = true;
      setLocalPaidConfirmed(true);
      const res = await confirmOrderTransferPayment(order, order.totalAmount, isAdminMode ? 'admin' : 'customer', {
        paymentGateway: 'manual',
      });
      if (isAdminMode) {
        audioAlert.playTransferPaymentReceivedAlert({
          amount: res.transferAmount,
          order,
          dedupKey: `${order.id}_${res.transferReportedAt}`,
        });
      }
      onNotify(`📲 แจ้งยอดโอน ฿${order.totalAmount.toLocaleString()} เรียบร้อย`, 'success');
    } catch (err) {
      confirmingRef.current = false;
      setLocalPaidConfirmed(false);
      onNotify(err instanceof Error ? err.message : 'ไม่สามารถแจ้งโอนได้', 'error');
    } finally {
      setIsManualReporting(false);
    }
  };

  const handleAdminTestSimulateGateway = async () => {
    if (!order || isTestConfirming) return;
    audioAlert.unlock();
    const token = typeof window !== 'undefined' ? sessionStorage.getItem('admin_session_token') : null;
    if (!token) {
      onNotify('ไม่พบ Token ผู้ดูแลระบบ กรุณาเข้าสู่ระบบ Admin ใหม่', 'error');
      return;
    }

    setIsTestConfirming(true);
    try {
      const resp = await fetch('/api/payments/test-confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderId: order.id,
          orderNumber: order.orderNumber,
          amount: order.totalAmount,
          chargeId,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.paid) {
        onNotify(data.error || 'จำลองการรับเงินไม่สำเร็จ', 'error');
        return;
      }
      onNotify('⚡ จำลองสัญญาณ Gateway รับเงินสำเร็จ — กำลังอัปเดตและส่งเสียงเตือน...', 'info');
    } catch {
      onNotify('ไม่สามารถเชื่อมต่อ Server เพื่อจำลองรับเงินได้', 'error');
    } finally {
      setIsTestConfirming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs animate-fadeIn text-stone-900">
      <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-emerald-200 overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black truncate">
                สแกน QR พร้อมเพย์ชำระเงิน
              </h3>
              <p className="text-[11px] text-emerald-100 truncate">
                {order ? `ออเดอร์ #${order.orderNumber} · ${order.customerName}` : settings?.name || 'บ้าน สเต็กออนไลน์'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง QR ชำระเงิน"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-stone-50/70">
          {/* Paid Success State */}
          {isPaid ? (
            <div className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-6 text-center space-y-3 animate-fadeIn">
              <div className="w-16 h-16 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-lg">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg font-black text-emerald-950">ชำระเงินสำเร็จแล้ว!</h4>
                <p className="text-sm font-black text-emerald-700 tabular-nums">
                  ยอดโอน ฿{(order?.transferAmount ?? amount).toLocaleString()} บาท
                </p>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  ระบบบันทึกยอดชำระเข้าออเดอร์เรียบร้อยและแจ้งเตือนเสียงไปยังเครื่องร้านแล้วครับ
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl shadow-md transition cursor-pointer"
              >
                ตกลง / ปิดหน้าต่าง
              </button>
            </div>
          ) : (
            <>
              {/* Amount Banner */}
              <div className="bg-white rounded-2xl border border-stone-200 p-3.5 flex items-center justify-between gap-2 shadow-2xs">
                <div>
                  <div className="text-[11px] font-bold text-stone-500">ยอดบิลอ้างอิง (กรอกยอดโอนเองได้)</div>
                  <div className="text-2xl font-black text-red-600 tabular-nums">
                    ฿{amount.toLocaleString()}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-black border ${
                    provider === 'omise_promptpay'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-sky-50 text-sky-800 border-sky-200'
                  }`}
                >
                  {provider === 'omise_promptpay'
                    ? '⚡ Gateway อัตโนมัติ'
                    : '📲 PromptPay QR'}
                </span>
              </div>

              {/* QR Display Box */}
              <div className="bg-white rounded-2xl border-2 border-emerald-200 p-4 flex flex-col items-center gap-3 shadow-xs">
                <div className="text-[11px] font-black uppercase tracking-wider text-sky-800 bg-sky-50 border border-sky-200 px-3 py-1 rounded-full">
                  Thai QR Payment · พร้อมเพย์ (กำหนดยอดโอนเองได้)
                </div>

                {isLoadingQr ? (
                  <div className="w-56 h-56 flex flex-col items-center justify-center gap-2 text-stone-500">
                    <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
                    <span className="text-xs font-bold">กำลังสร้าง QR Code...</span>
                  </div>
                ) : qrError ? (
                  <div className="w-full p-4 bg-rose-50 border border-rose-200 rounded-xl text-center space-y-2">
                    <p className="text-xs font-bold text-rose-800">{qrError}</p>
                    <button
                      type="button"
                      onClick={buildOrFetchQr}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-rose-300 rounded-lg text-xs font-bold text-rose-700 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>ลองสร้าง QR ใหม่</span>
                    </button>
                  </div>
                ) : qrImageSrc ? (
                  <>
                    <div className="p-2.5 bg-white rounded-2xl border border-stone-200 shadow-xs">
                      <img
                        src={qrImageSrc}
                        alt="PromptPay Payment QR Code"
                        className="w-56 h-56 object-contain"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadQr}
                        className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>บันทึกรูป QR</span>
                      </button>
                      {(promptPayDisplay || bankAccountDisplay) && (
                        <button
                          type="button"
                          onClick={handleCopyPromptPay}
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedAccount ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedAccount ? 'คัดลอกแล้ว' : `คัดลอก ${promptPayDisplay || bankAccountDisplay}`}</span>
                        </button>
                      )}
                    </div>
                  </>
                ) : null}

                {(settings?.bankAccountName || promptPayDisplay) && (
                  <div className="text-[11px] text-stone-600 text-center">
                    รับเงินเข้า: <strong className="text-stone-900">{settings?.bankAccountName || settings?.name}</strong>
                    {promptPayDisplay ? ` (${promptPayDisplay})` : ''}
                  </div>
                )}
              </div>

              {/* Gateway Live Status / Slip Verification */}
              {!isPreviewOnly && (
                <div className="bg-white rounded-2xl border border-stone-200 p-3.5 space-y-2.5 text-xs">
                  {provider === 'omise_promptpay' ? (
                    <>
                      <div className="flex items-center gap-2 font-bold text-emerald-800">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        <span>กำลังรอรับสัญญาณชำระเงินจาก Payment Gateway อัตโนมัติ...</span>
                      </div>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        เปิดแอปธนาคารใดก็ได้แล้วสแกน QR ด้านบน เมื่อโอนเสร็จระบบจะอัปเดตและส่งเสียงเตือนร้านอัตโนมัติโดยไม่ต้องติ๊กอะไรเลยครับ
                      </p>
                    </>
                  ) : gatewayConfig?.slipVerifyConfigured ? (
                    <>
                      <div className="flex items-center gap-2 font-bold text-sky-900">
                        <span className="w-2.5 h-2.5 rounded-full bg-sky-500 animate-pulse shrink-0" />
                        <span>โหมดพร้อมเพย์ร้าน + ตรวจสลิปอัตโนมัติพร้อมใช้งาน</span>
                      </div>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        สแกน QR ด้านบนผ่านแอปธนาคาร กรอกยอดโอนด้วยตนเอง แล้วแนบรูปสลิปด้านล่างเพื่อให้ระบบตรวจยอดและส่งเสียงแจ้งร้านทันทีครับ
                      </p>
                    </>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
                      <div className="font-black text-[11px]">
                        ℹ️ โหมดพร้อมเพย์เบอร์ร้านโดยตรง (ยังไม่เชื่อม Gateway / ตรวจสลิปอัตโนมัติ)
                      </div>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        การสแกนโอนเข้าเบอร์พร้อมเพย์โดยตรง แอปธนาคารจะไม่ส่งสัญญาณกลับมาที่หน้าเว็บเอง — หลังโอนเสร็จกรุณากดปุ่มด้านล่างเพื่อแจ้งยอดเข้าและให้เสียงเตือนดังทันที
                      </p>
                    </div>
                  )}

                  {/* Slip Verification Upload (if SlipOK/Thunder configured, or available for user) */}
                  {gatewayConfig?.slipVerifyConfigured && (
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleSlipUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={isVerifyingSlip}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-2.5 px-3 bg-sky-600 hover:bg-sky-700 disabled:bg-stone-300 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        {isVerifyingSlip ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Upload className="w-4 h-4" />
                        )}
                        <span>
                          {isVerifyingSlip ? 'กำลังตรวจสลิปกับธนาคาร...' : 'แนบสลิปโอนเงินเพื่อยืนยันอัตโนมัติ'}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Admin-only Gateway Test Simulator */}
                  {isAdminMode && (
                    <button
                      type="button"
                      disabled={isTestConfirming}
                      onClick={handleAdminTestSimulateGateway}
                      className="w-full py-2.5 px-3 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isTestConfirming ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-amber-700" />
                      )}
                      <span>⚡ จำลอง Gateway รับเงินเข้าแล้ว (Admin Test)</span>
                    </button>
                  )}

                  {/* Manual / Fallback report when Omise isn't configured yet */}
                  {provider !== 'omise_promptpay' && (
                    <button
                      type="button"
                      disabled={isManualReporting}
                      onClick={handleManualFallbackConfirm}
                      className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-300 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      {isManualReporting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Smartphone className="w-4 h-4" />
                      )}
                      <span>
                        {isAdminMode
                          ? `ยืนยันลูกค้าโอนเงินเข้าแล้ว (฿${amount.toLocaleString()})`
                          : `แจ้งร้านว่าโอนเงินยอด ฿${amount.toLocaleString()} แล้ว`}
                      </span>
                    </button>
                  )}

                  <div className="flex items-center justify-center gap-1.5 text-[10px] text-stone-400 pt-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>เชื่อมต่อตรวจสอบสถานะแบบเข้ารหัสฝั่ง Server</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
