/**
 * Vercel Serverless Function: api/market/halts.ts
 * ดึงฟีดประกาศระงับการซื้อขายสด (Real-time Trade Halts) จาก Nasdaq Trader RSS
 * ครอบคลุมทุกรหัสและทุกตลาดในสหรัฐฯ (LUDP, LUDS, M, T1, T2, T5, T12, H4, H9, H10, H11, IPO1 ฯลฯ)
 * ฟรี 100% ไม่ใช้ API Key และไม่กินโควตา Webull OpenAPI
 */

const NASDAQ_HALTS_RSS_URL = 'https://www.nasdaqtrader.com/rss.aspx?feed=tradehalts';

export interface ActiveMarketHalt {
  symbol: string;
  issueName: string;
  market: string;
  reasonCode: string;
  haltDate: string;
  haltTime: string;
  resumptionDate: string;
  resumptionTradeTime: string;
}

/**
 * ดึงข้อความภายในแท็ก XML อย่างปลอดภัย
 * 
 * @param block - สตริง XML ของแต่ละ <item>
 * @param tag - ชื่อแท็ก (เช่น ndaq:IssueSymbol)
 * @returns ค่าข้อความภายในแท็ก หรือสตริงว่าง
 */
function extractXmlTag(block: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

/**
 * แปลงวันที่/เวลาฝั่งนิวยอร์ก (MM/DD/YYYY + HH:mm:ss) เป็นตัวเลขเปรียบเทียบ YYYYMMDDHHmmss
 * 
 * @param dateStr - วันที่รูปแบบ MM/DD/YYYY
 * @param timeStr - เวลารูปแบบ HH:mm:ss(.SSS)
 * @returns ตัวเลขสำหรับเทียบลำดับเวลา (0 หากว่างหรือไม่ถูกต้อง)
 */
function toNyComparableNumber(dateStr: string, timeStr: string): number {
  const dParts = dateStr.split('/');
  const tParts = timeStr.split('.')[0].split(':');
  if (dParts.length !== 3 || tParts.length < 2) return 0;
  const mm = dParts[0].padStart(2, '0');
  const dd = dParts[1].padStart(2, '0');
  const yyyy = dParts[2].padStart(4, '0');
  const hh = tParts[0].padStart(2, '0');
  const min = tParts[1].padStart(2, '0');
  const sec = (tParts[2] || '00').padStart(2, '0');
  const num = Number(`${yyyy}${mm}${dd}${hh}${min}${sec}`);
  return Number.isFinite(num) ? num : 0;
}

/**
 * คืนค่าเวลาปัจจุบันฝั่งนิวยอร์ก (America/New_York) ในรูปแบบตัวเลข YYYYMMDDHHmmss
 * 
 * @returns ตัวเลขเวลาปัจจุบันฝั่งนิวยอร์ก
 */
function getCurrentNyComparableNumber(): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return Number(`${get('year')}${get('month')}${get('day')}${hour}${get('minute')}${get('second')}`);
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  try {
    const response = await fetch(NASDAQ_HALTS_RSS_URL, {
      headers: {
        'User-Agent': 'MoneyLust-TradingBot/1.0',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
    });

    if (!response.ok) {
      return res.status(200).json({
        success: false,
        fetchedAtMs: Date.now(),
        activeHalts: {},
        message: `Nasdaq RSS HTTP ${response.status}`,
      });
    }

    const xmlText = await response.text();
    const itemMatches = xmlText.match(/<item>[\s\S]*?<\/item>/gi) || [];
    const nowNyNum = getCurrentNyComparableNumber();

    // เก็บรายการ Halt ล่าสุดของแต่ละสัญลักษณ์หุ้น (กรณีโดน Halt หลายรอบในวันเดียวกัน)
    const latestBySymbol = new Map<string, { haltNum: number; item: ActiveMarketHalt }>();

    for (const block of itemMatches) {
      const symbol = (extractXmlTag(block, 'ndaq:IssueSymbol') || extractXmlTag(block, 'title')).toUpperCase();
      if (!symbol) continue;

      const haltDate = extractXmlTag(block, 'ndaq:HaltDate');
      const haltTime = extractXmlTag(block, 'ndaq:HaltTime');
      const resumptionDate = extractXmlTag(block, 'ndaq:ResumptionDate');
      const resumptionTradeTime = extractXmlTag(block, 'ndaq:ResumptionTradeTime');
      const reasonCode = extractXmlTag(block, 'ndaq:ReasonCode') || 'HALT';
      const issueName = extractXmlTag(block, 'ndaq:IssueName');
      const market = extractXmlTag(block, 'ndaq:Market');

      const haltNum = toNyComparableNumber(haltDate, haltTime);
      const prev = latestBySymbol.get(symbol);
      if (!prev || haltNum >= prev.haltNum) {
        latestBySymbol.set(symbol, {
          haltNum,
          item: {
            symbol,
            issueName,
            market,
            reasonCode,
            haltDate,
            haltTime: haltTime.split('.')[0],
            resumptionDate,
            resumptionTradeTime: resumptionTradeTime.split('.')[0],
          },
        });
      }
    }

    const activeHalts: Record<string, ActiveMarketHalt> = {};
    latestBySymbol.forEach((entry, symbol) => {
      const { resumptionDate, resumptionTradeTime } = entry.item;
      // หากยังไม่มีเวลาปลดระงับ หรือเวลาปลดระงับยังมาไม่ถึง -> ถือว่ากำลังติด Halt อยู่จริง ณ ปัจจุบัน
      const isStillHalted =
        !resumptionTradeTime ||
        toNyComparableNumber(resumptionDate || entry.item.haltDate, resumptionTradeTime) > nowNyNum;

      if (isStillHalted) {
        activeHalts[symbol] = entry.item;
      }
    });

    res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=15');
    return res.status(200).json({
      success: true,
      fetchedAtMs: Date.now(),
      count: Object.keys(activeHalts).length,
      activeHalts,
    });
  } catch (err: any) {
    return res.status(200).json({
      success: false,
      fetchedAtMs: Date.now(),
      activeHalts: {},
      message: err?.message || 'Failed to fetch Nasdaq trade halts',
    });
  }
}
