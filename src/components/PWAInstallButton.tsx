import React, { useState } from 'react';
import { ExternalLink, MoreVertical, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guidePlatform, setGuidePlatform] = useState<'ios' | 'android' | null>(null);

  if (isInstalled) {
    return null;
  }

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  const handleClick = async () => {
    if (isInstallable && !isInIframe) {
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
          src="/pwa-192x192.png"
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
                  src="/pwa-192x192.png"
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

            {isInIframe && typeof window !== 'undefined' && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                <p className="font-bold">
                  กำลังเปิดอยู่ในกรอบตัวอย่าง: กรุณาเปิดลิงก์เว็บเต็มก่อนกดเพิ่มลงหน้าจอ เพื่อให้ได้ไอคอนของร้านโดยตรง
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
                    แตะเมนู <strong className="inline-flex items-center gap-0.5 text-stone-900"><MoreVertical className="w-3.5 h-3.5" /> จุด 3 จุด</strong> ที่มุมขวาบนของ Chrome
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-red-600 text-white font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    เลือก <strong>"เพิ่มลงในหน้าจอหลัก" (Add to Home screen)</strong> หรือ <strong>"ติดตั้งแอป"</strong>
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
