# Graph Report - MoneyLust  (2026-12-19)

## Corpus Check
- 152 files · ~240,987 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 2, .bat 2, .example 1)

## Summary
- 886 nodes · 2288 edges · 47 communities (38 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 26 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8d74d381`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- halts.ts
- react
- botRemoteSync.ts
- TradingNoteHeaderWidget.tsx
- dependencies
- package.json
- webullService.ts
- React Page & Code Architecture Standards
- compilerOptions
- githubGistSync.ts
- devDependencies
- tradingBotEngine.ts
- compilerOptions
- webull_quote.py
- eslint.config.js
- _webullMqttBridge.js
- tsconfig.json
- vercel.json
- 2. คำสั่งหลักในการใช้งาน (Core CLI Commands)
- Autonomous Build Verification (การทดสอบ Build อัตโนมัติโดยไม่ต้องขออนุญาต)
- Autonomous Workspace Terminal Execution (มาตรฐานการรันคำสั่ง Terminal อัตโนมัติภายใน Workspace)
- rules/graphify.md
- workflows/graphify.md
- MoneyLust Project Guidelines & Standards
- scripts
- _webullCore.d.ts
- คู่มือการทำงานและเงื่อนไขบอทเทรดจำลอง MoneyLust (Paper Trading Bot)
- Autonomous Git Commit & Push Standard (การทำ Git Commit & Push อัตโนมัติหลังทำงานเสร็จ)
- TradingBot/TradingBot.tsx
- TradingBot/types.ts
- WebullRealPortfolio/WebullRealPortfolio.tsx
- usMarketTime.ts
- vite.config.ts
- SavedPlans/SavedPlans.tsx
- _webullCore.js
- webullClient.ts
- marketHaltsService.ts
- มาตรฐานการอัปเดตคู่มือบอทอัตโนมัติ (Trading Bot Manual Sync)
- bars.ts
- account.ts
- news.ts
- quote.ts
- stockPlannerSlice.ts
- stockApi.ts

## God Nodes (most connected - your core abstractions)
1. `react` - 70 edges
2. `@mui/material` - 69 edges
3. `lucide-react` - 51 edges
4. `TradingBot()` - 51 edges
5. `GlassCard()` - 41 edges
6. `formatCurrency()` - 34 edges
7. `CalculationResult` - 26 edges
8. `StockPlanner()` - 22 edges
9. `useAppDispatch()` - 22 edges
10. `compilerOptions` - 22 edges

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

## Communities (47 total, 9 thin omitted)

### Community 0 - "halts.ts"
Cohesion: 0.53
Nodes (5): ActiveMarketHalt, extractXmlTag(), getCurrentNyComparableNumber(), handler(), toNyComparableNumber()

### Community 1 - "react"
Cohesion: 0.06
Nodes (66): 5. มาตรฐานการตั้งชื่อ (Naming Conventions), lucide-react, @mui/material, react, CurrencyTextField(), CurrencyTextFieldProps, formatNumberWithCommas(), GlassCard() (+58 more)

### Community 2 - "botRemoteSync.ts"
Cohesion: 0.37
Nodes (11): BotVersionArchiveDialog(), buildBotVersionSnapshot(), deleteBotVersionSnapshotFromGit(), fetchBotRemoteState(), fetchBotVersionHistory(), fetchWebullCapitalLedgerFromGit(), pushBotRemoteState(), RUNNER_ONLINE_TIMEOUT_MS (+3 more)

### Community 3 - "TradingNoteHeaderWidget.tsx"
Cohesion: 0.17
Nodes (23): FloatingTradingNoteWindow(), FloatingTradingNoteWindowProps, MarketHolidaysTab(), MarketHolidaysTabProps, TradingNoteContent(), TradingNoteContentProps, TradingWindowsTab(), TradingWindowsTabProps (+15 more)

### Community 4 - "dependencies"
Cohesion: 0.05
Nodes (37): dependencies, async-mutex, axios, dayjs, @emotion/react, @emotion/styled, formik, @formkit/auto-animate (+29 more)

### Community 5 - "package.json"
Cohesion: 0.06
Nodes (34): name, private, type, version, async-mutex, axios, @emotion/react, @emotion/styled (+26 more)

### Community 6 - "webullService.ts"
Cohesion: 0.10
Nodes (30): WebullTokenBadge(), WebullTokenModal(), WebullTokenModalProps, WebullRealTimeQuote, applyMqttTickToIntradayBarsCache(), fetchWebullIntradayBars(), fetchWebullScreener(), fetchWebullStockNews() (+22 more)

### Community 7 - "React Page & Code Architecture Standards"
Cohesion: 0.12
Nodes (15): 10. การแบ่งหน้าที่ (Responsibilities Separation), 11. การจัดการ Routing และ Route Paths (`src/routes/`), 12. Checklist ก่อนและหลังเขียนโค้ด, 1. กฎสำคัญที่สุด: ตรวจสอบก่อนสร้างใหม่เสมอ (Check Before Create), 2. การจัดการโค้ดหรือไฟล์ที่ไม่จำเป็น: ต้องถามก่อนลบเสมอ (Ask Before Delete), 3. การทดสอบ Build ทุกครั้งที่มีการแก้ไขโค้ด (Mandatory Build Check - รันอัตโนมัติได้ทันที), 4. กฎจำกัดขนาดไฟล์ไม่เกิน 500 - 600 บรรทัด (File Length Limit), 6. มาตรฐานการจัดการ Base64 (ห้ามใช้ btoa / atob โดยเด็ดขาด) (+7 more)

### Community 8 - "compilerOptions"
Cohesion: 0.08
Nodes (23): compilerOptions, allowImportingTsExtensions, baseUrl, composite, isolatedModules, jsx, lib, module (+15 more)

### Community 9 - "githubGistSync.ts"
Cohesion: 0.15
Nodes (33): DataBackupModal(), GistSyncStartupModal(), useGistAutoSync(), BACKUP_KEYS, copyBackupToClipboard(), downloadBackupJson(), getExportPayload(), importBackupFromJson() (+25 more)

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

### Community 15 - "_webullMqttBridge.js"
Cohesion: 0.23
Nodes (16): activeSubscribedSymbols, broadcastSse(), bytesToStr(), decodeWebullSnapshotProtobuf(), desiredSymbols, ensureMqttConnected(), getStatusPayload(), handleWebullStreamSse() (+8 more)

### Community 19 - "2. คำสั่งหลักในการใช้งาน (Core CLI Commands)"
Cohesion: 0.20
Nodes (9): 1. วัตถุประสงค์และประโยชน์ในโปรเจกต์ MoneyLust (Core Purpose), 2.1 การสกัดและสร้าง Knowledge Graph ใหม่ (Extraction), 2.2 การอัปเดต Graph หลังแก้ไขโค้ด (Incremental Update), 2.3 การสร้าง Interactive Web Visualizer (HTML Export), 2.4 การสืบค้นความสัมพันธ์ในโค้ด (Query & Path Tracing), 2. คำสั่งหลักในการใช้งาน (Core CLI Commands), 3. ขั้นตอนการนำไปใช้ใน Workflow การพัฒนา (Development Workflow), 4. รายการไฟล์ Output ที่สร้างขึ้น (`graphify-out/`) (+1 more)

### Community 20 - "Autonomous Build Verification (การทดสอบ Build อัตโนมัติโดยไม่ต้องขออนุญาต)"
Cohesion: 0.29
Nodes (6): 1. ที่มาและบริบท (Context & Origin), 2. เหตุผลและความสำคัญ (Rationale), 3. ระเบียบปฏิบัติมาตรฐาน (Standard Procedure), 4. รายการตรวจสอบ (Checklist), Autonomous Build Verification (การทดสอบ Build อัตโนมัติโดยไม่ต้องขออนุญาต), กฎปฏิบัติ:

### Community 21 - "Autonomous Workspace Terminal Execution (มาตรฐานการรันคำสั่ง Terminal อัตโนมัติภายใน Workspace)"
Cohesion: 0.33
Nodes (5): 1. บริบทและสิทธิ์ที่ได้รับอนุญาต (Context & Authorization), 2. คำสั่งที่ได้รับอนุญาตให้รันอัตโนมัติ (Pre-Authorized Command Patterns), 3. กฎเหล็กในการรันคำสั่ง (Mandatory Rules), 4. รายการตรวจสอบก่อนรันคำสั่ง (Checklist), Autonomous Workspace Terminal Execution (มาตรฐานการรันคำสั่ง Terminal อัตโนมัติภายใน Workspace)

### Community 24 - "MoneyLust Project Guidelines & Standards"
Cohesion: 0.11
Nodes (17): 10. Thai Language Standard for Planning Artifacts (การเขียน Implementation Plan เป็นภาษาไทย), 11. Centralized Routing & Route Comment Standard (การจัดการโฟลเดอร์ Routes และการเขียน Comment ระบุ Route Path ด้านบนสุดของไฟล์ UI), 12. Autonomous Workspace Terminal Execution (สิทธิ์การรัน Terminal อัตโนมัติภายใน Workspace), 13. Codebase Knowledge Graph & Graphify Maintenance (การอัปเดต Knowledge Graph ทุกครั้งหลังแก้โค้ด), 14. Autonomous Git Commit & Push Standard (การทำ Auto Git Commit & Push ทุกครั้งหลังทำงานเสร็จ), 15. Semantic Versioning Before Push Standard (การปรับเลขเวอร์ชันของแอปก่อน Push ทุกครั้ง), 16. Mandatory Trading Bot Manual Sync Standard (การอัปเดตหน้าคู่มือบอทให้ตรงกับโค้ดทุกครั้ง), 1. Check Before Create (ตรวจสอบก่อนสร้างใหม่เสมอ) (+9 more)

### Community 25 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, preview

### Community 29 - "คู่มือการทำงานและเงื่อนไขบอทเทรดจำลอง MoneyLust (Paper Trading Bot)"
Cohesion: 0.11
Nodes (19): 10. ระบบซิงก์ข้ามอุปกรณ์ (Cross-Device GitHub Gist Sync), 11. ประวัติเทรด, Activity Log, การเทียบเวอร์ชันกฎ และไฟล์ Export, 12. ตารางสรุปค่าเริ่มต้นทั้งหมด (Default Configuration), 13. ไฟล์ซอร์สโค้ดหลักที่เกี่ยวข้อง, 1. ภาพรวมสถาปัตยกรรมและตารางเวลาการทำงาน, 2. การดึงข้อมูลตลาดและระบบแคชป้องกัน Rate Limit, 3. เกณฑ์คัดกรองหุ้นเข้าซื้อ (Entry Rules), 4. กฎการคัดกรองข่าว (2-Tier News Catalyst & Bad News Filter) (+11 more)

### Community 30 - "Autonomous Git Commit & Push Standard (การทำ Git Commit & Push อัตโนมัติหลังทำงานเสร็จ)"
Cohesion: 0.25
Nodes (7): 1. ที่มาและบริบท (Context & Origin), 2. เหตุผลและความสำคัญ (Rationale), 3. ระเบียบปฏิบัติมาตรฐาน (Standard Procedure), 4. รายการตรวจสอบ (Checklist), Autonomous Git Commit & Push Standard (การทำ Git Commit & Push อัตโนมัติหลังทำงานเสร็จ), ลำดับขั้นตอนการทำงาน (Workflow Sequence):, โครงสร้างเลขเวอร์ชัน 3 ตำแหน่ง (MAJOR.MINOR.PATCH):

### Community 31 - "TradingBot/TradingBot.tsx"
Cohesion: 0.19
Nodes (18): 5. กฎพิเศษ: หุ้นเพิ่งพุ่ง + สลับพอร์ต + ตั้งคำสั่งรอ + โหมดสำรอง 6 นาที, BotPositionsAndLogSection(), PaperPortfolioCards(), loadSavedBotConfig(), loadSavedBotLogs(), loadSavedPaperAccount(), loadSavedPendingBuyOrder(), persistPendingBuyOrder() (+10 more)

### Community 32 - "TradingBot/types.ts"
Cohesion: 0.20
Nodes (15): BotConfigPanelProps, BotPositionsAndLogSectionProps, BotVersionArchiveDialogProps, PaperPortfolioCardsProps, BotConfig, BotLogEntry, BotScanPeriod, BotStrategyMode (+7 more)

### Community 33 - "WebullRealPortfolio/WebullRealPortfolio.tsx"
Cohesion: 0.08
Nodes (42): dayjs, Market(), MarketHeader(), MarketHeaderProps, MarketSparkline(), MarketSparklineProps, formatVolume(), MarketTable() (+34 more)

### Community 34 - "usMarketTime.ts"
Cohesion: 0.30
Nodes (13): BotConfigPanel(), getMarketHolidayForUsDate(), calculateActiveTradingMs(), getLiveUsMarketScanPeriod(), getUsMarket23hSessionStatus(), getUsMarketDetailedTimeBucket(), getUsMarketSeasonInfo(), getUsNyDateIso() (+5 more)

### Community 35 - "vite.config.ts"
Cohesion: 0.20
Nodes (9): fetchScreenerDirect(), handler(), PERIOD_TO_RANK_TYPE, ScreenerResponse, ScreenerStockItem, vite, @vitejs/plugin-react, configureServer() (+1 more)

### Community 37 - "SavedPlans/SavedPlans.tsx"
Cohesion: 0.05
Nodes (51): notistack, react-dom, react-redux, react-router-dom, @tanstack/react-query, App(), auraPulse, breatheRest (+43 more)

### Community 40 - "_webullCore.js"
Cohesion: 0.35
Nodes (9): handler(), persistNewToken(), processTokenAction(), WebullTokenStatusResponse, buildSignedHeaders(), executeWebullRequest(), getWebullCredentials(), RFC-3986 (+1 more)

### Community 41 - "webullClient.ts"
Cohesion: 0.25
Nodes (7): buildSignedHeaders(), executeWebullRequest(), getWebullCredentials(), rfc3986Quote(), RFC-3986, WebullCredentials, WebullRequestOptions

### Community 42 - "marketHaltsService.ts"
Cohesion: 0.50
Nodes (4): ActiveHaltInfo, cachedHaltsMap, fetchActiveMarketHalts(), getHaltReasonThai()

### Community 43 - "มาตรฐานการอัปเดตคู่มือบอทอัตโนมัติ (Trading Bot Manual Sync)"
Cohesion: 0.50
Nodes (3): ขั้นตอนปฏิบัติมาตรฐาน (Mandatory Procedure), บริบทและเหตุผล, มาตรฐานการอัปเดตคู่มือบอทอัตโนมัติ (Trading Bot Manual Sync)

### Community 44 - "bars.ts"
Cohesion: 0.43
Nodes (7): fetchBarsDirect(), fetchBarsFromWebull(), fetchBarsFromYahoo(), getCurrentTradingCycleStartMs(), handler(), parseBarTimestampMs(), WebullBarItem

### Community 45 - "account.ts"
Cohesion: 0.40
Nodes (5): flattenWebullOrders(), handler(), WebullRealCurrencyAsset, WebullRealOrder, WebullRealPosition

### Community 46 - "news.ts"
Cohesion: 0.53
Nodes (5): fetchWebullNewsDirect(), handler(), normalizeSentiment(), parsePublishSeconds(), WebullNewsItem

### Community 47 - "quote.ts"
Cohesion: 0.47
Nodes (5): fetchStockQuoteDirect(), formatMarketCap(), handler(), WebullQuoteApiResponse, WebullStockQuote

### Community 48 - "stockPlannerSlice.ts"
Cohesion: 0.08
Nodes (30): @reduxjs/toolkit, DailyGrowthTableProps, GrowthPlanFormProps, PortfolioBenchmarkCardProps, DAILY_RETURN_PRESETS, DailyReturnPreset, GrowthPlanFormData, PortfolioGrowthPlanCardProps (+22 more)

### Community 50 - "stockApi.ts"
Cohesion: 0.13
Nodes (25): InfoTooltipLabel(), InfoTooltipLabelProps, CompanyInsightsCard(), CompanyInsightsCardProps, FinancialMetricCard(), FinancialMetricCardProps, StockPlannerFormProps, StockSearchSection() (+17 more)

## Knowledge Gaps
- **280 isolated node(s):** `WebullCredentials`, `WebullRequestOptions`, `RFC-3986`, `scopedDesiredSymbols`, `desiredSymbols` (+275 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 323 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `TradingBot/types.ts`, `WebullRealPortfolio/WebullRealPortfolio.tsx`, `botRemoteSync.ts`, `TradingNoteHeaderWidget.tsx`, `SavedPlans/SavedPlans.tsx`, `package.json`, `webullService.ts`, `githubGistSync.ts`, `stockPlannerSlice.ts`, `stockApi.ts`, `TradingBot/TradingBot.tsx`?**
  _High betweenness centrality (0.135) - this node is a cross-community bridge._
- **Why does `@mui/material` connect `react` to `TradingBot/types.ts`, `WebullRealPortfolio/WebullRealPortfolio.tsx`, `botRemoteSync.ts`, `TradingNoteHeaderWidget.tsx`, `SavedPlans/SavedPlans.tsx`, `package.json`, `webullService.ts`, `githubGistSync.ts`, `stockPlannerSlice.ts`, `stockApi.ts`, `TradingBot/TradingBot.tsx`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **Why does `dependencies` connect `dependencies` to `package.json`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `TradingBot()` (e.g. with `loadSavedBotConfig()` and `loadSavedBotLogs()`) actually correct?**
  _`TradingBot()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `WebullCredentials`, `WebullRequestOptions`, `RFC-3986` to the rest of the system?**
  _280 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.06343216531895778 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.05405405405405406 - nodes in this community are weakly interconnected._