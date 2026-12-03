==========================================================
คู่มืออัปเดตสำหรับโทรศัพท์ Android (rev-2.30.3 | r04)
ไฟล์: baan-steak-patch-rev-2.30.3-r04-20261203-173242.zip
ร้าน บ้าน สเต็กออนไลน์ (Baan Steak Online)
Repository: https://github.com/yuttasasThai/baan-steak-online
==========================================================

✨ ไฟล์นี้สร้างขึ้นจากเบราว์เซอร์โดยตรง (Client-Side In-Memory ZIP)
รับประกันว่าเป็นไฟล์ .zip แท้ 100% ไม่ใช่ .html

ไฟล์ที่ได้รับการแก้ไขใน rev-2.30.3:
1. [api] index.ts - ⚡ (ใหม่ v2.30.3) ตัวรับ API บน Vercel Serverless ให้ SlipOK / Omise / แจ้งเตือน LINE ทำงานบน baan-steak-online.vercel.app ได้จริง
2. [src/server] apiRoutes.ts - 🧾🔐 (ใหม่ v2.30.3) รวม API ตรวจสลิป SlipOK (รองรับใส่ URL เต็มหรือเลขสาขา), Payment Gateway และโทเค็น HMAC สำหรับ Vercel
3. [.] vercel.json - 🔀 (อัปเดต v2.30.3) แยกเส้นทาง /api/* ส่งเข้า Vercel Serverless Function แทนการส่งกลับหน้า index.html
4. [src/components] AdminLoginModal.tsx - 🔐 (อัปเดต v2.30.3) ขอโทเค็น HMAC จากเซิร์ฟเวอร์เมื่อเข้าระบบ Admin (รองรับทดสอบจำลอง Gateway ทั้งบน Vercel และ Node)
5. [src/components] PromptPayPaymentModal.tsx - 📲💳 (v2.30.0) หน้าต่าง QR Code พร้อมเพย์ (แบบกำหนดยอดโอนเองได้) + เช็กสถานะ Payment Gateway + อัปโหลดสลิปอัตโนมัติ
6. [src/utils] promptpayQr.ts - 🧾 (v2.30.0) ตัวสร้าง Thai EMVCo PromptPay QR Code มาตรฐาน CRC-16/CCITT (รองรับแบบไม่ล็อกยอดเพื่อกรอกยอดโอนเอง)
7. [.] server.ts - ⚡🏷️ (อัปเดต v2.30.3) ใช้ Route กลางจาก src/server/apiRoutes.ts + รวมโฟลเดอร์ api/ ในไฟล์ Patch ZIP
8. [src/utils] stockUtils.ts - 📦 (ใหม่ v2.29.0) ตัวช่วยคำนวณสถานะสต๊อกคงเหลือ จำกัดจำนวนสั่งสูงสุด และตัดสต๊อกอัตโนมัติเมื่อสั่งซื้อ
9. [src/utils] orderPrepUtils.ts - ⏱️ (อัปเดต v2.28.9) คำนวณเวลาเตรียมอาหาร (รวมหมวดสปาเก็ตตี้) ประเมิน SLA และตัวช่วยตรวจสอบรายการที่ถูกยกเลิก
10. [src/services] menuService.ts - 📦💰 (อัปเดต v2.29.0) ตัดสต๊อกอัตโนมัติ/คืนสต๊อกเมื่อยกเลิก/ปิดเมนูอัตโนมัติเมื่อเหลือ 0 ด้วย Transaction + ยืนยันการโอนชำระ
11. [.] firestore.rules - 🛡️ (อัปเดต v2.28.6) ล็อกฐานข้อมูลห้ามแท็บเก่าสร้างเมนูเริ่มต้น (menu_seed/menu_drink/menu_00) และห้ามรีเซ็ตจำนวนโต๊ะเป็น 8 โต๊ะ
12. [src/components] OrderStatusModal.tsx - 🎯 (อัปเดต v2.28.4) ปิดปุ่มย้อนกลับอย่างเข้มงวด + แสดงสถานะออเดอร์หลักที่ขยับตามรายเมนูอัตโนมัติ
13. [src/components] TableDetailModal.tsx - 🍽️ (อัปเดต v2.28.4) ปิดปุ่มย้อนกลับในหน้าจัดการโต๊ะ + แสดงสถานะออเดอร์หลักที่ขยับตามรายเมนูอัตโนมัติ
14. [src/components] IncomingOrderModal.tsx - 🔔 (อัปเดต v2.28.4) คงหน้าต่างสถานะรายเมนู/เช็คบิลไว้เมื่อออเดอร์หลักขยับเป็นส่งแล้ว + เชื่อมต่อสถานะวงกลม
15. [src/utils] audioAlert.ts - 🔊💰 (อัปเดต v2.29.0) เสียงพูดแจ้งเตือน "เงินเข้าแล้ว ยอดโอน X บาท" แบบป้องกันพูดซ้ำ + แจ้งสถานะรายเมนู
16. [src/components] CheckBillModal.tsx - 💰📲 (อัปเดต v2.29.0) เลือกวิธีชำระเงินสด/โอนชำระ + ปรับยอดโอน + เสียงเตือนเงินเข้า + คุมสต๊อกตอนเพิ่มเมนู
17. [src/components] CircularStatusStepper.tsx - 🆕 ไอคอนสถานะออเดอร์วงกลมทรงทันสมัย (รับออเดอร์ / กำลังทำ / พร้อมเสิร์ฟ / เช็คบิล) + ป้ายสรุปภาพรวมความคืบหน้ารายเมนู
18. [.] index.html - 📱 ปรับสีพื้นหลังหลักและ overflow-x-clip ป้องกันขอบดำล้นจอแอดมินบนมือถือ
19. [src] App.tsx - 🔊💰 (อัปเดต v2.29.0) ตัวดักฟังออเดอร์โอนชำระแบบเรียลไทม์เพื่อเล่นเสียง "เงินเข้าแล้ว ยอดโอน X บาท" ทันทีในฝั่งร้าน
20. [src/components] CustomerWebsite.tsx - 📲📦 (อัปเดต v2.29.0) เลือกโอนชำระ/แจ้งโอนทันทีในหน้าติดตามออเดอร์ + แสดงสต๊อกคงเหลือและจำกัดจำนวนสั่งตามสต๊อกจริง
21. [src/components] CustomerAppendOrderModal.tsx - 📦 (อัปเดต v2.29.0) แสดงจำนวนสต๊อกคงเหลือและป้องกันสั่งเพิ่มเกินสต๊อกที่มีจริง
22. [src/components] AdminOrdersManager.tsx - 📲 (อัปเดต v2.29.0) ป้ายสถานะการชำระเงินสด/โอนแล้ว + ปุ่มยืนยันยอดโอนเข้าพร้อมเสียงพูดเตือน
23. [src/components] AdminTableManager.tsx - 🪑 (อัปเดต v2.28.6) ล็อกจำนวนโต๊ะถาวรตามแอดมิน + รองรับลบโต๊ะเกิน 6 โต๊ะได้ทันที
24. [src/components] AdminCreateOrderModal.tsx - 🧾📦 (อัปเดต v2.29.0) คีย์ออเดอร์ POS รองรับคุมสต๊อกรายเมนูและเลือกโอนชำระพร้อมเสียงเตือนเงินเข้า
25. [src/components] AdminMenuManager.tsx - 📦 (อัปเดต v2.29.0) ปุ่มคีย์เพิ่ม/ลดสต๊อกรายเมนู (-1 / +1) และตัวกรองเมนูนับสต๊อก/สต๊อกหมด
26. [src/components] MenuFormModal.tsx - 📦 (อัปเดต v2.29.0) ตั้งค่าเปิด-ปิดนับสต๊อกและกำหนดจำนวนคงเหลือรายเมนู พร้อมปิดเมนูอัตโนมัติเมื่อเป็น 0
27. [src/components] AdminShopSettings.tsx - 🏦🔊 (อัปเดต v2.30.3) แสดงสถานะ SLIPOK_API_KEY / SLIPOK_API_URL ที่ชัดเจน พร้อมคำแนะนำหน้า Environment Variables บน Vercel
28. [src/components] OrderReceiptModal.tsx - 🧾 (อัปเดต v2.29.0) แสดงวิธีชำระเงินสด/โอนชำระและยอดโอนในใบเสร็จทั้งแบบพิมพ์และคัดลอกข้อความ
29. [src/components] AdminDailyExpensesManager.tsx - 📊 ตารางรายจ่ายประจำวัน + ปรับแถบเลือกวันที่ให้พอดีจอมือถือ
30. [src] types.ts - 🧬 (อัปเดต v2.29.0) เพิ่มฟิลด์การชำระเงิน (paymentMethod, paymentStatus, transferAmount) และสต๊อกเมนู (trackStock, stockCount)
31. [.] firebase-blueprint.json - 🗄️ (อัปเดต v2.29.0) อัปเดต Schema ข้อมูลการโอนชำระและสต๊อกเมนู
32. [src] revisionInfo.ts - 🏷️ (อัปเดต v2.30.3) อัปเดตเลขเวอร์ชันเป็น 2.30.3 และประวัติการอัปเดต Vercel API & SlipOK
33. [.] package.json - 📦 ซิงก์เวอร์ชัน 2.30.3 + คงค่า dependencies ให้ Vercel/Vite Build ผ่านสมบูรณ์
34. [src/components] AdminSourceCodeExporter.tsx - 📱🏷️ (อัปเดต v2.30.3) รวมโฟลเดอร์ api/ เข้า Patch ZIP และอัปเดตรายการไฟล์ v2.30.3

วิธีอัปเดตผ่านโทรศัพท์ Android:
1. แตกไฟล์ ZIP นี้ในแอป "ไฟล์ (Files)" ของเครื่องมือถือ
2. เปิด GitHub ในมือถือ ไปที่คลัง baan-steak-online
3. อัปโหลดไฟล์ใน src/ และไฟล์ Config ที่รากโปรเจกต์ขึ้นทับ
4. กด Commit changes — Vercel จะ Deploy อัตโนมัติใน 30 วินาที!
==========================================================