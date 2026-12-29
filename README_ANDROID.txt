==========================================================
คู่มืออัปเดตสำหรับโทรศัพท์ Android (rev-2.30.12 | r13)
ไฟล์: baan-steak-patch-rev-2.30.12-r13-20261229-164541.zip
ร้าน บ้าน สเต็กออนไลน์ (Baan Steak Online)
Repository: https://github.com/yuttasasThai/baan-steak-online
==========================================================

✨ ไฟล์นี้สร้างขึ้นจากเบราว์เซอร์โดยตรง (Client-Side In-Memory ZIP)
รับประกันว่าเป็นไฟล์ .zip แท้ 100% ไม่ใช่ .html

ไฟล์ที่ได้รับการแก้ไขใน rev-2.30.12:
1. [src/utils] thaiDate.ts - 📅 (ใหม่ v2.30.12) ตัวแปลงวันที่ภาษาไทยและสร้างข้อความแจ้งปิดร้าน/วันหยุดเทศกาลสำหรับทับภาพหน้าปก
2. [src/components] Circular3DButton.tsx - 🔵 (ใหม่ v2.30.6) ปุ่มไอคอนวงกลม 3 มิติทรงทันสมัย พร้อมแถบตัวเลขมุมปุ่มและมิติขอบนูน
3. [src/components] OrderItemEditorModal.tsx - ✏️ (ใหม่ v2.30.6) หน้าต่างเพิ่ม แก้ไข เปลี่ยนเมนู และลบรายการอาหารรายเมนูในออเดอร์
4. [api] index.ts - ⚡🔐 (อัปเดต v2.30.11) เปิด trust proxy บน Vercel Serverless เพื่อรองรับ Secure HttpOnly Cookie ให้ค้างสถานะ Admin ต่อเนื่อง
5. [api] _apiRoutes.ts - 🧾🔐 (อัปเดต v2.30.11) ระบบ Persistent HttpOnly Cookie (อายุ 1 ปี + ต่ออายุอัตโนมัติ) พร้อม CSRF Check และตรวจ PIN ฝั่งเซิร์ฟเวอร์
6. [.] vercel.json - 🔀 (อัปเดต v2.30.9) ส่ง /api/* เข้า /api และยกเว้นไฟล์ไอคอน/PWA Manifest ไม่ให้เขียนทับเป็น index.html
7. [src/utils] adminSession.ts - 🔐 (ใหม่ v2.30.11) ตัวช่วยจัดการ Token ในหน่วยความจำร่วมกับ HttpOnly Cookie ของเซิร์ฟเวอร์ (ไม่เก็บใน Web Storage)
8. [src/components] AdminLoginModal.tsx - 🔐 (อัปเดต v2.30.11) ตรวจสอบ PIN ผ่านเซิร์ฟเวอร์และรับ HttpOnly Cookie ถาวร (ไม่ต้องกรอกรหัสซ้ำเมื่อเปิดแอปใหม่)
9. [src/components] PromptPayPaymentModal.tsx - 📲💳 (อัปเดต v2.30.11) รองรับการส่ง Cookie/Token จากหน่วยความจำเมื่อทดสอบจำลองรับเงิน Admin
10. [src/utils] promptpayQr.ts - 🧾 ตัวสร้าง Thai EMVCo PromptPay QR Code มาตรฐาน CRC-16/CCITT (รองรับแบบไม่ล็อกยอดเพื่อกรอกยอดโอนเอง)
11. [.] server.ts - ⚡🔐 (อัปเดต v2.30.11) เปิด trust proxy รองรับ Persistent Cookie + Route กลางจาก api/_apiRoutes.ts
12. [src/utils] stockUtils.ts - 📦 (ใหม่ v2.29.0) ตัวช่วยคำนวณสถานะสต๊อกคงเหลือ จำกัดจำนวนสั่งสูงสุด และตัดสต๊อกอัตโนมัติเมื่อสั่งซื้อ
13. [src/utils] orderPrepUtils.ts - ⏱️ (อัปเดต v2.28.9) คำนวณเวลาเตรียมอาหาร (รวมหมวดสปาเก็ตตี้) ประเมิน SLA และตัวช่วยตรวจสอบรายการที่ถูกยกเลิก
14. [src/services] menuService.ts - ⭐✨ (อัปเดต v2.30.8) เพิ่มฟิลด์ newMenuIds สำหรับเมนูมาใหม่ใน ShopSettings + ล็อกเลขโต๊ะสั่งกลับบ้าน
15. [.] firestore.rules - 🛡️ (อัปเดต v2.28.6) ล็อกฐานข้อมูลห้ามแท็บเก่าสร้างเมนูเริ่มต้น (menu_seed/menu_drink/menu_00) และห้ามรีเซ็ตจำนวนโต๊ะเป็น 8 โต๊ะ
16. [src/components] OrderStatusModal.tsx - 🎯✏️ (อัปเดต v2.30.6) เพิ่มปุ่มวงกลมเพิ่ม/แก้ไข/เปลี่ยนเมนู และลบรายการอาหารรายเมนูใน Popup สถานะ
17. [src/components] TableDetailModal.tsx - 🍽️ (อัปเดต v2.28.4) ปิดปุ่มย้อนกลับในหน้าจัดการโต๊ะ + แสดงสถานะออเดอร์หลักที่ขยับตามรายเมนูอัตโนมัติ
18. [src/components] IncomingOrderModal.tsx - 🔔🔊 (อัปเดต v2.30.7) ตัดการสั่งเสียงซ้อนตอนกดรับ/เปลี่ยนสถานะเพื่อไม่ให้เสียงพูดตัดกันเอง
19. [src/utils] audioAlert.ts - 🔊🛍️ (อัปเดต v2.30.7) แก้เสียงสั่งกลับบ้านอ่านเลขโต๊ะ + แบ่งท่อนคิวอ่านรายการเมนูไม่ให้ค้าง/ขาดหาย
20. [src/components] CheckBillModal.tsx - 💰📲 (อัปเดต v2.30.7) ป้องกันแจ้งคืนโต๊ะเมื่อเช็คบิลออเดอร์สั่งกลับบ้าน/ส่งบ้าน + รองรับโอนชำระและคุมสต๊อก
21. [src/components] CircularStatusStepper.tsx - 🆕 ไอคอนสถานะออเดอร์วงกลมทรงทันสมัย (รับออเดอร์ / กำลังทำ / พร้อมเสิร์ฟ / เช็คบิล) + ป้ายสรุปภาพรวมความคืบหน้ารายเมนู
22. [.] index.html - 📱🖼️ (อัปเดต v2.30.10) จัดลำดับไอคอน 192/512 PNG ขึ้นก่อน + ล้างแคช (?v=23010) แก้ไอคอนทางลัดสีเทา
23. [.] vite.config.ts - 📲🛠️ (อัปเดต v2.30.10) สร้างไฟล์ไอคอน PNG อัตโนมัติระหว่าง Build แม้ไม่พบไฟล์ใน public/ + ล้างแคชไอคอน
24. [src/assets] pwaFallbackIcons.ts - 🖼️ (ใหม่ v2.30.10) ไฟล์ข้อมูลรูปไอคอน PNG/ICO สำรองในโค้ด เพื่อให้ Vercel Build สร้างรูปไอคอนจริงได้ 100%
25. [.] tsconfig.json - ⚙️ (อัปเดต v2.30.9) เพิ่ม types ของ vite-plugin-pwa/client เพื่อให้ Build ผ่านสมบูรณ์
26. [src] main.tsx - 📲 (อัปเดต v2.30.9) ลงทะเบียน Service Worker อัตโนมัติสำหรับไอคอนหน้าจอมือถือ
27. [src/hooks] usePWAInstall.ts - 📱 (ใหม่ v2.30.9) Hook ตรวจจับอุปกรณ์ Android/iOS และเรียกหน้าต่างติดตั้งไอคอนลงหน้าจอหลัก
28. [src/components] PWAInstallButton.tsx - 📱🔍 (อัปเดต v2.30.10) ปุ่ม "เพิ่มลงหน้าจอ" + ตัวตรวจเช็กสาเหตุไอคอนสีเทาบนมือถือ
29. [src/components] OfflineIndicator.tsx - 📡 (ใหม่ v2.30.9) แจ้งเตือนสถานะออฟไลน์สำหรับโหมดแอปมือถือ
30. [src] App.tsx - 🔐📱 (อัปเดต v2.30.11) ค้างสถานะเข้าสู่ระบบ Admin ข้ามการปิดแท็บ/เปิดจากไอคอนมือถือ จนกว่าจะกดออกจากระบบเอง
31. [src/components] CustomerWebsite.tsx - ⭐✨ (อัปเดต v2.30.8) แสดงสไลด์และป้าย "เมนูแนะนำ" / "เมนูมาใหม่" ตามที่ร้านกดยืนยันเพิ่มลงหน้าเว็บ
32. [src/components] CustomerAppendOrderModal.tsx - 📦 (อัปเดต v2.29.0) แสดงจำนวนสต๊อกคงเหลือและป้องกันสั่งเพิ่มเกินสต๊อกที่มีจริง
33. [src/components] AdminOrdersManager.tsx - 🔵🛍️ (อัปเดต v2.30.7) เช็คการคืนโต๊ะเฉพาะทานที่ร้าน + ปุ่มจัดการวงกลม 3 มิติและแก้ไข/ลบรายเมนู
34. [src/components] AdminTableManager.tsx - 🪑 (อัปเดต v2.28.6) ล็อกจำนวนโต๊ะถาวรตามแอดมิน + รองรับลบโต๊ะเกิน 6 โต๊ะได้ทันที
35. [src/components] AdminCreateOrderModal.tsx - 🧾📦 (อัปเดต v2.29.0) คีย์ออเดอร์ POS รองรับคุมสต๊อกรายเมนูและเลือกโอนชำระพร้อมเสียงเตือนเงินเข้า
36. [src/components] AdminMenuManager.tsx - ✅⭐ (อัปเดต v2.30.8) เพิ่มระบบเลือก-จัดคิว และปุ่มกด "ยืนยันเพิ่มลงหน้าเว็บ" สำหรับเมนูแนะนำ & เมนูมาใหม่
37. [src/components] MenuFormModal.tsx - ⭐✨ (อัปเดต v2.30.8) เพิ่มตัวเลือกกำหนด "เมนูแนะนำ" / "เมนูมาใหม่" ตั้งแต่ตอนเพิ่มหรือแก้ไขเมนู
38. [src/components] AdminShopSettings.tsx - 🏦🔍 (อัปเดต v2.30.4) เพิ่มตัวตรวจสาเหตุ API / คีย์บน Vercel แบบละเอียด พร้อมปุ่มกดเช็กสถานะ SlipOK ใหม่ทันที
39. [src/components] OrderReceiptModal.tsx - 🧾 แสดงวิธีชำระเงินสด/โอนชำระและยอดโอนในใบเสร็จทั้งแบบพิมพ์และคัดลอกข้อความ
40. [src/components] AdminDailyExpensesManager.tsx - 📊 ตารางรายจ่ายประจำวัน + ปรับแถบเลือกวันที่ให้พอดีจอมือถือ
41. [src] types.ts - 🧬 (อัปเดต v2.30.8) เพิ่มฟิลด์ newMenuIds สำหรับเมนูมาใหม่บนหน้าเว็บ + ข้อมูลชำระเงินและสต๊อก
42. [.] firebase-blueprint.json - 🗄️ (อัปเดต v2.30.8) อัปเดต Schema ฟิลด์ newMenuIds สำหรับเมนูมาใหม่
43. [src] firebase.ts - 💾 (อัปเดต v2.30.5) เปิดใช้ Firestore Persistent Local Cache (IndexedDB) + ตรวจจับ Quota Exceeded อัตโนมัติ
44. [.] .env.example - 🔑 (อัปเดต v2.30.11) เพิ่มตัวแปรตัวอย่าง ADMIN_PIN และ ADMIN_SESSION_SECRET
45. [src] revisionInfo.ts - 🏷️ (อัปเดต v2.30.11) อัปเดตเลขเวอร์ชันเป็น 2.30.11 และบันทึกการค้างสถานะเข้าสู่ระบบ Admin
46. [.] package.json - 📦 ซิงก์เวอร์ชัน 2.30.11 + vite-plugin-pwa สำหรับไอคอนแอปบนมือถือ
47. [src/components] AdminSourceCodeExporter.tsx - 🔐🏷️ (อัปเดต v2.30.11) อัปเดตรายการไฟล์และระบบรวมไอคอนเข้า ZIP เวอร์ชัน 2.30.11

วิธีอัปเดตผ่านโทรศัพท์ Android:
1. แตกไฟล์ ZIP นี้ในแอป "ไฟล์ (Files)" ของเครื่องมือถือ
2. เปิด GitHub ในมือถือ ไปที่คลัง baan-steak-online
3. อัปโหลดไฟล์ใน src/ และไฟล์ Config ที่รากโปรเจกต์ขึ้นทับ
4. กด Commit changes — Vercel จะ Deploy อัตโนมัติใน 30 วินาที!
==========================================================