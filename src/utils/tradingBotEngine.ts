/**
 * Utility: tradingBotEngine.ts
 * เครื่องยนต์คำนวณและจำลองการส่งออเดอร์ของบอทเทรดจำลอง (Paper Trading Bot Engine)
 * รองรับกฎตลาดจริงของ Webull:
 * 1. หุ้นราคาต่ำกว่า $1.00 ต้องซื้อครบทีละ 100 หุ้น (Board Lot 100) และเงินคงเหลือหลังรวมค่าธรรมเนียมต้องพอซื้อจริง
 * 2. ห้ามเข้าซื้อเด็ดขาดหากราคาปิดวันก่อนหน้า < $0.50 และราคาพุ่งเกิน +150%
 * 3. Volume ขั้นต่ำ 1,000,000 หุ้น (1M) และจำกัดงบลงทุนไม่เกิน 1% ของ Market Cap หุ้นตัวนั้น
 * 4. แบ่งไม้อัตโนมัติตาม % เปลี่ยนแปลงจากวันก่อนหน้า (>60%=2 ไม้, >90%=3 ไม้, >120%=4 ไม้, <=60%=1 ไม้)
 * 5. คำนวณจุดตัดขาดทุน (Stop Loss) อัตโนมัติจากกำไรต่อไม้ที่คาดหวัง (รักษากำไรครึ่งหนึ่งของไม้ก่อนหน้า)
 */

import dayjs from 'dayjs';
import { calculateStopLossLevels } from './stockMath';
import { calculateActiveTradingMs, getUsMarketDetailedTimeBucket, isWithinPreCloseWindow } from './usMarketTime';
import { APP_VERSION } from './version';
import { fetchWebullStockNews, ScreenerStockItem, WebullBarItem } from './webullService';
import { BotConfig, PaperPosition, PaperTradeRecord } from '../pages/TradingBot/types';

/**
 * คำนวณราคาปิดวันก่อนหน้า (Previous Close) จากข้อมูล Screener ของหุ้น
 * 
 * @param stock - ข้อมูลหุ้นจาก Webull Screener
 * @returns ราคาปิดวันก่อนหน้า (USD)
 */
export const getPreviousClosePrice = (stock: ScreenerStockItem): number => {
  if (Array.isArray(stock.sparkline) && stock.sparkline.length > 0 && stock.sparkline[0] > 0) {
    return stock.sparkline[0];
  }
  const fromDiff = stock.price - stock.change;
  if (fromDiff > 0) return fromDiff;
  if (stock.changePercent > -100 && stock.price > 0) {
    return stock.price / (1 + stock.changePercent / 100);
  }
  return 0;
};

/**
 * คำนวณจำนวนไม้ที่ควรแบ่งซื้ออัตโนมัติจาก % เปลี่ยนแปลงเทียบราคาปิดวันก่อนหน้า ณ จังหวะเข้าซื้อ
 * (สูตรขั้นบันไดทีละ 30% ลงไปจนถึงระดับ +30%: Math.min(5, Math.max(1, Math.floor(changePercent / 30))))
 * - ขึ้น < 60%         -> 1 ไม้ (ไม่ต้องแบ่ง)
 * - ขึ้น 60% - 89.9%   -> 2 ไม้ (60%, 30%)
 * - ขึ้น 90% - 119.9%  -> 3 ไม้ (90%, 60%, 30%)
 * - ขึ้น 120% - 149.9% -> 4 ไม้ (120%, 90%, 60%, 30%)
 * - ขึ้น >= 150%       -> 5 ไม้ (150%, 120%, 90%, 60%, 30%)
/**
 * คำนวณจำนวนไม้เข้าซื้อแบบ Dynamic ตาม % เปลี่ยนแปลงของหุ้นจากวันก่อนหน้า
 * - หากบวกน้อยกว่า +80% -> เข้า 1 ไม้ (ไม่แบ่ง เพื่อให้ขนาดกำไรต่อไม้สมดุลกับ SL)
 * - หากบวกตั้งแต่ +80% ขึ้นไป -> แบ่ง 2 ไม้เท่ากัน (50% / 50%)
 * 
 * @param changePercent - เปอร์เซ็นต์การเปลี่ยนแปลงของราคาหุ้นเทียบวันก่อนหน้า (%)
 * @param config - ค่าตั้งค่าบอทปัจจุบัน
 * @returns จำนวนไม้ที่ควรแบ่ง (1 หรือ 2 ไม้ หรือค่าที่กำหนดเอง)
 */
export const calculateDynamicTranches = (changePercent: number, config: BotConfig): number => {
  if (!config.autoDynamicTranches) {
    return config.strategyMode === 'momentum' ? 1 : Math.max(1, config.gridTranches);
  }
  return changePercent >= 80 ? 2 : 1;
};

/**
 * สร้างแผนราคา Buy Limit ของแต่ละไม้ตามขั้นบันได 30% ลงไปจนถึงระดับ +30% จากราคาปิดวันก่อนหน้า (prevClose)
 * เช่น หุ้น +60% -> [60%, 30%], +90% -> [90%, 60%, 30%], +150% -> [150%, 120%, 90%, 60%, 30%]
 * 
 * @param stock - ข้อมูลหุ้น ณ จังหวะเข้าซื้อไม้แรก
 * @param config - ค่าตั้งค่าบอทปัจจุบัน
 * @returns อาร์เรย์ราคา Buy Limit ของแต่ละไม้ (USD)
 */
export const buildDynamicTranchePrices = (
  stock: ScreenerStockItem,
  config: BotConfig
): number[] => {
  const maxTranches = calculateDynamicTranches(stock.changePercent, config);
  if (maxTranches <= 1) {
    return [Number(stock.price.toFixed(4))];
  }

  const prevClose = getPreviousClosePrice(stock);
  if (!config.autoDynamicTranches || prevClose <= 0) {
    return Array.from({ length: maxTranches }, (_, idx) =>
      Number(Math.max(0.001, stock.price * Math.pow(1 - config.gridDropPercent / 100, idx)).toFixed(4))
    );
  }

  // แบ่งสูงสุด 2 ไม้ (≥ 80%): ไม้ 1 ราคาเข้าซื้อ, ไม้ 2 แนวรับที่จุด SL (-10% จากไม้ 1)
  const stepDropPct = Math.max(1, config.stopLossPercent || 10);
  return [
    Number(stock.price.toFixed(4)),
    Number(Math.max(0.001, stock.price * (1 - stepDropPct / 100)).toFixed(4)),
  ];
};

/**
 * คำนวณระยะย่อตัว (%) สำหรับจุดรับไม้ถัวถัดไปแบบขั้นบันไดตามความร้อนแรง (% บวกตอนเข้าซื้อ / จำนวนไม้ทั้งหมด)
 * ยิ่งเข้าซื้อตอนหุ้นพุ่ง % สูงมาก แนวรับไม้แรกๆ จะวางลึกกว่าเพื่อความปลอดภัย แล้วค่อยถี่ขึ้นเป็น 10% (หรือค่า SL):
 * - 5 ไม้ (≥150%): ไม้ 2 รับ -25%, ไม้ 3 รับ -15%, ไม้ 4 รับ -10%, ไม้ 5 รับ -10% -> ครบแล้ว SL จริง -10%
 * - 4 ไม้ (120%):  ไม้ 2 รับ -20%, ไม้ 3 รับ -15%, ไม้ 4 รับ -10% -> ครบแล้ว SL จริง -10%
 * - 3 ไม้ (90%):   ไม้ 2 รับ -15%, ไม้ 3 รับ -10% -> ครบแล้ว SL จริง -10%
 * - 2 ไม้ (60%):   ไม้ 2 รับ -10% -> ครบแล้ว SL จริง -10%
 * 
 * @param filledTranches - จำนวนไม้ที่เข้าซื้อไปแล้วปัจจุบัน (1-based)
 * @param maxTranches - จำนวนไม้ทั้งหมดของหุ้นตัวนี้ (1-5)
 * @param baseSlPct - เปอร์เซ็นต์ Stop Loss พื้นฐาน (ค่าเริ่มต้น 10%)
 * @returns เปอร์เซ็นต์ระยะย่อตัวสำหรับจุดรับไม้ถัดไป หรือ SL จริงเมื่อครบทุกไม้แล้ว
 */
export const getTrancheStepDropPercent = (
  filledTranches: number,
  maxTranches: number,
  baseSlPct: number
): number => {
  if (filledTranches >= maxTranches || maxTranches <= 1) {
    return baseSlPct;
  }

  const base = Math.max(1, baseSlPct);
  let schedule: number[];
  if (maxTranches >= 5) {
    schedule = [Math.max(25, base), Math.max(15, base), base, base];
  } else if (maxTranches === 4) {
    schedule = [Math.max(20, base), Math.max(15, base), base];
  } else if (maxTranches === 3) {
    schedule = [Math.max(15, base), base];
  } else {
    schedule = [base];
  }

  const stepIndex = Math.max(0, filledTranches - 1);
  return schedule[stepIndex] ?? base;
};

/**
 * คำนวณ % ตัดขาดทุน (Stop Loss) ที่มีผลจริงสำหรับบอท
 * หากเปิด autoStopLossFromProfit จะคำนวณอัตโนมัติจากกำไรต่อไม้ที่คาดหวังเพื่อรักษากำไร 50% ของไม้ก่อนหน้า
 * 
 * @param config - ค่าตั้งค่าบอทปัจจุบัน
 * @param overrideExpectedProfitPct - (ไม่บังคับ) % กำไรที่คาดหวังเฉพาะตัว เช่น 5% สำหรับหุ้นขนาดใหญ่ที่ไม่ติด Top 3
 * @returns เปอร์เซ็นต์ตัดขาดทุน (ตัวเลขบวก เช่น 6.52 หมายถึง -6.52%)
 */
export const calculateEffectiveStopLossPercent = (
  config: BotConfig,
  overrideExpectedProfitPct?: number
): number => {
  if (!config.autoStopLossFromProfit) {
    return Math.max(0.5, config.stopLossPercent);
  }
  const baseProfit = typeof overrideExpectedProfitPct === 'number' ? overrideExpectedProfitPct : config.takeProfitPercent;
  const safeExpectedProfit = Math.max(0.5, baseProfit);
  const levels = calculateStopLossLevels(safeExpectedProfit, 100);
  return levels.conservativeLossPercent > 0 ? levels.conservativeLossPercent : config.stopLossPercent;
};

/**
 * คำนวณงบประมาณสูงสุดที่อนุญาตให้ซื้อหุ้น 1 ตัว โดยหารเฉลี่ยเท่าๆ กันจากมูลค่าพอร์ตตามจำนวนตัวถือสูงสุด
 * และคุมเพดานไม่ให้เกิน X% ของมูลค่าตลาดปัจจุบัน (Market Cap) และไม่เกินเงินสดคงเหลือจริง
 * 
 * @param config - ค่าตั้งค่าบอท
 * @param marketCap - มูลค่าตลาดปัจจุบันของหุ้นตัวนั้น (USD)
 * @param availableCash - เงินสดคงเหลือในพอร์ตจำลอง (USD)
 * @param totalEquity - มูลค่าพอร์ตจำลองรวมปัจจุบัน (USD) สำหรับหารเฉลี่ยเท่าๆ กันตาม maxOpenPositions
 * @returns วัตถุงบที่อนุญาตและสถานะการคุมเพดาน Market Cap
 */
export const calculateAllowedBudget = (
  config: BotConfig,
  marketCap: number,
  availableCash: number,
  totalEquity: number
): { allowedBudget: number; cappedByMarketCap: boolean; marketCapLimit: number | null; autoPerStockBudget: number } => {
  const slots = Math.max(1, config.maxOpenPositions);
  const autoPerStockBudget = Number((Math.max(0, totalEquity) / slots).toFixed(2));
  const capRatio = Math.max(0.01, config.maxMarketCapPercent) / 100;
  const marketCapLimit = marketCap > 0 ? marketCap * capRatio : null;
  const cappedBudget =
    marketCapLimit !== null ? Math.min(autoPerStockBudget, marketCapLimit) : autoPerStockBudget;
  const allowedBudget = Math.max(0, Math.min(cappedBudget, availableCash));

  return {
    allowedBudget: Number(allowedBudget.toFixed(2)),
    cappedByMarketCap: marketCapLimit !== null && marketCapLimit < autoPerStockBudget,
    marketCapLimit: marketCapLimit !== null ? Number(marketCapLimit.toFixed(2)) : null,
    autoPerStockBudget,
  };
};

export interface WebullFeeBreakdown {
  commission: number;
  vat: number;
  secFee: number;
  tafFee: number;
  catFee: number;
  totalFee: number;
  summaryText: string;
}

/**
 * คำนวณค่าธรรมเนียมซื้อขายหุ้น/ETF สหรัฐฯ ตามโครงสร้างจริงของ Webull Thailand
 * คำนวณตามมูลค่าและจำนวนหุ้นจริงของแต่ละออเดอร์ (รองรับทั้งหุ้นทั่วไปและหุ้นราคาต่ำ):
 * - ฝั่งซื้อ (BUY): Commission (0.10%) + VAT 7% ของ Com + FINRA CAT ($0.000003/หุ้น)
 * - ฝั่งขาย (SELL): Commission (0.10%) + VAT 7% + SEC Fee (0.0000206 × มูลค่า, ขั้นต่ำ $0.01) + FINRA TAF ($0.000166/หุ้น, ขั้นต่ำ $0.01, สูงสุด $8.30) + FINRA CAT ($0.000003/หุ้น)
 * 
 * @param side - ฝั่งคำสั่ง ('BUY' หรือ 'SELL')
 * @param shares - จำนวนหุ้นในออเดอร์
 * @param price - ราคาต่อหุ้น (USD)
 * @param commissionPercent - อัตราค่าคอมมิชชัน (%) ค่าเริ่มต้น 0.10%
 * @returns WebullFeeBreakdown รายละเอียดค่าธรรมเนียมแยกแต่ละรายการและยอดรวม
 */
