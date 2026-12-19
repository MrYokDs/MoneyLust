# Graph Report - MoneyLust  (2026-12-19)

## Corpus Check
- 139 files · ~205,049 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: .example 1, (none) 1, .ico 1)

## Summary
- 795 nodes · 2047 edges · 44 communities (35 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 24 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `99975727`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- halts.ts
- react
- SavedPlans/SavedPlans.tsx
- TradingNoteHeaderWidget.tsx
- dependencies
- package.json
- MarketTable.tsx
- React Page & Code Architecture Standards
- compilerOptions
- githubGistSync.ts
- devDependencies
- tradingBotEngine.ts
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
- TradingBot/TradingBot.tsx
- StockPlanner/StockPlanner.tsx
- MoneyLust Project Guidelines & Standards
- InvestmentPlan/InvestmentPlan.tsx
- usMarketTime.ts
- webullService.ts
- WebullTokenModal.tsx
- DailyGrowthTable.tsx
- TradingBot/types.ts
- PortfolioGrowthPlanCard.tsx
- InvestmentPlan/types.ts
- analyzePullbackFromBars
- marketHaltsService.ts

## God Nodes (most connected - your core abstractions)
1. `react` - 64 edges
2. `@mui/material` - 62 edges
3. `TradingBot()` - 48 edges
4. `lucide-react` - 46 edges
5. `GlassCard()` - 39 edges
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
- `5. มาตรฐานการตั้งชื่อ (Naming Conventions)` --references--> `TrancheDetailsTable()`  [INFERRED]
  .agents/skills/common-skills/SKILL.md → src/pages/StockPlanner/sections/TrancheDetailsTable.tsx
- `3. Naming Conventions (มาตรฐานการตั้งชื่อ)` --references--> `CalculationResult`  [INFERRED]
  AGENTS.md → src/types/stock.ts
- `5. มาตรฐานการตั้งชื่อ (Naming Conventions)` --references--> `CalculationResult`  [INFERRED]
  .agents/skills/common-skills/SKILL.md → src/types/stock.ts

## Import Cycles
- 2-file cycle: `src/components/trading-note/TradingNoteContent.tsx -> src/components/trading-note/index.ts -> src/components/trading-note/TradingNoteContent.tsx`
- 4-file cycle: `src/pages/SavedPlans.tsx -> src/pages/SavedPlans/SavedPlans.tsx -> src/routes/index.ts -> src/routes/AppRoutes.tsx -> src/pages/SavedPlans.tsx`
- 4-file cycle: `src/pages/StockPlanner.tsx -> src/pages/StockPlanner/StockPlanner.tsx -> src/routes/index.ts -> src/routes/AppRoutes.tsx -> src/pages/StockPlanner.tsx`
- 5-file cycle: `src/pages/Market.tsx -> src/pages/Market/Market.tsx -> src/pages/Market/sections/MarketTable.tsx -> src/routes/index.ts -> src/routes/AppRoutes.tsx -> src/pages/Market.tsx`

## Communities (44 total, 9 thin omitted)

### Community 0 - "halts.ts"
Cohesion: 0.53
Nodes (5): ActiveMarketHalt, extractXmlTag(), getCurrentNyComparableNumber(), handler(), toNyComparableNumber()

### Community 1 - "react"
Cohesion: 0.07
Nodes (53): lucide-react, @mui/material, react, CurrencyTextField(), CurrencyTextFieldProps, formatNumberWithCommas(), GlassCard(), GlassCardProps (+45 more)

### Community 2 - "SavedPlans/SavedPlans.tsx"
Cohesion: 0.10
Nodes (10): SavedPlans(), EmptyPlansAlert(), PortfolioHeader(), SavedPlansModals(), SavedPlansModalsProps, TimelineFilter(), TimelineFilterProps, PlanToDelete (+2 more)

### Community 3 - "TradingNoteHeaderWidget.tsx"
Cohesion: 0.16
Nodes (24): FloatingTradingNoteWindow(), FloatingTradingNoteWindowProps, NotePosition, MarketHolidaysTab(), MarketHolidaysTabProps, TradingNoteContent(), TradingNoteContentProps, TradingWindowsTab() (+16 more)

### Community 4 - "dependencies"
Cohesion: 0.06
Nodes (36): dependencies, async-mutex, axios, dayjs, @emotion/react, @emotion/styled, formik, @formkit/auto-animate (+28 more)

### Community 5 - "package.json"
Cohesion: 0.06
Nodes (34): name, private, type, version, async-mutex, axios, @emotion/react, @emotion/styled (+26 more)

### Community 6 - "MarketTable.tsx"
Cohesion: 0.18
Nodes (16): Market(), MarketHeader(), MarketHeaderProps, MarketSparkline(), MarketSparklineProps, formatVolume(), MarketTable(), MarketTableProps (+8 more)

### Community 7 - "React Page & Code Architecture Standards"
Cohesion: 0.12
Nodes (15): 10. การแบ่งหน้าที่ (Responsibilities Separation), 11. การจัดการ Routing และ Route Paths (`src/routes/`), 12. Checklist ก่อนและหลังเขียนโค้ด, 1. กฎสำคัญที่สุด: ตรวจสอบก่อนสร้างใหม่เสมอ (Check Before Create), 2. การจัดการโค้ดหรือไฟล์ที่ไม่จำเป็น: ต้องถามก่อนลบเสมอ (Ask Before Delete), 3. การทดสอบ Build ทุกครั้งที่มีการแก้ไขโค้ด (Mandatory Build Check - รันอัตโนมัติได้ทันที), 4. กฎจำกัดขนาดไฟล์ไม่เกิน 500 - 600 บรรทัด (File Length Limit), 6. มาตรฐานการจัดการ Base64 (ห้ามใช้ btoa / atob โดยเด็ดขาด) (+7 more)

### Community 8 - "compilerOptions"
Cohesion: 0.08
Nodes (23): compilerOptions, allowImportingTsExtensions, baseUrl, composite, isolatedModules, jsx, lib, module (+15 more)

### Community 9 - "githubGistSync.ts"
Cohesion: 0.08
Nodes (48): react-dom, react-redux, @reduxjs/toolkit, @tanstack/react-query, App(), DataBackupModal(), GistSyncStartupModal(), Layout() (+40 more)

### Community 10 - "devDependencies"
Cohesion: 0.15
Nodes (13): devDependencies, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals, @types/node, @types/react (+5 more)

### Community 11 - "tradingBotEngine.ts"
Cohesion: 0.12
Nodes (28): 8. สูตรคำนวณค่าธรรมเนียมจริง Webull Thailand และกำไรสุทธิ, ตารางแบ่งไม้และระยะแนวรับ (`calculateDynamicTranches` + `getTrancheStepDropPercent`), buildDynamicTranchePrices(), calculateAffordableShares(), calculateAllowedBudget(), calculateDynamicTranches(), calculateEffectiveStopLossPercent(), calculateNetTakeProfitPrice() (+20 more)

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
Cohesion: 0.19
Nodes (14): TradingFeeSectionProps, initialState, loadPlansFromLocalStorage(), loadPortfoliosFromLocalStorage(), savePlansToLocalStorage(), savePortfoliosToLocalStorage(), stockPlannerSlice, StockPlannerState (+6 more)

### Community 25 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, preview

### Community 29 - "คู่มือการทำงานและเงื่อนไขบอทเทรดจำลอง MoneyLust (Paper Trading Bot)"
Cohesion: 0.14
Nodes (13): 10. ระบบซิงก์ข้ามอุปกรณ์ (Cross-Device GitHub Gist Sync), 11. ประวัติเทรด, Activity Log, การเทียบเวอร์ชันกฎ และไฟล์ Export, 12. ตารางสรุปค่าเริ่มต้นทั้งหมด (Default Configuration), 13. ไฟล์ซอร์สโค้ดหลักที่เกี่ยวข้อง, 1. ภาพรวมสถาปัตยกรรมและตารางเวลาการทำงาน, 2. การดึงข้อมูลตลาดและระบบแคชป้องกัน Rate Limit, 4. กฎการคัดกรองข่าว (2-Tier News Catalyst & Bad News Filter), 6. การบริหารเงินทุนและการแบ่งไม้ถัวเฉลี่ย (Position Sizing & Dynamic Tranches) (+5 more)

### Community 30 - "Autonomous Git Commit & Push Standard (การทำ Git Commit & Push อัตโนมัติหลังทำงานเสร็จ)"
Cohesion: 0.25
Nodes (7): 1. ที่มาและบริบท (Context & Origin), 2. เหตุผลและความสำคัญ (Rationale), 3. ระเบียบปฏิบัติมาตรฐาน (Standard Procedure), 4. รายการตรวจสอบ (Checklist), Autonomous Git Commit & Push Standard (การทำ Git Commit & Push อัตโนมัติหลังทำงานเสร็จ), ลำดับขั้นตอนการทำงาน (Workflow Sequence):, โครงสร้างเลขเวอร์ชัน 3 ตำแหน่ง (MAJOR.MINOR.PATCH):

### Community 31 - "TradingBot/TradingBot.tsx"
Cohesion: 0.15
Nodes (32): 5. กฎพิเศษ: หุ้นเพิ่งพุ่ง + สลับพอร์ต + ตั้งคำสั่งรอ + โหมดสำรอง 6 นาที, dayjs, notistack, BotConfigPanelProps, BotHeaderBar(), BotVersionArchiveDialog(), BotVersionArchiveDialogProps, PaperPortfolioCardsProps (+24 more)

### Community 32 - "StockPlanner/StockPlanner.tsx"
Cohesion: 0.09
Nodes (35): 3. Naming Conventions (มาตรฐานการตั้งชื่อ), 5. มาตรฐานการตั้งชื่อ (Naming Conventions), InfoTooltipLabel(), InfoTooltipLabelProps, CompanyInsightsCard(), CompanyInsightsCardProps, CurrencyExchangeField(), ExitStrategySection() (+27 more)

### Community 33 - "MoneyLust Project Guidelines & Standards"
Cohesion: 0.12
Nodes (15): 10. Thai Language Standard for Planning Artifacts (การเขียน Implementation Plan เป็นภาษาไทย), 11. Centralized Routing & Route Comment Standard (การจัดการโฟลเดอร์ Routes และการเขียน Comment ระบุ Route Path ด้านบนสุดของไฟล์ UI), 12. Autonomous Workspace Terminal Execution (สิทธิ์การรัน Terminal อัตโนมัติภายใน Workspace), 13. Codebase Knowledge Graph & Graphify Maintenance (การอัปเดต Knowledge Graph ทุกครั้งหลังแก้โค้ด), 14. Autonomous Git Commit & Push Standard (การทำ Auto Git Commit & Push ทุกครั้งหลังทำงานเสร็จ), 15. Semantic Versioning Before Push Standard (การปรับเลขเวอร์ชันของแอปก่อน Push ทุกครั้ง), 1. Check Before Create (ตรวจสอบก่อนสร้างใหม่เสมอ), 2. File Length Limit (จำกัดความยาวไฟล์ไม่เกิน 500-600 บรรทัด) (+7 more)

### Community 34 - "InvestmentPlan/InvestmentPlan.tsx"
Cohesion: 0.19
Nodes (13): react-router-dom, InvestmentPlan(), loadSavedConfig(), EmptyPlannerAlert(), StockPlanner(), AppRoutes(), PATHS, useAppSelector (+5 more)

### Community 35 - "usMarketTime.ts"
Cohesion: 0.22
Nodes (16): BotConfigPanel(), BotScanPeriod, BotStrategyMode, getMarketHolidayForUsDate(), findStaleProfitablePositionToRotate(), calculateActiveTradingMs(), getLiveUsMarketScanPeriod(), getUsMarket23hSessionStatus() (+8 more)

### Community 36 - "webullService.ts"
Cohesion: 0.15
Nodes (16): WebullRealTimeQuote, classifyNewsHeadline(), fetchPositiveNewsCatalyst(), fetchWebullIntradayBars(), fetchWebullScreener(), fetchWebullStockNews(), fetchWebullStockQuote(), intradayBarsCache (+8 more)

### Community 37 - "WebullTokenModal.tsx"
Cohesion: 0.45
Nodes (8): WebullTokenBadge(), WebullTokenModal(), WebullTokenModalProps, createWebullToken(), fetchWebullTokenStatus(), refreshWebullToken(), verifyWebullToken(), WebullTokenInfo

### Community 38 - "DailyGrowthTable.tsx"
Cohesion: 0.36
Nodes (6): DailyGrowthTable(), DailyGrowthTableProps, PortfolioBenchmarkCard(), PortfolioBenchmarkCardProps, DailyGrowthItem, PortfolioBenchmark

### Community 39 - "TradingBot/types.ts"
Cohesion: 0.33
Nodes (6): BotPositionsAndLogSection(), BotPositionsAndLogSectionProps, BotLogEntry, DEFAULT_BOT_CONFIG, PaperPosition, PaperTradeRecord

### Community 40 - "PortfolioGrowthPlanCard.tsx"
Cohesion: 0.43
Nodes (5): PortfolioGrowthPlanCard(), PortfolioGrowthPlanCardProps, calculateDailyGrowthPlan(), calculateElapsedTradingDays(), findPortfolioBenchmarkPosition()

### Community 41 - "InvestmentPlan/types.ts"
Cohesion: 0.29
Nodes (4): GrowthPlanFormProps, DAILY_RETURN_PRESETS, DailyReturnPreset, GrowthPlanFormData

### Community 42 - "analyzePullbackFromBars"
Cohesion: 0.40
Nodes (6): 3. เกณฑ์คัดกรองหุ้นเข้าซื้อ (Entry Rules), ด่านที่ 1: เงื่อนไขพื้นฐานและความปลอดภัย (`evaluateCandidateEligibility`), ด่านที่ 2: กฎห้ามซื้อบนยอดดอย, กันความเสี่ยง Pre-T12 และย่อตัวทั้ง 2 จุด (`analyzePullbackFromBars` — เปิดเป็นค่าเริ่มต้น), ด่านที่ 3: เช็กรายวินาที — รอดิ่งลงต่อเนื่อง 15 วินาที (`evaluateContinuousDropSeconds` — เปิดเป็นค่าเริ่มต้น), analyzePullbackFromBars(), evaluateContinuousDropSeconds()

### Community 43 - "marketHaltsService.ts"
Cohesion: 0.50
Nodes (4): ActiveHaltInfo, cachedHaltsMap, fetchActiveMarketHalts(), getHaltReasonThai()

## Knowledge Gaps
- **245 isolated node(s):** `WebullCredentials`, `WebullRequestOptions`, `RFC-3986`, `ActiveMarketHalt`, `WebullBarItem` (+240 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 287 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `StockPlanner/StockPlanner.tsx`, `InvestmentPlan/InvestmentPlan.tsx`, `TradingNoteHeaderWidget.tsx`, `SavedPlans/SavedPlans.tsx`, `package.json`, `WebullTokenModal.tsx`, `DailyGrowthTable.tsx`, `MarketTable.tsx`, `githubGistSync.ts`, `PortfolioGrowthPlanCard.tsx`, `usMarketTime.ts`, `TradingBot/types.ts`, `stockPlannerSlice.ts`, `TradingBot/TradingBot.tsx`?**
  _High betweenness centrality (0.132) - this node is a cross-community bridge._
- **Why does `@mui/material` connect `react` to `StockPlanner/StockPlanner.tsx`, `InvestmentPlan/InvestmentPlan.tsx`, `TradingNoteHeaderWidget.tsx`, `SavedPlans/SavedPlans.tsx`, `package.json`, `WebullTokenModal.tsx`, `DailyGrowthTable.tsx`, `MarketTable.tsx`, `githubGistSync.ts`, `PortfolioGrowthPlanCard.tsx`, `usMarketTime.ts`, `TradingBot/types.ts`, `stockPlannerSlice.ts`, `TradingBot/TradingBot.tsx`?**
  _High betweenness centrality (0.119) - this node is a cross-community bridge._
- **Why does `dependencies` connect `dependencies` to `package.json`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `TradingBot()` (e.g. with `loadSavedBotConfig()` and `loadSavedBotLogs()`) actually correct?**
  _`TradingBot()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `WebullCredentials`, `WebullRequestOptions`, `RFC-3986` to the rest of the system?**
  _245 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.07390761548064918 - nodes in this community are weakly interconnected._
- **Should `SavedPlans/SavedPlans.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10344827586206896 - nodes in this community are weakly interconnected._