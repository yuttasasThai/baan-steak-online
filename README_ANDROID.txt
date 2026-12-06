==========================================================
คู่มืออัปเดตสำหรับโทรศัพท์ Android (rev-2.30.6 | r07)
ไฟล์: baan-steak-patch-rev-2.30.6-r07-20261206-171952.zip
ร้าน บ้าน สเต็กออนไลน์ (Baan Steak Online)
Repository: https://github.com/yuttasasThai/baan-steak-online
==========================================================

✨ ไฟล์นี้สร้างขึ้นจากเบราว์เซอร์โดยตรง (Client-Side In-Memory ZIP)
รับประกันว่าเป็นไฟล์ .zip แท้ 100% ไม่ใช่ .html

ไฟล์ที่ได้รับการแก้ไขใน rev-2.30.6:
1. [src/components] Circular3DButton.tsx - 🔵 (ใหม่ v2.30.6) ปุ่มไอคอนวงกลม 3 มิติทรงทันสมัย พร้อมแถบตัวเลขมุมปุ่มและมิติขอบนูน
2. [src/components] OrderItemEditorModal.tsx - ✏️ (ใหม่ v2.30.6) หน้าต่างเพิ่ม แก้ไข เปลี่ยนเมนู และลบรายการอาหารรายเมนูในออเดอร์
3. [api] index.ts - ⚡ (อัปเดต v2.30.4) ตัวรับ API บน Vercel Serverless (แก้การอ้างอิงไฟล์สำหรับ Node ESM บน Vercel ให้ทำงาน 100%)
4. [api] _apiRoutes.ts - 🧾🔐 (ย้ายใหม่ v2.30.4) รวม API ตรวจสลิป SlipOK, Payment Gateway และโทเค็น HMAC ไว้ใน api/ เพื่อให้ Vercel รวมไฟล์อัตโนมัติไม่ตกหล่น
5. [.] vercel.json - 🔀 (อัปเดต v2.30.4) ส่ง /api/* เข้า /api โดยตรงเพื่อให้ Vercel Serverless Function ทำงานครบทุกเส้นทาง
6. [src/components] AdminLoginModal.tsx - 🔐 (v2.30.3) ขอโทเค็น HMAC จากเซิร์ฟเวอร์เมื่อเข้าระบบ Admin (รองรับทดสอบจำลอง Gateway ทั้งบน Vercel และ Node)
7. [src/components] PromptPayPaymentModal.tsx - 📲💳 หน้าต่าง QR Code พร้อมเพย์ (แบบกำหนดยอดโอนเองได้) + เช็กสถานะ Payment Gateway + อัปโหลดสลิปอัตโนมัติ
8. [src/utils] promptpayQr.ts - 🧾 ตัวสร้าง Thai EMVCo PromptPay QR Code มาตรฐาน CRC-16/CCITT (รองรับแบบไม่ล็อกยอดเพื่อกรอกยอดโอนเอง)
9. [.] server.ts - ⚡🏷️ (อัปเดต v2.30.4) ใช้ Route กลางจาก api/_apiRoutes.ts + รวมโฟลเดอร์ api/ ในไฟล์ Patch ZIP
10. [src/utils] stockUtils.ts - 📦 (ใหม่ v2.29.0) ตัวช่วยคำนวณสถานะสต๊อกคงเหลือ จำกัดจำนวนสั่งสูงสุด และตัดสต๊อกอัตโนมัติเมื่อสั่งซื้อ
11. [src/utils] orderPrepUtils.ts - ⏱️ (อัปเดต v2.28.9) คำนวณเวลาเตรียมอาหาร (รวมหมวดสปาเก็ตตี้) ประเมิน SLA และตัวช่วยตรวจสอบรายการที่ถูกยกเลิก
12. [src/services] menuService.ts - ✏️💾 (อัปเดต v2.30.6) เพิ่ม updateOrderLineItem / removeOrderLineItem แก้ไข เปลี่ยนเมนู และลบรายเมนูพร้อมคุมสต๊อก
13. [.] firestore.rules - 🛡️ (อัปเดต v2.28.6) ล็อกฐานข้อมูลห้ามแท็บเก่าสร้างเมนูเริ่มต้น (menu_seed/menu_drink/menu_00) และห้ามรีเซ็ตจำนวนโต๊ะเป็น 8 โต๊ะ
14. [src/components] OrderStatusModal.tsx - 🎯✏️ (อัปเดต v2.30.6) เพิ่มปุ่มวงกลมเพิ่ม/แก้ไข/เปลี่ยนเมนู และลบรายการอาหารรายเมนูใน Popup สถานะ
15. [src/components] TableDetailModal.tsx - 🍽️ (อัปเดต v2.28.4) ปิดปุ่มย้อนกลับในหน้าจัดการโต๊ะ + แสดงสถานะออเดอร์หลักที่ขยับตามรายเมนูอัตโนมัติ
16. [src/components] IncomingOrderModal.tsx - 🔔 (อัปเดต v2.28.4) คงหน้าต่างสถานะรายเมนู/เช็คบิลไว้เมื่อออเดอร์หลักขยับเป็นส่งแล้ว + เชื่อมต่อสถานะวงกลม
17. [src/utils] audioAlert.ts - 🔊💰 (อัปเดต v2.29.0) เสียงพูดแจ้งเตือน "เงินเข้าแล้ว ยอดโอน X บาท" แบบป้องกันพูดซ้ำ + แจ้งสถานะรายเมนู
18. [src/components] CheckBillModal.tsx - 💰📲 (อัปเดต v2.29.0) เลือกวิธีชำระเงินสด/โอนชำระ + ปรับยอดโอน + เสียงเตือนเงินเข้า + คุมสต๊อกตอนเพิ่มเมนู
19. [src/components] CircularStatusStepper.tsx - 🆕 ไอคอนสถานะออเดอร์วงกลมทรงทันสมัย (รับออเดอร์ / กำลังทำ / พร้อมเสิร์ฟ / เช็คบิล) + ป้ายสรุปภาพรวมความคืบหน้ารายเมนู
20. [.] index.html - 📱 ปรับสีพื้นหลังหลักและ overflow-x-clip ป้องกันขอบดำล้นจอแอดมินบนมือถือ
21. [src] App.tsx - ⚡🛡️ (อัปเดต v2.30.5) แยกการดึงข้อมูลฝั่งลูกค้า/Admin ลดโควตาอ่าน ~90% + แสดงแบนเนอร์และแคชสำรองเมื่อโควตาเต็ม
22. [src/components] CustomerWebsite.tsx - 📲📦 (อัปเดต v2.29.0) เลือกโอนชำระ/แจ้งโอนทันทีในหน้าติดตามออเดอร์ + แสดงสต๊อกคงเหลือและจำกัดจำนวนสั่งตามสต๊อกจริง
23. [src/components] CustomerAppendOrderModal.tsx - 📦 (อัปเดต v2.29.0) แสดงจำนวนสต๊อกคงเหลือและป้องกันสั่งเพิ่มเกินสต๊อกที่มีจริง
24. [src/components] AdminOrdersManager.tsx - 🔵✏️ (อัปเดต v2.30.6) ปรับปุ่มจัดการและปุ่มรายการออเดอร์เป็นไอคอนวงกลม 3 มิติเรียงแนวนอน + แก้ไข/เปลี่ยน/ลบรายเมนู
25. [src/components] AdminTableManager.tsx - 🪑 (อัปเดต v2.28.6) ล็อกจำนวนโต๊ะถาวรตามแอดมิน + รองรับลบโต๊ะเกิน 6 โต๊ะได้ทันที
26. [src/components] AdminCreateOrderModal.tsx - 🧾📦 (อัปเดต v2.29.0) คีย์ออเดอร์ POS รองรับคุมสต๊อกรายเมนูและเลือกโอนชำระพร้อมเสียงเตือนเงินเข้า
27. [src/components] AdminMenuManager.tsx - 📦 (อัปเดต v2.29.0) ปุ่มคีย์เพิ่ม/ลดสต๊อกรายเมนู (-1 / +1) และตัวกรองเมนูนับสต๊อก/สต๊อกหมด
28. [src/components] MenuFormModal.tsx - 📦 (อัปเดต v2.29.0) ตั้งค่าเปิด-ปิดนับสต๊อกและกำหนดจำนวนคงเหลือรายเมนู พร้อมปิดเมนูอัตโนมัติเมื่อเป็น 0
29. [src/components] AdminShopSettings.tsx - 🏦🔍 (อัปเดต v2.30.4) เพิ่มตัวตรวจสาเหตุ API / คีย์บน Vercel แบบละเอียด พร้อมปุ่มกดเช็กสถานะ SlipOK ใหม่ทันที
30. [src/components] OrderReceiptModal.tsx - 🧾 แสดงวิธีชำระเงินสด/โอนชำระและยอดโอนในใบเสร็จทั้งแบบพิมพ์และคัดลอกข้อความ
31. [src/components] AdminDailyExpensesManager.tsx - 📊 ตารางรายจ่ายประจำวัน + ปรับแถบเลือกวันที่ให้พอดีจอมือถือ
32. [src] types.ts - 🧬 เพิ่มฟิลด์การชำระเงิน (paymentMethod, paymentStatus, transferAmount) และสต๊อกเมนู (trackStock, stockCount)
33. [.] firebase-blueprint.json - 🗄️ อัปเดต Schema ข้อมูลการโอนชำระและสต๊อกเมนู
34. [src] firebase.ts - 💾 (อัปเดต v2.30.5) เปิดใช้ Firestore Persistent Local Cache (IndexedDB) + ตรวจจับ Quota Exceeded อัตโนมัติ
35. [src] revisionInfo.ts - 🏷️ (อัปเดต v2.30.6) อัปเดตเลขเวอร์ชันเป็น 2.30.6 และบันทึกฟีเจอร์ปุ่มวงกลม 3 มิติ + แก้ไขรายเมนู
36. [.] package.json - 📦 ซิงก์เวอร์ชัน 2.30.6 + คงค่า dependencies ให้ Vercel/Vite Build ผ่านสมบูรณ์
37. [src/components] AdminSourceCodeExporter.tsx - 📱🏷️ (อัปเดต v2.30.6) อัปเดตรายการไฟล์และเวอร์ชัน 2.30.6

วิธีอัปเดตผ่านโทรศัพท์ Android:
1. แตกไฟล์ ZIP นี้ในแอป "ไฟล์ (Files)" ของเครื่องมือถือ
2. เปิด GitHub ในมือถือ ไปที่คลัง baan-steak-online
3. อัปโหลดไฟล์ใน src/ และไฟล์ Config ที่รากโปรเจกต์ขึ้นทับ
4. กด Commit changes — Vercel จะ Deploy อัตโนมัติใน 30 วินาที!
==========================================================