export const calculateWebullThailandFee = (
  side: 'BUY' | 'SELL',
  shares: number,
  price: number,
  commissionPercent: number = 0.1
): WebullFeeBreakdown => {
  if (shares <= 0 || price <= 0) {
    return { commission: 0, vat: 0, secFee: 0, tafFee: 0, catFee: 0, totalFee: 0, summaryText: '$0.00' };
  }

  const grossAmount = shares * price;
  const commission = Number((grossAmount * (Math.max(0, commissionPercent) / 100)).toFixed(4));
  const vat = Number((commission * 0.07).toFixed(4));
  const catFee = Number((shares * 0.000003).toFixed(4));

  let secFee = 0;
  let tafFee = 0;
  if (side === 'SELL') {
    secFee = Number(Math.max(0.01, grossAmount * 0.0000206).toFixed(4));
    tafFee = Number(Math.min(8.3, Math.max(0.01, shares * 0.000166)).toFixed(4));
  }

  const totalFee = Number((commission + vat + secFee + tafFee + catFee).toFixed(4));
  const summaryText =
    side === 'BUY'
      ? `Com $${commission.toFixed(3)} + VAT $${vat.toFixed(3)} + CAT $${catFee.toFixed(4)}`
      : `Com $${commission.toFixed(3)} + VAT $${vat.toFixed(3)} + SEC $${secFee.toFixed(2)} + TAF $${tafFee.toFixed(3)}`;

  return { commission, vat, secFee, tafFee, catFee, totalFee, summaryText };
};

/**
 * คำนวณราคาขายเป้าหมาย (Take Profit Limit) ที่รับประกันว่า "หลังหักค่าธรรมเนียมฝั่งขายจริงของ Webull Thailand ครบทุกรายการ"
 * (Commission + VAT 7% + SEC + FINRA TAF + CAT) แล้ว จะได้กำไรสุทธิ (Net Profit) ครบตาม % ที่คาดหวังเป๊ะ (ไม่ขาดหายจากค่าธรรมเนียม)
 * (หมายเหตุ: avgCost รวมค่าธรรมเนียมฝั่งซื้อเรียบร้อยแล้ว)
 * 
 * @param totalShares - จำนวนหุ้นทั้งหมดที่ถืออยู่
 * @param avgCost - ต้นทุนเฉลี่ยต่อหุ้น (รวมค่าธรรมเนียมฝั่งซื้อแล้ว)
 * @param targetNetProfitPercent - เปอร์เซ็นต์กำไรสุทธิที่คาดหวังหลังหักค่าธรรมเนียมทั้งหมด (เช่น 5 หรือ 2)
 * @param commissionPercent - อัตราค่าคอมมิชชัน (%) ค่าเริ่มต้น 0.10%
 * @returns ราคาขาย Limit (USD ปัดขึ้นทศนิยม 3 ตำแหน่ง) ที่ให้กำไรสุทธิครบตามเป้า
 */
export const calculateNetTakeProfitPrice = (
  totalShares: number,
  avgCost: number,
  targetNetProfitPercent: number,
  commissionPercent: number = 0.1
): number => {
  if (totalShares <= 0 || avgCost <= 0) {
    return Number((avgCost * (1 + targetNetProfitPercent / 100)).toFixed(3));
  }

  const totalCost = totalShares * avgCost;
  const requiredNetProceeds = totalCost * (1 + Math.max(0, targetNetProfitPercent) / 100);
  const sellPctRate = (Math.max(0, commissionPercent) / 100) * 1.07 + 0.0000206;
  const fixedSellFeeEst =
    Math.min(8.3, Math.max(0.01, totalShares * 0.000166)) + totalShares * 0.000003 + 0.01;

  const rawPrice = (requiredNetProceeds + fixedSellFeeEst) / (totalShares * Math.max(0.5, 1 - sellPctRate));
  let candidatePrice = Math.ceil(rawPrice * 1000) / 1000;

  // ตรวจสอบซ้ำด้วยสูตรค่าธรรมเนียมจริง หากยังขาดอีกเล็กน้อยให้ขยับขึ้นทีละ $0.001 จนได้กำไรสุทธิครบ 100%
  for (let i = 0; i < 5; i++) {
    const sellFee = calculateWebullThailandFee('SELL', totalShares, candidatePrice, commissionPercent).totalFee;
    const netProceeds = totalShares * candidatePrice - sellFee;
    if (netProceeds >= requiredNetProceeds - 0.0001) {
      break;
    }
    candidatePrice = Number((candidatePrice + 0.001).toFixed(3));
  }

  return Number(candidatePrice.toFixed(3));
};

/**
 * คำนวณจำนวนหุ้นที่ซื้อได้จริงด้วย Limit Order ตามกฎ Webull (หุ้น < $1.00 ต้องซื้อครบทีละ 100 หุ้น) หลังรวมค่าธรรมเนียม Webull Thailand จริง
 * 
 * @param limitPrice - ราคา Limit ที่ตั้งซื้อ (USD)
 * @param trancheBudget - งบประมาณของไม้ที่ต้องการซื้อ (USD)
 * @param config - ค่าตั้งค่าบอท
 * @returns จำนวนหุ้นที่ซื้อได้ (0 หากงบไม่พอซื้อตามขั้นต่ำ) และราคา Limit ที่จับคู่
 */
export const calculateAffordableShares = (
  limitPrice: number,
  trancheBudget: number,
  config: BotConfig
): { shares: number; fillPrice: number; minRequiredShares: number; minOrderCost: number } => {
  const fillPrice = Number(limitPrice.toFixed(4));
  const minRequiredShares = config.enforceSubDollarLot100 && fillPrice < 1 ? 100 : 1;
  const minBuyFee = calculateWebullThailandFee('BUY', minRequiredShares, fillPrice, config.feePercent).totalFee;
  const minOrderCost = Number((minRequiredShares * fillPrice + minBuyFee).toFixed(2));

  if (fillPrice <= 0 || trancheBudget < minOrderCost) {
    return { shares: 0, fillPrice, minRequiredShares, minOrderCost };
  }

  // ประมาณจำนวนหุ้นโดยเผื่อ Com + VAT 7% + CAT แล้วตรวจปรับลดหากเกินงบจริง
  const effectiveBuyRate = (config.feePercent / 100) * 1.07;
  const unitCostEstimate = fillPrice * (1 + effectiveBuyRate) + 0.000003;
  const rawShares = Math.floor(trancheBudget / unitCostEstimate);
  let shares = minRequiredShares === 100 ? Math.floor(rawShares / 100) * 100 : rawShares;

  while (shares >= minRequiredShares) {
    const fee = calculateWebullThailandFee('BUY', shares, fillPrice, config.feePercent).totalFee;
    if (shares * fillPrice + fee <= trancheBudget + 0.001) {
      break;
    }
    shares -= minRequiredShares;
  }

  return {
    shares: shares >= minRequiredShares ? shares : 0,
    fillPrice,
    minRequiredShares,
    minOrderCost,
  };
};

/**
 * ตรวจสอบคุณสมบัติและความสามารถในการซื้อหุ้นเป้าหมาย (คัดกรอง Volume, กฎห้ามซื้อ Penny พุ่งเกิน 150%, และกำลังซื้อจริงรวมค่าธรรมเนียม)
 * 
 * @param stock - ข้อมูลหุ้นจาก Webull Screener
 * @param config - ค่าตั้งค่าบอท
 * @param availableCash - เงินสดคงเหลือในพอร์ตจำลอง (USD)
 * @returns ผลการตรวจสอบ พร้อมงบที่อนุญาต จำนวนไม้ หรือเหตุผลที่ข้ามไปเลือกตัวอื่น
 */
export const evaluateCandidateEligibility = (
  stock: ScreenerStockItem,
  config: BotConfig,
  availableCash: number,
  totalEquity: number
):
  | { eligible: true; allowedBudget: number; cappedByMarketCap: boolean; maxTranches: number }
  | { eligible: false; reason: string } => {
  if (stock.price <= 0) {
    return { eligible: false, reason: 'ราคาไม่ถูกต้อง' };
  }
  if (stock.volume < config.minVolume) {
    return { eligible: false, reason: `Volume ต่ำกว่าเกณฑ์ (${stock.volume.toLocaleString()})` };
  }
  if (stock.changePercent < config.minChangePercent) {
    return { eligible: false, reason: `ขึ้นน้อยกว่า ${config.minChangePercent}%` };
  }

  // กฎห้ามเข้าซื้อเด็ดขาด: ห้ามซื้อหุ้นที่ราคาปัจจุบันพุ่งเกินเพดานที่กำหนด (ค่าเริ่มต้น > 150%) ทุกกรณี
  const maxAllowedSpike = Math.max(10, config.pennyMaxSpikePercent || 150);
  if (stock.changePercent > maxAllowedSpike) {
    return {
      eligible: false,
      reason: `ห้ามเข้าซื้อ: ราคาปัจจุบันพุ่ง +${stock.changePercent.toFixed(1)}% (เกินเพดานสูงสุด +${maxAllowedSpike}%)`,
    };
  }

  const { allowedBudget, cappedByMarketCap } = calculateAllowedBudget(
    config,
    stock.marketCap,
    availableCash,
    totalEquity
  );
  const maxTranches = calculateDynamicTranches(stock.changePercent, config);
  // แบ่งงบต่อไม้เท่าๆ กันโดยรวมค่าธรรมเนียมไว้ในงบแต่ละไม้เรียบร้อยแล้ว
  const equalTrancheBudgetInclusive = Number((allowedBudget / maxTranches).toFixed(2));
  const firstTrancheBudget = Math.min(equalTrancheBudgetInclusive, availableCash);

  const { shares, minRequiredShares, minOrderCost } = calculateAffordableShares(
    stock.price,
    firstTrancheBudget,
    config
  );

  if (shares < minRequiredShares) {
    return {
      eligible: false,
      reason: `งบไม้แรก ($${firstTrancheBudget.toFixed(2)} รวมค่าธรรมเนียม) ไม่พอซื้อขั้นต่ำ ${minRequiredShares} หุ้น (ต้องใช้ ~$${minOrderCost.toFixed(2)})`,
    };
  }

  return { eligible: true, allowedBudget, cappedByMarketCap, maxTranches };
};

export interface PriceTickPoint {
  /** เวลาที่เก็บราคาล่าสุด (Unix ms) */
  ts: number;
  /** ราคาหุ้น ณ วินาทีนั้น (USD) */
  price: number;
}

export interface ContinuousDropCheckResult {
  /** ผ่านเกณฑ์ดิ่งลงต่อเนื่องครบกำหนดหรือไม่ */
  passed: boolean;
  /** ระยะเวลาที่ราคาดิ่งลงต่อเนื่องล่าสุด (วินาที) */
  dropDurationSec: number;
  /** เปอร์เซ็นต์ที่ราคาลดลงในช่วงดิ่งต่อเนื่อง (%) */
  dropPercent: number;
  /** ราคาเริ่มต้นของรอบดิ่งต่อเนื่อง (USD) */
  startPrice: number;
  /** ราคาล่าสุด (USD) */
  latestPrice: number;
  /** คำอธิบายผลลัพธ์ภาษาไทย */
  reason: string;
}

/**
 * ตรวจสอบประวัติราคารายวินาที (Tick History) ว่าราคาหุ้นมีการดิ่งลงต่อเนื่อง
 * อย่างน้อยตามจำนวนวินาทีที่กำหนด (ค่าเริ่มต้น 10 วินาที) โดยไม่ดีดกลับขึ้นหรือไม่
 * 
 * @param ticks - ประวัติราคารายวินาทีเรียงจากเก่าไปใหม่
 * @param requiredSeconds - จำนวนวินาทีขั้นต่ำที่ต้องดิ่งลงต่อเนื่อง (ค่าเริ่มต้น 10 วินาที)
 * @returns ContinuousDropCheckResult ผลลัพธ์การตรวจพร้อมระยะเวลาและเหตุผลภาษาไทย
 */
export const evaluateContinuousDropSeconds = (
  ticks: PriceTickPoint[] | undefined,
  requiredSeconds: number = 15
): ContinuousDropCheckResult => {
  if (!ticks || ticks.length < 2) {
    const p = ticks?.[0]?.price ?? 0;
    return {
      passed: false,
      dropDurationSec: 0,
      dropPercent: 0,
      startPrice: p,
      latestPrice: p,
      reason: `กำลังเก็บข้อมูลราคารายวินาที (รอครบ ${requiredSeconds} วินาที)`,
    };
  }

  const latest = ticks[ticks.length - 1];
  let streakStartIdx = ticks.length - 1;

  // ไล่ย้อนหลังจากราคาล่าสุด: ตราบใดที่ราคาไม่ดีดขึ้น (curr <= prev) ถือว่าอยู่ในช่วงไหลลงต่อเนื่อง
  for (let i = ticks.length - 1; i > 0; i--) {
    const curr = ticks[i];
    const prev = ticks[i - 1];
    if (curr.price <= prev.price) {
      streakStartIdx = i - 1;
    } else {
      break;
    }
  }

  const startTick = ticks[streakStartIdx];
  const dropDurationSec = Math.max(0, (latest.ts - startTick.ts) / 1000);
  const dropPercent =
    startTick.price > 0 ? Math.max(0, ((startTick.price - latest.price) / startTick.price) * 100) : 0;

  if (latest.price >= startTick.price) {
    return {
      passed: false,
      dropDurationSec: 0,
      dropPercent: 0,
      startPrice: startTick.price,
      latestPrice: latest.price,
      reason: `ยังไม่ดิ่งลงต่อเนื่อง ${requiredSeconds} วินาที (ราคาทรงตัว/เพิ่งดีดกลับ $${latest.price.toFixed(3)})`,
    };
  }

  if (dropDurationSec < requiredSeconds) {
    return {
      passed: false,
      dropDurationSec,
      dropPercent,
      startPrice: startTick.price,
      latestPrice: latest.price,
      reason: `กำลังดิ่งลงต่อเนื่อง ${dropDurationSec.toFixed(1)}/${requiredSeconds} วินาที ($${startTick.price.toFixed(3)}→$${latest.price.toFixed(3)}) — รอครบ ${requiredSeconds} วินาที`,
    };
  }

  return {
    passed: true,
    dropDurationSec,
    dropPercent,
    startPrice: startTick.price,
    latestPrice: latest.price,
    reason: `ดิ่งลงต่อเนื่อง ${dropDurationSec.toFixed(1)} วิ ($${startTick.price.toFixed(3)}→$${latest.price.toFixed(3)}, -${dropPercent.toFixed(2)}%)`,
  };
};

