/**
 * Utility: webullService.ts
 * ให้บริการดึงข้อมูลราคาหุ้นและสถิติตลาดแบบ Real-Time จาก Webull Open API
 * ทำงานผ่าน Serverless Proxy (/api/webull/quote) เพื่อความปลอดภัยสูงสุด (ไม่เปิดเผย App Secret บน Browser)
 */

import { WebullRealTimeQuote } from '../pages/StockPlanner/types';
import { emitTokenExpiredEvent } from './webullTokenService';

export interface WebullQuoteData {
  success: boolean;
  data: WebullRealTimeQuote | null;
  message?: string;
  isRateLimited?: boolean;
}

/** แคช Quote รายตัวไว้ 10 วินาที เพื่อป้องกันการยิง API ถี่เกินไปเมื่อตั้งรอบสแกนทุก 2 วินาที */
const QUOTE_CACHE_TTL_MS = 10_000;
const stockQuoteCache = new Map<string, { expiresAt: number; data: WebullQuoteData }>();
/** ป้องกันการยิง Quote ซ้ำซ้อนเมื่อมีหลายจุดเรียกหุ้นตัวเดียวกันพร้อมกัน (In-Flight Deduplication) */
const inFlightQuoteRequests = new Map<string, Promise<WebullQuoteData>>();

/** เพดานเตือนล่วงหน้า (Soft Rate Limit) สำหรับการยิง Webull API จริงในรอบ 60 วินาที (เว้นโควตาสำรองไว้ป้องกัน 429) */
export const WEBULL_SOFT_RATE_LIMIT_PER_MIN = 50;
const RATE_WINDOW_MS = 60_000;
const recentWebullCallTimestamps: number[] = [];

/**
 * บันทึกเวลาการยิง Webull API จริง 1 ครั้ง (ไม่นับรอบที่ได้จากแคช) เพื่อใช้คำนวณความหนาแน่นต่อนาที
 *
 * @returns void
 */
const recordOutboundWebullCall = (): void => {
  const now = Date.now();
  recentWebullCallTimestamps.push(now);
  while (recentWebullCallTimestamps.length > 0 && now - recentWebullCallTimestamps[0] > RATE_WINDOW_MS) {
    recentWebullCallTimestamps.shift();
  }
};

export interface WebullApiRateStatus {
  /** จำนวนครั้งที่ยิง Webull API จริงในรอบ 60 วินาทีล่าสุด */
  callsLast60s: number;
  /** เพดานเตือนล่วงหน้าต่อนาทีก่อนชะลออัตโนมัติ */
  softLimitPerMin: number;
  /** true หากจำนวนการยิงเข้าใกล้ขีดจำกัดและควรพักคูลดาวน์สั้น */
  isNearLimit: boolean;
  /** จำนวนวินาทีที่แนะนำให้พักคูลดาวน์สั้นเพื่อให้โควตาในรอบ 60 วินาทีคลายตัว */
  suggestedPauseSec: number;
}

/**
 * ตรวจสอบสถานะความถี่การยิง Webull API จริงในรอบ 60 วินาทีล่าสุด
 * เพื่อแจ้งเตือนใน Log และชะลอการทำงานชั่วคราวก่อนชน HTTP 429
 *
 * @returns WebullApiRateStatus สถานะจำนวนการยิงและเวลาพักที่แนะนำ
 */
export const getWebullApiRateStatus = (): WebullApiRateStatus => {
  const now = Date.now();
  while (recentWebullCallTimestamps.length > 0 && now - recentWebullCallTimestamps[0] > RATE_WINDOW_MS) {
    recentWebullCallTimestamps.shift();
  }
  const callsLast60s = recentWebullCallTimestamps.length;
  const isNearLimit = callsLast60s >= WEBULL_SOFT_RATE_LIMIT_PER_MIN;
  let suggestedPauseSec = 0;
  if (isNearLimit && recentWebullCallTimestamps.length > 0) {
    const oldestRemainMs = Math.max(0, RATE_WINDOW_MS - (now - recentWebullCallTimestamps[0]));
    suggestedPauseSec = Math.min(20, Math.max(6, Math.ceil(oldestRemainMs / 1000)));
  }
  return {
    callsLast60s,
    softLimitPerMin: WEBULL_SOFT_RATE_LIMIT_PER_MIN,
    isNearLimit,
    suggestedPauseSec,
  };
};

