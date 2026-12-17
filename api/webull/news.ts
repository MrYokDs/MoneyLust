/**
 * Vercel Serverless Function: api/webull/news.ts
 * Proxy ดึงข่าวหุ้นล่าสุดจาก Webull OpenAPI (/market-data/news/search/list)
 * ใช้สำหรับให้บอทวิเคราะห์ว่าเป็นข่าวดี (GOOD), ข่าวเก็งกำไร (SPECULATIVE) หรือข่าวร้าย (BAD)
 */

import { executeWebullRequest } from '../_webullCore.js';

export interface WebullNewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  publishedAt: string;
  publishedTimestamp: number;
  sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
}

/**
 * แปลงค่า sentiment จาก Webull API เป็นรูปแบบมาตรฐาน
 * 
 * @param raw - ค่า sentiment ดิบจาก Webull (อาจเป็นตัวเลขหรือสตริง)
 * @returns 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL'
 */
function normalizeSentiment(raw: any): 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' {
  const s = String(raw || '').toUpperCase();
  if (s.includes('POS') || s.includes('BULL') || s === '1') return 'POSITIVE';
  if (s.includes('NEG') || s.includes('BEAR') || s === '-1') return 'NEGATIVE';
  return 'NEUTRAL';
}

/**
 * แปลงเวลาเผยแพร่ข่าวให้เป็น Unix Timestamp (วินาที)
 * 
 * @param rawTime - ค่าเวลาจาก Webull API (ISO string หรือ timestamp)
 * @returns Unix timestamp หน่วยวินาที
 */
function parsePublishSeconds(rawTime: any): number {
  if (!rawTime) return 0;
  if (typeof rawTime === 'number') {
    return rawTime > 1e12 ? Math.floor(rawTime / 1000) : Math.floor(rawTime);
  }
  const num = Number(rawTime);
  if (Number.isFinite(num) && num > 0) {
    return num > 1e12 ? Math.floor(num / 1000) : Math.floor(num);
  }
  const parsed = Date.parse(String(rawTime));
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : 0;
}

/**
 * ดึงข่าวหุ้นรายตัวจาก Webull OpenAPI
 * 
 * @param symbol - รหัสย่อหุ้น เช่น LVWR, NVDA
 * @param pageSize - จำนวนข่าวสูงสุดที่ต้องการดึง
 * @returns Promise<WebullNewsItem[]> รายการข่าวล่าสุดจาก Webull
 */
async function fetchWebullNewsDirect(symbol: string, pageSize = 8): Promise<WebullNewsItem[]> {
  const raw = await executeWebullRequest<any>({
    method: 'GET',
    uri: '/market-data/news/search/list',
    queries: {
      keyword: symbol,
      page_size: String(pageSize),
    },
  });

  const list: any[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.data)
    ? raw.data
    : Array.isArray(raw?.items)
    ? raw.items
    : [];

  return list
    .map((item, idx) => {
      const title = String(item?.title || item?.headline || '').trim();
      const publishedRaw = item?.news_time || item?.publish_time || item?.published_at || '';
      return {
        id: String(item?.id || item?.news_id || `${symbol}-${idx}`),
        title,
        summary: String(item?.summary || item?.brief || '').trim(),
        source: String(item?.source_name || item?.source || 'Webull'),
        publishedAt: String(publishedRaw),
        publishedTimestamp: parsePublishSeconds(publishedRaw),
        sentiment: normalizeSentiment(item?.sentiment || item?.sentiment_label),
      };
    })
    .filter((n) => n.title.length > 0);
}

/**
 * Main Handler สำหรับ Vercel Serverless Function: /api/webull/news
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
  if (!symbol) {
    return res.status(400).json({ success: false, items: [], message: 'Missing symbol parameter' });
  }

  try {
    const items = await fetchWebullNewsDirect(symbol, 8);
    return res.status(200).json({
      success: true,
      source: 'Webull',
      symbol,
      count: items.length,
      items,
    });
  } catch (err: any) {
    const message = err?.message || 'Failed to fetch Webull news';
    if (message.includes('401') || message.toLowerCase().includes('token')) {
      return res.status(401).json({ success: false, items: [], message });
    }
    return res.status(200).json({
      success: false,
      source: 'Webull',
      symbol,
      count: 0,
      items: [],
      message,
    });
  }
}

