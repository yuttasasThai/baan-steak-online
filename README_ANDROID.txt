==========================================================
คู่มืออัปเดตสำหรับโทรศัพท์ Android (rev-2.30.9 | r10)
ไฟล์: baan-steak-patch-rev-2.30.9-r10-20261211-070715.zip
ร้าน บ้าน สเต็กออนไลน์ (Baan Steak Online)
Repository: https://github.com/yuttasasThai/baan-steak-online
==========================================================

✨ ไฟล์นี้สร้างขึ้นจากเบราว์เซอร์โดยตรง (Client-Side In-Memory ZIP)
รับประกันว่าเป็นไฟล์ .zip แท้ 100% ไม่ใช่ .html

ไฟล์ที่ได้รับการแก้ไขใน rev-2.30.9:
1. [src/components] Circular3DButton.tsx - 🔵 (ใหม่ v2.30.6) ปุ่มไอคอนวงกลม 3 มิติทรงทันสมัย พร้อมแถบตัวเลขมุมปุ่มและมิติขอบนูน
2. [src/components] OrderItemEditorModal.tsx - ✏️ (ใหม่ v2.30.6) หน้าต่างเพิ่ม แก้ไข เปลี่ยนเมนู และลบรายการอาหารรายเมนูในออเดอร์
3. [api] index.ts - ⚡ (อัปเดต v2.30.4) ตัวรับ API บน Vercel Serverless (แก้การอ้างอิงไฟล์สำหรับ Node ESM บน Vercel ให้ทำงาน 100%)
4. [api] _apiRoutes.ts - 🧾🔐 (ย้ายใหม่ v2.30.4) รวม API ตรวจสลิป SlipOK, Payment Gateway และโทเค็น HMAC ไว้ใน api/ เพื่อให้ Vercel รวมไฟล์อัตโนมัติไม่ตกหล่น
5. [.] vercel.json - 🔀 (อัปเดต v2.30.9) ส่ง /api/* เข้า /api และยกเว้นไฟล์ไอคอน/PWA Manifest ไม่ให้เขียนทับเป็น index.html
6. [src/components] AdminLoginModal.tsx - 🔐 (v2.30.3) ขอโทเค็น HMAC จากเซิร์ฟเวอร์เมื่อเข้าระบบ Admin (รองรับทดสอบจำลอง Gateway ทั้งบน Vercel และ Node)
7. [src/components] PromptPayPaymentModal.tsx - 📲💳 หน้าต่าง QR Code พร้อมเพย์ (แบบกำหนดยอดโอนเองได้) + เช็กสถานะ Payment Gateway + อัปโหลดสลิปอัตโนมัติ
8. [src/utils] promptpayQr.ts - 🧾 ตัวสร้าง Thai EMVCo PromptPay QR Code มาตรฐาน CRC-16/CCITT (รองรับแบบไม่ล็อกยอดเพื่อกรอกยอดโอนเอง)
9. [.] server.ts - ⚡🏷️ (อัปเดต v2.30.4) ใช้ Route กลางจาก api/_apiRoutes.ts + รวมโฟลเดอร์ api/ ในไฟล์ Patch ZIP
10. [src/utils] stockUtils.ts - 📦 (ใหม่ v2.29.0) ตัวช่วยคำนวณสถานะสต๊อกคงเหลือ จำกัดจำนวนสั่งสูงสุด และตัดสต๊อกอัตโนมัติเมื่อสั่งซื้อ
11. [src/utils] orderPrepUtils.ts - ⏱️ (อัปเดต v2.28.9) คำนวณเวลาเตรียมอาหาร (รวมหมวดสปาเก็ตตี้) ประเมิน SLA และตัวช่วยตรวจสอบรายการที่ถูกยกเลิก
12. [src/services] menuService.ts - ⭐✨ (อัปเดต v2.30.8) เพิ่มฟิลด์ newMenuIds สำหรับเมนูมาใหม่ใน ShopSettings + ล็อกเลขโต๊ะสั่งกลับบ้าน
13. [.] firestore.rules - 🛡️ (อัปเดต v2.28.6) ล็อกฐานข้อมูลห้ามแท็บเก่าสร้างเมนูเริ่มต้น (menu_seed/menu_drink/menu_00) และห้ามรีเซ็ตจำนวนโต๊ะเป็น 8 โต๊ะ
14. [src/components] OrderStatusModal.tsx - 🎯✏️ (อัปเดต v2.30.6) เพิ่มปุ่มวงกลมเพิ่ม/แก้ไข/เปลี่ยนเมนู และลบรายการอาหารรายเมนูใน Popup สถานะ
15. [src/components] TableDetailModal.tsx - 🍽️ (อัปเดต v2.28.4) ปิดปุ่มย้อนกลับในหน้าจัดการโต๊ะ + แสดงสถานะออเดอร์หลักที่ขยับตามรายเมนูอัตโนมัติ
16. [src/components] IncomingOrderModal.tsx - 🔔🔊 (อัปเดต v2.30.7) ตัดการสั่งเสียงซ้อนตอนกดรับ/เปลี่ยนสถานะเพื่อไม่ให้เสียงพูดตัดกันเอง
17. [src/utils] audioAlert.ts - 🔊🛍️ (อัปเดต v2.30.7) แก้เสียงสั่งกลับบ้านอ่านเลขโต๊ะ + แบ่งท่อนคิวอ่านรายการเมนูไม่ให้ค้าง/ขาดหาย
18. [src/components] CheckBillModal.tsx - 💰📲 (อัปเดต v2.30.7) ป้องกันแจ้งคืนโต๊ะเมื่อเช็คบิลออเดอร์สั่งกลับบ้าน/ส่งบ้าน + รองรับโอนชำระและคุมสต๊อก
19. [src/components] CircularStatusStepper.tsx - 🆕 ไอคอนสถานะออเดอร์วงกลมทรงทันสมัย (รับออเดอร์ / กำลังทำ / พร้อมเสิร์ฟ / เช็คบิล) + ป้ายสรุปภาพรวมความคืบหน้ารายเมนู
20. [.] index.html - 📱🖼️ (อัปเดต v2.30.9) เพิ่มไอคอนหน้าจอมือถือ Apple Touch Icon, Favicon และ Meta PWA
21. [.] vite.config.ts - 📲 (อัปเดต v2.30.9) ตั้งค่า VitePWA สร้าง Manifest และ Service Worker สำหรับไอคอนหน้าจอมือถือ
22. [.] tsconfig.json - ⚙️ (อัปเดต v2.30.9) เพิ่ม types ของ vite-plugin-pwa/client เพื่อให้ Build ผ่านสมบูรณ์
23. [src] main.tsx - 📲 (อัปเดต v2.30.9) ลงทะเบียน Service Worker อัตโนมัติสำหรับไอคอนหน้าจอมือถือ
24. [src/hooks] usePWAInstall.ts - 📱 (ใหม่ v2.30.9) Hook ตรวจจับอุปกรณ์ Android/iOS และเรียกหน้าต่างติดตั้งไอคอนลงหน้าจอหลัก
25. [src/components] PWAInstallButton.tsx - 📱 (ใหม่ v2.30.9) ปุ่ม "เพิ่มลงหน้าจอ" พร้อมตัวช่วยติดตั้งไอคอนบน Android และ iPhone/iPad
26. [src/components] OfflineIndicator.tsx - 📡 (ใหม่ v2.30.9) แจ้งเตือนสถานะออฟไลน์สำหรับโหมดแอปมือถือ
27. [src] App.tsx - 📱⚡ (อัปเดต v2.30.9) แสดงภาพโลโก้ร้านบนแถบหัวเว็บ + ปุ่ม "เพิ่มลงหน้าจอ" สำหรับมือถือ
28. [src/components] CustomerWebsite.tsx - ⭐✨ (อัปเดต v2.30.8) แสดงสไลด์และป้าย "เมนูแนะนำ" / "เมนูมาใหม่" ตามที่ร้านกดยืนยันเพิ่มลงหน้าเว็บ
29. [src/components] CustomerAppendOrderModal.tsx - 📦 (อัปเดต v2.29.0) แสดงจำนวนสต๊อกคงเหลือและป้องกันสั่งเพิ่มเกินสต๊อกที่มีจริง
30. [src/components] AdminOrdersManager.tsx - 🔵🛍️ (อัปเดต v2.30.7) เช็คการคืนโต๊ะเฉพาะทานที่ร้าน + ปุ่มจัดการวงกลม 3 มิติและแก้ไข/ลบรายเมนู
31. [src/components] AdminTableManager.tsx - 🪑 (อัปเดต v2.28.6) ล็อกจำนวนโต๊ะถาวรตามแอดมิน + รองรับลบโต๊ะเกิน 6 โต๊ะได้ทันที
32. [src/components] AdminCreateOrderModal.tsx - 🧾📦 (อัปเดต v2.29.0) คีย์ออเดอร์ POS รองรับคุมสต๊อกรายเมนูและเลือกโอนชำระพร้อมเสียงเตือนเงินเข้า
33. [src/components] AdminMenuManager.tsx - ✅⭐ (อัปเดต v2.30.8) เพิ่มระบบเลือก-จัดคิว และปุ่มกด "ยืนยันเพิ่มลงหน้าเว็บ" สำหรับเมนูแนะนำ & เมนูมาใหม่
34. [src/components] MenuFormModal.tsx - ⭐✨ (อัปเดต v2.30.8) เพิ่มตัวเลือกกำหนด "เมนูแนะนำ" / "เมนูมาใหม่" ตั้งแต่ตอนเพิ่มหรือแก้ไขเมนู
35. [src/components] AdminShopSettings.tsx - 🏦🔍 (อัปเดต v2.30.4) เพิ่มตัวตรวจสาเหตุ API / คีย์บน Vercel แบบละเอียด พร้อมปุ่มกดเช็กสถานะ SlipOK ใหม่ทันที
36. [src/components] OrderReceiptModal.tsx - 🧾 แสดงวิธีชำระเงินสด/โอนชำระและยอดโอนในใบเสร็จทั้งแบบพิมพ์และคัดลอกข้อความ
37. [src/components] AdminDailyExpensesManager.tsx - 📊 ตารางรายจ่ายประจำวัน + ปรับแถบเลือกวันที่ให้พอดีจอมือถือ
38. [src] types.ts - 🧬 (อัปเดต v2.30.8) เพิ่มฟิลด์ newMenuIds สำหรับเมนูมาใหม่บนหน้าเว็บ + ข้อมูลชำระเงินและสต๊อก
39. [.] firebase-blueprint.json - 🗄️ (อัปเดต v2.30.8) อัปเดต Schema ฟิลด์ newMenuIds สำหรับเมนูมาใหม่
40. [src] firebase.ts - 💾 (อัปเดต v2.30.5) เปิดใช้ Firestore Persistent Local Cache (IndexedDB) + ตรวจจับ Quota Exceeded อัตโนมัติ
41. [src] revisionInfo.ts - 🏷️ (อัปเดต v2.30.9) อัปเดตเลขเวอร์ชันเป็น 2.30.9 และบันทึกการเพิ่มไอคอนหน้าจอมือถือ (PWA)
42. [.] package.json - 📦 ซิงก์เวอร์ชัน 2.30.9 + เพิ่ม vite-plugin-pwa สำหรับไอคอนแอปบนมือถือ
43. [src/components] AdminSourceCodeExporter.tsx - 📱🏷️ (อัปเดต v2.30.9) รวมไฟล์ไอคอนหน้าจอมือถือลง ZIP และอัปเดตเวอร์ชัน 2.30.9

วิธีอัปเดตผ่านโทรศัพท์ Android:
1. แตกไฟล์ ZIP นี้ในแอป "ไฟล์ (Files)" ของเครื่องมือถือ
2. เปิด GitHub ในมือถือ ไปที่คลัง baan-steak-online
3. อัปโหลดไฟล์ใน src/ และไฟล์ Config ที่รากโปรเจกต์ขึ้นทับ
4. กด Commit changes — Vercel จะ Deploy อัตโนมัติใน 30 วินาที!
==========================================================