/**
 * ดึงข้อมูลราคาหุ้น Real-time และสถานะตลาดจาก Webull Open API ผ่าน Serverless Proxy
 * พร้อมแคช 10 วินาทีต่อหุ้นเพื่อคุมโควตา API และ Vercel Serverless Invocations
 * 
 * @param symbol - รหัสย่อหุ้น เช่น AAPL, NVDA, TSLA
 * @returns Promise<WebullQuoteData> ผลลัพธ์ Snapshot ราคาหุ้น สถิติการซื้อขาย และเวลาอัปเดต
 */
export const fetchWebullStockQuote = async (symbol: string): Promise<WebullQuoteData> => {
  const cleanSymbol = symbol.trim().toUpperCase();
  if (!cleanSymbol) {
    return {
      success: false,
      data: null,
      message: 'ไม่ได้ระบุรหัสหุ้น',
    };
  }

  const cached = stockQuoteCache.get(cleanSymbol);
  if (cached && cached.expiresAt > Date.now() && cached.data.success && cached.data.data) {
    return cached.data;
  }

  const existingInFlight = inFlightQuoteRequests.get(cleanSymbol);
  if (existingInFlight) {
    return existingInFlight;
  }

  const requestPromise = (async (): Promise<WebullQuoteData> => {
    try {
      recordOutboundWebullCall();
      const response = await fetch(`/api/webull/quote?symbol=${encodeURIComponent(cleanSymbol)}`);
      if (response.status === 401) {
        emitTokenExpiredEvent();
        return {
          success: false,
          data: null,
          message: 'Webull Access Token หมดอายุ กรุณาขอ Token ใหม่',
        };
      }
      if (response.status === 429) {
        return {
          success: false,
          data: null,
          isRateLimited: true,
          message: 'ถึงขีดจำกัด Rate Limit (429) ของ Webull API',
        };
      }
      if (!response.ok) {
        return {
          success: false,
          data: null,
          message: `HTTP Error ${response.status}`,
        };
      }
      const result: WebullQuoteData = await response.json();
      if (!result.success && result.message && result.message.toLowerCase().includes('token')) {
        emitTokenExpiredEvent(result.message);
      }
      if (result.success && result.data) {
        stockQuoteCache.set(cleanSymbol, { expiresAt: Date.now() + QUOTE_CACHE_TTL_MS, data: result });
      }
      return result;
    } catch (error: any) {
      return {
        success: false,
        data: null,
        message: error.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ Webull Proxy',
      };
    } finally {
      inFlightQuoteRequests.delete(cleanSymbol);
    }
  })();

  inFlightQuoteRequests.set(cleanSymbol, requestPromise);
  return requestPromise;
};

export interface ScreenerStockItem {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCap: number;
  sparkline: number[];
}

export interface ScreenerResponse {
  success: boolean;
  source: string;
  direction: 'gainers' | 'losers';
  period: string;
  count: number;
  data: ScreenerStockItem[];
  message?: string;
  isRateLimited?: boolean;
}

/**
 * ดึงข้อมูลการจัดอันดับหุ้น Top Gainers หรือ Top Losers ตามช่วงเวลาที่เลือก
 * 
 * @param direction - 'gainers' (หุ้นขึ้นสูงสุด) หรือ 'losers' (หุ้นลงต่ำสุด)
 * @param period - ช่วงเวลา เช่น 'preMarket', 'afterHours', '5m', '1d', '5d', '1m', '3m', '52w'
 * @returns Promise<ScreenerResponse> รายการหุ้นพร้อมสถิติและ Sparkline
 */
export const fetchWebullScreener = async (
  direction: 'gainers' | 'losers' = 'gainers',
  period: string = 'preMarket'
): Promise<ScreenerResponse> => {
  const dirParam = direction === 'gainers' ? 'DESC' : 'ASC';

  try {
    recordOutboundWebullCall();
    const res = await fetch(`/api/webull/screener?direction=${dirParam}&period=${encodeURIComponent(period)}`);
    if (res.status === 401) {
      emitTokenExpiredEvent();
      return {
        success: false,
        source: 'Webull',
        direction,
        period,
        count: 0,
        data: [],
        message: 'Webull Access Token หมดอายุ กรุณาขอ Token ใหม่',
      };
    }
    if (res.status === 429) {
      return {
        success: false,
        source: 'Webull',
        direction,
        period,
        count: 0,
        data: [],
        isRateLimited: true,
        message: 'ถึงขีดจำกัด Rate Limit (429) ของ Webull API',
      };
    }
    if (!res.ok) {
      return {
        success: false,
        source: 'local_fallback',
        direction,
        period,
        count: 0,
        data: [],
        message: `HTTP Error ${res.status}`,
      };
    }
    const json: ScreenerResponse = await res.json();
    if (!json.success && json.message && json.message.toLowerCase().includes('token')) {
      emitTokenExpiredEvent(json.message);
    }
    return json;
  } catch (err: any) {
    return {
      success: false,
      source: 'local_fallback',
      direction,
      period,
      count: 0,
      data: [],
      message: err.message || 'Network error',
    };
  }
};