export interface PullbackAnalysisResult {
  canBuy: boolean;
  /** true หากราคาร่วงจากยอดวันลึกเกิน -65% (ความเสี่ยงไส้เทียนปั่นผิดปกติ / Pre-T12 — ห้ามเข้าซื้อแม้ในโหมดสำรอง 1 นาที) */
  isAbnormalCrashRisk?: boolean;
  sessionHigh: number;
  windowHigh: number;
  pullbackFromSessionHighPct: number;
  pullbackFromWindowHighPct: number;
  dropLast5mPct: number;
  reason: string;
}

/**
 * วิเคราะห์กราฟแท่งเทียน 1 นาทีย้อนหลัง (รวม After-Hours, Pre-Market และเวลาปกติ) ก่อนตัดสินใจซื้อ
 * - ห้ามเข้าซื้อเด็ดขาดหากราคาปัจจุบันอยู่ใกล้ยอดดอยภายใน minPullbackFromHighPercent% (ค่าเริ่มต้น 15%) ของช่วง 30 นาทีที่ผ่านมาหรือสูงสุดของวัน
 * - อนุญาตให้เข้าซื้อเฉพาะเมื่อราคาย่อตัวลงมาจากจุดสูงสุดทั้ง 2 จุดอย่างน้อย minPullbackFromHighPercent% (15%) แล้ว
 * 
 * @param currentPrice - ราคาปัจจุบัน ณ จังหวะที่บอทกำลังตัดสินใจซื้อ (USD)
 * @param bars - รายการแท่งเทียน 1 นาทีย้อนหลัง (เรียงจากเก่าไปใหม่)
 * @param screenerHigh - ราคาสูงสุดของวันจาก Screener (ใช้เสริมกรณีแท่งเทียนมีไม่ครบทั้งวัน)
 * @param config - ค่าตั้งค่าบอทปัจจุบัน
 * @param priceTicks - ประวัติราคารายวินาที (ใช้ตรวจเกณฑ์ดิ่งลงต่อเนื่อง 10 วินาที)
 * @returns PullbackAnalysisResult ผลการวิเคราะห์ว่าควรเข้าซื้อหรือไม่ พร้อมเหตุผลและตัวเลข % ย่อตัว
 */
export const analyzePullbackFromBars = (
  currentPrice: number,
  bars: WebullBarItem[],
  screenerHigh: number,
  config: BotConfig,
  priceTicks?: PriceTickPoint[]
): PullbackAnalysisResult => {
  const windowMinutes = Math.max(5, config.peakAvoidWindowMinutes || 30);
  const minPullbackPct = Math.max(1, config.minPullbackFromHighPercent || 15);
  const peakAvoidRatio = 1 - minPullbackPct / 100;

  const allHighs = bars.map((b) => b.high).filter((h) => h > 0);
  const sessionHigh = Math.max(screenerHigh || 0, ...allHighs, currentPrice);

  const recentWindowBars = bars.slice(-windowMinutes);
  const windowHigh =
    recentWindowBars.length > 0
      ? Math.max(...recentWindowBars.map((b) => b.high), currentPrice)
      : sessionHigh;

  const recent5mBars = bars.slice(-5);
  const high5m =
    recent5mBars.length > 0
      ? Math.max(...recent5mBars.map((b) => b.high), currentPrice)
      : currentPrice;

  const pullbackFromSessionHighPct =
    sessionHigh > 0 ? Number((((sessionHigh - currentPrice) / sessionHigh) * 100).toFixed(2)) : 0;
  const pullbackFromWindowHighPct =
    windowHigh > 0 ? Number((((windowHigh - currentPrice) / windowHigh) * 100).toFixed(2)) : 0;
  const dropLast5mPct =
    high5m > 0 ? Number((((high5m - currentPrice) / high5m) * 100).toFixed(2)) : 0;

  // 0. กฎกันความเสี่ยง Pre-T12 / ไส้เทียนปั่นผิดปกติ: ห้ามซื้อหุ้นที่ร่วงจากยอดสูงสุดของวันลึกเกิน -65% ทุกกรณี (เช่น CNEY ยอด $13.77 -> $3.96 = -71.2%)
  if (pullbackFromSessionHighPct > 65) {
    return {
      canBuy: false,
      isAbnormalCrashRisk: true,
      sessionHigh,
      windowHigh,
      pullbackFromSessionHighPct,
      pullbackFromWindowHighPct,
      dropLast5mPct,
      reason: `ความเสี่ยง Pre-T12 / ปั่นผิดปกติ: ร่วงจากยอดวันลึก -${pullbackFromSessionHighPct.toFixed(1)}% (> 65%) — บล็อกทุกกรณี`,
    };
  }

  // 1. ห้ามซื้อหากราคาปัจจุบันยังอยู่ใกล้ยอดดอยรอบ 30 นาทีที่ผ่านมา (ภายใน 15% จากยอด)
  if (currentPrice > windowHigh * peakAvoidRatio) {
    return {
      canBuy: false,
      sessionHigh,
      windowHigh,
      pullbackFromSessionHighPct,
      pullbackFromWindowHighPct,
      dropLast5mPct,
      reason: `ราคาปัจจุบัน ($${currentPrice.toFixed(3)}) ยังอยู่ภายใน ${minPullbackPct}% จากยอดรอบ ${windowMinutes} นาที ($${windowHigh.toFixed(3)} | ย่อ -${pullbackFromWindowHighPct.toFixed(1)}%) — ไม่ไล่ซื้อบนยอดดอย`,
    };
  }

  // 2. ห้ามซื้อหากราคาปัจจุบันยังอยู่ใกล้จุดสูงสุดของทั้งวัน (ภายใน 15% จากยอด รวม AF/PM/ตลาดปกติ)
  if (currentPrice > sessionHigh * peakAvoidRatio) {
    return {
      canBuy: false,
      sessionHigh,
      windowHigh,
      pullbackFromSessionHighPct,
      pullbackFromWindowHighPct,
      dropLast5mPct,
      reason: `ราคาปัจจุบัน ($${currentPrice.toFixed(3)}) ยังอยู่ภายใน ${minPullbackPct}% จากยอดสูงสุดของวัน ($${sessionHigh.toFixed(3)} | ย่อ -${pullbackFromSessionHighPct.toFixed(1)}%) — รอจังหวะย่อตัว`,
    };
  }

  // 3. ตรวจสอบว่าต้องย่อตัวลงมาอย่างน้อยตามเกณฑ์จาก "ทั้งยอดสูงสุดของวัน" และ "ยอดสูงสุดรอบ 30 นาทีล่าสุด" (ต้องผ่านทั้ง 2 เงื่อนไข)
  if (pullbackFromSessionHighPct < minPullbackPct || pullbackFromWindowHighPct < minPullbackPct) {
    return {
      canBuy: false,
      sessionHigh,
      windowHigh,
      pullbackFromSessionHighPct,
      pullbackFromWindowHighPct,
      dropLast5mPct,
      reason: `ยังไม่ผ่านทั้ง 2 จุด: ย่อจากยอดวัน -${pullbackFromSessionHighPct.toFixed(1)}% / ยอด ${windowMinutes} นาที -${pullbackFromWindowHighPct.toFixed(1)}% (ต้อง ≥ -${minPullbackPct}% ทั้งคู่)`,
    };
  }

  // 4. กฎเช็กรายวินาที: ต้องมีการดิ่งลงต่อเนื่องอย่างน้อย 15 วินาทีแล้วจึงตัดสินใจเข้าซื้อ
  let continuousDropNote = '';
  if (config.enableBounceConfirmation) {
    const dropCheck = evaluateContinuousDropSeconds(priceTicks, 15);
    if (!dropCheck.passed) {
      return {
        canBuy: false,
        sessionHigh,
        windowHigh,
        pullbackFromSessionHighPct,
        pullbackFromWindowHighPct,
        dropLast5mPct,
        reason: dropCheck.reason,
      };
    }
    continuousDropNote = ` | ${dropCheck.reason}`;
  }

  const fiveMinNote = dropLast5mPct >= 5 ? ` | 5 นาทีล่าสุดย่อ -${dropLast5mPct.toFixed(1)}%` : '';
  return {
    canBuy: true,
    sessionHigh,
    windowHigh,
    pullbackFromSessionHighPct,
    pullbackFromWindowHighPct,
    dropLast5mPct,
    reason: `ผ่านเกณฑ์ย่อตัวทั้ง 2 จุด: ยอดวัน $${sessionHigh.toFixed(3)} (-${pullbackFromSessionHighPct.toFixed(1)}%) และยอด ${windowMinutes} นาที $${windowHigh.toFixed(3)} (-${pullbackFromWindowHighPct.toFixed(1)}%)${fiveMinNote}${continuousDropNote}`,
  };
};

/**
 * ไล่ตรวจแท่งเทียน 1 นาที (Chronological Replay) เฉพาะแท่งที่เกิดขึ้นหลังเวลาที่บอทส่งคำสั่งซื้อ/ตรวจล่าสุด
 * เพื่อวิเคราะห์ตามลำดับเวลาจริงว่าเหตุการณ์ไหนเกิดก่อน (TP, Stop Loss, Gap Down หรือ Buy Limit ไม้ถัว)
 * - หากราคาทะลุเกิน Take Profit Limit (bar.high > TP) ถือว่ามีวอลุ่มจับคู่ขายทำกำไรสำเร็จที่ราคา TP
 * - หากราคากระโดดหลุด Stop Loss แบบ Gap Down จะติดธง pendingStopLossBreached และหากรอบถัดไปราคายังต่ำกว่า SL จะตัดขาดทุน ณ ราคาล่าสุดตามจริง
 * 
 * @param position - สถานะหุ้นที่ถืออยู่
 * @param bars - รายการแท่งเทียน 1 นาทีล่าสุด (เรียงจากเก่าไปใหม่)
 * @param livePrice - ราคาตลาดล่าสุด ณ รอบที่เช็ก
 * @param config - ค่าตั้งค่าบอท
 * @returns คำตัดสินใจ (HOLD | BUY_NEXT_TRANCHE | SELL) พร้อมสถานะ position ที่อัปเดตเวลา/ธงแล้ว
 */
