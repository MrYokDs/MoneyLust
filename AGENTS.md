# MoneyLust Project Guidelines & Standards

## 1. Check Before Create (ตรวจสอบก่อนสร้างใหม่เสมอ)
Before creating any new function, React component, or data type:
- **Always inspect `src/types/`** (shared TypeScript types), **`src/components/`** (shared UI components), and **`src/utils/`** (shared utilities/math/helpers) first.
- If a similar component, function, or type already exists, reuse or extend it. Never write duplicate code.

## 2. File Length Limit (จำกัดความยาวไฟล์ไม่เกิน 500-600 บรรทัด)
- No single code file should exceed **500 - 600 lines** unless strictly unavoidable.
- If a file approaches this limit:
  - If it is page-specific UI, split it into sub-components inside `src/pages/<PageName>/sections/`.
  - If a component is used or likely to be used across multiple pages/categories, extract it to `src/components/`.
  - If a function is shared across multiple places, extract it to `src/utils/`.

## 3. Naming Conventions (มาตรฐานการตั้งชื่อ)
- **Variables, functions, and methods** MUST strictly use **`camelCase`** (e.g., `calculateStockTranches`, `maxAvailableBudget`, `handleSelectPortfolio`).
- **React Components, Types, and Interfaces** use **`PascalCase`** (e.g., `StockPlannerForm`, `CalculationResult`).
- Component files: `PascalCase.tsx`. Utility files: `camelCase.ts`.

## 4. Base64 Handling (ห้ามใช้ btoa / atob โดยเด็ดขาด)
- **STRICTLY PROHIBITED**: Never use native `btoa()` or `atob()` functions due to UTF-8/Unicode limitations (fails on Thai language strings).
- Always use standard Base64 handling from `js-base64` (installed in project):
  ```ts
  import { Base64 } from 'js-base64';
  const encoded = Base64.encode(str);
  const decoded = Base64.decode(encodedStr);
  ```

## 5. Page Architecture & Modular Folder Standard
Whenever creating a new page or refactoring existing pages under `src/pages/`:
1. **Never create a single bloated page file**.
2. Create a dedicated directory for each page: `src/pages/<PageName>/`.
3. Inside `src/pages/<PageName>/`:
   - `<PageName>.tsx`: Main page orchestrator (keeps state, hooks, layout; aim for < 300 lines).
   - `types.ts`: Page-specific TypeScript interfaces & types.
   - `index.ts`: Re-export the page component (`export { <PageName>, default } from './<PageName>'; export * from './types';`).
   - `sections/`: Dedicated subfolder containing focused UI sub-components (Forms, Tables, Cards, Modals, EmptyAlerts).
4. Create `src/pages/<PageName>.tsx` to re-export from `./<PageName>/<PageName>` to ensure 100% backward compatibility with routing in `App.tsx`.