export interface WebullBarItem {
  time: string;
  timestampMs?: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface WebullBarsResponse {
  success: boolean;
  symbol: string;
  count: number;
  bars: WebullBarItem[];
  message?: string;
  isRateLimited?: boolean;
}

/** แคชแท่งเทียน 1 นาทีไว้ 55 วินาทีต่อหุ้น (หรือขยายเป็น 10 นาทีเมื่อได้รับ Tick สดจาก MQTT เพื่อประกอบแท่งเทียนสดในเครื่อง) */
const BARS_CACHE_TTL_MS = 55_000;
const BARS_MQTT_EXTENDED_TTL_MS = 10 * 60_000;
const BARS_MQTT_FRESH_WINDOW_MS = 65_000;
const intradayBarsCache = new Map<
  string,
  { expiresAt: number; lastMqttTickMs?: number; data: WebullBarsResponse }
>();
/** ป้องกันการยิง Bars ซ้ำซ้อนเมื่อมีหลายจุดเรียกหุ้นตัวเดียวกันพร้อมกัน (In-Flight Deduplication) */
const inFlightBarsRequests = new Map<string, Promise<WebullBarsResponse>>();

/**
 * อัปเดตแท่งเทียน 1 นาที (OHLC) ในแคชแบบสดๆ ระดับเสี้ยววินาทีจากท่อ Webull MQTT Streaming
 * ช่วยให้ยอดวัน/ยอด 30 นาที/แท่งล่าสุดสดใหม่ทุก Tick โดยไม่ต้องยิง REST /api/webull/bars ซ้ำทุก 55 วินาที
 *
 * @param symbol - รหัสย่อหุ้น เช่น AAPL, NVDA
 * @param price - ราคาสดล่าสุดจาก MQTT (USD)
 * @param volume - ปริมาณซื้อขายล่าสุดจาก MQTT
 * @param timestampMs - เวลาของ Tick (Unix ms)
 * @returns void
 */
export const applyMqttTickToIntradayBarsCache = (
  symbol: string,
  price: number,
  volume: number = 0,
  timestampMs: number = Date.now()
): void => {
  const cleanSymbol = symbol.trim().toUpperCase();
  if (!cleanSymbol || !Number.isFinite(price) || price <= 0) return;

  const entry = intradayBarsCache.get(cleanSymbol);
  if (!entry || !entry.data.success || entry.data.bars.length === 0) return;

  const bars = entry.data.bars;
  const minuteBucketMs = Math.floor(timestampMs / 60_000) * 60_000;
  const lastBar = bars[bars.length - 1];
  const lastBarBucketMs = lastBar.timestampMs
    ? Math.floor(lastBar.timestampMs / 60_000) * 60_000
    : 0;

  if (lastBarBucketMs === minuteBucketMs) {
    lastBar.high = Math.max(lastBar.high, price);
    lastBar.low = Math.min(lastBar.low, price);
    lastBar.close = price;
    if (volume > 0) {
      lastBar.volume = Math.max(lastBar.volume, volume);
    }
  } else if (minuteBucketMs > lastBarBucketMs) {
    bars.push({
      time: new Date(minuteBucketMs).toISOString(),
      timestampMs: minuteBucketMs,
      open: price,
      high: price,
      low: price,
      close: price,
      volume: volume > 0 ? volume : 0,
    });
    if (bars.length > 1200) {
      bars.shift();
    }
    entry.data.count = bars.length;
  }

  const now = Date.now();
  entry.lastMqttTickMs = now;
  entry.expiresAt = Math.max(entry.expiresAt, now + BARS_MQTT_EXTENDED_TTL_MS);
};

/**
 * ดึงข้อมูลแท่งเทียน 1 นาที (1m Bars รวม After-Hours, Pre-Market และเวลาปกติ) จาก Webull OpenAPI / Yahoo สำรอง
 * - หากได้รับ Tick สดจาก MQTT อย่างต่อเนื่อง จะใช้แท่งเทียนที่ประกอบสดในเครื่อง (ขยายแคช 10 นาที ลด REST ลง ~85%)
 * - หากไม่มี MQTT จะใช้แคชมาตรฐาน 55 วินาทีต่อหุ้น
 * 
 * @param symbol - รหัสย่อหุ้น เช่น LVWR, NVDA
 * @param count - จำนวนแท่งเทียน 1 นาที (ค่าเริ่มต้น 240 แท่ง)
 * @returns Promise<WebullBarsResponse> รายการแท่งเทียน 1 นาที
 */
export const fetchWebullIntradayBars = async (
  symbol: string,
  count: number = 240
): Promise<WebullBarsResponse> => {
  const cleanSymbol = symbol.trim().toUpperCase();
  if (!cleanSymbol) {
    return { success: false, symbol: '', count: 0, bars: [], message: 'ไม่ได้ระบุรหัสหุ้น' };
  }

  const now = Date.now();
  const cached = intradayBarsCache.get(cleanSymbol);
  if (cached && cached.data.success && cached.data.bars.length > 0) {
    const isMqttStillFresh =
      cached.lastMqttTickMs !== undefined && now - cached.lastMqttTickMs <= BARS_MQTT_FRESH_WINDOW_MS;
    const isStandardCacheValid = cached.lastMqttTickMs === undefined && cached.expiresAt > now;
    if ((isMqttStillFresh && cached.expiresAt > now) || isStandardCacheValid) {
      return cached.data;
    }
  }

  const existingInFlight = inFlightBarsRequests.get(cleanSymbol);
  if (existingInFlight) {
    return existingInFlight;
  }

  const requestPromise = (async (): Promise<WebullBarsResponse> => {
    try {
      recordOutboundWebullCall();
      const res = await fetch(
        `/api/webull/bars?symbol=${encodeURIComponent(cleanSymbol)}&count=${count}`
      );
      if (res.status === 401) {
        emitTokenExpiredEvent();
        return { success: false, symbol: cleanSymbol, count: 0, bars: [], message: 'Webull Token หมดอายุ' };
      }
      if (res.status === 429) {
        return {
          success: false,
          symbol: cleanSymbol,
          count: 0,
          bars: [],
          isRateLimited: true,
          message: 'ถึงขีดจำกัด Rate Limit (429) ของ Webull API',
        };
      }
      if (!res.ok) {
        return { success: false, symbol: cleanSymbol, count: 0, bars: [], message: `HTTP Error ${res.status}` };
      }
      const parsed = (await res.json()) as WebullBarsResponse;
      if (parsed.success && Array.isArray(parsed.bars) && parsed.bars.length > 0) {
        intradayBarsCache.set(cleanSymbol, { expiresAt: Date.now() + BARS_CACHE_TTL_MS, data: parsed });
      }
      return parsed;
    } catch (err: any) {
      return { success: false, symbol: cleanSymbol, count: 0, bars: [], message: err.message || 'Network error' };
    } finally {
      inFlightBarsRequests.delete(cleanSymbol);
    }
  })();

  inFlightBarsRequests.set(cleanSymbol, requestPromise);
  return requestPromise;
};

export interface WebullNewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  publishedAt: string;
  publishedTimestamp: number;
  sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
}

