import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, MoreVertical, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guidePlatform, setGuidePlatform] = useState<'ios' | 'android' | null>(null);
  const [iconHealth, setIconHealth] = useState<'checking' | 'ok' | 'missing' | 'auth_proxy'>('checking');

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isAiStudioProxyHost = hostname.endsWith('.run.app') || hostname.includes('aistudio.google.com');

  useEffect(() => {
    if (!guidePlatform || typeof window === 'undefined') return;
    let cancelled = false;
    setIconHealth('checking');

    (async () => {
      try {
        const res = await fetch('/pwa-192x192.png?v=23010', { cache: 'no-store' });
        const contentType = res.headers.get('content-type') || '';
        if (cancelled) return;
        if (res.ok && contentType.startsWith('image/')) {
          setIconHealth(isAiStudioProxyHost ? 'auth_proxy' : 'ok');
        } else {
          setIconHealth('missing');
        }
      } catch {
        if (!cancelled) setIconHealth('missing');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [guidePlatform, isAiStudioProxyHost]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable && !isInIframe && !isAiStudioProxyHost) {
      await install();
      return;
    }
    if (isIOS) {
      setGuidePlatform('ios');
    } else if (isAndroid) {
      setGuidePlatform('android');
    }
  };

  if (!isInstallable && !isIOS && !isAndroid) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="flex items-center gap-1.5 pl-1 pr-2 sm:pr-2.5 py-0.5 sm:py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-[11px] sm:text-xs font-bold transition cursor-pointer shadow-2xs shrink-0"
        title="เพิ่มไอคอน บ้าน สเต็กออนไลน์ ไว้บนหน้าจอโทรศัพท์"
      >
        <img
          src="/pwa-192x192.png?v=23010"
          alt="ไอคอนแอป"
          className="w-5 h-5 rounded-full object-cover border border-amber-400 bg-black shrink-0"
        />
        <span className="hidden sm:inline">เพิ่มลงหน้าจอ</span>
        <span className="sm:hidden">เพิ่มไอคอน</span>
      </button>

      {guidePlatform && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setGuidePlatform(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl border border-stone-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png?v=23010"
                  alt="ไอคอน บ้าน สเต็กออนไลน์"
                  className="w-14 h-14 rounded-2xl object-cover border-2 border-amber-400 shadow-sm shrink-0 bg-black"
                />
                <div>
                  <h3 className="text-base font-black text-stone-900 leading-tight">
                    เพิ่มไอคอนบนหน้าจอมือถือ
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    ปักหมุดไอคอน บ้าน สเต็กออนไลน์ ไว้บนหน้าจอหลัก
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuidePlatform(null)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {iconHealth === 'auth_proxy' && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1.5">
                <div className="flex items-center gap-1.5 font-black text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>คำเตือนสำคัญ (ป้องกันไอคอนสีเทา)</span>
                </div>
                <p className="leading-relaxed">
                  ลิงก์ทดสอบ AI Studio (<code className="text-[10px]">.run.app</code>) มีระบบล็อกอินของ Google คั่นอยู่ ทำให้ระบบสร้างทางลัด Android ดึงรูปไอคอนไม่ได้และกลายเป็นสีเทา กรุณาเปิดผ่านเว็บจริงของร้าน (เช่น <strong>steak-online.vercel.app</strong>) แล้วค่อยกดเพิ่มลงหน้าจอครับ
                </p>
              </div>
            )}

            {iconHealth === 'missing' && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-300 text-xs text-rose-950 space-y-1">
                <div className="flex items-center gap-1.5 font-black text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>ยังไม่พบไฟล์ไอคอนบนเซิร์ฟเวอร์นี้</span>
                </div>
                <p className="leading-relaxed">
                  กรุณาอัปเดตโค้ดเวอร์ชัน 2.30.10 ขึ้น GitHub/Vercel ก่อนติดตั้ง มิฉะนั้นไอคอนทางลัดจะเป็นสีเทาครับ
                </p>
              </div>
            )}

            {iconHealth === 'ok' && !isInIframe && (
              <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>ไฟล์ไอคอนพร้อมใช้งานแล้ว กดติดตั้งได้เลย</span>
              </div>
            )}

            {isInIframe && typeof window !== 'undefined' && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                <p className="font-bold">
                  กำลังเปิดอยู่ในกรอบตัวอย่าง: กรุณาเปิดหน้าเว็บเต็มก่อนกดเพิ่มลงหน้าจอ
                </p>
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-black transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>เปิดหน้าเว็บเต็มในแท็บใหม่</span>
                </a>
              </div>
            )}

            {guidePlatform === 'ios' ? (
              <ol className="space-y-2.5 text-xs text-stone-700 bg-stone-50 p-3.5 rounded-2xl border border-stone-200">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-red-600 text-white font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    แตะปุ่ม <strong className="inline-flex items-center gap-1 text-stone-900"><Share className="w-3.5 h-3.5 text-blue-600" /> แชร์ (Share)</strong> ที่แถบด้านล่างของ Safari
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-red-600 text-white font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    เลื่อนลงแล้วแตะ <strong>"เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)</strong> จากนั้นกด <strong>เพิ่ม</strong>
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-stone-700 bg-stone-50 p-3.5 rounded-2xl border border-stone-200">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-red-600 text-white font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    หากเคยสร้างทางลัดสีเทาไว้ก่อนหน้า ให้<strong>ลบทางลัดเก่าออกจากหน้าจอมือถือก่อน</strong> แล้วรีเฟรชหน้าเว็บ 1 ครั้ง
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-red-600 text-white font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    แตะเมนู <strong className="inline-flex items-center gap-0.5 text-stone-900"><MoreVertical className="w-3.5 h-3.5" /> จุด 3 จุด</strong> มุมขวาบนของ Chrome แล้วเลือก <strong>"เพิ่มลงในหน้าจอหลัก"</strong> (ดูว่าภาพตัวอย่างขึ้นเป็นโลโก้ร้านก่อนกดยืนยัน)
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setGuidePlatform(null)}
              className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition cursor-pointer"
            >
              เข้าใจแล้ว
            </button>
          </div>
        </div>
      )}
    </>
  );
};
