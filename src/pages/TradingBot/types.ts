/**
 * Route: /bot
 * Types: นิยามโครงสร้างข้อมูลสำหรับการตั้งค่าบอทเทรดจำลอง (Paper Trading Bot) และพอร์ตจำลอง
 */

export type BotStrategyMode = 'momentum' | 'grid' | 'hybrid';

export type BotScanPeriod = 'auto' | 'preMarket' | '1d' | 'afterHours' | '5m';

export interface BotConfig {
  /** โหมดกลยุทธ์หลัก: โมเมนตัม, แบ่งไม้ถัวเฉลี่ย, หรือผสมผสาน */
  strategyMode: BotStrategyMode;
  /** ช่วงเวลาตลาดที่ให้บอทสแกนจาก Webull Screener */
  scanPeriod: BotScanPeriod;
  /** รอบความถี่ในการยิง API เช็กข้อมูล (วินาที — ค่าเริ่มต้น 2 วินาที พร้อมแคชแท่ง 1m 55 วิ และ Quote 10 วิ กัน Rate Limit) */
  scanIntervalSeconds: number;
  /** รอบความถี่เดิมหน่วยนาที (เก็บไว้เพื่อความเข้ากันได้ย้อนหลัง) */
  scanIntervalMinutes: number;
  /** โฟกัสเฉพาะหุ้นขึ้นสูงสุด Top N ตัวแรกของวัน (ค่าเริ่มต้น 10 ตัวแรก) */
  topRankLimit: number;
  /** อิงช่วงเวลาเข้าซื้อตามโน้ตเตือนสติ (Auto DST) เป็นค่าเริ่มต้น */
  useTradingNoteWindow: boolean;
  /** อนุญาตให้ถือรอข้ามช่วง After-Hours -> Pre-Market -> ตลาดเปิดจนจบวัน */
  holdUntilEndOfDay: boolean;
  /** เปอร์เซ็นต์บวกขั้นต่ำจากราคาปิดก่อนหน้า (%) */
  minChangePercent: number;
  /** ปริมาณการซื้อขายขั้นต่ำ (Volume) เริ่มต้น 10,000 หุ้น (10k) */
  minVolume: number;
  /** เกณฑ์ราคาปิดวันก่อนหน้าที่จัดเป็นหุ้น Penny เสี่ยงสูง (USD, ค่าเริ่มต้น $0.50) */
  pennyPrevCloseThreshold: number;
  /** ห้ามเข้าซื้อเด็ดขาดหากหุ้นที่วันก่อน < $0.50 พุ่งเกิน % นี้ (ค่าเริ่มต้น 150%) */
  pennyMaxSpikePercent: number;
  /** บังคับกฎ Webull จริง: หุ้นราคาต่ำกว่า $1.00 ต้องซื้อครบทีละ 100 หุ้น */
  enforceSubDollarLot100: boolean;
  /** งบประมาณลงทุนต่อหุ้น 1 ตัว (USD) */
  budgetPerStock: number;
  /** จำกัดงบซื้อหุ้นตัวนั้นไม่เกิน X% ของมูลค่าตลาดปัจจุบัน (Market Cap) (ค่าเริ่มต้น 1%) */
  maxMarketCapPercent: number;
  /** จำนวนหุ้นสูงสุดที่ถือครองพร้อมกันได้ */
  maxOpenPositions: number;
  /** แบ่งไม้อัตโนมัติตาม % เปลี่ยนแปลงจากวันก่อนหน้า (<80% = 1 ไม้, ≥80% = 2 ไม้เท่ากัน) */
  autoDynamicTranches: boolean;
  /** จำนวนไม้แบ่งซื้อแบบกำหนดเอง (ใช้เมื่อปิด autoDynamicTranches) */
  gridTranches: number;
  /** ระยะย่อตัวต่อไม้ก่อนซื้อถัวเพิ่ม (%) */
  gridDropPercent: number;
  /** กำไรต่อไม้ที่คาดหวัง (Expected Profit / Take Profit %, ค่าเริ่มต้น 10%) */
  takeProfitPercent: number;
  /** ลดเป้ากำไรที่คาดหวังลงครึ่งหนึ่งเมื่อถือเกินกี่นาทีทำการ (ค่าเริ่มต้น 12 นาที, 0 = ปิด) */
  tpHalfAfterMinutes: number;
  /** เกณฑ์มูลค่าตลาด (Market Cap) ที่จัดเป็นหุ้นขนาดใหญ่ (USD, ค่าเริ่มต้น $10B) */
  largeCapMarketCapThreshold: number;
  /** เป้ากำไรที่คาดหวัง (%) สำหรับหุ้นขนาดใหญ่ที่ไม่ได้ติด Top 3 ณ จังหวะเข้าซื้อ (ค่าเริ่มต้น 5%) */
  largeCapNonTop3TakeProfitPercent: number;
  /** คำนวณจุดตัดขาดทุน (Stop Loss) อัตโนมัติจากกำไรที่คาดหวัง เพื่อรักษากำไรครึ่งหนึ่งของไม้ก่อนหน้า */
  autoStopLossFromProfit: boolean;
  /** จุดตัดขาดทุน Stop Loss แบบกำหนดเอง (%) ใช้เมื่อปิด autoStopLossFromProfit */
  stopLossPercent: number;
  /** เปิดใช้งาน Trailing Stop (Limit) เพื่อล็อกกำไรเมื่อราคาวิ่งขึ้นต่อ */
  useTrailingStop: boolean;
  /** ระยะห่าง Trailing Stop จากจุดสูงสุด (%) */
  trailingStopPercent: number;
  /** เปิดใช้งานระบบวิเคราะห์กราฟ 1 นาทีย้อนหลัง: ห้ามซื้อที่ยอดดอย 30 นาทีและเข้าซื้อเฉพาะช่วงย่อตัว (Pullback) */
  enablePullbackGuard: boolean;
  /** ช่วงเวลาย้อนหลัง (นาที) ที่ห้ามเข้าซื้อหากราคาปัจจุบันเป็นจุดสูงสุด (ค่าเริ่มต้น 30 นาที) */
  peakAvoidWindowMinutes: number;
  /** ต้องย่อตัวลงมาจากจุดสูงสุดของวัน/ช่วงที่ผ่านมาอย่างน้อยกี่ % ถึงจะเข้าซื้อ (ค่าเริ่มต้น 10%) */
  minPullbackFromHighPercent: number;
  /** เช็กรายวินาที: ต้องเห็นราคาดิ่งลงต่อเนื่องอย่างน้อย 15 วินาทีก่อนตัดสินใจเข้าซื้อ (ค่าเริ่มต้นเปิด) */
  enableBounceConfirmation: boolean;
  /** เปิดโหมดบังคับซื้อตัวปลอดภัยใกล้เคียงกฎที่สุดเมื่อครบ 1 นาที (ค่าเริ่มต้นเปิด) */
  enableForcedFallbackBuy: boolean;
  /** งดเปิดไม้ใหม่ช่วง 30 นาทีสุดท้ายก่อนปิดตลาด After-Hours เพื่อกันแรงเทขายปิดพอร์ต (ค่าเริ่มต้นเปิด) */
  enableBlockLateAfterHoursEntry: boolean;
  /** จำนวนนาทีสุดท้ายก่อนปิดตลาดที่งดเปิดไม้ใหม่ (ค่าเริ่มต้น 30 นาที) */
  lateAfterHoursBlockMinutes: number;
  /** ฟีเจอร์เสริม (ค่าเริ่มต้นปิดอยู่): ห้ามซื้อซ้ำตัวเดิมหลังโดน Stop Loss ไม้สุดท้ายภายใน X นาที */
  enableSlCooldown: boolean;
  /** ระยะเวลา Cooldown หลังโดน Stop Loss ไม้สุดท้าย (นาที, ค่าเริ่มต้น 15 นาที) */
  slCooldownMinutes: number;
  /** เปิดใช้งานเงื่อนไขพิเศษ: หุ้นที่ตลอด AF+PM+Regular ขึ้นไม่เกิน 25% เข้าซื้อได้ทันที (ไม่ต้องรอย่อ) */
  enableFreshNewsBreakout: boolean;
  /** เพดาน % การขึ้นสูงสุดตลอดช่วง AF+PM+Regular ที่ถือว่าเพิ่งเริ่มขึ้น (ค่าเริ่มต้น 25%) */
  freshBreakoutMaxPercent: number;
  /** เปิดระบบสลับพอร์ต: หากหุ้นเพิ่งพุ่งเพราะข่าวดี ให้ขายทำกำไรตัวเก่าที่บวกแล้วแต่ค้างนานเพื่อมาเข้าแทน */
  enableProfitRotationOnNews: boolean;
  /** ระยะเวลาถือค้างขั้นต่ำ (นาที) ก่อนพิจารณาขายทำกำไรสลับไปเข้าหุ้นข่าวดี (ค่าเริ่มต้น 20 นาที) */
  rotationStaleMinutes: number;
  /** กำไรขั้นต่ำ (%) ของหุ้นตัวเดิมก่อนขายทำกำไรสลับพอร์ต (ค่าเริ่มต้น 3%) */
  rotationMinProfitPercent: number;
  /** เปิดใช้งานกฎปล่อยหุ้นซึม (Time-Stop): ไม่ขาดทุนใน 1 ชม. ขายทำกำไรออกเลย | ขาดทุนแต่ยังไม่ถึง SL รอได้ 6 ชม. */
  enableTimeStop: boolean;
  /** ระยะเวลา (ชั่วโมง) กรณีถือแล้วไม่ขาดทุนให้ขายทำกำไรออกเลยเพื่อหมุนเงิน (ค่าเริ่มต้น 1 ชม.) */
  timeStopProfitHours: number;
  /** ระยะเวลาสูงสุด (ชั่วโมงทำการ) กรณีขาดทุนแต่ยังไม่ถึง Stop Loss ให้รอได้ก่อนขายปล่อย (ค่าเริ่มต้น 3 ชม.) */
  timeStopHours: number;
  /** เป้ากำไร (%) สำหรับขายออกทันทีหากหุ้นที่เข้าสู่โหมดรอฟื้นจากขาดทุน (ช่วง 1-6 ชม.) เด้งกลับมามีกำไร (ค่าเริ่มต้น 2%) */
  lossRecoveryTakeProfitPercent: number;
  /** ฟีเจอร์เสริม (ค่าเริ่มต้นปิดอยู่): ตัดขายหุ้นที่ยังขาดทุนอัตโนมัติก่อนตลาดปิด 10 นาที เพื่อกัน Gap Down ข้ามคืน */
  enablePreCloseLossCutoff: boolean;
  /** จำนวนนาทีก่อนตลาดปิดสำหรับฟีเจอร์ตัดขายหุ้นขาดทุนข้ามคืน (ค่าเริ่มต้น 10 นาที) */
  preCloseCutoffMinutes: number;
  /** ค่าธรรมเนียมการเทรดจำลองต่อรายการ (%) */
  feePercent: number;
  /** ตรวจสอบสภาพคล่อง Volume ขั้นต่ำก่อนจับคู่ออเดอร์ขาย */
  enforceLiquidityCheck: boolean;
}

