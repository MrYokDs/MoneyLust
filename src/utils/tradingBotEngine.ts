/**
 * Utility: tradingBotEngine.ts
 * เครื่องยนต์คำนวณและจำลองการส่งออเดอร์ของบอทเทรดจำลอง (Paper Trading Bot Engine)
 * รองรับ:
 * 1. กฎแบ่งไม้อัตโนมัติตาม % เปลี่ยนแปลงจากวันก่อนหน้า (>60%=2 ไม้, >90%=3 ไม้, >120%=4 ไม้, <=60%=1 ไม้)
 * 2. กฎจำกัดงบลงทุนไม่เกิน 1% ของ Market Cap ปัจจุบันของหุ้นตัวนั้น
 * 3. คำนวณจุดตัดขาดทุน (Stop Loss) อัตโนมัติจากกำไรต่อไม้ที่คาดหวัง (รักษากำไรครึ่งหนึ่งของไม้ก่อนหน้า)
 * 4. จำลอง Slippage, ค่าธรรมเนียม, Trailing Stop และการตรวจสอบสภาพคล่องก่อนขาย
 */

import dayjs from 'dayjs';
import { calculateStopLossLevels } from './stockMath';
import { ScreenerStockItem } from './webullService';
import { BotConfig, PaperPosition, PaperTradeRecord } from '../pages/TradingBot/types';

/**
 * คำนวณจำนวนไม้ที่ควรแบ่งซื้ออัตโนมัติจาก % เปลี่ยนแปลงเทียบราคาปิดวันก่อนหน้า ณ จังหวะเข้าซื้อ
 * - ขึ้นเกิน 120% -> แบ่ง 4 ไม้
 * - ขึ้นเกิน 90%  -> แบ่ง 3 ไม้
 * - ขึ้นเกิน 60%  -> แบ่ง 2 ไม้
 * - ยังขึ้นไม่เกิน 60% -> 1 ไม้ (ไม่ต้องแบ่ง)
 * 
 * @param changePercent - เปอร์เซ็นต์การเปลี่ยนแปลงของราคาหุ้นเทียบวันก่อนหน้า (%)
 * @param config - ค่าตั้งค่าบอทปัจจุบัน
 * @returns จำนวนไม้ที่ควรแบ่ง (1 ถึง 4 ไม้ หรือค่าที่กำหนดเอง)
 */
export const calculateDynamicTranches = (changePercent: number, config: BotConfig): number => {
  if (!config.autoDynamicTranches) {
    return config.strategyMode === 'momentum' ? 1 : Math.max(1, config.gridTranches);
  }
  if (changePercent > 120) return 4;
  if (changePercent > 90) return 3;
  if (changePercent > 60) return 2;
  return 1;
};

/**
 * คำนวณ % ตัดขาดทุน (Stop Loss) ที่มีผลจริงสำหรับบอท
 * หากเปิด autoStopLossFromProfit จะคำนวณอัตโนมัติจากกำไรต่อไม้ที่คาดหวังเพื่อรักษากำไร 50% ของไม้ก่อนหน้า
 * 
 * @param config - ค่าตั้งค่าบอทปัจจุบัน
 * @returns เปอร์เซ็นต์ตัดขาดทุน (ตัวเลขบวก เช่น 6.52 หมายถึง -6.52%)
 */
export const calculateEffectiveStopLossPercent = (config: BotConfig): number => {
  if (!config.autoStopLossFromProfit) {
    return Math.max(0.5, config.stopLossPercent);
  }
  const levels = calculateStopLossLevels(config.takeProfitPercent, 100);
  return levels.conservativeLossPercent > 0 ? levels.conservativeLossPercent : config.stopLossPercent;
};

/**
 * คำนวณงบประมาณสูงสุดที่อนุญาตให้ซื้อหุ้น 1 ตัว โดยไม่ให้เกิน X% ของมูลค่าตลาดปัจจุบัน (Market Cap)
 * 
 * @param config - ค่าตั้งค่าบอท
 * @param marketCap - มูลค่าตลาดปัจจุบันของหุ้นตัวนั้น (USD)
 * @param availableCash - เงินสดคงเหลือในพอร์ตจำลอง (USD)
 * @returns วัตถุงบที่อนุญาตและข้อความแจ้งเตือนหากถูกจำกัดเพดาน Market Cap
 */
