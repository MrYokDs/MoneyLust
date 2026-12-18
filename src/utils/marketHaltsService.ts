/**
 * Utility: marketHaltsService.ts
 * บริการดึงสถานะหุ้นที่ถูกตลาดหลักทรัพย์สหรัฐฯ สั่งพัก/ระงับการซื้อขายสด (Real-time Trade Halts)
 * ผ่าน Serverless Proxy (/api/market/halts) พร้อมแคชฝั่ง Client 20 วินาที
 * ครอบคลุมทุกรหัส: LUDP, LUDS, M (พักผันผวน 5-10 นาที), T1/T2 (ข่าว), T12 (ขอข้อมูลเพิ่ม), H10 (SEC ระงับ) ฯลฯ
 */

export interface ActiveHaltInfo {
  symbol: string;
  issueName: string;
  market: string;
  reasonCode: string;
  reasonThai: string;
  haltDate: string;
  haltTime: string;
  resumptionDate: string;
  resumptionTradeTime: string;
}

const HALTS_CACHE_TTL_MS = 20_000;
let cachedHaltsMap: Map<string, ActiveHaltInfo> = new Map();
let cachedHaltsExpiresAt = 0;

/**
 * แปลรหัสสาเหตุการระงับซื้อขาย (Nasdaq/NYSE Halt Reason Code) เป็นคำอธิบายภาษาไทยที่เข้าใจง่าย
 * 
 * @param code - รหัสสาเหตุ เช่น LUDP, M, T1, T2, T12, H10
 * @returns คำอธิบายภาษาไทย
 */
export const getHaltReasonThai = (code: string): string => {
  const normalized = (code || '').trim().toUpperCase();
  const map: Record<string, string> = {
    LUDP: 'พักผันผวนชั่วคราว (Volatility 5–10 น.)',
    LUDS: 'พักผันผวนชั่วคราว (Volatility Pause)',
    M: 'พักผันผวนชั่วคราว (Volatility Pause)',
    T1: 'พักรอประกาศข่าวสำคัญ (News Pending)',
    T2: 'ข่าวออกแล้ว รอเปิดซื้อขาย (News Released)',
    T3: 'ประกาศเวลาเปิดซื้อขายแล้ว (News & Resumption)',
    T5: 'พักผันผวนราคาแกว่งแรง (Single Stock Pause)',
    T6: 'ความเคลื่อนไหวตลาดผิดปกติ (Extraordinary Activity)',
    T12: 'Nasdaq ขอข้อมูลเพิ่ม (ระงับไม่มีกำหนด)',
    H4: 'ไม่ผ่านเกณฑ์ตลาด (Non-Compliance)',
    H9: 'ยังไม่ส่งงบ/เอกสาร (Not Current)',
    H10: 'SEC สั่งระงับซื้อขาย (SEC Suspension)',
    H11: 'กังวลด้านกฎระเบียบ (Regulatory Concern)',
    IPO1: 'รอเปิดซื้อขาย IPO',
    D: 'ถูกเพิกถอนจากตลาด (Delisted)',
    MWC1: 'Circuit Breaker ตลาดรวม (Level 1)',
    MWC2: 'Circuit Breaker ตลาดรวม (Level 2)',
    MWC3: 'Circuit Breaker ตลาดรวม (Level 3)',
  };
  return map[normalized] || `พักการซื้อขาย (${normalized || 'HALT'})`;
};

/**
 * ดึงรายชื่อหุ้นสหรัฐฯ ทั้งหมดที่กำลังติด Halt / Suspended อยู่ ณ ขณะนี้ (แคช 20 วินาที)
 * 
 * @returns Promise<Map<string, ActiveHaltInfo>> แผนที่รหัสหุ้น -> รายละเอียด Halt ที่ยังไม่ปลดระงับ
 */
export const fetchActiveMarketHalts = async (): Promise<Map<string, ActiveHaltInfo>> => {
  if (cachedHaltsExpiresAt > Date.now()) {
    return cachedHaltsMap;
  }

  try {
    const res = await fetch('/api/market/halts', { cache: 'no-store' });
    if (!res.ok) {
      cachedHaltsExpiresAt = Date.now() + 10_000;
      return cachedHaltsMap;
    }

    const data = await res.json();
    if (!data?.success || !data?.activeHalts || typeof data.activeHalts !== 'object') {
      cachedHaltsExpiresAt = Date.now() + 10_000;
      return cachedHaltsMap;
    }

    const nextMap = new Map<string, ActiveHaltInfo>();
    for (const [sym, raw] of Object.entries<any>(data.activeHalts)) {
      const code = String(raw?.reasonCode || 'HALT').toUpperCase();
      nextMap.set(sym.toUpperCase(), {
        symbol: sym.toUpperCase(),
        issueName: String(raw?.issueName || ''),
        market: String(raw?.market || ''),
        reasonCode: code,
        reasonThai: getHaltReasonThai(code),
        haltDate: String(raw?.haltDate || ''),
        haltTime: String(raw?.haltTime || ''),
        resumptionDate: String(raw?.resumptionDate || ''),
        resumptionTradeTime: String(raw?.resumptionTradeTime || ''),
      });
    }

    cachedHaltsMap = nextMap;
    cachedHaltsExpiresAt = Date.now() + HALTS_CACHE_TTL_MS;
    return cachedHaltsMap;
  } catch {
    cachedHaltsExpiresAt = Date.now() + 10_000;
    return cachedHaltsMap;
  }
};