export interface PaperPosition {
  id: string;
  symbol: string;
  name: string;
  shares: number;
  avgCost: number;
  currentPrice: number;
  /** ราคาสูงสุดนับตั้งแต่เข้าถือ (ใช้คำนวณ Trailing Stop) */
  highestPrice: number;
  /** ราคาที่เข้าซื้อไม้ล่าสุด (ใช้คำนวณระยะย่อตัวสำหรับไม้ถัดไป) */
  lastEntryPrice: number;
  /** งบประมาณรวมที่จัดสรรไว้สำหรับหุ้นตัวนี้ (หลังคุมเพดาน 1% Market Cap แล้ว) */
  allocatedBudget: number;
  /** % เปลี่ยนแปลงจากวันก่อนหน้า ณ จังหวะเข้าซื้อไม้แรก */
  entryChangePercent: number;
  /** แผนราคา Buy Limit ของแต่ละไม้ (เช่น 150% -> 120% -> 90% -> 60% -> 30%) */
  trancheTargetPrices?: number[];
  tranchesFilled: number;
  maxTranches: number;
  takeProfitPrice: number;
  stopLossPrice: number;
  openedAt: string;
  /** เวลาที่เปิด Position ไม้แรก (Unix timestamp ms) ใช้คำนวณระยะเวลาถือค้างรวม */
  openedAtMs?: number;
  /** เวลาที่เปิดไม้ล่าสุด (Unix timestamp ms) ใช้นับเวลา 15 นาทีสำหรับลดเป้ากำไรลงครึ่งหนึ่ง */
  lastTrancheOpenedAtMs?: number;
  /** เวลาของแท่งเทียนล่าสุดที่ตรวจไปแล้ว (Unix timestamp ms) เพื่อไม่ตรวจซ้ำแท่งเดิม */
  lastEvaluatedAtMs?: number;
  /** สถานะแจ้งว่าราคาเคยดิ่งหลุด Stop Loss แบบ Gap Down รอเช็กรอบถัดไปเพื่อตัดขาดทุน ณ ราคาล่าสุด */
  pendingStopLossBreached?: boolean;
  /** อันดับ Top Gainer (1-based) ณ จังหวะที่เข้าซื้อไม้แรก */
  entryRank?: number;
  /** true หากเป็นหุ้นขนาดใหญ่ (Market Cap ≥ เกณฑ์) */
  isLargeCap?: boolean;
  /** true หากถือเกิน 1 ชม. แล้วยังขาดทุน ทำให้เข้าสู่โหมดรอฟื้น 3 ชม. (เด้งกลับมากำไร +2% ให้ขายออกทันที) */
  inLossRecoveryWait?: boolean;
  /** เป้ากำไรเริ่มต้น (%) ณ ตอนเปิดไม้แรก (เช่น 10% หรือ 5% สำหรับหุ้นใหญ่) */
  initialTakeProfitPercent?: number;
  /** true หากถือเกินเวลาที่กำหนด (เช่น 15 นาทีทำการ) และลดเป้ากำไรลงครึ่งหนึ่งแล้ว */
  tpHalvedAfterTimeout?: boolean;
  /** เวลาที่ปรับลดราคาคำสั่ง Sell Limit ลงครึ่งหนึ่ง (Unix timestamp ms) เพื่อป้องกัน Lookahead และใช้อ้างอิงตรวจแท่งเทียนหลังเปลี่ยนคำสั่งเท่านั้น */
  tpHalvedAtMs?: number;
  /** ช่วงเวลาย่อยของตลาดสหรัฐฯ ณ จังหวะเข้าซื้อไม้แรก (เช่น 1D เปิดตลาด, AF เปิดใหม่) เพื่อวิเคราะห์อัตราแพ้ชนะตามเวลา */
  marketSessionLabel?: string;
  /** สถานะหากหุ้นกำลังติด Halt / Suspended ในตลาดจริง (แช่แข็งคำสั่งซื้อขายทุกชนิดจนกว่าจะปลดระงับ) */
  haltStatus?: {
    code: string;
    reasonThai: string;
    haltTime: string;
  } | null;
  /** ราคาคำสั่ง Manual Sell Limit ที่ผู้ใช้กด "ขายทันที" ล็อกไว้ ณ ราคาที่เห็นตอนกด (undefined = ให้บอทจัดการตามกฎปกติ) */
  manualSellLimitPrice?: number;
  /** เวลาที่ผู้ใช้กดส่งคำสั่ง Manual Sell Limit (Unix timestamp ms) เพื่อตรวจจับคู่เฉพาะราคาที่เกิดหลังจุดส่งคำสั่งจริง */
  manualSellSubmittedAtMs?: number;
}