export const replayPositionWithBars = (
  position: PaperPosition,
  bars: WebullBarItem[],
  livePrice: number,
  config: BotConfig
): { decision: PositionEvaluationDecision; updatedPosition: PaperPosition } => {
  const afterMs = Math.max(position.openedAtMs || 0, position.lastEvaluatedAtMs || 0);
  const partialNote =
    position.tranchesFilled < position.maxTranches
      ? ` (เข้าจริง ${position.tranchesFilled}/${position.maxTranches} ไม้ — ปิดจบรอบและยกเลิกไม้ที่เหลือ)`
      : '';

  // กรณีรอบก่อนราคากระโดดหลุด Stop Loss แบบ Gap Down (ขาย Limit ไม่ออก) -> เช็กรอบนี้ถ้ายังต่ำกว่า SL ให้ตัดขาดทุน ณ ราคาล่าสุดตามจริง
  if (position.pendingStopLossBreached && livePrice <= position.stopLossPrice) {
    return {
      decision: {
        action: 'SELL',
        limitPrice: livePrice,
        reason: `ตัดขาดทุน ณ ราคาล่าสุด ($${livePrice.toFixed(3)}) หลังราคาหลุด SL ($${position.stopLossPrice.toFixed(3)}) ต่อเนื่อง${partialNote}`,
      },
      updatedPosition: { ...position, currentPrice: livePrice, lastEvaluatedAtMs: Date.now() },
    };
  }

  // คัดเฉพาะแท่งเทียน 1m ที่เริ่ม "หลัง" นาทีที่บอทส่งคำสั่งซื้อ/ตรวจรอบก่อน (แก้บั๊ก Lookahead ไม่นับแท่งนาทีเดียวกับที่ซื้อย้อนหลัง!)
  const minEligibleBarMs = afterMs > 0 ? Math.floor(afterMs / 60_000) * 60_000 + 60_000 : 0;
  const relevantBars = bars
    .filter((b) => (b.timestampMs ? b.timestampMs >= minEligibleBarMs : true))
    .sort((a, b) => (a.timestampMs || 0) - (b.timestampMs || 0));

  let runningHighest = Math.max(position.highestPrice || position.avgCost, livePrice);
  let pendingBreach = Boolean(position.pendingStopLossBreached);
  let inLossRecoveryWait = Boolean(position.inLossRecoveryWait);
  let tpHalvedAfterTimeout = Boolean(position.tpHalvedAfterTimeout);
  let tpHalvedAtMs = position.tpHalvedAtMs;
  let justHalvedTpNow = false;
  let activeTakeProfitPrice = position.takeProfitPrice;
  let latestBarMs = afterMs;

  // กรณีผู้ใช้กด "ขายทันที" ตั้งคำสั่ง Manual Sell Limit ค้างไว้ ณ ราคาที่เห็นตอนกด:
  // พักกฎอัตโนมัติของบอทไว้ชั่วคราว และตรวจจับคู่เฉพาะราคาตลาดจริงที่เกิดขึ้น "หลัง" จุดส่งคำสั่งเท่านั้น (ต้องสูงกว่า > manualSellLimitPrice)
  if (position.manualSellLimitPrice && position.manualSellLimitPrice > 0) {
    const manualLimit = position.manualSellLimitPrice;
    const submittedAtMs = position.manualSellSubmittedAtMs || Date.now();
    const minManualBarMs = Math.floor(submittedAtMs / 60_000) * 60_000 + 60_000;
    const manualEligibleBars = bars
      .filter((b) => (b.timestampMs ? b.timestampMs >= minManualBarMs : false))
      .sort((a, b) => (a.timestampMs || 0) - (b.timestampMs || 0));

    for (const bar of manualEligibleBars) {
      if (bar.timestampMs && bar.timestampMs > latestBarMs) {
        latestBarMs = bar.timestampMs;
      }
      if (bar.high > runningHighest) {
        runningHighest = bar.high;
      }
      if (bar.high > manualLimit) {
        const barTimeLabel = bar.timestampMs ? ` @ ${dayjs(bar.timestampMs).format('HH:mm')}` : '';
        return {
          decision: {
            action: 'SELL',
            limitPrice: manualLimit,
            reason: `ขายปิดสถานะด้วยมือ (Manual Sell Limit @ $${manualLimit.toFixed(3)} — ราคาตลาดทะลุผ่านจริง${barTimeLabel})`,
          },
          updatedPosition: {
            ...position,
            currentPrice: manualLimit,
            highestPrice: Math.max(runningHighest, bar.high),
            lastEvaluatedAtMs: latestBarMs,
            manualSellLimitPrice: undefined,
            manualSellSubmittedAtMs: undefined,
          },
        };
      }
    }

    // ตรวจราคาสดล่าสุดหลังส่งคำสั่งไปแล้วอย่างน้อย 1 วินาที (ต้องสูงกว่า > manualLimit จริงเท่านั้น)
    if (Date.now() > submittedAtMs + 1000 && livePrice > manualLimit) {
      return {
        decision: {
          action: 'SELL',
          limitPrice: manualLimit,
          reason: `ขายปิดสถานะด้วยมือ (Manual Sell Limit @ $${manualLimit.toFixed(3)} — ราคาสดทะลุผ่าน $${livePrice.toFixed(3)})`,
        },
        updatedPosition: {
          ...position,
          currentPrice: manualLimit,
          highestPrice: Math.max(runningHighest, livePrice),
          lastEvaluatedAtMs: Math.max(latestBarMs, Date.now()),
          manualSellLimitPrice: undefined,
          manualSellSubmittedAtMs: undefined,
        },
      };
    }

    // ยังไม่ทะลุราคาขายลิมิตที่ตั้งไว้ -> คงสถานะรอขายมือต่อไป (ยังไม่ให้บอทแทรกแซงจนกว่าผู้ใช้จะกดคืนสิทธิ์ให้บอท)
    return {
      decision: { action: 'HOLD' },
      updatedPosition: {
        ...position,
        currentPrice: livePrice,
        highestPrice: Math.max(runningHighest, livePrice),
        lastEvaluatedAtMs: latestBarMs,
      },
    };
  }

  // คำนวณราคา TP ลดครึ่งหนึ่งกรณีไม้ล่าสุดเปิดมานานเกินกำหนด (ค่าเริ่มต้น 12 นาทีทำการ: เช่น 5% -> 2.5%)
  const tpHalfAfterMinutes = Math.max(0, config.tpHalfAfterMinutes ?? 12);
  const tpHalfMs = tpHalfAfterMinutes * 60_000;
  const trancheRefOpenedAtMs = position.lastTrancheOpenedAtMs || position.openedAtMs;
  const baseInitialTpPct = position.initialTakeProfitPercent ?? Math.max(0.5, config.takeProfitPercent || 10);
  const halvedTpPct = Number((baseInitialTpPct / 2).toFixed(2));
  const halvedTakeProfitPrice = calculateNetTakeProfitPrice(
    position.shares,
    position.avgCost,
    halvedTpPct,
    config.feePercent
  );

  // คำนวณราคาลิมิตขาย +2% สุทธิหลังหักค่าธรรมเนียมฝั่งขายจริง สำหรับกรณีหุ้นเข้าสู่โหมดรอฟื้นจากขาดทุน (ช่วง 1-3 ชม.)
  const recoveryTpPct = Math.max(0.5, config.lossRecoveryTakeProfitPercent || 2);
  const recoveryTargetPrice = calculateNetTakeProfitPrice(
    position.shares,
    position.avgCost,
    recoveryTpPct,
    config.feePercent
  );
  const profitHoldMs = Math.max(0.25, config.timeStopProfitHours || 1) * 3600_000;
  const liveSellFee = calculateWebullThailandFee('SELL', position.shares, livePrice, config.feePercent).totalFee;
  const liveNetProceeds = position.shares * livePrice - liveSellFee;
  const totalPositionCost = position.shares * position.avgCost;

  // ตรวจว่าหากถือครบ 1 ชม. ทำการ (ไม่นับ Overnight/วันหยุด) แล้วและราคายังขาดทุนสุทธิอยู่ ให้เข้าสู่โหมดรอฟื้นจากขาดทุน (3 ชม. ทำการ)
  if (
    config.enableTimeStop &&
    !inLossRecoveryWait &&
    position.openedAtMs &&
    calculateActiveTradingMs(position.openedAtMs, Date.now()) >= profitHoldMs &&
    liveNetProceeds <= totalPositionCost
  ) {
    inLossRecoveryWait = true;
  }

  for (const bar of relevantBars) {
    if (bar.timestampMs && bar.timestampMs > latestBarMs) {
      latestBarMs = bar.timestampMs;
    }

    // หากไม้ล่าสุดเปิดมานานเกินเวลาที่กำหนด (เช่น 15 นาทีทำการ) ณ เวลาของแท่งเทียนนั้น -> บันทึกเวลาที่เปลี่ยนคำสั่ง Sell Limit
    // และให้เริ่มตรวจจับคู่ราคา TP ใหม่เฉพาะแท่งเทียนที่เกิดขึ้น "หลัง" นาทีที่เปลี่ยนราคาคำสั่งเท่านั้น (ป้องกัน Lookahead 100%)
    const barTs = bar.timestampMs || Date.now();
    if (
      tpHalfMs > 0 &&
      !tpHalvedAfterTimeout &&
      trancheRefOpenedAtMs &&
      calculateActiveTradingMs(trancheRefOpenedAtMs, barTs) >= tpHalfMs
    ) {
      tpHalvedAfterTimeout = true;
      tpHalvedAtMs = barTs;
      activeTakeProfitPrice = halvedTakeProfitPrice;
    }

    const minEligibleHalvedBarMs = tpHalvedAtMs ? Math.floor(tpHalvedAtMs / 60_000) * 60_000 + 60_000 : 0;
    const tpPriceForThisBar =
      tpHalvedAfterTimeout && tpHalvedAtMs && bar.timestampMs && bar.timestampMs < minEligibleHalvedBarMs
        ? position.takeProfitPrice
        : activeTakeProfitPrice;
    const isUsingHalvedTpOnThisBar = tpHalvedAfterTimeout && tpPriceForThisBar === activeTakeProfitPrice;

    const barTimeLabel = bar.timestampMs ? dayjs(bar.timestampMs).format('HH:mm') : '';
    const timeSuffix = barTimeLabel ? ` @ ${barTimeLabel}` : '';

    // 0. หากอยู่ในโหมดรอฟื้นจากขาดทุน (ช่วง 1-3 ชม.) และแท่งเทียนเด้งทะลุสูงกว่าเป้า +2% จริง (>) -> ส่งคำสั่ง Sell Limit ขายทำกำไร +2% ทันที
    if (
      config.enableTimeStop &&
      inLossRecoveryWait &&
      recoveryTargetPrice > 0 &&
      bar.high > recoveryTargetPrice
    ) {
      return {
        decision: {
          action: 'SELL',
          limitPrice: recoveryTargetPrice,
          reason: `Sell Limit เด้งกลับมากำไร +${recoveryTpPct}% ระหว่างรอฟื้น ${config.timeStopHours || 3} ชม. (ที่ $${recoveryTargetPrice.toFixed(3)}${timeSuffix})${partialNote}`,
        },
        updatedPosition: {
          ...position,
          currentPrice: recoveryTargetPrice,
          highestPrice: Math.max(runningHighest, bar.high),
          lastEvaluatedAtMs: latestBarMs,
          inLossRecoveryWait: true,
        },
      };
    }

    // 1. ตรวจสอบกรณีราคาเปิดกระโดดหลุดต่ำกว่าจุด SL/จุดรับไม้ถัดไป (Gap Down)
    if (bar.open < position.stopLossPrice) {
      // หากยังรับไม้ถัวไม่ครบ -> ใช้จุด SL เป็นจุดรับ Buy Limit ไม้ถัดไปแทนการตัดขาดทุน!
      if (position.tranchesFilled < position.maxTranches) {
        return {
          decision: { action: 'BUY_NEXT_TRANCHE', limitPrice: Math.min(position.stopLossPrice, bar.open) },
          updatedPosition: { ...position, currentPrice: bar.open, highestPrice: runningHighest, lastEvaluatedAtMs: latestBarMs, pendingStopLossBreached: false },
        };
      }
      if (pendingBreach && bar.close <= position.stopLossPrice) {
        return {
          decision: {
            action: 'SELL',
            limitPrice: bar.close,
            reason: `ตัดขาดทุน ณ ราคาล่าสุด ($${bar.close.toFixed(3)}) หลังหลุด SL ต่อเนื่อง${timeSuffix}${partialNote}`,
          },
          updatedPosition: { ...position, currentPrice: bar.close, highestPrice: runningHighest, lastEvaluatedAtMs: latestBarMs },
        };
      }
      pendingBreach = true;
      continue;
    }

    const hitSL = bar.low <= position.stopLossPrice;
    // เข้มงวดสูงสุดฝั่งซื้อถัว: Buy Limit ไม้ถัดไปถือว่าซื้อสำเร็จจริงก็ต่อเมื่อราคาลงไป "ต่ำกว่า" ราคาที่ตั้งไว้เท่านั้น (bar.low < limit)
    const hitBuyNextTranche = position.tranchesFilled < position.maxTranches && bar.low < position.stopLossPrice;
    // เข้มงวดสูงสุดฝั่งขาย TP: ถือว่า Sell Limit TP ขายออกจริงก็ต่อเมื่อราคาขึ้นไป "สูงกว่า" TP เท่านั้น (bar.high > TP) เพื่อให้มั่นใจว่าวอลุ่มทะลุคิวของเราแล้วจริง
    const hitTP = bar.high > tpPriceForThisBar;

    // 2. กรณีในแท่ง 1 นาทีเดียวกันแตะทั้ง TP และแนว SL/รับไม้ถัดไป -> เทียบระยะจากราคาเปิด (bar.open) ว่าเหตุการณ์ไหนเกิดก่อน
    if ((hitBuyNextTranche || (position.tranchesFilled >= position.maxTranches && hitSL)) && hitTP) {
      const distToSL = Math.abs(bar.open - position.stopLossPrice);
      const distToTP = Math.abs(tpPriceForThisBar - bar.open);
      if (distToSL <= distToTP) {
        if (hitBuyNextTranche) {
          return {
            decision: { action: 'BUY_NEXT_TRANCHE', limitPrice: position.stopLossPrice },
            updatedPosition: { ...position, takeProfitPrice: activeTakeProfitPrice, tpHalvedAfterTimeout, tpHalvedAtMs, currentPrice: position.stopLossPrice, highestPrice: runningHighest, lastEvaluatedAtMs: latestBarMs, pendingStopLossBreached: false },
          };
        }
        return {
          decision: {
            action: 'SELL',
            limitPrice: position.stopLossPrice,
            reason: `Sell Limit ตัดขาดทุน (แตะ SL $${position.stopLossPrice.toFixed(3)} ก่อน${timeSuffix})${partialNote}`,
          },
          updatedPosition: { ...position, takeProfitPrice: activeTakeProfitPrice, tpHalvedAfterTimeout, tpHalvedAtMs, currentPrice: position.stopLossPrice, highestPrice: runningHighest, lastEvaluatedAtMs: latestBarMs },
        };
      }
      if (!config.useTrailingStop) {
        const halfNote = isUsingHalvedTpOnThisBar
          ? ` [ลดเป้าครึ่งหนึ่ง ${halvedTpPct}% หลังปรับเมื่อ ${dayjs(tpHalvedAtMs).format('HH:mm:ss')}]`
          : '';
        return {
          decision: {
            action: 'SELL',
            limitPrice: tpPriceForThisBar,
            reason: `Sell Limit ทำกำไรสำเร็จ (ราคาทะลุ TP $${tpPriceForThisBar.toFixed(3)}${timeSuffix})${halfNote}${partialNote}`,
          },
          updatedPosition: { ...position, takeProfitPrice: activeTakeProfitPrice, tpHalvedAfterTimeout, tpHalvedAtMs, currentPrice: tpPriceForThisBar, highestPrice: Math.max(runningHighest, bar.high), lastEvaluatedAtMs: latestBarMs },
        };
      }
    }

    // 3. แตะจุดรับไม้ถัว (<) หรือ SL จริง (<= เมื่อครบทุกไม้แล้ว)
    if (hitBuyNextTranche) {
      return {
        decision: { action: 'BUY_NEXT_TRANCHE', limitPrice: position.stopLossPrice },
        updatedPosition: { ...position, takeProfitPrice: activeTakeProfitPrice, tpHalvedAfterTimeout, tpHalvedAtMs, currentPrice: position.stopLossPrice, highestPrice: runningHighest, lastEvaluatedAtMs: latestBarMs, pendingStopLossBreached: false },
      };
    }
    if (position.tranchesFilled >= position.maxTranches && hitSL) {
      return {
        decision: {
          action: 'SELL',
          limitPrice: position.stopLossPrice,
          reason: `Sell Limit ตัดขาดทุนสำเร็จ (แตะ SL $${position.stopLossPrice.toFixed(3)}${timeSuffix})${partialNote}`,
        },
        updatedPosition: { ...position, takeProfitPrice: activeTakeProfitPrice, tpHalvedAfterTimeout, tpHalvedAtMs, currentPrice: position.stopLossPrice, highestPrice: runningHighest, lastEvaluatedAtMs: latestBarMs },
      };
    }

    // 4. แตะหรือทะลุ Take Profit (ถือว่ามีวอลุ่มผ่านและคำสั่งขายทำกำไรสำเร็จ)
    if (hitTP) {
      runningHighest = Math.max(runningHighest, bar.high);
      if (!config.useTrailingStop) {
        // หากราคาเปิดแท่งนั้นสูงกว่าครึ่งเป้าอยู่แล้ว ณ จังหวะปรับลดคำสั่ง -> จับคู่ขายตามราคาจริง (NBBO) ที่ bar.open
        const fillTpPrice =
          isUsingHalvedTpOnThisBar && bar.open > tpPriceForThisBar
            ? Number(bar.open.toFixed(4))
            : tpPriceForThisBar;
        const halfNote = isUsingHalvedTpOnThisBar
          ? ` [ลดเป้าครึ่งหนึ่ง ${halvedTpPct}% หลังปรับเมื่อ ${dayjs(tpHalvedAtMs).format('HH:mm:ss')}]`
          : '';
        return {
          decision: {
            action: 'SELL',
            limitPrice: fillTpPrice,
            reason: `Sell Limit ทำกำไรสำเร็จ (ทะลุ TP $${tpPriceForThisBar.toFixed(3)} ขายจริงที่ $${fillTpPrice.toFixed(3)}${timeSuffix})${halfNote}${partialNote}`,
          },
          updatedPosition: { ...position, takeProfitPrice: activeTakeProfitPrice, tpHalvedAfterTimeout, tpHalvedAtMs, currentPrice: fillTpPrice, highestPrice: runningHighest, lastEvaluatedAtMs: latestBarMs },
        };
      }
      const trailingLimitPrice = Number((runningHighest * (1 - config.trailingStopPercent / 100)).toFixed(3));
      if (bar.low <= trailingLimitPrice) {
        return {
          decision: {
            action: 'SELL',
            limitPrice: trailingLimitPrice,
            reason: `Trailing Sell Limit ล็อกกำไร (ที่ $${trailingLimitPrice.toFixed(3)}${timeSuffix})${partialNote}`,
          },
          updatedPosition: { ...position, takeProfitPrice: activeTakeProfitPrice, tpHalvedAfterTimeout, tpHalvedAtMs, currentPrice: trailingLimitPrice, highestPrice: runningHighest, lastEvaluatedAtMs: latestBarMs },
        };
      }
    } else if (bar.high > runningHighest) {
      runningHighest = bar.high;
    }

    // 5. ตรวจสอบ Buy Limit ไม้ถัวเฉลี่ย (หากราคาแท่งนั้นลงทะลุจุดรับไม้ถัดไป)
    if (position.tranchesFilled < position.maxTranches) {
      const nextPlannedPrice = position.trancheTargetPrices?.[position.tranchesFilled];
      if (nextPlannedPrice && nextPlannedPrice > 0 && bar.low < nextPlannedPrice) {
        return {
          decision: { action: 'BUY_NEXT_TRANCHE', limitPrice: nextPlannedPrice },
          updatedPosition: { ...position, takeProfitPrice: activeTakeProfitPrice, tpHalvedAfterTimeout, tpHalvedAtMs, currentPrice: livePrice, highestPrice: runningHighest, lastEvaluatedAtMs: latestBarMs, pendingStopLossBreached: false },
        };
      }
    }
  }

  // ตรวจเกณฑ์ลดเป้ากำไรครึ่งหนึ่ง ณ เวลาปัจจุบัน (กรณีไม้ล่าสุดเปิดมานานเกิน 12 นาทีทำการแล้วแต่ยังไม่มีแท่งใหม่)
  if (
    tpHalfMs > 0 &&
    !tpHalvedAfterTimeout &&
    trancheRefOpenedAtMs &&
    calculateActiveTradingMs(trancheRefOpenedAtMs, Date.now()) >= tpHalfMs
  ) {
    tpHalvedAfterTimeout = true;
    tpHalvedAtMs = Date.now();
    justHalvedTpNow = true;
    activeTakeProfitPrice = halvedTakeProfitPrice;
  }

  // Fallback เช็กกับราคาตลาดล่าสุด (กรณีไม่มีแท่งเทียนใหม่ในรอบนี้)
  const updatedPosition: PaperPosition = {
    ...position,
    takeProfitPrice: activeTakeProfitPrice,
    tpHalvedAfterTimeout,
    tpHalvedAtMs,
    currentPrice: livePrice,
    highestPrice: runningHighest,
    lastEvaluatedAtMs: Math.max(latestBarMs, Date.now()),
    pendingStopLossBreached: pendingBreach && livePrice <= position.stopLossPrice,
    inLossRecoveryWait,
  };
  const fallbackDecision = evaluatePositionAction(updatedPosition, config, justHalvedTpNow);
  return { decision: fallbackDecision, updatedPosition };
};

