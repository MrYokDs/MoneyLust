/** Route: /webull-real */
/**
 * Types: WebullRealPortfolio/types.ts
 * นิยามโครงสร้างข้อมูลสำหรับหน้าพอร์ตจริง Webull Real (Read-Only Live Account View)
 * และรายการบันทึกฝาก/ถอนเงินต้น (Capital Ledger) สำหรับคำนวณกำไร/ขาดทุนสุทธิตั้งแต่เริ่ม
 */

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

export interface WebullRealAccountPayload {
  success: boolean;
  fetchedAt?: string;
  message?: string;
  account?: {
    accountType: string;
    accountLabel: string;
    maskedAccountNumber: string;
    currency: string;
  };
  summary?: {
    /** สกุลเงินหลักที่ Webull OpenAPI ส่งกลับมา (สำหรับ Webull Thailand คือ THB) */
    baseCurrency?: string;
    /** อัตราแลกเปลี่ยนอ้างอิงจริงจาก Webull (THB ต่อ 1 USD) */
    impliedFxRate?: number;
    totalNetEquity: number;
    totalMarketValue: number;
    totalCashBalance: number;
    totalUnrealizedPL: number;
    currencyAssets: WebullRealCurrencyAsset[];
  };
  positions?: WebullRealPosition[];
  openOrders?: WebullRealOrder[];
  historyOrders?: WebullRealOrder[];
}

export interface CapitalTransferEntry {
  id: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  /** จำนวนเงินที่บันทึก (หากไม่มี currency ให้ตีความเป็น USD เพื่อรองรับข้อมูลเดิม) */
  amount?: number;
  /** สกุลเงินของรายการที่บันทึก */
  currency?: 'THB' | 'USD';
  /** ฟิลด์เดิมสำหรับความเข้ากันได้ย้อนหลัง (หน่วย USD) */
  amountUsd: number;
  note: string;
  date: string;
}

