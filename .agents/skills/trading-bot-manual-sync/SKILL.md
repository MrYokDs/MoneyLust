---
name: trading-bot-manual-sync
description: มาตรฐานการอัปเดตหน้าคู่มือบอท (/bot/manual) และเอกสารคู่มือบอทให้ตรงกับโค้ดล่าสุด 100% ทุกครั้งที่มีการเปลี่ยนแปลงกฎ ค่าเริ่มต้น API หรือพฤติกรรมของ TradingBot ในโปรเจกต์ MoneyLust
---

# มาตรฐานการอัปเดตคู่มือบอทอัตโนมัติ (Trading Bot Manual Sync)

## บริบทและเหตุผล
บอทเทรดของโปรเจกต์ MoneyLust มีหน้าคู่มืออย่างละเอียดที่ `/bot/manual` (`src/pages/TradingBotManual/`) เพื่อให้ผู้ใช้อ้างอิงกฎการเทรด ค่าเริ่มต้น โควตา API และหัวข้องานวิจัยได้ทุกเมื่อ หากมีการแก้โค้ดบอทโดยไม่แก้คู่มือตามจะทำให้ข้อมูลคลาดเคลื่อนและเข้าใจผิดได้

## ขั้นตอนปฏิบัติมาตรฐาน (Mandatory Procedure)
ทุกครั้งที่แก้ไขไฟล์ใดๆ ที่เกี่ยวข้องกับบอทเทรด (เช่น `src/pages/TradingBot/`, `src/utils/tradingBotEngine.ts`, `src/utils/webullService.ts`, `src/utils/botRemoteSync.ts`, `api/_webullMqttBridge.js`, `src/routes/AppRoutes.tsx`):

1. **ตรวจสอบผลกระทบต่อคู่มือทันที** ก่อนรัน `yarn build` และ Git Commit:
   - เปลี่ยนกฎเข้าซื้อ / ด่านคัดกรอง / กฎข่าว / โหมดสำรอง 1 น. → อัปเดต `ManualEntryAndRiskSection.tsx`
   - เปลี่ยนกฎแบ่งไม้ / TP / SL / Time-Stop / Manual Sell Limit / Trade Halts / ค่าธรรมเนียม → อัปเดต `ManualExitAndSizingSection.tsx`
   - เปลี่ยนกฎเครื่องหลัก / รีโมต / Keep-Alive / Git Archive / ค่าเริ่มต้นใน `DEFAULT_BOT_CONFIG` → อัปเดต `ManualSyncAndSpecSection.tsx`
   - เปลี่ยนการเรียก API / MQTT / แคช / Rate Limit / Soft-Hard Cooldown → อัปเดต `BotApiUsageModal.tsx`
   - เปลี่ยนหรือเพิ่มหัวข้องานวิจัย / Telemetry → อัปเดต `BotResearchRoadmapModal.tsx`
2. **อัปเดตในรอบงานเดียวกันทันที** โดยไม่ต้องรอให้ผู้ใช้ทักหรือถาม
3. ตรวจสอบให้มั่นใจว่าไม่มีตัวเลขหรือคำอธิบายเก่าค้างอยู่ (เช่น รอบสแกน, เปอร์เซ็นต์, ระยะเวลา, หรือเงื่อนไขเดิมที่ถูกยกเลิกไปแล้ว)