export const calculateAllowedBudget = (
  config: BotConfig,
  marketCap: number,
  availableCash: number
): { allowedBudget: number; cappedByMarketCap: boolean; marketCapLimit: number | null } => {
  const capRatio = Math.max(0.01, config.maxMarketCapPercent) / 100;
  const marketCapLimit = marketCap > 0 ? marketCap * capRatio : null;
  const cappedBudget =
    marketCapLimit !== null ? Math.min(config.budgetPerStock, marketCapLimit) : config.budgetPerStock;
  const allowedBudget = Math.max(0, Math.min(cappedBudget, availableCash));

  return {
    allowedBudget: Number(allowedBudget.toFixed(2)),
    cappedByMarketCap: marketCapLimit !== null && marketCapLimit < config.budgetPerStock,
    marketCapLimit: marketCapLimit !== null ? Number(marketCapLimit.toFixed(2)) : null,
  };
};

/**
 * จำลองการเข้าซื้อหุ้น (ไม้แรกหรือไม้ถัวเฉลี่ย) พร้อมคำนวณ Slippage, ค่าธรรมเนียม, TP และ Auto Stop Loss
 * 
 * @param stock - ข้อมูลหุ้นจาก Webull Screener
 * @param trancheBudget - งบประมาณสำหรับไม้ที่กำลังจะซื้อ (USD)
 * @param totalAllocatedBudget - งบประมาณรวมที่จัดสรรไว้สำหรับหุ้นตัวนี้ (USD)
 * @param maxTranches - จำนวนไม้ทั้งหมดของหุ้นตัวนี้
 * @param config - ค่าตั้งค่าบอท
 * @param existingPosition - สถานะหุ้นเดิม (กรณีเป็นการซื้อไม้ถัวเฉลี่ยเพิ่ม)
 * @returns ผลลัพธ์ Position ใหม่, ประวัติ Trade และยอดเงินสดที่ถูกหัก หรือ null หากงบไม่พอซื้อ 1 หุ้น
 */
export const simulateBuyExecution = (
  stock: ScreenerStockItem,
  trancheBudget: number,
  totalAllocatedBudget: number,
  maxTranches: number,
  config: BotConfig,
  existingPosition?: PaperPosition
): { position: PaperPosition; trade: PaperTradeRecord; totalSpent: number } | null => {
  if (stock.price <= 0 || trancheBudget <= 0) return null;

  const slipRate = config.simulateSlippage ? config.slippagePercent / 100 : 0;
  const feeRate = config.feePercent / 100;
  const fillPrice = Number((stock.price * (1 + slipRate)).toFixed(4));

  // คำนวณจำนวนหุ้นเต็มที่ซื้อได้หลังหักค่าธรรมเนียม
  const shares = Math.floor(trancheBudget / (fillPrice * (1 + feeRate)));
  if (shares < 1) return null;

  const grossAmount = shares * fillPrice;
  const fee = Number((grossAmount * feeRate).toFixed(4));
  const slippageCost = Number((shares * (fillPrice - stock.price)).toFixed(4));
  const totalSpent = Number((grossAmount + fee).toFixed(2));

  const nextTrancheNumber = existingPosition ? existingPosition.tranchesFilled + 1 : 1;
  const totalShares = existingPosition ? existingPosition.shares + shares : shares;
  const newAvgCost = existingPosition
    ? Number(((existingPosition.avgCost * existingPosition.shares + grossAmount + fee) / totalShares).toFixed(4))
    : Number(((grossAmount + fee) / shares).toFixed(4));

  const effectiveSlPct = calculateEffectiveStopLossPercent(config);
  const takeProfitPrice = Number((newAvgCost * (1 + config.takeProfitPercent / 100)).toFixed(3));
  const stopLossPrice = Number(Math.max(0.001, newAvgCost * (1 - effectiveSlPct / 100)).toFixed(3));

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
    tranchesFilled: nextTrancheNumber,
    maxTranches,
    takeProfitPrice,
    stopLossPrice,
    openedAt: existingPosition ? existingPosition.openedAt : dayjs().format('HH:mm:ss'),
  };

  const reason = existingPosition
    ? `ซื้อไม้ถัว ${nextTrancheNumber}/${maxTranches} (ย่อตัว ≥ ${config.gridDropPercent}%)`
    : `เข้าซื้อไม้ 1/${maxTranches} (Top Gainer +${stock.changePercent.toFixed(1)}%)`;

  const trade: PaperTradeRecord = {
    id: `buy-${stock.symbol}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    symbol: stock.symbol,
    side: 'BUY',
    shares,
    price: fillPrice,
    fee,
    slippageCost,
    reason,
    executedAt: dayjs().format('DD/MM HH:mm:ss'),
  };

  return { position, trade, totalSpent };
};

/**
 * จำลองการขายปิดสถานะหุ้นทั้งหมด พร้อมหัก Slippage, ค่าธรรมเนียม และคำนวณกำไรขาดทุนสุทธิ
 * 
 * @param position - สถานะหุ้นที่กำลังถืออยู่
 * @param marketPrice - ราคาตลาดปัจจุบัน (USD)
 * @param reason - เหตุผลการขาย (Take Profit, Trailing Stop, Stop Loss, Manual Close)
 * @param config - ค่าตั้งค่าบอท
 * @returns วัตถุประวัติ Trade และยอดเงินสดสุทธิที่ได้รับกลับเข้าพอร์ต
 */
export const simulateSellExecution = (
  position: PaperPosition,
  marketPrice: number,
  reason: string,
  config: BotConfig
): { trade: PaperTradeRecord; netProceeds: number } => {
  const slipRate = config.simulateSlippage ? config.slippagePercent / 100 : 0;
  const feeRate = config.feePercent / 100;
  const fillPrice = Number(Math.max(0.001, marketPrice * (1 - slipRate)).toFixed(4));

  const grossProceeds = position.shares * fillPrice;
  const fee = Number((grossProceeds * feeRate).toFixed(4));
  const slippageCost = Number((position.shares * (marketPrice - fillPrice)).toFixed(4));
  const netProceeds = Number(Math.max(0, grossProceeds - fee).toFixed(2));

  const totalCost = position.avgCost * position.shares;
  const realizedPL = Number((netProceeds - totalCost).toFixed(2));
  const realizedPLPercent = totalCost > 0 ? Number(((realizedPL / totalCost) * 100).toFixed(2)) : 0;

  const trade: PaperTradeRecord = {
    id: `sell-${position.symbol}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    symbol: position.symbol,
    side: 'SELL',
    shares: position.shares,
    price: fillPrice,
    fee,
    slippageCost,
    realizedPL,
    realizedPLPercent,
    reason,
    executedAt: dayjs().format('DD/MM HH:mm:ss'),
  };

  return { trade, netProceeds };
};