export type NewsVerdictCategory = 'GOOD' | 'SPECULATIVE' | 'OFFERING_OR_NEGATIVE' | 'CRITICAL_BAD' | 'NEUTRAL';

export interface NewsCatalystResult {
  /** ผลการคัดกรองข่าว: GOOD (ข่าวดี), SPECULATIVE (เก็งกำไร), OFFERING_OR_NEGATIVE (เพิ่มทุน/ลบอ่อน), CRITICAL_BAD (ข่าวร้ายวิกฤต), NEUTRAL (ทั่วไป) */
  category: NewsVerdictCategory;
  /** true หากเป็นข่าวดีหรือข่าวเก็งกำไรที่เข้าซื้อได้ */
  hasPositiveNews: boolean;
  /** true หากพบข่าวร้ายวิกฤต (ล้มละลาย/โกง/เพิกถอน) — บล็อกทุกกรณี */
  isCriticalBadNews: boolean;
  /** true หากพบข่าวเพิ่มทุน (Offering/Dilution) หรือข่าวลบทั่วไป — บล็อกเฉพาะหุ้นเพิ่งพุ่ง/สลับพอร์ต แต่ยอมให้เก็งกำไรตอนย่อตัวได้ */
  isOfferingOrSoftBadNews: boolean;
  /** true หากพบข่าวร้ายระดับใดก็ได้ (ใช้เพื่อความเข้ากันได้ย้อนหลัง) */
  isBadNews: boolean;
  /** แหล่งที่มาของข่าว ('Webull' หรือ 'Yahoo') */
  source: 'Webull' | 'Yahoo' | null;
  headline: string | null;
  matchedKeyword: string | null;
  labelThai: string;
}

const GOOD_NEWS_KEYWORDS = [
  'fda', 'approval', 'approved', 'clearance', '510(k)', 'fast track', 'breakthrough',
  'contract', 'partnership', 'partner', 'acquisition', 'acquire', 'merger', 'buyout',
  'deal', 'agreement', 'award', 'beats', 'beat', 'earnings', 'record revenue',
  'guidance raised', 'raises outlook', 'buyback', 'repurchase', 'upgrade', 'upgraded',
  'positive', 'phase 2', 'phase 3', 'clinical trial', 'patent', 'granted',
  'collaboration', 'expansion', 'wins', 'order', 'milestone',
];

const SPECULATIVE_NEWS_KEYWORDS = [
  'short squeeze', 'squeeze', 'meme', 'retail', 'soars', 'surges', 'skyrockets',
  'jumps', 'rallies', 'rally', 'moving higher', 'trending', 'buzz',
  'unusual volume', 'momentum', 'speculation', 'rumor', 'ai ', 'artificial intelligence',
  'quantum', 'crypto', 'bitcoin', 'blockchain', 'drone', 'robot', 'space', 'ev ',
  'defense', 'insider buying', 'activist', 'stake', '13d', '13g',
  'top gainer', 'reverse split',
];

/** ข่าวร้ายวิกฤตระดับทำลายพื้นฐานและประวัติเสี่ยง Nasdaq T12/เพิกถอน — บล็อกการเข้าซื้อทุกกรณี */
const CRITICAL_BAD_NEWS_KEYWORDS = [
  'bankruptcy', 'chapter 11', 'delist', 'delisting', 'nasdaq deficiency',
  'deficiency notice', 'minimum bid price', 'nasdaq compliance', 'non-compliance',
  'hearings panel', 'trading suspension',
  'lawsuit', 'class action', 'sec investigation', 'sec probe', 'fraud',
  'clinical hold', 'failed trial',
];

/** ข่าวเพิ่มทุน / Dilution / ข่าวลบทั่วไป — บล็อกเฉพาะตอนหุ้นเพิ่งพุ่ง (≤25%) หรือสลับพอร์ต แต่ยอมให้เก็งกำไรตอนย่อตัวพร้อมแจ้งเตือนได้ */
const OFFERING_OR_SOFT_BAD_KEYWORDS = [
  'offering', 'public offering', 'direct offering', 'private placement', 'dilution',
  'dilutive', 'at-the-market', 'misses', 'missed', 'guidance cut', 'downgrade',
  'layoffs', 'recall',
];

/**
 * จำแนกข้อความพาดหัวข่าวและ Sentiment เป็น 5 หมวดหมู่:
 * ข่าวร้ายวิกฤต (CRITICAL_BAD), ข่าวเพิ่มทุน/ลบอ่อน (OFFERING_OR_NEGATIVE), ข่าวดี (GOOD), ข่าวเก็งกำไร (SPECULATIVE) หรือทั่วไป (NEUTRAL)
 * (หมายเหตุ: ไม่บล็อกคำว่า halts และจัด reverse split เป็นข่าวเก็งกำไร)
 * 
 * @param text - พาดหัวข่าวและเนื้อหาย่อ
 * @param sentiment - ค่า Sentiment จาก Webull API (ถ้ามี)
 * @returns หมวดหมู่ข่าวและคำสำคัญที่ตรวจพบ
 */
export const classifyNewsHeadline = (
  text: string,
  sentiment?: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL'
): { category: NewsVerdictCategory; keyword: string | null } => {
  const lower = text.toLowerCase();

  // 1. ตรวจจับข่าวร้ายวิกฤตก่อนเสมอ (บล็อกทุกกรณี)
  const criticalKw = CRITICAL_BAD_NEWS_KEYWORDS.find((kw) => lower.includes(kw));
  if (criticalKw) {
    return { category: 'CRITICAL_BAD', keyword: criticalKw.toUpperCase() };
  }

  // 2. ตรวจจับข่าวเพิ่มทุน / Dilution / ข่าวลบอ่อน (บล็อกเฉพาะตอนเพิ่งพุ่ง/สลับพอร์ต แต่ยอมให้เล่นจังหวะย่อตัวได้)
  const offeringKw = OFFERING_OR_SOFT_BAD_KEYWORDS.find((kw) => lower.includes(kw));
  if (offeringKw || sentiment === 'NEGATIVE') {
    return { category: 'OFFERING_OR_NEGATIVE', keyword: (offeringKw || 'NEGATIVE SENTIMENT').toUpperCase() };
  }

  // 3. ตรวจจับข่าวดีพื้นฐาน / Catalyst แรง
  const goodKw = GOOD_NEWS_KEYWORDS.find((kw) => lower.includes(kw));
  if (goodKw || sentiment === 'POSITIVE') {
    return { category: 'GOOD', keyword: (goodKw || 'POSITIVE SENTIMENT').toUpperCase() };
  }

  // 4. ตรวจจับข่าวเก็งกำไร / กระแสโมเมนตัม (รวม Reverse Split)
  const specKw = SPECULATIVE_NEWS_KEYWORDS.find((kw) => lower.includes(kw));
  if (specKw) {
    return { category: 'SPECULATIVE', keyword: specKw.trim().toUpperCase() };
  }

  return { category: 'NEUTRAL', keyword: null };
};

/** แคชข่าวรายตัวไว้ 2 นาที เพื่อให้ได้ข่าวสดใหม่ทุกครั้งที่ตัดสินใจซื้อแต่ไม่ยิงซ้ำติดกันภายในไม่กี่วินาที */
const NEWS_CACHE_TTL_MS = 2 * 60_000;
const newsResultCache = new Map<string, { expiresAt: number; result: NewsCatalystResult }>();

/**
 * ตรวจสอบข่าวล่าสุดภายใน 24 ชม. แบบ 2 ชั้น (Webull News API หลัก -> Yahoo Finance สำรอง)
 * พร้อมแคชผลลัพธ์ 20 นาทีต่อหุ้นเพื่อลดการยิง API ซ้ำซ้อน
 * แยกประเภทข่าวเป็น: ข่าวดี (GOOD), ข่าวเก็งกำไร (SPECULATIVE), เพิ่มทุน/ลบอ่อน (OFFERING_OR_NEGATIVE), ข่าวร้ายวิกฤต (CRITICAL_BAD) หรือทั่วไป (NEUTRAL)
 * 
 * @param symbol - รหัสย่อหุ้น เช่น LVWR, NVDA
 * @returns Promise<NewsCatalystResult> ผลลัพธ์การวิเคราะห์ข่าวพร้อมแหล่งที่มา
 */