export interface PaperTradeRecord {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL' | 'CANCELLED';
  orderType?: 'LIMIT';
  shares: number;
  price: number;
  /** มูลค่ารวมของคำสั่งซื้อ/ขาย (USD) */
  totalAmount?: number;
  fee: number;
  /** รายละเอียดแยกค่าธรรมเนียมตามจริงของ Webull Thailand (Com + VAT + SEC + TAF + CAT) */
  feeBreakdown?: string;
  slippageCost: number;
  /** ป้ายจำนวนไม้ เช่น ไม้ 1/3 */
  trancheLabel?: string;
  /** แหล่งที่มาของการเข้าซื้อ เช่น ตรงกฎ 100%, บังคับซื้อ (โหมดสำรอง 1 น.), จับคู่ตั้งรอ, เคสพิเศษข่าวดี */
  entrySourceLabel?: string;
  /** รายละเอียดกฎที่ขาดไป (เฉพาะกรณีเข้าซื้อด้วยโหมดบังคับซื้อ/ไม่ตรงกฎ 100% เพื่อใช้วิเคราะห์ผลแพ้ชนะ) */
  missedRules?: string;
  /** ช่วงเวลาย่อยของตลาดสหรัฐฯ ณ จังหวะเข้าซื้อไม้แรก (ติดไปทั้งแถว BUY และ SELL เพื่อใช้วิเคราะห์ตามช่วงเวลา) */
  marketSessionLabel?: string;
  /** % บวกจากวันก่อนหน้า ณ จังหวะเข้าซื้อไม้แรก */
  entryChangePercent?: number;
  /** เวลาที่เข้าซื้อครั้งแรก (สำหรับแถว SELL เพื่อเทียบเวลาซื้อ-ขายได้ทันที) */
  boughtAt?: string;
  /** ต้นทุนเฉลี่ยต่อหุ้นตอนขาย (สำหรับแถว SELL) */
  avgCostAtSell?: number;
  /** ระยะเวลาถือครอง (นาที) */
  heldMinutes?: number;
  realizedPL?: number;
  realizedPLPercent?: number;
  reason: string;
  executedAt: string;
  /** เวอร์ชันของกฎบอท ณ เวลาที่ทำรายการ (เช่น v1.29.0) สำหรับเปรียบเทียบผลทดสอบแต่ละเวอร์ชัน */
  botVersion?: string;
}