export type PositionEvaluationDecision =
  | { action: 'HOLD' }
  | { action: 'BUY_NEXT_TRANCHE' }
  | { action: 'SELL'; reason: string };

/**
 * ประเมินสถานะหุ้นที่ถืออยู่เทียบกับราคาตลาดปัจจุบัน เพื่อตัดสินใจว่าจะถือรอ, ซื้อไม้ถัว, หรือขายออก
 * 
 * @param position - สถานะหุ้นที่ถืออยู่ (อัปเดต currentPrice & highestPrice แล้ว)
 * @param config - ค่าตั้งค่าบอท
 * @returns คำตัดสินใจของบอท (HOLD | BUY_NEXT_TRANCHE | SELL)
 */
export const evaluatePositionAction = (
  position: PaperPosition,
  config: BotConfig
): PositionEvaluationDecision => {
  const { currentPrice, highestPrice, lastEntryPrice, takeProfitPrice, stopLossPrice, tranchesFilled, maxTranches } = position;

  // 1. ตรวจสอบ Stop Loss (รักษากำไรครึ่งหนึ่งของไม้ก่อนหน้า)
  if (currentPrice <= stopLossPrice) {
    return {
      action: 'SELL',
      reason: `ตัดขาดทุนอัตโนมัติ (Stop Loss ≤ $${stopLossPrice.toFixed(3)})`,
    };
  }

  // 2. ตรวจสอบ Take Profit / Trailing Stop
  if (config.useTrailingStop) {
    // เปิด Trailing Stop: เมื่อเคยขึ้นแตะหรือเกินเป้า TP แล้ว ปล่อยรันจนกว่าจะย่อจากจุดสูงสุด >= trailingStopPercent
    if (highestPrice >= takeProfitPrice) {
      const trailingTriggerPrice = highestPrice * (1 - config.trailingStopPercent / 100);
      if (currentPrice <= trailingTriggerPrice) {
        return {
          action: 'SELL',
          reason: `Trailing Stop ล็อกกำไร (ย่อ ${config.trailingStopPercent}% จากยอด $${highestPrice.toFixed(3)})`,
        };
      }
    }
  } else if (currentPrice >= takeProfitPrice) {
    return {
      action: 'SELL',
      reason: `ถึงเป้าทำกำไร (Take Profit ≥ $${takeProfitPrice.toFixed(3)})`,
    };
  }

  // 3. ตรวจสอบเงื่อนไขซื้อไม้ถัวเฉลี่ย (Grid Average Down) หากยังซื้อไม่ครบจำนวนไม้
  if (tranchesFilled < maxTranches && lastEntryPrice > 0) {
    const dropFromLastEntryPct = ((lastEntryPrice - currentPrice) / lastEntryPrice) * 100;
    if (dropFromLastEntryPct >= config.gridDropPercent) {
      return { action: 'BUY_NEXT_TRANCHE' };
    }
  }

  return { action: 'HOLD' };
};
