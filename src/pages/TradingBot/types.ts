/**
 * Route: /bot
 * Types: นิยามโครงสร้างข้อมูลสำหรับการตั้งค่าบอทเทรดจำลอง (Paper Trading Bot) และพอร์ตจำลอง
 */

export type BotStrategyMode = 'momentum' | 'grid' | 'hybrid';

export type BotScanPeriod = 'preMarket' | '1d' | 'afterHours' | '5m';

export interface BotConfig {
  /** โหมดกลยุทธ์หลัก: โมเมนตัม, แบ่งไม้ถัวเฉลี่ย, หรือผสมผสาน */
  strategyMode: BotStrategyMode;
  /** ช่วงเวลาตลาดที่ให้บอทสแกนจาก Webull Screener */
  scanPeriod: BotScanPeriod;
  /** ราคาหุ้นขั้นต่ำที่ยอมให้บอทเข้าซื้อ (USD) */
  minPrice: number;
  /** ราคาหุ้นสูงสุดที่ยอมให้บอทเข้าซื้อ (USD) */
  maxPrice: number;
  /** เปอร์เซ็นต์บวกขั้นต่ำจากราคาปิดก่อนหน้า (%) */
  minChangePercent: number;
  /** ปริมาณการซื้อขายขั้นต่ำ (Volume) เพื่อคัดหุ้นที่มีสภาพคล่องพอขายออก */
  minVolume: number;
  /** งบประมาณลงทุนต่อหุ้น 1 ตัว (USD) */
  budgetPerStock: number;
  /** จำนวนหุ้นสูงสุดที่ถือครองพร้อมกันได้ */
  maxOpenPositions: number;
  /** จำนวนไม้แบ่งซื้อ (ใช้ในโหมด Grid / Hybrid) */
  gridTranches: number;
  /** ระยะย่อตัวต่อไม้ก่อนซื้อถัวเพิ่ม (%) */
  gridDropPercent: number;
  /** เป้าหมายทำกำไร Take Profit (%) */
  takeProfitPercent: number;
  /** จุดตัดขาดทุน Stop Loss (%) */
  stopLossPercent: number;
  /** เปิดใช้งาน Trailing Stop เพื่อล็อกกำไรเมื่อราคาวิ่งขึ้นต่อ */
  useTrailingStop: boolean;
  /** ระยะห่าง Trailing Stop จากจุดสูงสุด (%) */
  trailingStopPercent: number;
  /** เปิดโหมดจำลอง Slippage เพื่อความสมจริงใกล้เคียงตลาดจริง */
  simulateSlippage: boolean;
  /** เปอร์เซ็นต์ Slippage จำลองต่อฝั่งซื้อ/ขาย (%) */
  slippagePercent: number;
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
  tranchesFilled: number;
  maxTranches: number;
  takeProfitPrice: number;
  stopLossPrice: number;
  openedAt: string;
}

export interface PaperTradeRecord {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  shares: number;
  price: number;
  fee: number;
  slippageCost: number;
  realizedPL?: number;
  realizedPLPercent?: number;
  reason: string;
  executedAt: string;
}

export interface BotLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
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
  scanPeriod: 'preMarket',
  minPrice: 0.5,
  maxPrice: 20,
  minChangePercent: 5,
  minVolume: 500000,
  budgetPerStock: 400,
  maxOpenPositions: 3,
  gridTranches: 3,
  gridDropPercent: 4,
  takeProfitPercent: 15,
  stopLossPercent: 6.9,
  useTrailingStop: true,
  trailingStopPercent: 3,
  simulateSlippage: true,
  slippagePercent: 0.3,
  feePercent: 0.1,
  enforceLiquidityCheck: true,
};

