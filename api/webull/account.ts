/**
 * Vercel Serverless Function & Local Dev Proxy: api/webull/account.ts
 * ดึงข้อมูลพอร์ตจริงแบบอ่านอย่างเดียว (100% Read-Only) จาก Webull Thailand OpenAPI:
 * - /openapi/account/list (ข้อมูลบัญชี)
 * - /openapi/assets/balance (มูลค่าพอร์ต, เงินสด, Buying Power, กำไรขาดทุนลอยตัว)
 * - /openapi/assets/positions (หุ้นที่ถือครองจริงทั้งหมด)
 * - /openapi/trade/order/open & /openapi/trade/order/history (คำสั่งตั้งรอและประวัติซื้อขาย)
 * หมายเหตุ: ไม่มีการส่งคำสั่งซื้อขายหรือโอนเงินใดๆ ทั้งสิ้น (Read-Only 100%)
 */

import { executeWebullRequest } from '../_webullCore.js';

export interface WebullRealCurrencyAsset {
  currency: string;
  marketValue: number;
  cashBalance: number;
  buyingPower: number;
  unrealizedPL: number;
}

export interface WebullRealPosition {
  positionId: string;
  symbol: string;
  instrumentType: string;
  currency: string;
  quantity: number;
  costPrice: number;
  costPriceWithFees: number;
  totalCost: number;
  lastPrice: number;
  marketValue: number;
  unrealizedPL: number;
  unrealizedPLPercent: number;
}

export interface WebullRealOrder {
  orderId: string;
  symbol: string;
  side: string;
  status: string;
  orderType: string;
  totalQuantity: number;
  filledQuantity: number;
  limitPrice: number | null;
  filledPrice: number | null;
  placeTime: string;
  tradingSession: string;
}

/**
 * แปลงโครงสร้างคำสั่งซื้อขายแบบ Combo ของ Webull OpenAPI ให้เป็นรายการ Order แบบแบน
 *
 * @param rawList - อาร์เรย์ข้อมูลดิบจาก /openapi/trade/order/open หรือ /history
 * @returns WebullRealOrder[] รายการคำสั่งซื้อขายที่พร้อมแสดงผล
 */
function flattenWebullOrders(rawList: any): WebullRealOrder[] {
  if (!Array.isArray(rawList)) return [];
  const results: WebullRealOrder[] = [];

  for (const wrapper of rawList) {
    const innerOrders = Array.isArray(wrapper?.orders) ? wrapper.orders : [wrapper];
    for (const o of innerOrders) {
      if (!o || !o.symbol) continue;
      const filledPriceNum = parseFloat(o.filled_price);
      const limitPriceNum = parseFloat(o.limit_price);
      results.push({
        orderId: String(o.order_id || o.client_order_id || `${o.symbol}-${o.place_time_at || Date.now()}`),
        symbol: String(o.symbol).toUpperCase(),
        side: String(o.side || '').toUpperCase(),
        status: String(o.status || '').toUpperCase(),
        orderType: String(o.order_type || ''),
        totalQuantity: parseFloat(o.total_quantity || '0') || 0,
        filledQuantity: parseFloat(o.filled_quantity || '0') || 0,
        limitPrice: Number.isFinite(limitPriceNum) && limitPriceNum > 0 ? limitPriceNum : null,
        filledPrice: Number.isFinite(filledPriceNum) && filledPriceNum > 0 ? filledPriceNum : null,
        placeTime: String(o.place_time || ''),
        tradingSession: String(o.support_trading_session || ''),
      });
    }
  }
  return results;
}

/**
 * HTTP Handler (GET Read-Only Only): ดึงสรุปบัญชีจริง, หุ้นที่ถือ, คำสั่งตั้งรอ และประวัติซื้อขายจาก Webull Thailand OpenAPI
 *
 * @param req - HTTP Request Object
 * @param res - HTTP Response Object
 * @returns Promise<any> JSON ผลลัพธ์ข้อมูลพอร์ตจริง
 */
