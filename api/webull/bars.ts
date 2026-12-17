/**
 * Vercel Serverless Function: api/webull/bars.ts
 * Proxy ดึงข้อมูลแท่งเทียนย้อนหลัง (1-Minute Intraday Bars รวม After-Hours, Pre-Market และเวลาปกติ)
 * จาก Webull OpenAPI เพื่อใช้ให้บอทวิเคราะห์จุดสูงสุด 30 นาที และจังหวะย่อตัว (Pullback) ก่อนตัดสินใจซื้อ
 */

import { executeWebullRequest } from '../_webullCore.js';

export interface WebullBarItem {
  time: string;
  timestampMs: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/**
 * แปลงเวลาของแท่งเทียนเป็น Unix Timestamp (มิลลิวินาที)
 * 
 * @param rawTime - ค่าเวลาจาก Webull API (ISO string, วินาที หรือ มิลลิวินาที)
 * @returns Unix timestamp หน่วยมิลลิวินาที
 */
function parseBarTimestampMs(rawTime: any): number {
  if (!rawTime) return 0;
  if (typeof rawTime === 'number') {
    return rawTime > 1e12 ? rawTime : rawTime * 1000;
  }
  const num = Number(rawTime);
  if (Number.isFinite(num) && num > 0) {
    return num > 1e12 ? num : num * 1000;
  }
  const parsed = Date.parse(String(rawTime));
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * คำนวณจุดเริ่มต้นของรอบตลาดปัจจุบัน (Unix ms) ตามเวลา New York:
 * - ช่วงก่อน 16:00 ET (Pre-Market / ตลาดปกติ): เริ่มนับตั้งแต่ 16:00 ET ของวันทำการก่อนหน้า (รวม After-Hours ก่อนหน้า -> Pre-Market -> ตลาดเปิดวันนี้)
 * - ช่วงตั้งแต่ 16:00 ET เป็นต้นไป (After-Hours): เริ่มนับตั้งแต่ 04:00 ET ของวันนี้ (รวม Pre-Market -> ตลาดปกติ -> After-Hours วันนี้)
 * 
 * @returns Unix timestamp (ms) จุดเริ่มต้นรอบการเทรดปัจจุบัน
 */
function getCurrentTradingCycleStartMs(): number {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const nyHour = parseInt(parts.hour || '0', 10);
  const nyMin = parseInt(parts.minute || '0', 10);
  const nyWeekday = parts.weekday || 'Mon';

  // คำนวณจำนวนชั่วโมงย้อนหลังจากเวลาปัจจุบันไปยังจุดเริ่มรอบ (16:00 ET วันทำการก่อนหน้า หรือ 04:00 ET วันนี้)
  const hoursIntoNyDay = nyHour + nyMin / 60;
  let lookbackHours: number;
  if (nyHour >= 16) {
    // ช่วง After-Hours ของวันนี้ -> ย้อนกลับไปถึง 04:00 ET ของวันนี้
    lookbackHours = Math.max(1, hoursIntoNyDay - 4);
  } else {
    // ช่วง Overnight / Pre-Market / Regular -> ย้อนกลับไปถึง 16:00 ET ของวันทำการก่อนหน้า
    const extraWeekendDays = nyWeekday === 'Mon' ? 2 : nyWeekday === 'Sun' ? 1 : 0;
    lookbackHours = hoursIntoNyDay + 8 + extraWeekendDays * 24;
  }

  return now.getTime() - Math.ceil(lookbackHours * 3600_000);
}

/**
 * ดึงข้อมูลแท่งเทียน 1 นาที ย้อนหลังจาก Webull OpenAPI (/market-data/stocks/bars/list)
 * 
 * @param symbol - รหัสย่อหุ้น เช่น LVWR, IMCC
 * @param count - จำนวนแท่งเทียน 1 นาทีที่ต้องการดึง (สูงสุด 1200 แท่ง)
 * @returns Promise<WebullBarItem[]> รายการแท่งเทียนเรียงจากเก่าไปใหม่
 */
async function fetchBarsFromWebull(symbol: string, count = 960): Promise<WebullBarItem[]> {
  const raw = await executeWebullRequest<any>({
    method: 'GET',
    uri: '/market-data/stocks/bars/list',
    queries: {
      symbols: symbol,
      category: 'US_STOCK',
      timespan: 'M1',
      count: String(count),
      extend_hour_required: 'true',
      real_time_required: 'true',
    },
  });

  // Webull /bars/list อาจคืนค่าเป็น [{ symbol, data: [...] }] หรือ [{ symbol, bars: [...] }] หรือ array ของแท่งเทียนโดยตรง
  let list: any[] = [];
  if (Array.isArray(raw)) {
    if (raw.length > 0 && (Array.isArray(raw[0]?.bars) || Array.isArray(raw[0]?.data))) {
      list = raw[0].bars || raw[0].data || [];
    } else {
      list = raw;
    }
  } else if (Array.isArray(raw?.data)) {
    list = raw.data;
  } else if (Array.isArray(raw?.bars)) {
    list = raw.bars;
  }

  const bars: WebullBarItem[] = [];
  for (const item of list) {
    const open = parseFloat(item.open ?? item.o ?? '0');
    const high = parseFloat(item.high ?? item.h ?? '0');
    const low = parseFloat(item.low ?? item.l ?? '0');
    const close = parseFloat(item.close ?? item.c ?? '0');
    const volume = parseFloat(item.volume ?? item.v ?? '0');
    if (high > 0 && close > 0) {
      const rawTime = item.time ?? item.t ?? '';
      bars.push({
        time: String(rawTime),
        timestampMs: parseBarTimestampMs(rawTime),
        open: open > 0 ? open : close,
        high,
        low: low > 0 ? low : close,
        close,
        volume: Number.isFinite(volume) ? volume : 0,
      });
    }
  }

  bars.sort((a, b) => a.timestampMs - b.timestampMs);
  return bars;
}

/**
 * แหล่งสำรอง: ดึงแท่งเทียน 1 นาที รวม Pre-Market & After-Hours จาก Yahoo Finance Chart API (ฟรี ไม่มีโควต้า Webull)
 * 
 * @param symbol - รหัสย่อหุ้น เช่น LVWR, IMCC
 * @returns Promise<WebullBarItem[]> รายการแท่งเทียน 1 นาทีเรียงจากเก่าไปใหม่
 */
async function fetchBarsFromYahoo(symbol: string): Promise<WebullBarItem[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=1m&range=2d&includePrePost=true`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  });
  if (!res.ok) return [];

  const json: any = await res.json();
  const result = json?.chart?.result?.[0];
  const timestamps: number[] = Array.isArray(result?.timestamp) ? result.timestamp : [];
  const quote = result?.indicators?.quote?.[0];
  if (!quote || timestamps.length === 0) return [];

  const bars: WebullBarItem[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const tsSec = timestamps[i];
    const open = Number(quote.open?.[i] ?? 0);
    const high = Number(quote.high?.[i] ?? 0);
    const low = Number(quote.low?.[i] ?? 0);
    const close = Number(quote.close?.[i] ?? 0);
    const volume = Number(quote.volume?.[i] ?? 0);
    if (high > 0 && close > 0) {
      const tsMs = tsSec * 1000;
      bars.push({
        time: new Date(tsMs).toISOString(),
        timestampMs: tsMs,
        open: open > 0 ? open : close,
        high,
        low: low > 0 ? low : close,
        close,
        volume: Number.isFinite(volume) ? volume : 0,
      });
    }
  }

  bars.sort((a, b) => a.timestampMs - b.timestampMs);
  return bars;
}

/**
 * ดึงข้อมูลแท่งเทียน 1 นาที แบบ 2 ชั้น (Webull OpenAPI หลัก -> Yahoo Finance Extended-Hours สำรอง)
 * พร้อมกรองเฉพาะแท่งเทียนตั้งแต่จุดเริ่มต้นรอบตลาดปัจจุบัน (AF ก่อนหน้า -> PM -> ตลาดเปิด)
 * 
 * @param symbol - รหัสย่อหุ้น เช่น LVWR, IMCC
 * @param count - จำนวนแท่งเทียน 1 นาทีที่ต้องการ
 * @returns Promise<{ bars: WebullBarItem[]; source: 'Webull' | 'Yahoo' }>
 */
async function fetchBarsDirect(
  symbol: string,
  count = 960
): Promise<{ bars: WebullBarItem[]; source: 'Webull' | 'Yahoo' }> {
  const cycleStartMs = getCurrentTradingCycleStartMs();
  let bars: WebullBarItem[] = [];
  let source: 'Webull' | 'Yahoo' = 'Webull';

  try {
    bars = await fetchBarsFromWebull(symbol, count);
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.includes('429') || msg.toLowerCase().includes('rate limit')) {
      throw err;
    }
    bars = [];
  }

  // หาก Webull ไม่มีสิทธิ์ดึง bars หรือได้ข้อมูลน้อยผิดปกติ ให้สลับไปใช้ Yahoo Finance Extended-Hours ทันที
  if (bars.length < 5) {
    const yahooBars = await fetchBarsFromYahoo(symbol);
    if (yahooBars.length > bars.length) {
      bars = yahooBars;
      source = 'Yahoo';
    }
  }

  const cycleBars = bars.filter((b) => !b.timestampMs || b.timestampMs >= cycleStartMs);
  return {
    bars: cycleBars.length > 0 ? cycleBars : bars.slice(-count),
    source,
  };
}

/**
 * Main Handler สำหรับ Vercel Serverless Function: /api/webull/bars
 * 
 * @param req - HTTP Request object
 * @param res - HTTP Response object
 */
export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const symbol = (req.query?.symbol || '').toString().trim().toUpperCase();
  const count = Math.min(1200, Math.max(30, parseInt((req.query?.count || '960').toString(), 10) || 960));

  if (!symbol) {
    return res.status(400).json({ success: false, bars: [], message: 'Missing symbol parameter' });
  }

  try {
    const { bars, source } = await fetchBarsDirect(symbol, count);
    return res.status(200).json({
      success: true,
      symbol,
      source,
      count: bars.length,
      bars,
    });
  } catch (err: any) {
    const message = err?.message || 'Failed to fetch Webull intraday bars';
    if (message.includes('429') || message.toLowerCase().includes('rate limit')) {
      return res.status(429).json({ success: false, bars: [], message });
    }
    if (message.includes('401') || message.toLowerCase().includes('token')) {
      return res.status(401).json({ success: false, bars: [], message });
    }
    return res.status(200).json({
      success: false,
      symbol,
      count: 0,
      bars: [],
      message,
    });
  }
}