For the complete specification and checklist, refer to the skill:
- [SKILL.md](file:///f:/All_Works/Programming/React_Programming/MoneyLust/.agents/skills/common-skills/SKILL.md)

## 6. Continuous Learning Trigger (การเรียนรู้จากคำสั่ง "คราวหลัง" / "ครั้งหน้า")
Whenever the user uses phrases like **"คราวหลัง..."** หรือ **"ครั้งหน้า..."** (e.g., "คราวหลังทำแบบนี้", "ครั้งหน้าให้..."):
- Treat this as an explicit directive to **learn from past mistakes and feedback**.
- **Automatically capture and persist this knowledge** into a brand-new, dedicated skill folder under `.agents/skills/<new-skill-name>/SKILL.md` (separate from `common-skills`).
- Document the context, rationale, standard procedure, and checklist so that the agent adheres to it autonomously in all future tasks.

## 7. Obsolete Code & File Deletion Policy (การลบโค้ด/ไฟล์ที่ไม่จำเป็น - ต้องขออนุญาตก่อนเสมอ)
- If any modification makes existing code, functions, or files redundant or obsolete:
  - **Always ask the user first** whether they want to delete it.
  - **STRICTLY FORBIDDEN to delete any file or code block before receiving explicit permission from the user.**

## 8. Mandatory Build Check (ทดสอบ Build ทุกครั้งหลังแก้โค้ด - ได้รับอนุญาตให้รันอัตโนมัติได้ทันที)
- **Every time code is modified**, you MUST execute `yarn build` (via `cmd /c "yarn build"`) to test for compilation, type errors, or bundle issues immediately.
- **Pre-authorized Execution**: The user has explicitly authorized running `cmd /c "yarn build"` automatically. Do NOT ask for user permission before executing this command.
- Never complete a turn with unverified code modifications.

## 9. Function Documentation & Thai Comments Standard (การเขียน Comment อธิบายฟังก์ชันเป็นภาษาไทย)
- Whenever creating or declaring any function:
  - Must write explanatory comments (JSDoc/TSDoc format).
  - Clearly describe what the function does, its `@param` (parameters), and its `@returns` (returned value).
  - Comments must predominantly be written in **Thai (ภาษาไทย)**.

## 10. Thai Language Standard for Planning Artifacts (การเขียน Implementation Plan เป็นภาษาไทย)
- All `implementation_plan.md`, `walkthrough.md`, and planning artifacts MUST predominantly be written in **Thai (ภาษาไทย)** for clear alignment with the user.

## 11. Centralized Routing & Route Comment Standard (การจัดการโฟลเดอร์ Routes และการเขียน Comment ระบุ Route Path ด้านบนสุดของไฟล์ UI)
- All route paths and route tables MUST be centralized under `src/routes/` (`paths.ts`, `AppRoutes.tsx`).
- Never hardcode route paths in application components; always use constants from `src/routes/paths.ts` (e.g. `PATHS.HOME`, `PATHS.PORTFOLIO(id)`).
- Every main UI page file and its sub-components/sections MUST have a top-of-file comment indicating its route path (`/** Route: /... */`).

## 12. Autonomous Workspace Terminal Execution (สิทธิ์การรัน Terminal อัตโนมัติภายใน Workspace)
- **Pre-authorized Terminal Execution**: The user has explicitly granted full permission to run any terminal command via `run_command` needed for project development, building, testing, linting, code verification, math simulation, and package management autonomously without asking for user permission before executing.
- **Strict Workspace Boundary**: All commands and operations MUST strictly have their working directory (`Cwd`) within the MoneyLust project workspace. It is **STRICTLY FORBIDDEN** to touch, read, modify, or delete anything outside this workspace.
- For complete specification, refer to:
  - [workspace-terminal-execution SKILL.md](file:///f:/All_Works/Programming/React_Programming/MoneyLust/.agents/skills/workspace-terminal-execution/SKILL.md)

## 13. Codebase Knowledge Graph & Graphify Maintenance (การอัปเดต Knowledge Graph ทุกครั้งหลังแก้โค้ด)
- **Automatic Incremental Update**: ทุกครั้งที่มีการแก้ไขหรือเพิ่มไฟล์โค้ดในโปรเจกต์ หลังจากรันคำสั่งทดสอบ Build (`cmd /c "yarn build"`) เรียบร้อยแล้ว ให้รันคำสั่ง `cmd /c "graphify update ."` ทันทีเพื่ออัปเดต Knowledge Graph ความเชื่อมโยงของระบบให้สดใหม่อยู่เสมอ
- **Pre-authorized Execution**: ได้รับอนุญาตจากผู้ใช้ล่วงหน้าให้รันคำสั่ง `cmd /c "graphify update ."` ได้อัตโนมัติทันทีโดยไม่ต้องขออนุญาต
- **Zero Cost & Local AST**: การอัปเดตทำงานบนเครื่องแบบ Incremental ผ่าน Tree-sitter AST รวดเร็วและไม่ใช้ Token ใดๆ
- **Impact Analysis Before Edit**: ก่อนแก้ไขสถาปัตยกรรมหรือฟังก์ชันส่วนกลาง สามารถใช้คำสั่ง `graphify query` หรือ `graphify path` เพื่อวิเคราะห์ผลกระทบข้ามไฟล์ (Blast Radius) ล่วงหน้าได้
- ดูมาตรฐานและรายละเอียดเพิ่มเติมได้ที่:
  - [graphify SKILL.md](file:///f:/All_Works/Programming/React_Programming/MoneyLust/.agents/skills/graphify/SKILL.md)

## 14. Autonomous Git Commit & Push Standard (การทำ Auto Git Commit & Push ทุกครั้งหลังทำงานเสร็จ)
- **Auto Commit & Push หลังทำงานเสร็จ**: ทุกครั้งที่มีการแก้ไขโค้ดหรือทำงานใดๆ ให้ผู้ใช้เสร็จสิ้น และผ่านการทดสอบ Build (`cmd /c "yarn build"`) รวมถึงอัปเดต Knowledge Graph (`cmd /c "graphify update ."`) เรียบร้อยแล้ว ให้รันคำสั่งทำ Git Commit และสั่ง Git Push ขึ้นรีโมทอัตโนมัติทันที
- **Commit Message เป็นภาษาไทย**: ข้อความ Commit Message ต้องเขียนอธิบายสิ่งที่ทำในงานนั้นๆ เป็น **ภาษาไทย (Thai)** ให้กระชับ สื่อความหมาย และชัดเจน
- **Pre-authorized Execution**: ได้รับอนุญาตจากผู้ใช้ล่วงหน้าให้รันคำสั่ง `cmd /c "git add ."`, `cmd /c "git commit -m \"...\""` และ `cmd /c "git push"` ได้อัตโนมัติทันทีโดยไม่ต้องขออนุญาต
- ดูมาตรฐานและรายละเอียดเพิ่มเติมได้ที่:
  - [autonomous-git-commit SKILL.md](file:///f:/All_Works/Programming/React_Programming/MoneyLust/.agents/skills/autonomous-git-commit/SKILL.md)

## 15. Semantic Versioning Before Push Standard (การปรับเลขเวอร์ชันของแอปก่อน Push ทุกครั้ง)
- **ปรับเลขเวอร์ชันใน `package.json` ก่อน Push เสมอ**: ทุกครั้งก่อนทำ Git Commit & Push จะต้องอัปเดตเลขเวอร์ชันใน `package.json` ให้สอดคล้องกับลักษณะของงานตามระบบ 3 ตำแหน่ง (MAJOR.MINOR.PATCH):
  - **ตำแหน่งที่ 1 (MAJOR)**: อัปเดตใหญ่ (Major Update / สถาปัตยกรรมระบบเปลี่ยนใหญ่ / Breaking Changes)
  - **ตำแหน่งที่ 2 (MINOR)**: เพิ่มฟีเจอร์ใหม่ หรือการต่อเติมฟังก์ชันการใช้งาน (Minor Feature / New Capabilities)
  - **ตำแหน่งที่ 3 (PATCH)**: แก้ไขบั๊ก, ปรับแต่ง UI เล็กน้อย, ปรับคำ หรือ Refactor ย่อย (Bug Fix / UI Polish / Maintenance)
- **Pre-authorized Execution**: ได้รับอนุญาตจากผู้ใช้ล่วงหน้าให้อัปเดตเลขเวอร์ชันตามความเหมาะสมได้ทันทีโดยไม่ต้องขออนุญาต

## 16. Mandatory Trading Bot Manual Sync Standard (การอัปเดตหน้าคู่มือบอทให้ตรงกับโค้ดทุกครั้ง)
- **อัปเดตคู่มือบอทเสมอเมื่อมีการเปลี่ยนแปลงระบบบอท**: ทุกครั้งที่มีการแก้ไขกฎการเทรด, ค่าเริ่มต้น (`DEFAULT_BOT_CONFIG`), เงื่อนไขเข้า/ออกออเดอร์, ระบบแบ่งไม้, กฎป้องกันความเสี่ยง (Halt/Pre-T12/Cooldown), ระบบ API/MQTT/Rate Limit, กฎเครื่องหลัก/รีโมต หรือหัวข้องานวิจัยของบอท จะต้องตรวจสอบและอัปเดตหน้าคู่มือบอท (`/bot/manual` ใน `src/pages/TradingBotManual/`) รวมถึง `docs/TRADING_BOT_MANUAL.md` (หากเกี่ยวข้อง) ให้สอดคล้องกับโค้ดล่าสุด **100% ทุกครั้งในรอบงานเดียวกัน** โดยไม่ต้องรอให้ผู้ใช้เตือน
- **Checklist ไฟล์ที่ต้องตรวจอัปเดต**:
  - `src/pages/TradingBotManual/TradingBotManual.tsx`
  - `src/pages/TradingBotManual/sections/ManualEntryAndRiskSection.tsx`
  - `src/pages/TradingBotManual/sections/ManualExitAndSizingSection.tsx`
  - `src/pages/TradingBotManual/sections/ManualSyncAndSpecSection.tsx`
  - `src/pages/TradingBotManual/sections/BotApiUsageModal.tsx`
  - `src/pages/TradingBotManual/sections/BotResearchRoadmapModal.tsx`
- ดูมาตรฐานและรายละเอียดเพิ่มเติมได้ที่:
  - [trading-bot-manual-sync SKILL.md](file:///f:/All_Works/Programming/React_Programming/MoneyLust/.agents/skills/trading-bot-manual-sync/SKILL.md)