export interface WebullNewsResponse {
  success: boolean;
  source: string;
  symbol: string;
  count: number;
  items: WebullNewsItem[];
  message?: string;
}

/**
 * ดึงข่าวล่าสุดของหุ้นรายตัวจาก Webull OpenAPI ผ่าน Serverless Proxy (/api/webull/news)
 * 
 * @param symbol - รหัสย่อหุ้น เช่น LVWR, NVDA
 * @returns Promise<WebullNewsResponse> รายการข่าวล่าสุดพร้อมค่า Sentiment
 */
export const fetchWebullStockNews = async (symbol: string): Promise<WebullNewsResponse> => {
  const cleanSymbol = symbol.trim().toUpperCase();
  if (!cleanSymbol) {
    return { success: false, source: 'Webull', symbol: '', count: 0, items: [], message: 'ไม่ได้ระบุรหัสหุ้น' };
  }

  try {
    recordOutboundWebullCall();
    const res = await fetch(`/api/webull/news?symbol=${encodeURIComponent(cleanSymbol)}`);
    if (res.status === 401) {
      emitTokenExpiredEvent();
      return { success: false, source: 'Webull', symbol: cleanSymbol, count: 0, items: [], message: 'Webull Token หมดอายุ' };
    }
    if (!res.ok) {
      return { success: false, source: 'Webull', symbol: cleanSymbol, count: 0, items: [], message: `HTTP Error ${res.status}` };
    }
    return (await res.json()) as WebullNewsResponse;
  } catch (err: any) {
    return { success: false, source: 'Webull', symbol: cleanSymbol, count: 0, items: [], message: err.message || 'Network error' };
  }
};