export default async function handler(req: any, res: any) {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed (Read-Only GET only)' });
  }

  try {
    const accounts = await executeWebullRequest<any[]>({
      method: 'GET',
      uri: '/openapi/account/list',
    });

    if (!Array.isArray(accounts) || accounts.length === 0) {
      return res.status(200).json({
        success: false,
        message: 'ไม่พบบัญชีที่เชื่อมต่อกับ Webull OpenAPI App Key นี้',
      });
    }

    const primary = accounts[0];
    const accountId = String(primary.account_id || '');
    const rawAccNum = String(primary.account_number || '');
    const maskedAccountNumber =
      rawAccNum.length >= 4 ? `****${rawAccNum.slice(-4)}` : '****';

    const [balanceRes, positionsRes, openOrdersRes, historyOrdersRes] = await Promise.allSettled([
      executeWebullRequest<any>({
        method: 'GET',
        uri: '/openapi/assets/balance',
        queries: { account_id: accountId, total_asset_currency: 'USD' },
      }),
      executeWebullRequest<any[]>({
        method: 'GET',
        uri: '/openapi/assets/positions',
        queries: { account_id: accountId },
      }),
      executeWebullRequest<any[]>({
        method: 'GET',
        uri: '/openapi/trade/order/open',
        queries: { account_id: accountId },
      }),
      executeWebullRequest<any[]>({
        method: 'GET',
        uri: '/openapi/trade/order/history',
        queries: { account_id: accountId },
      }),
    ]);

    const balanceRaw = balanceRes.status === 'fulfilled' ? balanceRes.value : null;
    const baseCurrency = String(balanceRaw?.total_asset_currency || 'THB').toUpperCase();
    const totalMarketValue = parseFloat(balanceRaw?.total_market_value || '0') || 0;
    const totalCashBalance = parseFloat(balanceRaw?.total_cash_balance || '0') || 0;
    const totalUnrealizedPL = parseFloat(balanceRaw?.total_unrealized_profit_loss || '0') || 0;
    const totalNetEquity = Number((totalMarketValue + totalCashBalance).toFixed(2));

    const currencyAssets: WebullRealCurrencyAsset[] = Array.isArray(balanceRaw?.account_currency_assets)
      ? balanceRaw.account_currency_assets.map((a: any) => ({
          currency: String(a.currency || 'USD').toUpperCase(),
          marketValue: parseFloat(a.market_value || '0') || 0,
          cashBalance: parseFloat(a.cash_balance || '0') || 0,
          buyingPower: parseFloat(a.buying_power || '0') || 0,
          unrealizedPL: parseFloat(a.unrealized_profit_loss || '0') || 0,
        }))
      : [];

    const positionsRaw =
      positionsRes.status === 'fulfilled' && Array.isArray(positionsRes.value)
        ? positionsRes.value
        : [];
    const positions: WebullRealPosition[] = positionsRaw.map((p: any) => {
      const qty = parseFloat(p.quantity || '0') || 0;
      const costPrice = parseFloat(p.cost_price || '0') || 0;
      const costPriceWithFees = parseFloat(p.cost_price_with_fees || p.cost_price || '0') || 0;
      const totalCost = parseFloat(p.total_cost || '0') || qty * costPriceWithFees;
      const lastPrice = parseFloat(p.last_price || '0') || 0;
      const marketValue = qty * lastPrice;
      const unrealizedPL = parseFloat(p.unrealized_profit_loss || '0') || marketValue - totalCost;
      const unrealizedPLPercent = totalCost > 0 ? (unrealizedPL / totalCost) * 100 : 0;

      return {
        positionId: String(p.position_id || p.symbol),
        symbol: String(p.symbol || '').toUpperCase(),
        instrumentType: String(p.instrument_type || 'EQUITY'),
        currency: String(p.currency || 'USD').toUpperCase(),
        quantity: qty,
        costPrice,
        costPriceWithFees,
        totalCost,
        lastPrice,
        marketValue,
        unrealizedPL,
        unrealizedPLPercent,
      };
    });

    // คำนวณอัตราแลกเปลี่ยนอ้างอิงจริงจาก Webull Thailand (THB ต่อ 1 USD) เพื่อให้การสลับ THB <-> USD ตรงกับแอปจริง
    let impliedFxRate = 0;
    if (baseCurrency === 'THB') {
      const usdPositionsValue = positions
        .filter((p) => p.currency === 'USD')
        .reduce((sum, p) => sum + p.marketValue, 0);
      const usdAsset = currencyAssets.find((a) => a.currency === 'USD');
      if (usdPositionsValue > 0 && totalMarketValue > 0) {
        impliedFxRate = Number((totalMarketValue / usdPositionsValue).toFixed(4));
      } else if (usdAsset && usdAsset.cashBalance > 0 && totalCashBalance > 0) {
        impliedFxRate = Number((totalCashBalance / usdAsset.cashBalance).toFixed(4));
      }
      // ตรวจสอบความสมเหตุสมผลของเรต (กันกรณีมีหุ้นหลายสกุลเงินปนกัน)
      if (impliedFxRate < 20 || impliedFxRate > 60) {
        impliedFxRate = 0;
      }
    }

    const openOrders =
      openOrdersRes.status === 'fulfilled' ? flattenWebullOrders(openOrdersRes.value) : [];
    const historyOrders =
      historyOrdersRes.status === 'fulfilled' ? flattenWebullOrders(historyOrdersRes.value) : [];

    return res.status(200).json({
      success: true,
      fetchedAt: new Date().toISOString(),
      account: {
        accountType: String(primary.account_type || 'CASH'),
        accountLabel: String(primary.account_label || 'Webull Thailand'),
        maskedAccountNumber,
        currency: baseCurrency,
      },
      summary: {
        baseCurrency,
        impliedFxRate: impliedFxRate > 0 ? impliedFxRate : undefined,
        totalNetEquity,
        totalMarketValue,
        totalCashBalance,
        totalUnrealizedPL,
        currencyAssets,
      },
      positions,
      openOrders,
      historyOrders,
    });
  } catch (err: any) {
    const status = err?.status === 429 ? 429 : err?.status === 401 ? 401 : 500;
    return res.status(status).json({
      success: false,
      message: err?.message || 'ไม่สามารถดึงข้อมูลบัญชีจริงจาก Webull OpenAPI ได้',
    });
  }
}

