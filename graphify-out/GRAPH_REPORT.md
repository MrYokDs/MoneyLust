# Graph Report - MoneyLust  (2026-12-18)

## Corpus Check
- 131 files · ~177,996 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: .example 1, (none) 1, .ico 1)

## Summary
- 771 nodes · 1957 edges · 40 communities (31 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 24 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `cd1c9775`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- main.tsx
- react
- SavedPlans/SavedPlans.tsx
- usMarketTime.ts
- dependencies
- package.json
- MarketTable.tsx
- React Page & Code Architecture Standards
- compilerOptions
- githubGistSync.ts
- devDependencies
- TradingBot/TradingBot.tsx
- compilerOptions
- webull_quote.py
- eslint.config.js
- _webullCore.js
- tsconfig.json
- vercel.json
- 2. คำสั่งหลักในการใช้งาน (Core CLI Commands)
- Autonomous Build Verification (การทดสอบ Build อัตโนมัติโดยไม่ต้องขออนุญาต)
- Autonomous Workspace Terminal Execution (มาตรฐานการรันคำสั่ง Terminal อัตโนมัติภายใน Workspace)
- rules/graphify.md
- workflows/graphify.md
- stockPlannerSlice.ts
- scripts
- _webullCore.d.ts
- คู่มือการทำงานและเงื่อนไขบอทเทรดจำลอง MoneyLust (Paper Trading Bot)
- Autonomous Git Commit & Push Standard (การทำ Git Commit & Push อัตโนมัติหลังทำงานเสร็จ)
- tradingBotEngine.ts
- StockPlanner/StockPlanner.tsx
- MoneyLust Project Guidelines & Standards
- botRemoteSync.ts
- webullService.ts
- TradingBot/types.ts
- WebullTokenModal.tsx
- analyzePullbackFromBars
- getUsMarket23hSessionStatus

## God Nodes (most connected - your core abstractions)
1. `react` - 60 edges
2. `@mui/material` - 58 edges
3. `TradingBot()` - 43 edges
4. `lucide-react` - 42 edges
5. `GlassCard()` - 31 edges
6. `formatCurrency()` - 30 edges
7. `CalculationResult` - 26 edges
8. `useAppDispatch()` - 22 edges
9. `compilerOptions` - 22 edges
10. `SavedPlans()` - 20 edges

## Surprising Connections (you probably didn't know these)
- `ก. หน้าหลัก (`<PageName>.tsx`)` --references--> `useAppDispatch()`  [INFERRED]
  .agents/skills/common-skills/SKILL.md → src/store/index.ts
- `ด่านที่ 1: เงื่อนไขพื้นฐานและความปลอดภัย (`evaluateCandidateEligibility`)` --references--> `evaluateCandidateEligibility()`  [INFERRED]
  docs/TRADING_BOT_MANUAL.md → src/utils/tradingBotEngine.ts
- `3. Naming Conventions (มาตรฐานการตั้งชื่อ)` --references--> `StockPlannerForm()`  [INFERRED]
  AGENTS.md → src/pages/StockPlanner/sections/StockPlannerForm.tsx
- `5. มาตรฐานการตั้งชื่อ (Naming Conventions)` --references--> `StockOption`  [INFERRED]
  .agents/skills/common-skills/SKILL.md → src/pages/StockPlanner/types.ts
- `5. กฎพิเศษ: หุ้นเพิ่งพุ่ง + สลับพอร์ต + ตั้งคำสั่งรอ + โหมดสำรอง 6 นาที` --references--> `PendingBuyOrder`  [INFERRED]
  docs/TRADING_BOT_MANUAL.md → src/pages/TradingBot/types.ts

## Import Cycles
- 2-file cycle: `src/components/trading-note/TradingNoteContent.tsx -> src/components/trading-note/index.ts -> src/components/trading-note/TradingNoteContent.tsx`
- 4-file cycle: `src/pages/SavedPlans.tsx -> src/pages/SavedPlans/SavedPlans.tsx -> src/routes/index.ts -> src/routes/AppRoutes.tsx -> src/pages/SavedPlans.tsx`
- 4-file cycle: `src/pages/StockPlanner.tsx -> src/pages/StockPlanner/StockPlanner.tsx -> src/routes/index.ts -> src/routes/AppRoutes.tsx -> src/pages/StockPlanner.tsx`
- 5-file cycle: `src/pages/Market.tsx -> src/pages/Market/Market.tsx -> src/pages/Market/sections/MarketTable.tsx -> src/routes/index.ts -> src/routes/AppRoutes.tsx -> src/pages/Market.tsx`

## Communities (40 total, 9 thin omitted)

### Community 0 - "main.tsx"
Cohesion: 0.29
Nodes (5): react-dom, react-redux, @tanstack/react-query, queryClient, store

### Community 1 - "react"
Cohesion: 0.08
Nodes (54): 5. มาตรฐานการตั้งชื่อ (Naming Conventions), lucide-react, @mui/material, react, CurrencyTextField(), CurrencyTextFieldProps, formatNumberWithCommas(), GlassCard() (+46 more)

### Community 2 - "SavedPlans/SavedPlans.tsx"
Cohesion: 0.06
Nodes (33): react-router-dom, @reduxjs/toolkit, App(), Layout(), LayoutProps, InvestmentPlan(), loadSavedConfig(), DailyGrowthTable() (+25 more)

### Community 3 - "usMarketTime.ts"
Cohesion: 0.14
Nodes (28): FloatingTradingNoteWindow(), FloatingTradingNoteWindowProps, NotePosition, MarketHolidaysTab(), MarketHolidaysTabProps, TradingNoteContent(), TradingNoteContentProps, TradingWindowsTab() (+20 more)

### Community 4 - "dependencies"
Cohesion: 0.06
Nodes (36): dependencies, async-mutex, axios, dayjs, @emotion/react, @emotion/styled, formik, @formkit/auto-animate (+28 more)

### Community 5 - "package.json"
Cohesion: 0.06
Nodes (34): name, private, type, version, async-mutex, axios, @emotion/react, @emotion/styled (+26 more)

### Community 6 - "MarketTable.tsx"
Cohesion: 0.19
Nodes (16): Market(), MarketHeader(), MarketHeaderProps, MarketSparkline(), MarketSparklineProps, formatVolume(), MarketTable(), MarketTableProps (+8 more)

### Community 7 - "React Page & Code Architecture Standards"
Cohesion: 0.12
Nodes (15): 10. การแบ่งหน้าที่ (Responsibilities Separation), 11. การจัดการ Routing และ Route Paths (`src/routes/`), 12. Checklist ก่อนและหลังเขียนโค้ด, 1. กฎสำคัญที่สุด: ตรวจสอบก่อนสร้างใหม่เสมอ (Check Before Create), 2. การจัดการโค้ดหรือไฟล์ที่ไม่จำเป็น: ต้องถามก่อนลบเสมอ (Ask Before Delete), 3. การทดสอบ Build ทุกครั้งที่มีการแก้ไขโค้ด (Mandatory Build Check - รันอัตโนมัติได้ทันที), 4. กฎจำกัดขนาดไฟล์ไม่เกิน 500 - 600 บรรทัด (File Length Limit), 6. มาตรฐานการจัดการ Base64 (ห้ามใช้ btoa / atob โดยเด็ดขาด) (+7 more)

### Community 8 - "compilerOptions"
Cohesion: 0.08
Nodes (23): compilerOptions, allowImportingTsExtensions, baseUrl, composite, isolatedModules, jsx, lib, module (+15 more)

### Community 9 - "githubGistSync.ts"
Cohesion: 0.14
Nodes (34): DataBackupModal(), GistSyncStartupModal(), useGistAutoSync(), BACKUP_KEYS, copyBackupToClipboard(), downloadBackupJson(), getExportPayload(), importBackupFromJson() (+26 more)

### Community 10 - "devDependencies"
Cohesion: 0.15
Nodes (13): devDependencies, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals, @types/node, @types/react (+5 more)

### Community 11 - "TradingBot/TradingBot.tsx"
Cohesion: 0.18
Nodes (20): 5. กฎพิเศษ: หุ้นเพิ่งพุ่ง + สลับพอร์ต + ตั้งคำสั่งรอ + โหมดสำรอง 6 นาที, BotConfigPanel(), BotHeaderBar(), BotPositionsAndLogSection(), PaperAccountSettingsModal(), loadSavedBotConfig(), loadSavedBotLogs(), loadSavedPaperAccount() (+12 more)

### Community 12 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, noEmit, skipLibCheck, strict (+2 more)

### Community 14 - "eslint.config.js"
Cohesion: 0.33
Nodes (5): @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals, typescript-eslint

### Community 15 - "_webullCore.js"
Cohesion: 0.07
Nodes (42): fetchBarsDirect(), fetchBarsFromWebull(), fetchBarsFromYahoo(), getCurrentTradingCycleStartMs(), handler(), parseBarTimestampMs(), WebullBarItem, fetchWebullNewsDirect() (+34 more)

### Community 19 - "2. คำสั่งหลักในการใช้งาน (Core CLI Commands)"
Cohesion: 0.20
Nodes (9): 1. วัตถุประสงค์และประโยชน์ในโปรเจกต์ MoneyLust (Core Purpose), 2.1 การสกัดและสร้าง Knowledge Graph ใหม่ (Extraction), 2.2 การอัปเดต Graph หลังแก้ไขโค้ด (Incremental Update), 2.3 การสร้าง Interactive Web Visualizer (HTML Export), 2.4 การสืบค้นความสัมพันธ์ในโค้ด (Query & Path Tracing), 2. คำสั่งหลักในการใช้งาน (Core CLI Commands), 3. ขั้นตอนการนำไปใช้ใน Workflow การพัฒนา (Development Workflow), 4. รายการไฟล์ Output ที่สร้างขึ้น (`graphify-out/`) (+1 more)

### Community 20 - "Autonomous Build Verification (การทดสอบ Build อัตโนมัติโดยไม่ต้องขออนุญาต)"
Cohesion: 0.29
Nodes (6): 1. ที่มาและบริบท (Context & Origin), 2. เหตุผลและความสำคัญ (Rationale), 3. ระเบียบปฏิบัติมาตรฐาน (Standard Procedure), 4. รายการตรวจสอบ (Checklist), Autonomous Build Verification (การทดสอบ Build อัตโนมัติโดยไม่ต้องขออนุญาต), กฎปฏิบัติ:

### Community 21 - "Autonomous Workspace Terminal Execution (มาตรฐานการรันคำสั่ง Terminal อัตโนมัติภายใน Workspace)"
Cohesion: 0.33
Nodes (5): 1. บริบทและสิทธิ์ที่ได้รับอนุญาต (Context & Authorization), 2. คำสั่งที่ได้รับอนุญาตให้รันอัตโนมัติ (Pre-Authorized Command Patterns), 3. กฎเหล็กในการรันคำสั่ง (Mandatory Rules), 4. รายการตรวจสอบก่อนรันคำสั่ง (Checklist), Autonomous Workspace Terminal Execution (มาตรฐานการรันคำสั่ง Terminal อัตโนมัติภายใน Workspace)

### Community 24 - "stockPlannerSlice.ts"
Cohesion: 0.10
Nodes (27): DailyGrowthTableProps, GrowthPlanFormProps, PortfolioBenchmarkCardProps, DAILY_RETURN_PRESETS, DailyReturnPreset, GrowthPlanFormData, PortfolioGrowthPlanCardProps, PortfolioSelectFieldProps (+19 more)

### Community 25 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, preview

### Community 29 - "คู่มือการทำงานและเงื่อนไขบอทเทรดจำลอง MoneyLust (Paper Trading Bot)"
Cohesion: 0.14
Nodes (13): 10. ระบบซิงก์ข้ามอุปกรณ์ (Cross-Device GitHub Gist Sync), 11. ประวัติเทรด, Activity Log, การเทียบเวอร์ชันกฎ และไฟล์ Export, 12. ตารางสรุปค่าเริ่มต้นทั้งหมด (Default Configuration), 13. ไฟล์ซอร์สโค้ดหลักที่เกี่ยวข้อง, 1. ภาพรวมสถาปัตยกรรมและตารางเวลาการทำงาน, 2. การดึงข้อมูลตลาดและระบบแคชป้องกัน Rate Limit, 4. กฎการคัดกรองข่าว (2-Tier News Catalyst & Bad News Filter), 6. การบริหารเงินทุนและการแบ่งไม้ถัวเฉลี่ย (Position Sizing & Dynamic Tranches) (+5 more)

### Community 30 - "Autonomous Git Commit & Push Standard (การทำ Git Commit & Push อัตโนมัติหลังทำงานเสร็จ)"
Cohesion: 0.25
Nodes (7): 1. ที่มาและบริบท (Context & Origin), 2. เหตุผลและความสำคัญ (Rationale), 3. ระเบียบปฏิบัติมาตรฐาน (Standard Procedure), 4. รายการตรวจสอบ (Checklist), Autonomous Git Commit & Push Standard (การทำ Git Commit & Push อัตโนมัติหลังทำงานเสร็จ), ลำดับขั้นตอนการทำงาน (Workflow Sequence):, โครงสร้างเลขเวอร์ชัน 3 ตำแหน่ง (MAJOR.MINOR.PATCH):

### Community 31 - "tradingBotEngine.ts"
Cohesion: 0.12
Nodes (28): 8. สูตรคำนวณค่าธรรมเนียมจริง Webull Thailand และกำไรสุทธิ, ตารางแบ่งไม้และระยะแนวรับแบบขั้นบันได (`calculateDynamicTranches` + `getTrancheStepDropPercent`), buildDynamicTranchePrices(), calculateAffordableShares(), calculateAllowedBudget(), calculateDynamicTranches(), calculateEffectiveStopLossPercent(), calculateNetTakeProfitPrice() (+20 more)

### Community 32 - "StockPlanner/StockPlanner.tsx"
Cohesion: 0.10
Nodes (29): InfoTooltipLabel(), InfoTooltipLabelProps, CompanyInsightsCard(), CompanyInsightsCardProps, EmptyPlannerAlert(), FinancialMetricCard(), FinancialMetricCardProps, StockPlannerFormProps (+21 more)

### Community 33 - "MoneyLust Project Guidelines & Standards"
Cohesion: 0.12
Nodes (16): 10. Thai Language Standard for Planning Artifacts (การเขียน Implementation Plan เป็นภาษาไทย), 11. Centralized Routing & Route Comment Standard (การจัดการโฟลเดอร์ Routes และการเขียน Comment ระบุ Route Path ด้านบนสุดของไฟล์ UI), 12. Autonomous Workspace Terminal Execution (สิทธิ์การรัน Terminal อัตโนมัติภายใน Workspace), 13. Codebase Knowledge Graph & Graphify Maintenance (การอัปเดต Knowledge Graph ทุกครั้งหลังแก้โค้ด), 14. Autonomous Git Commit & Push Standard (การทำ Auto Git Commit & Push ทุกครั้งหลังทำงานเสร็จ), 15. Semantic Versioning Before Push Standard (การปรับเลขเวอร์ชันของแอปก่อน Push ทุกครั้ง), 1. Check Before Create (ตรวจสอบก่อนสร้างใหม่เสมอ), 2. File Length Limit (จำกัดความยาวไฟล์ไม่เกิน 500-600 บรรทัด) (+8 more)

### Community 34 - "botRemoteSync.ts"
Cohesion: 0.25
Nodes (13): dayjs, notistack, BotVersionArchiveDialog(), BotVersionArchiveDialogProps, PaperPortfolioCardsProps, PaperAccountState, fetchBotRemoteState(), fetchBotVersionHistory() (+5 more)

### Community 35 - "webullService.ts"
Cohesion: 0.16
Nodes (14): WebullRealTimeQuote, classifyNewsHeadline(), fetchPositiveNewsCatalyst(), fetchWebullIntradayBars(), fetchWebullStockNews(), intradayBarsCache, ScreenerResponse, stockQuoteCache (+6 more)

### Community 36 - "TradingBot/types.ts"
Cohesion: 0.26
Nodes (12): BotConfigPanelProps, BotPositionsAndLogSectionProps, BotConfig, BotLogEntry, BotScanPeriod, BotStrategyMode, DEFAULT_BOT_CONFIG, PaperPosition (+4 more)

### Community 37 - "WebullTokenModal.tsx"
Cohesion: 0.45
Nodes (8): WebullTokenBadge(), WebullTokenModal(), WebullTokenModalProps, createWebullToken(), fetchWebullTokenStatus(), refreshWebullToken(), verifyWebullToken(), WebullTokenInfo

### Community 38 - "analyzePullbackFromBars"
Cohesion: 0.40
Nodes (6): 3. เกณฑ์คัดกรองหุ้นเข้าซื้อ (Entry Rules), ด่านที่ 1: เงื่อนไขพื้นฐานและความปลอดภัย (`evaluateCandidateEligibility`), ด่านที่ 2: กฎห้ามซื้อบนยอดดอยและย่อตัวทั้ง 2 จุด (`analyzePullbackFromBars` — เปิดเป็นค่าเริ่มต้น), ด่านที่ 3: เช็กรายวินาที — รอดิ่งลงต่อเนื่อง 15 วินาที (`evaluateContinuousDropSeconds` — เปิดเป็นค่าเริ่มต้น), analyzePullbackFromBars(), evaluateContinuousDropSeconds()

### Community 39 - "getUsMarket23hSessionStatus"
Cohesion: 0.60
Nodes (5): getMarketHolidayForUsDate(), getLiveUsMarketScanPeriod(), getUsMarket23hSessionStatus(), getUsNyDateIso(), isWithinPreCloseWindow()

## Knowledge Gaps
- **242 isolated node(s):** `WebullCredentials`, `WebullRequestOptions`, `RFC-3986`, `WebullBarItem`, `WebullNewsItem` (+237 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 284 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `StockPlanner/StockPlanner.tsx`, `main.tsx`, `SavedPlans/SavedPlans.tsx`, `usMarketTime.ts`, `TradingBot/types.ts`, `package.json`, `WebullTokenModal.tsx`, `MarketTable.tsx`, `botRemoteSync.ts`, `githubGistSync.ts`, `TradingBot/TradingBot.tsx`, `stockPlannerSlice.ts`?**
  _High betweenness centrality (0.134) - this node is a cross-community bridge._
- **Why does `@mui/material` connect `react` to `StockPlanner/StockPlanner.tsx`, `SavedPlans/SavedPlans.tsx`, `usMarketTime.ts`, `TradingBot/types.ts`, `package.json`, `WebullTokenModal.tsx`, `MarketTable.tsx`, `botRemoteSync.ts`, `githubGistSync.ts`, `TradingBot/TradingBot.tsx`, `stockPlannerSlice.ts`?**
  _High betweenness centrality (0.121) - this node is a cross-community bridge._
- **Why does `dependencies` connect `dependencies` to `package.json`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `TradingBot()` (e.g. with `loadSavedBotConfig()` and `loadSavedBotLogs()`) actually correct?**
  _`TradingBot()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `WebullCredentials`, `WebullRequestOptions`, `RFC-3986` to the rest of the system?**
  _242 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.08280638361939174 - nodes in this community are weakly interconnected._
- **Should `SavedPlans/SavedPlans.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0647887323943662 - nodes in this community are weakly interconnected._