export interface BotLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
  /** เวอร์ชันของกฎบอท ณ เวลาที่บันทึก Log (เช่น v1.29.0) */
  botVersion?: string;
}

/** คำสั่งตั้งรอซื้อ (Pending Buy Limit) สำหรับหุ้นอันดับต้นๆ ที่ใกล้ผ่านเกณฑ์ย่อตัว รอเช็กจับคู่ในรอบถัดไป */
export interface PendingBuyOrder {
  id: string;
  symbol: string;
  name: string;
  entryRank: number;
  limitPrice: number;
  allowedBudget: number;
  cappedByMarketCap: boolean;
  maxTranches: number;
  stockSnapshot: {
    price: number;
    change: number;
    changePercent: number;
    volume: number;
    marketCap: number;
    sparkline: number[];
  };
  reason: string;
  createdAt: string;
  createdAtMs: number;
}

export interface PaperAccountState {
  /** รหัสพอร์ตจำลองที่เลือก ('paper-default' หรือผูกค่าเริ่มต้นจากพอร์ตในระบบ) */
  selectedPortfolioId: string;
  /** เงินต้นตั้งต้นของพอร์ตจำลอง (USD) */
  initialCash: number;
  /** เป้าหมายมูลค่าพอร์ตจำลองที่ต้องการไปให้ถึง (USD) */
  targetEquity: number;
  /** เงินสดคงเหลือที่พร้อมเทรด (USD) */
  availableCash: number;
  /** รายการหุ้นที่บอทกำลังถืออยู่ */
  positions: PaperPosition[];
  /** ประวัติคำสั่งซื้อขายทั้งหมด */
  trades: PaperTradeRecord[];
}