export const fetchPositiveNewsCatalyst = async (symbol: string): Promise<NewsCatalystResult> => {
  const cleanKey = symbol.trim().toUpperCase();
  const cached = newsResultCache.get(cleanKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  const cutoffSec = Math.floor(Date.now() / 1000) - 24 * 3600;
  type NormalizedArticle = {
    title: string;
    combinedText: string;
    publishTime: number;
    sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
    source: 'Webull' | 'Yahoo';
  };

  const articles: NormalizedArticle[] = [];
  const allFetchedForCriticalScan: NormalizedArticle[] = [];

  // ชั้นที่ 1: ดึงข่าวจาก Webull News API ก่อน
  const webullRes = await fetchWebullStockNews(symbol);
  if (webullRes.success && webullRes.items.length > 0) {
    for (const item of webullRes.items) {
      const norm: NormalizedArticle = {
        title: item.title,
        combinedText: `${item.title} ${item.summary}`,
        publishTime: item.publishedTimestamp,
        sentiment: item.sentiment,
        source: 'Webull',
      };
      allFetchedForCriticalScan.push(norm);
      if (item.publishedTimestamp > 0 && item.publishedTimestamp < cutoffSec) continue;
      articles.push(norm);
    }
  }

  // ชั้นที่ 2: หาก Webull ไม่มีข่าวล่าสุด ให้ใช้ Yahoo Finance (/api/stock-search) เป็นแหล่งสำรอง
  if (articles.length === 0) {
    try {
      const res = await fetch(
        `/api/stock-search?q=${encodeURIComponent(symbol)}&quotesCount=0&newsCount=6`
      );
      if (res.ok) {
        const json = await res.json();
        const newsList: any[] = Array.isArray(json?.news) ? json.news : [];
        for (const item of newsList) {
          const title = String(item?.title || '').trim();
          const publishTime = Number(item?.providerPublishTime || 0);
          if (!title) continue;
          const norm: NormalizedArticle = {
            title,
            combinedText: title,
            publishTime,
            sentiment: 'NEUTRAL',
            source: 'Yahoo',
          };
          allFetchedForCriticalScan.push(norm);
          if (publishTime > 0 && publishTime < cutoffSec) continue;
          articles.push(norm);
        }
      }
    } catch {
      // ignore fallback error
    }
  }

  // ตรวจจับข่าวร้ายวิกฤต / ประวัติเสี่ยง Nasdaq Compliance (Pre-T12) จากข่าวที่ดึงได้ทั้งหมด (ไม่จำกัดแค่ 24 ชม.)
  for (const art of allFetchedForCriticalScan) {
    const verdict = classifyNewsHeadline(art.combinedText, art.sentiment);
    if (verdict.category === 'CRITICAL_BAD') {
      const criticalRes: NewsCatalystResult = {
        category: 'CRITICAL_BAD',
        hasPositiveNews: false,
        isCriticalBadNews: true,
        isOfferingOrSoftBadNews: false,
        isBadNews: true,
        source: art.source,
        headline: art.title,
        matchedKeyword: verdict.keyword,
        labelThai: `ข่าวร้ายวิกฤต [${art.source}] (${verdict.keyword})`,
      };
      newsResultCache.set(cleanKey, { expiresAt: Date.now() + NEWS_CACHE_TTL_MS, result: criticalRes });
      return criticalRes;
    }
  }

  let bestOffering: (NormalizedArticle & { keyword: string | null }) | null = null;
  let bestGood: (NormalizedArticle & { keyword: string | null }) | null = null;
  let bestSpeculative: (NormalizedArticle & { keyword: string | null }) | null = null;

  for (const art of articles) {
    const verdict = classifyNewsHeadline(art.combinedText, art.sentiment);

    // หากพบข่าวร้ายวิกฤต (ล้มละลาย/SEC/Fraud/เพิกถอน) ให้บล็อกทันทีและแคชไว้
    if (verdict.category === 'CRITICAL_BAD') {
      const criticalRes: NewsCatalystResult = {
        category: 'CRITICAL_BAD',
        hasPositiveNews: false,
        isCriticalBadNews: true,
        isOfferingOrSoftBadNews: false,
        isBadNews: true,
        source: art.source,
        headline: art.title,
        matchedKeyword: verdict.keyword,
        labelThai: `ข่าวร้ายวิกฤต [${art.source}] (${verdict.keyword})`,
      };
      newsResultCache.set(cleanKey, { expiresAt: Date.now() + NEWS_CACHE_TTL_MS, result: criticalRes });
      return criticalRes;
    }

    if (verdict.category === 'OFFERING_OR_NEGATIVE' && !bestOffering) {
      bestOffering = { ...art, keyword: verdict.keyword };
    } else if (verdict.category === 'GOOD' && !bestGood) {
      bestGood = { ...art, keyword: verdict.keyword };
    } else if (verdict.category === 'SPECULATIVE' && !bestSpeculative) {
      bestSpeculative = { ...art, keyword: verdict.keyword };
    }
  }

  let finalResult: NewsCatalystResult;
  if (bestOffering) {
    finalResult = {
      category: 'OFFERING_OR_NEGATIVE',
      hasPositiveNews: false,
      isCriticalBadNews: false,
      isOfferingOrSoftBadNews: true,
      isBadNews: true,
      source: bestOffering.source,
      headline: bestOffering.title,
      matchedKeyword: bestOffering.keyword,
      labelThai: `ข่าวเพิ่มทุน/ลบ [${bestOffering.source}] (${bestOffering.keyword})`,
    };
  } else if (bestGood) {
    finalResult = {
      category: 'GOOD',
      hasPositiveNews: true,
      isCriticalBadNews: false,
      isOfferingOrSoftBadNews: false,
      isBadNews: false,
      source: bestGood.source,
      headline: bestGood.title,
      matchedKeyword: bestGood.keyword,
      labelThai: `ข่าวดี [${bestGood.source}] (${bestGood.keyword})`,
    };
  } else if (bestSpeculative) {
    finalResult = {
      category: 'SPECULATIVE',
      hasPositiveNews: true,
      isCriticalBadNews: false,
      isOfferingOrSoftBadNews: false,
      isBadNews: false,
      source: bestSpeculative.source,
      headline: bestSpeculative.title,
      matchedKeyword: bestSpeculative.keyword,
      labelThai: `ข่าวเก็งกำไร [${bestSpeculative.source}] (${bestSpeculative.keyword})`,
    };
  } else {
    finalResult = {
      category: 'NEUTRAL',
      hasPositiveNews: false,
      isCriticalBadNews: false,
      isOfferingOrSoftBadNews: false,
      isBadNews: false,
      source: articles[0]?.source || null,
      headline: articles[0]?.title || null,
      matchedKeyword: null,
      labelThai: 'ไม่มีข่าวเด่นใน 24 ชม.',
    };
  }

  newsResultCache.set(cleanKey, { expiresAt: Date.now() + NEWS_CACHE_TTL_MS, result: finalResult });
  return finalResult;
};

export interface FallbackCandidateEvaluation {
  stock: ScreenerStockItem;
  allowedBudget: number;
  cappedByMarketCap: boolean;
  maxTranches: number;
  safetyScore: number;
  summaryReason: string;
}

/**
 * คัดเลือกหุ้นที่ปลอดภัยและใกล้เคียงกฎมากที่สุด 1 ตัวจากรายชื่อ Top N (โหมดสำรองเมื่อครบ 2 นาทีแล้วยังไม่มีตัวตรงกฎ 100%)
 * - ยังคงบังคับกฎความปลอดภัยแข็ง (Hard Safety): Volume ≥ เกณฑ์, ซื้อขั้นต่ำ 100 หุ้นไหวรวมค่าธรรมเนียม, ไม่ใช่ Penny < $0.50 พุ่งเกิน 150%, และไม่มีข่าวร้ายวิกฤต
 * - ให้คะแนนความใกล้เคียงกฎจาก: การย่อตัวจากยอดวัน & ยอด 30 นาที, ระดับ % ที่ยังไม่ร้อนแรงเกินไป, สภาพคล่อง Volume และสถานะข่าว
 * 
 * @param evaluatedItems - รายชื่อหุ้นที่ผ่านเกณฑ์พื้นฐานพร้อมผลวิเคราะห์กราฟและข่าวแล้ว
 * @param config - ค่าตั้งค่าบอทปัจจุบัน
 * @returns หุ้นที่ปลอดภัยและใกล้เคียงกฎที่สุด หรือ null หากไม่มีตัวใดผ่านเกณฑ์ความปลอดภัยขั้นพื้นฐานเลย
 */
export const selectSafestFallbackCandidate = (
  evaluatedItems: Array<{
    stock: ScreenerStockItem;
    entryRank?: number;
    allowedBudget: number;
    cappedByMarketCap: boolean;
    maxTranches: number;
    pullback: PullbackAnalysisResult;
    news: NewsCatalystResult;
  }>,
  config: BotConfig
): FallbackCandidateEvaluation | null => {
  const safePool = evaluatedItems.filter((item) => !item.news.isCriticalBadNews);
  if (safePool.length === 0) return null;

  const targetPullback = Math.max(1, config.minPullbackFromHighPercent || 15);

  const scored: FallbackCandidateEvaluation[] = safePool.map((item) => {
    const { stock, pullback, news, entryRank } = item;
    let score = 50;

    // 0. โบนัสอันดับ Top Gainer (ยิ่งอยู่อันดับบน #1 -> #10 ยิ่งมีโอกาสวิ่งต่อในวันนั้นสูงกว่า)
    if (typeof entryRank === 'number' && entryRank >= 1) {
      score += Math.max(0, (11 - entryRank) * 2);
    }

    // 1. คะแนนความใกล้เคียงเกณฑ์ย่อตัว (ยิ่งย่อจากยอดวัน & ยอด 30 นาทีใกล้เป้า ยิ่งปลอดภัย)
    const minPullbackAchieved = Math.min(pullback.pullbackFromSessionHighPct, pullback.pullbackFromWindowHighPct);
    const avgPullback = (pullback.pullbackFromSessionHighPct + pullback.pullbackFromWindowHighPct) / 2;
    score += Math.min(35, (minPullbackAchieved / targetPullback) * 25 + (avgPullback / targetPullback) * 10);

    // หักคะแนนหากราคาชิดยอดดอยมากเกินไป (ย่อ < 1.5%)
    if (pullback.pullbackFromWindowHighPct < 1.5) score -= 18;
    if (pullback.pullbackFromSessionHighPct < 1.5) score -= 12;

    // 2. คะแนนความไม่ร้อนแรงเกินไป (หุ้นที่ขึ้น 15% - 80% ปลอดภัยกว่าหุ้นที่พุ่งเกิน 150%)
    if (stock.changePercent <= 60) {
      score += 15;
    } else if (stock.changePercent <= 100) {
      score += 8;
    } else if (stock.changePercent > 150) {
      score -= 15;
    }

    // 3. คะแนนสภาพคล่อง Volume (ยิ่ง Volume สูง ยิ่งเข้าออกง่าย)
    if (stock.volume > 0) {
      score += Math.min(12, Math.log10(Math.max(1, stock.volume / 100_000)) * 4);
    }

    // 4. คะแนนจากข่าว (ข่าวดี/เก็งกำไรบวกเพิ่ม, ข่าวเพิ่มทุนหักคะแนน)
    if (news.category === 'GOOD') score += 18;
    else if (news.category === 'SPECULATIVE') score += 10;
    else if (news.isOfferingOrSoftBadNews) score -= 22;

    const newsNote =
      news.category === 'GOOD' || news.category === 'SPECULATIVE'
        ? ` | ${news.labelThai}`
        : news.isOfferingOrSoftBadNews
          ? ` | ⚠️ ${news.labelThai}`
          : '';

    const windowMinutes = Math.max(5, config.peakAvoidWindowMinutes || 30);
    return {
      stock,
      allowedBudget: item.allowedBudget,
      cappedByMarketCap: item.cappedByMarketCap,
      maxTranches: item.maxTranches,
      safetyScore: Number(score.toFixed(1)),
      summaryReason: `โหมดสำรองครบ 1 นาที (คะแนนปลอดภัย ${score.toFixed(0)} | ยอดวัน $${pullback.sessionHigh.toFixed(3)} (-${pullback.pullbackFromSessionHighPct.toFixed(1)}%) / ยอด ${windowMinutes}น. $${pullback.windowHigh.toFixed(3)} (-${pullback.pullbackFromWindowHighPct.toFixed(1)}%)${newsNote})`,
    };
  });

  scored.sort((a, b) => b.safetyScore - a.safetyScore);
  return scored[0];
};

/**
 * ตรวจสอบเงื่อนไขพิเศษ "หุ้นเพิ่งพุ่งจริงใน 5 นาทีล่าสุด" (Fresh 5m Breakout):
 * 1. ต้องมีข้อมูลแท่งเทียน 1 นาทีจริงอย่างน้อย 10 แท่ง (ห้ามเดาถ้าไม่มีแท่งเทียน)
 * 2. ตลอดช่วงเวลาที่ผ่านมาของทั้ง AF + PM + Regular ไม่เคยขึ้นเกินเพดาน (ค่าเริ่มต้น 25%) — กันหุ้นที่เคยพุ่งแรงแล้วเพิ่งร่วงลงมา
 * 3. ราคาต้อง "เพิ่งพุ่งขึ้นจริง" ในช่วง 5 นาทีล่าสุดอย่างน้อย +5% เทียบกับราคาเมื่อ 5 นาทีก่อน
 * 4. ราคาปัจจุบันต้องไม่ต่ำกว่ายอด 20 นาทีล่าสุดเกิน 6% (ยืนยันว่ากำลังพุ่งขึ้นจริง ไม่ใช่กำลังร่วงลง)
 * 
 * @param stock - ข้อมูลหุ้นจาก Screener
 * @param bars - แท่งเทียน 1 นาทีของทั้งวัน (รวม Extended Hours เรียงจากเก่าไปใหม่)
 * @param config - ค่าตั้งค่าบอท
 * @returns true หากเป็นหุ้นที่เพิ่งพุ่งขึ้นจริงใน 5 นาทีล่าสุดและตลอดวันก่อนหน้าไม่เคยเกิน 25%
 */
export const isFreshBreakoutCandidate = (
  stock: ScreenerStockItem,
  bars: WebullBarItem[],
  config: BotConfig
): boolean => {
  if (!config.enableFreshNewsBreakout) return false;
  if (stock.changePercent <= 0 || stock.changePercent > config.freshBreakoutMaxPercent) {
    return false;
  }

  // ต้องมีแท่งเทียน 1 นาทีอย่างน้อย 10 แท่งเพื่อยืนยันทิศทางจริง (ป้องกันกรณีไม่มีแท่งเทียนแล้วเข้าใจผิดว่าเพิ่งพุ่ง)
  if (!Array.isArray(bars) || bars.length < 10) {
    return false;
  }

  const prevClose = getPreviousClosePrice(stock);
  if (prevClose <= 0) return false;

  const screenerHigh =
    Array.isArray(stock.sparkline) && stock.sparkline.length > 0 ? Math.max(...stock.sparkline) : stock.price;
  const barHighs = bars.map((b) => b.high).filter((h) => h > 0);
  const sessionHigh = Math.max(screenerHigh, ...barHighs, stock.price);
  const maxSessionGainPct = ((sessionHigh - prevClose) / prevClose) * 100;

  // 1. ตลอดทั้งวัน (AF + PM + Regular) ต้องไม่เคยพุ่งเกินเพดาน 25% มาก่อน
  if (maxSessionGainPct > config.freshBreakoutMaxPercent) {
    return false;
  }

  // 2. ต้อง "เพิ่งพุ่งขึ้นจริง" ในช่วง 5 นาทีล่าสุดอย่างน้อย +5% เทียบราคาเมื่อ 5 นาทีก่อน
  const bar5mAgo = bars[bars.length - 6];
  if (!bar5mAgo || bar5mAgo.close <= 0) return false;
  const gainLast5mPct = ((stock.price - bar5mAgo.close) / bar5mAgo.close) * 100;
  if (gainLast5mPct < 5) {
    return false;
  }

  // 3. ยืนยันว่าไม่ใช่หุ้นที่เพิ่งร่วงลงมาจากยอด 20 นาทีล่าสุด (ราคาปัจจุบันต้องอยู่ใกล้ยอด 20 นาทีภายใน 6%)
  const recent20mBars = bars.slice(-20);
  const high20m = Math.max(...recent20mBars.map((b) => b.high), stock.price);
  if (high20m > 0 && stock.price < high20m * 0.94) {
    return false;
  }

  return true;
};

/**
 * ค้นหาหุ้นที่ถืออยู่แล้วมีกำไรเป็นบวกแต่ค้างอยู่นานเกินเกณฑ์ เพื่อขายทำกำไรสลับพอร์ตไปเข้าหุ้นข่าวดีที่เพิ่งพุ่ง
 * 
 * @param positions - รายการหุ้นที่ถืออยู่ในพอร์ตจำลอง
 * @param config - ค่าตั้งค่าบอท
 * @param nowMs - เวลาปัจจุบัน (Unix ms)
 * @returns PaperPosition ที่เหมาะสมที่สุดในการขายทำกำไรสลับพอร์ต หรือ null หากไม่มี
 */
export const findStaleProfitablePositionToRotate = (
  positions: PaperPosition[],
  config: BotConfig,
  nowMs: number = Date.now()
): PaperPosition | null => {
  if (!config.enableProfitRotationOnNews || positions.length === 0) return null;

  const minHeldMs = Math.max(1, config.rotationStaleMinutes) * 60_000;
  const minProfitPct = Math.max(0.5, config.rotationMinProfitPercent);

  const candidates = positions.filter((pos) => {
    const heldMs = pos.openedAtMs ? calculateActiveTradingMs(pos.openedAtMs, nowMs) : 0;
    const unrealizedPct = pos.avgCost > 0 ? ((pos.currentPrice - pos.avgCost) / pos.avgCost) * 100 : 0;
    return heldMs >= minHeldMs && unrealizedPct >= minProfitPct;
  });

  if (candidates.length === 0) return null;

  // เลือกตัวที่ถือค้างนานที่สุดก่อน
  candidates.sort((a, b) => (a.openedAtMs || 0) - (b.openedAtMs || 0));
  return candidates[0];
};

/**
 * สรุปรายการกฎที่ขาดไปสำหรับไม้ที่ถูกเข้าซื้อด้วยโหมดบังคับซื้อ (ไม่ตรงกฎ 100%)
 * เพื่อให้สามารถนำไปวิเคราะห์ในภายหลังได้ว่าการขาดกฎข้อไหนมีผลต่ออัตราแพ้ชนะมากที่สุด
 * 
 * @param pullback - ผลวิเคราะห์การย่อตัวและราคารายวินาทีของหุ้นตัวนั้น
 * @param config - ค่าตั้งค่าบอทปัจจุบัน
 * @returns สตริงสรุปกฎที่ขาด (เช่น "ย่อ 30น. -4.2% (ต้อง -15%) | ไหลลง 15 วิ")
 */
export const summarizeMissedEntryRules = (
  pullback: PullbackAnalysisResult,
  config: BotConfig
): string => {
  const minPullbackPct = Math.max(1, config.minPullbackFromHighPercent || 15);
  const windowMin = Math.max(5, config.peakAvoidWindowMinutes || 30);
  const missed: string[] = [];

  if (pullback.pullbackFromSessionHighPct < minPullbackPct) {
    missed.push(`ย่อจากยอดวัน -${pullback.pullbackFromSessionHighPct.toFixed(1)}% (ต้อง ≥-${minPullbackPct}%)`);
  }
  if (pullback.pullbackFromWindowHighPct < minPullbackPct) {
    missed.push(`ย่อรอบ ${windowMin}น. -${pullback.pullbackFromWindowHighPct.toFixed(1)}% (ต้อง ≥-${minPullbackPct}%)`);
  }
  if (
    missed.length === 0 &&
    config.enableBounceConfirmation &&
    (pullback.reason.includes('วินาที') || pullback.reason.includes('ดิ่งลงต่อเนื่อง'))
  ) {
    missed.push(pullback.reason);
  }
  return missed.length > 0 ? missed.join(' + ') : pullback.reason;
};

/**
 * จำลองการเข้าซื้อหุ้น (ไม้แรกหรือไม้ถัวเฉลี่ย) ตามกฎ Webull จริง (หุ้น < $1 ซื้อครบทีละ 100 หุ้น)
 * พร้อมคำนวณ Slippage, ค่าธรรมเนียม, TP และ Auto Stop Loss
 * 
 * @param stock - ข้อมูลหุ้นจาก Webull Screener
 * @param trancheBudget - งบประมาณสำหรับไม้ที่กำลังจะซื้อ (USD)
 * @param totalAllocatedBudget - งบประมาณรวมที่จัดสรรไว้สำหรับหุ้นตัวนี้ (USD)
 * @param maxTranches - จำนวนไม้ทั้งหมดของหุ้นตัวนี้
 * @param config - ค่าตั้งค่าบอท
 * @param existingPosition - สถานะหุ้นเดิม (กรณีเป็นการซื้อไม้ถัวเฉลี่ยเพิ่ม)
 * @param entryRank - อันดับ Top Gainer (1-based) ณ จังหวะเข้าซื้อ
 * @param entrySourceLabel - ป้ายระบุที่มาของการเข้าซื้อ (เช่น ตรงกฎ 100%, บังคับซื้อ (โหมดสำรอง 1 น.), จับคู่ตั้งรอ)
 * @param missedRules - รายละเอียดกฎที่ขาดไป (เฉพาะกรณีโหมดบังคับซื้อ/ไม่ตรงกฎ 100%)
 * @returns ผลลัพธ์ Position ใหม่, ประวัติ Trade และยอดเงินสดที่ถูกหัก หรือ null หากงบไม่พอซื้อตามขั้นต่ำ
 */
export const simulateBuyExecution = (
  stock: ScreenerStockItem,
  trancheBudget: number,
  totalAllocatedBudget: number,
  maxTranches: number,
  config: BotConfig,
  existingPosition?: PaperPosition,
  entryRank?: number,
  entrySourceLabel?: string,
  missedRules?: string
): { position: PaperPosition; trade: PaperTradeRecord; totalSpent: number } | null => {
  if (stock.price <= 0 || trancheBudget <= 0) return null;

  const { shares, fillPrice } = calculateAffordableShares(stock.price, trancheBudget, config);
  if (shares < 1) return null;

  const grossAmount = shares * fillPrice;
  const buyFeeInfo = calculateWebullThailandFee('BUY', shares, fillPrice, config.feePercent);
  const fee = buyFeeInfo.totalFee;
  const slippageCost = 0; // Limit Order จับคู่ที่ราคา Limit เป๊ะ ไม่มี Slippage
  const totalSpent = Number((grossAmount + fee).toFixed(2));

  if (totalSpent > trancheBudget + 0.01) return null;

  const nextTrancheNumber = existingPosition ? existingPosition.tranchesFilled + 1 : 1;
  const totalShares = existingPosition ? existingPosition.shares + shares : shares;
  const newAvgCost = existingPosition
    ? Number(((existingPosition.avgCost * existingPosition.shares + grossAmount + fee) / totalShares).toFixed(4))
    : Number(((grossAmount + fee) / shares).toFixed(4));

  // กฎหุ้นขนาดใหญ่ (Market Cap ≥ $10B) หากไม่ได้ติด Top 3 ณ จังหวะเข้าซื้อ ให้ตั้งกำไรที่คาดหวังไว้แค่ 5% พอ
  const largeCapThreshold = config.largeCapMarketCapThreshold || 10_000_000_000;
  const isLargeCap =
    existingPosition?.isLargeCap !== undefined
      ? existingPosition.isLargeCap
      : stock.marketCap >= largeCapThreshold;
  const resolvedRank = existingPosition?.entryRank ?? entryRank;
  const isLargeCapNonTop3 = isLargeCap && resolvedRank !== undefined && resolvedRank > 3;

  const baseTpPct = Math.max(0.5, config.takeProfitPercent);
  const initialTpPct =
    existingPosition?.initialTakeProfitPercent ??
    (isLargeCapNonTop3
      ? Math.min(baseTpPct, Math.max(0.5, config.largeCapNonTop3TakeProfitPercent || 5))
      : baseTpPct);
  // ทุกครั้งที่เปิดไม้ใหม่ (ไม้ 1, 2, 3...) ให้รีเซ็ตเป้ากำไรกลับเป็นค่าเต็ม (เช่น 10%) และเริ่มนับ 15 นาทีใหม่สำหรับไม้นั้น
  const effectiveTpPct = initialTpPct;
  const effectiveSlPct = calculateEffectiveStopLossPercent(config, effectiveTpPct);
  // หากยังรับไม้ถัวไม่ครบ -> คิดจุดรับไม้ถัดไปจาก "ราคาไม้ล่าสุด (fillPrice)" ตามขั้นบันได (เช่น -25% -> -15% -> -10%) เพื่อไม่ให้ราคาไม้ถัวซ้อนทับกัน
  // หากรับครบทุกไม้แล้ว -> คิด SL จริง (-10%) จาก "ต้นทุนเฉลี่ยรวมทุกไม้ (newAvgCost)"
  // ส่วนราคา TP คำนวณเผื่อค่าธรรมเนียมฝั่งขายจริงของ Webull Thailand ครบทุกรายการเพื่อให้ได้กำไรสุทธิครบตาม % ที่คาดหวังเป๊ะ!
  const activeStepDropPct = getTrancheStepDropPercent(nextTrancheNumber, maxTranches, effectiveSlPct);
  const takeProfitPrice = calculateNetTakeProfitPrice(totalShares, newAvgCost, effectiveTpPct, config.feePercent);
  const slReferencePrice = nextTrancheNumber < maxTranches ? fillPrice : newAvgCost;
  const stopLossPrice = Number(Math.max(0.001, slReferencePrice * (1 - activeStepDropPct / 100)).toFixed(3));

  // แผนราคา Buy Limit ของไม้ถัดไป: ใช้ราคา SL ที่คำนวณใหม่จากต้นทุนเฉลี่ยปัจจุบันเป็นจุดรับไม้ถัดไปเสมอ (ขยับ SL ลงเรื่อยๆ จนกว่าจะครบทุกไม้)
  const baseTargets = existingPosition?.trancheTargetPrices
    ? [...existingPosition.trancheTargetPrices]
    : buildDynamicTranchePrices(stock, config);
  if (nextTrancheNumber < maxTranches) {
    baseTargets[nextTrancheNumber] = stopLossPrice;
  }
  const trancheTargetPrices = baseTargets;

  const position: PaperPosition = {
    id: existingPosition ? existingPosition.id : `${stock.symbol}-${Date.now()}`,
    symbol: stock.symbol,
    name: stock.name,
    shares: totalShares,
    avgCost: newAvgCost,
    currentPrice: stock.price,
    highestPrice: existingPosition ? Math.max(existingPosition.highestPrice, stock.price) : stock.price,
    lastEntryPrice: fillPrice,
    allocatedBudget: existingPosition ? existingPosition.allocatedBudget : totalAllocatedBudget,
    entryChangePercent: existingPosition ? existingPosition.entryChangePercent : stock.changePercent,
    trancheTargetPrices,
    tranchesFilled: nextTrancheNumber,
    maxTranches,
    takeProfitPrice,
    stopLossPrice,
    openedAt: existingPosition ? existingPosition.openedAt : dayjs().format('DD/MM HH:mm:ss'),
    openedAtMs: existingPosition ? existingPosition.openedAtMs : Date.now(),
    lastTrancheOpenedAtMs: Date.now(),
    lastEvaluatedAtMs: Date.now(),
    pendingStopLossBreached: false,
    entryRank: resolvedRank,
    isLargeCap,
    inLossRecoveryWait: existingPosition?.inLossRecoveryWait ?? false,
    initialTakeProfitPercent: initialTpPct,
    tpHalvedAfterTimeout: false,
    tpHalvedAtMs: undefined,
    marketSessionLabel: existingPosition?.marketSessionLabel || getUsMarketDetailedTimeBucket(),
  };

  const resolvedSourceLabel = entrySourceLabel || (existingPosition ? 'ไม้ถัวเฉลี่ย' : 'ตรงกฎ 100%');
  const largeCapNote = isLargeCapNonTop3 ? ` | หุ้นใหญ่อันดับ #${resolvedRank} เป้า ${effectiveTpPct}%` : '';
  const missedRulesNote = missedRules ? ` | ขาดกฎ: ${missedRules}` : '';
  const reason = existingPosition
    ? `[${resolvedSourceLabel}] Buy Limit ไม้ถัว ${nextTrancheNumber}/${maxTranches} (รับที่ $${fillPrice.toFixed(3)})${largeCapNote}`
    : `[${resolvedSourceLabel}] Buy Limit ไม้ 1/${maxTranches} (Top Gainer +${stock.changePercent.toFixed(1)}%)${largeCapNote}${missedRulesNote}`;

  const trade: PaperTradeRecord = {
    id: `buy-${stock.symbol}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    symbol: stock.symbol,
    side: 'BUY',
    orderType: 'LIMIT',
    shares,
    price: fillPrice,
    totalAmount: totalSpent,
    fee,
    feeBreakdown: buyFeeInfo.summaryText,
    slippageCost,
    trancheLabel: `ไม้ ${nextTrancheNumber}/${maxTranches}`,
    entrySourceLabel: resolvedSourceLabel,
    missedRules: missedRules || undefined,
    marketSessionLabel: position.marketSessionLabel,
    entryChangePercent: position.entryChangePercent,
    reason,
    executedAt: dayjs().format('DD/MM HH:mm:ss'),
    botVersion: `v${APP_VERSION}`,
  };

  return { position, trade, totalSpent };
};

/**
 * จำลองการขายปิดสถานะหุ้นทั้งหมดด้วยคำสั่ง Sell Limit Order ที่ราคาลิมิตที่คำนวณไว้ (TP / SL)
 * เพื่อล็อกกำไรหรือขาดทุนอย่างชัดเจน ไม่มี Slippage
 * 
 * @param position - สถานะหุ้นที่กำลังถืออยู่
 * @param limitPrice - ราคาลิมิตที่จับคู่ขาย (Take Profit Limit, Stop Loss Limit หรือราคาตลาดกรณีขายมือ)
 * @param reason - เหตุผลการขาย
 * @param config - ค่าตั้งค่าบอท
 * @returns วัตถุประวัติ Trade และยอดเงินสดสุทธิที่ได้รับกลับเข้าพอร์ต
 */
export const simulateSellExecution = (
  position: PaperPosition,
  limitPrice: number,
  reason: string,
  config: BotConfig
): { trade: PaperTradeRecord; netProceeds: number } => {
  const fillPrice = Number(Math.max(0.001, limitPrice).toFixed(4));

  const grossProceeds = position.shares * fillPrice;
  const sellFeeInfo = calculateWebullThailandFee('SELL', position.shares, fillPrice, config.feePercent);
  const fee = sellFeeInfo.totalFee;
  const slippageCost = 0; // Sell Limit Order ล็อกราคาขายเป๊ะ ไม่มี Slippage
  const netProceeds = Number(Math.max(0, grossProceeds - fee).toFixed(2));

  const totalCost = position.avgCost * position.shares;
  const realizedPL = Number((netProceeds - totalCost).toFixed(2));
  const realizedPLPercent = totalCost > 0 ? Number(((realizedPL / totalCost) * 100).toFixed(2)) : 0;
  const heldMinutes = position.openedAtMs
    ? Math.max(0, Math.round((Date.now() - position.openedAtMs) / 60_000))
    : undefined;

  const trade: PaperTradeRecord = {
    id: `sell-${position.symbol}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    symbol: position.symbol,
    side: 'SELL',
    orderType: 'LIMIT',
    shares: position.shares,
    price: fillPrice,
    totalAmount: netProceeds,
    fee,
    feeBreakdown: sellFeeInfo.summaryText,
    slippageCost,
    trancheLabel: `ปิด ${position.tranchesFilled}/${position.maxTranches} ไม้`,
    entryChangePercent: position.entryChangePercent,
    marketSessionLabel: position.marketSessionLabel,
    boughtAt: position.openedAt,
    avgCostAtSell: position.avgCost,
    heldMinutes,
    realizedPL,
    realizedPLPercent,
    reason,
    executedAt: dayjs().format('DD/MM HH:mm:ss'),
    botVersion: `v${APP_VERSION}`,
  };

  return { trade, netProceeds };
};

export type PositionEvaluationDecision =
  | { action: 'HOLD' }
  | { action: 'BUY_NEXT_TRANCHE'; limitPrice: number }
  | { action: 'SELL'; reason: string; limitPrice: number };

/**
 * ประเมินสถานะหุ้นที่ถืออยู่เทียบกับราคาตลาดปัจจุบัน เพื่อตัดสินใจว่าจะถือรอ, ซื้อไม้ถัว, หรือขายด้วย Limit Order
 * 
 * @param position - สถานะหุ้นที่ถืออยู่ (อัปเดต currentPrice & highestPrice แล้ว)
 * @param config - ค่าตั้งค่าบอท
 * @param justHalvedTpNow - true หากเพิ่งปรับลดเป้ากำไรลงครึ่งหนึ่งในจังหวะนี้ (ใช้ราคาตลาดจริงหากสูงกว่าครึ่งเป้าอยู่แล้วตาม NBBO)
 * @returns คำตัดสินใจของบอท (HOLD | BUY_NEXT_TRANCHE | SELL พร้อมราคาลิมิตที่ล็อกไว้)
 */
export const evaluatePositionAction = (
  position: PaperPosition,
  config: BotConfig,
  justHalvedTpNow: boolean = false
): PositionEvaluationDecision => {
  const { currentPrice, highestPrice, lastEntryPrice, takeProfitPrice, stopLossPrice, tranchesFilled, maxTranches } = position;

  const partialNote =
    tranchesFilled < maxTranches ? ` (เข้าจริง ${tranchesFilled}/${maxTranches} ไม้ — ปิดจบรอบและยกเลิกไม้ที่เหลือ)` : '';

  // 1. ตรวจสอบจุดรับไม้ถัว (เข้มงวดสูงสุด: ราคาต้องลงไป "ต่ำกว่า" ราคาที่ตั้งไว้ <) หรือ SL จริง (เมื่อรับครบทุกไม้แล้ว)
  if (tranchesFilled < maxTranches) {
    if (currentPrice < stopLossPrice) {
      return { action: 'BUY_NEXT_TRANCHE', limitPrice: stopLossPrice };
    }
  } else if (currentPrice <= stopLossPrice) {
    return {
      action: 'SELL',
      limitPrice: stopLossPrice,
      reason: `Sell Limit ตัดขาดทุน (ล็อกราคา $${stopLossPrice.toFixed(3)})${partialNote}`,
    };
  }

  // 2. ตรวจสอบ Take Profit Limit / Trailing Stop Limit (เข้มงวดสูงสุด: ต้องสูงกว่า TP จริง > เพื่อให้มั่นใจว่าคิว Sell Limit แมตช์แล้ว)
  if (config.useTrailingStop) {
    if (highestPrice > takeProfitPrice) {
      const trailingLimitPrice = Number((highestPrice * (1 - config.trailingStopPercent / 100)).toFixed(3));
      if (currentPrice <= trailingLimitPrice) {
        return {
          action: 'SELL',
          limitPrice: trailingLimitPrice,
          reason: `Trailing Sell Limit ล็อกกำไร (ที่ $${trailingLimitPrice.toFixed(3)})${partialNote}`,
        };
      }
    }
  } else if (currentPrice > takeProfitPrice) {
    // หากเพิ่งปรับลดเป้าครึ่งหนึ่ง ณ จังหวะนี้และราคาตลาดจริงสูงกว่าครึ่งเป้าอยู่แล้ว -> จับคู่ขายตามราคาตลาดจริง (NBBO Price Improvement)
    if (justHalvedTpNow) {
      return {
        action: 'SELL',
        limitPrice: currentPrice,
        reason: `Sell Limit ลดเป้าครบ ${config.tpHalfAfterMinutes ?? 12} น. — ขายจริง ณ ราคาตลาด $${currentPrice.toFixed(3)} (สูงกว่าครึ่งเป้า $${takeProfitPrice.toFixed(3)})${partialNote}`,
      };
    }
    return {
      action: 'SELL',
      limitPrice: takeProfitPrice,
      reason: `Sell Limit ถึงเป้ากำไร (ทะลุเหนือ $${takeProfitPrice.toFixed(3)} ล็อกขายที่ $${takeProfitPrice.toFixed(3)})${partialNote}`,
    };
  }

  // 3. ตรวจสอบเงื่อนไขซื้อไม้ถัวเฉลี่ย (เข้มงวดสูงสุด: ราคาต้องต่ำกว่าจุดรับ Buy Limit จริง <)
  if (tranchesFilled < maxTranches) {
    const nextPlannedPrice = position.trancheTargetPrices?.[tranchesFilled];
    if (nextPlannedPrice && nextPlannedPrice > 0) {
      if (currentPrice < nextPlannedPrice) {
        return { action: 'BUY_NEXT_TRANCHE', limitPrice: nextPlannedPrice };
      }
    } else if (lastEntryPrice > 0) {
      const dropFromLastEntryPct = ((lastEntryPrice - currentPrice) / lastEntryPrice) * 100;
      if (dropFromLastEntryPct >= config.gridDropPercent) {
        return { action: 'BUY_NEXT_TRANCHE', limitPrice: currentPrice };
      }
    }
  }

  // 4. กฎปล่อยหุ้นซึม (Time-Stop 3 กรณี — นับเฉพาะชั่วโมงตลาดเปิดทำการ 04:00–20:00 ET จันทร์–ศุกร์ ไม่นับ Overnight/วันหยุด):
  //    - กรณีไม่ขาดทุน (กำไรสุทธิ > 0%) ใน 1 ชม. ทำการ -> ขายทำกำไรออกเลย
  //    - กรณีขาดทุนหลัง 1 ชม. ทำการ (เข้าสู่โหมดรอฟื้น 6 ชม. ทำการ) หากเด้งกลับมามีกำไรสุทธิถึง +2% -> ส่งคำสั่ง Sell Limit ขายที่กำไร +2% ทันที
  //    - กรณีขาดทุนต่อเนื่องจนครบ 6 ชม. ทำการ แล้วยังไม่ถึง SL -> ขายปล่อยปลดล็อกทุน
  if (config.enableTimeStop && position.openedAtMs && position.avgCost > 0) {
    const profitHoldMs = Math.max(0.25, config.timeStopProfitHours || 1) * 3600_000;
    const lossHoldHours = Math.max(0.5, config.timeStopHours || 3);
    const lossHoldMs = lossHoldHours * 3600_000;
    const recoveryTpPct = Math.max(0.5, config.lossRecoveryTakeProfitPercent || 2);
    const heldMs = calculateActiveTradingMs(position.openedAtMs, Date.now());
    const heldHrs = (heldMs / 3600_000).toFixed(1);
    const estSellFee = calculateWebullThailandFee('SELL', position.shares, currentPrice, config.feePercent).totalFee;
    const totalPosCost = position.shares * position.avgCost;
    const netProfitPct = totalPosCost > 0 ? (((position.shares * currentPrice - estSellFee) - totalPosCost) / totalPosCost) * 100 : 0;

    // 4.1 อยู่ในโหมดรอฟื้น (เคยขาดทุนหลัง 1 ชม. ทำการ) -> หากเด้งกลับมามีกำไรสุทธิถึง +2% (หลังหักค่าธรรมเนียมขายจริง) ให้ขายทำกำไรเลย
    if (position.inLossRecoveryWait && netProfitPct >= recoveryTpPct) {
      const recoveryLimitPrice = calculateNetTakeProfitPrice(
        position.shares,
        position.avgCost,
        recoveryTpPct,
        config.feePercent
      );
      return {
        action: 'SELL',
        limitPrice: Math.max(recoveryLimitPrice, currentPrice),
        reason: `Sell Limit เด้งกลับมากำไร +${recoveryTpPct}% ระหว่างรอฟื้น ${lossHoldHours} ชม. (ถือ ${heldHrs} ชม.ทำการ สุทธิ +${netProfitPct.toFixed(2)}%)${partialNote}`,
      };
    }

    // 4.2 ถือครบ 1 ชม. ทำการ และไม่ได้ขาดทุน (ไม่เคยเข้าโหมดรอฟื้นจากขาดทุน) -> ขายทำกำไรออกเลย
    if (heldMs >= profitHoldMs && !position.inLossRecoveryWait && netProfitPct > 0) {
      return {
        action: 'SELL',
        limitPrice: currentPrice,
        reason: `ปล่อยหุ้นซึมมีกำไร (ถือครบ ${heldHrs} ชม.ทำการ ไม่ขาดทุน ขายทำกำไรสุทธิ +${netProfitPct.toFixed(2)}%)${partialNote}`,
      };
    }

    // 4.3 ขาดทุนอยู่แต่ยังไม่ถึง Stop Loss -> รอได้สูงสุดตามที่ตั้งไว้ (ค่าเริ่มต้น 3 ชม. ทำการ) ครบกำหนดแล้วขายปล่อยปลดล็อกทุน
    if (heldMs >= lossHoldMs) {
      const unrealizedPct = ((currentPrice - position.avgCost) / position.avgCost) * 100;
      return {
        action: 'SELL',
        limitPrice: currentPrice,
        reason: `ปล่อยหุ้นซึมครบ ${heldHrs} ชม.ทำการ (ยังไม่ถึง SL ขายปลดล็อกทุน ${unrealizedPct >= 0 ? '+' : ''}${unrealizedPct.toFixed(2)}%)${partialNote}`,
      };
    }
  }

  // 5. ฟีเจอร์เสริม (ปิดอยู่เป็นค่าเริ่มต้น): ตัดขายหุ้นที่ยังขาดทุนก่อนตลาดปิด 10 นาที เพื่อป้องกัน Gap Down หลุด SL ข้ามคืน
  if (config.enablePreCloseLossCutoff && position.avgCost > 0 && currentPrice < position.avgCost) {
    const cutoffMin = Math.max(1, config.preCloseCutoffMinutes || 10);
    const { isPreClose, closeLabel } = isWithinPreCloseWindow(cutoffMin);
    if (isPreClose) {
      const unrealizedPct = ((currentPrice - position.avgCost) / position.avgCost) * 100;
      return {
        action: 'SELL',
        limitPrice: currentPrice,
        reason: `ตัดขายกันข้ามคืนก่อนปิดตลาด ${cutoffMin} นาที (${closeLabel} | ${unrealizedPct.toFixed(2)}%)${partialNote}`,
      };
    }
  }

  return { action: 'HOLD' };
};
