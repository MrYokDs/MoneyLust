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
 * ดึงข้อมูลแท่งเทียน 1 นาที ย้อนหลังจาก Webull OpenAPI (รวม Extended Hours ครอบคลุม AF + PM + ตลาดเปิด)
 * 
 * @param symbol - รหัสย่อหุ้น เช่น LVWR, NVDA
 * @param count - จำนวนแท่งเทียน 1 นาทีที่ต้องการดึง (ค่าเริ่มต้น 960 แท่ง = 16 ชม. ครอบคลุม AF ก่อนหน้า + PM + ตลาดเปิด)
 * @returns Promise<WebullBarItem[]> รายการแท่งเทียนเรียงจากเก่าไปใหม่
 */
async function fetchBarsDirect(symbol: string, count = 960): Promise<WebullBarItem[]> {
  const raw = await executeWebullRequest<any>({
    method: 'GET',
    uri: '/market-data/stocks/bars',
    queries: {
      symbol,
      category: 'US_STOCK',
      timespan: 'M1',
      count: String(count),
      extend_hour_required: 'true',
      real_time_required: 'true',
    },
  });

  const list: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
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

  // เรียงแท่งเทียนจากเก่าไปใหม่เสมอ และกรองเฉพาะช่วง 24 ชม. ล่าสุด (ครอบคลุม AF ก่อนหน้า -> PM -> ตลาดเปิดวันนี้)
  bars.sort((a, b) => a.timestampMs - b.timestampMs);
  const cutoff24hMs = Date.now() - 24 * 3600_000;
  const recentBars = bars.filter((b) => !b.timestampMs || b.timestampMs >= cutoff24hMs);
  return recentBars.length > 0 ? recentBars : bars;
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
    const bars = await fetchBarsDirect(symbol, count);
    return res.status(200).json({
      success: true,
      symbol,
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