export const DEFAULT_BOT_CONFIG: BotConfig = {
  strategyMode: 'hybrid',
  scanPeriod: 'auto',
  scanIntervalSeconds: 1.5,
  scanIntervalMinutes: 5,
  topRankLimit: 10,
  useTradingNoteWindow: false,
  holdUntilEndOfDay: true,
  minChangePercent: 10,
  minVolume: 10_000,
  pennyPrevCloseThreshold: 0.5,
  pennyMaxSpikePercent: 150,
  enforceSubDollarLot100: true,
  budgetPerStock: 400,
  maxMarketCapPercent: 1,
  maxOpenPositions: 2,
  autoDynamicTranches: true,
  gridTranches: 3,
  gridDropPercent: 4,
  takeProfitPercent: 5,
  tpHalfAfterMinutes: 12,
  largeCapMarketCapThreshold: 10_000_000_000,
  largeCapNonTop3TakeProfitPercent: 5,
  autoStopLossFromProfit: false,
  stopLossPercent: 10,
  useTrailingStop: false,
  trailingStopPercent: 1.5,
  enablePullbackGuard: true,
  peakAvoidWindowMinutes: 30,
  minPullbackFromHighPercent: 15,
  enableBounceConfirmation: true,
  enableForcedFallbackBuy: true,
  enableBlockLateAfterHoursEntry: true,
  lateAfterHoursBlockMinutes: 30,
  enableSlCooldown: false,
  slCooldownMinutes: 15,
  enableFreshNewsBreakout: true,
  freshBreakoutMaxPercent: 25,
  enableProfitRotationOnNews: true,
  rotationStaleMinutes: 20,
  rotationMinProfitPercent: 1,
  enableTimeStop: true,
  timeStopProfitHours: 1,
  timeStopHours: 3,
  lossRecoveryTakeProfitPercent: 2,
  enablePreCloseLossCutoff: false,
  preCloseCutoffMinutes: 10,
  feePercent: 0.1,
  enforceLiquidityCheck: true,
};
