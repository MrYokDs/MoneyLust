/**
 * Utility: botRemoteSync.ts
 * จัดการการซิงค์สถานะบอทเทรดจำลองข้ามอุปกรณ์ (คอมพิวเตอร์ <-> มือถือ) ผ่าน GitHub Gist เดิมของผู้ใช้
 * - แยกเก็บในไฟล์เฉพาะ moneylust_bot_state.json บน Gist เดิม (ไม่ชนกับแผน/พอร์ตจริงใน moneylust_data.json)
 * - รองรับ Single-Runner Lock + Heartbeat: มีเพียงเครื่องหลักเครื่องเดียวที่ยิง Webull API ส่วนเครื่องรองอ่านจาก GitHub เท่านั้น
 * - รองรับ Remote Start/Stop: เครื่องรองส่งคำสั่งเปิด/หยุดไปให้เครื่องหลักทำตามภายใน ~15 วินาทีโดยไม่แย่งเป็นเครื่องหลัก
 */

import dayjs from 'dayjs';
import { getGistSyncConfig } from './githubGistSync';
import { APP_VERSION } from './version';
import { BotConfig, BotLogEntry, PaperAccountState, PaperTradeRecord, PendingBuyOrder } from '../pages/TradingBot/types';

const BOT_REMOTE_FILENAME = 'moneylust_bot_state.json';
const BOT_VERSION_HISTORY_FILENAME = 'moneylust_bot_version_history.json';
const WEBULL_CAPITAL_LEDGER_FILENAME = 'moneylust_webull_real_ledger.json';
const STORAGE_VERSION_HISTORY_CACHE_KEY = 'moneylust_bot_version_history_cache';
const STORAGE_WEBULL_LEDGER_KEY = 'moneylust_webull_real_capital_ledger';
const STORAGE_DEVICE_ID_KEY = 'moneylust_bot_device_id';

/** ระยะเวลาที่ถือว่าเครื่องหลักยังออนไลน์อยู่ (90 วินาที — เครื่องหลักส่ง Heartbeat ทุก ~30 วิ) */
export const RUNNER_ONLINE_TIMEOUT_MS = 90_000;

export interface BotRemoteSyncState {
  version: 1;
  /** สวิตช์คำสั่งควบคุมบอท (true = ต้องการให้รัน, false = ต้องการให้หยุด) */
  desiredRunning: boolean;
  /** รหัสเครื่องที่เป็นเครื่องหลัก (Primary Runner) */
  runnerDeviceId: string;
  /** ชื่ออุปกรณ์เครื่องหลัก เช่น Desktop (Windows) */
  runnerDeviceLabel: string;
  /** เวลาล่าสุดที่เครื่องหลักออนไลน์เปิดหน้า /bot อยู่ (Unix ms) */
  runnerOnlineAtMs: number;
  /** เวลาล่าสุดที่มีการกดสั่งควบคุมเปิด/หยุดหรือสลับเครื่องหลัก (Unix ms) */
  controlUpdatedAtMs: number;
  /** ชื่ออุปกรณ์ที่กดสั่งควบคุมล่าสุด */
  controlUpdatedBy: string;
  /** เวลาสแกนล่าสุดของเครื่องหลัก */
  lastScanTime: string | null;
  /** ค่าตั้งค่าบอทล่าสุด */
  config: BotConfig;
  /** สถานะพอร์ตจำลอง หุ้นที่ถือ และประวัติเทรด */
  account: PaperAccountState;
  /** Activity Log ล่าสุด (จำกัด 150 บรรทัดเพื่อความรวดเร็วในการซิงค์) */
  logs: BotLogEntry[];
  /** คำสั่งตั้งรอ Buy Limit (ถ้ามี) */
  pendingBuyOrder: PendingBuyOrder | null;
  /** เวลาที่อัปโหลดข้อมูลล่าสุด (Unix ms) */
  pushedAtMs: number;
}

/**
 * ตรวจสอบว่าอุปกรณ์นี้กำลังรันอยู่บน Localhost (คอมพิวเตอร์เครื่องหลักที่บ้าน) หรือไม่
 * กฎเครื่องหลัก: เฉพาะเครื่องที่รัน localhost / 127.0.0.1 เท่านั้นที่เป็นเครื่องหลัก (Runner) และเชื่อมต่อ MQTT ระดับเสี้ยววินาทีได้
 * ส่วนการเปิดผ่านเว็บภายนอก (Vercel / มือถือ) จะเป็นโหมดรีโมตเท่านั้นและไม่สามารถสั่งเปิดบอทได้หากเครื่องหลักดับอยู่
 *
 * @returns boolean true หากเป็น Localhost
 */
export const isLocalhostRunnerHost = (): boolean => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
};

/**
 * สร้างหรือดึงรหัสประจำอุปกรณ์ (Device ID) ถาวรจาก LocalStorage
 * 
 * @returns string รหัสประจำอุปกรณ์นี้
 */
export const getOrCreateDeviceId = (): string => {
  try {
    const existing = localStorage.getItem(STORAGE_DEVICE_ID_KEY);
    if (existing && existing.trim()) return existing.trim();
    const newId = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(STORAGE_DEVICE_ID_KEY, newId);
    return newId;
  } catch {
    return `dev-${Date.now().toString(36)}`;
  }
};

/**
 * ระบุชื่ออุปกรณ์อ่านง่ายสำหรับแสดงบนหน้าเว็บ (เช่น Desktop (Windows), Mobile (iPhone), Mobile (Android))
 * 
 * @returns string ชื่ออุปกรณ์
 */
export const getCurrentDeviceLabel = (): string => {
  if (typeof navigator === 'undefined') return 'Desktop';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'Mobile (iOS)';
  if (/Android/i.test(ua)) return 'Mobile (Android)';
  if (/Windows/i.test(ua)) return 'Desktop (Windows)';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Desktop (Mac)';
  return 'Browser Device';
};

/**
 * ตรวจสอบว่ามีการเชื่อมต่อ GitHub Gist Sync พร้อมใช้งานสำหรับซิงค์บอทข้ามเครื่องหรือไม่
 * 
 * @returns boolean true หากตั้งค่า Token และ Gist ID ครบถ้วนแล้ว
 */
export const isBotRemoteSyncConfigured = (): boolean => {
  const { token, gistId } = getGistSyncConfig();
  return Boolean(token && gistId);
};

/**
 * ตรวจสอบว่ามีเครื่องอื่นกำลังออนไลน์ทำหน้าที่เป็น "เครื่องหลัก (Primary Runner)" อยู่หรือไม่
 * 
 * @param state - สถานะบอทล่าสุดที่ดึงจาก GitHub Gist
 * @param myDeviceId - รหัสอุปกรณ์ปัจจุบัน
 * @returns boolean true หากมีเครื่องอื่นออนไลน์เป็นเครื่องหลักอยู่ภายใน 90 วินาทีล่าสุด
 */
export const isAnotherRunnerOnline = (
  state: BotRemoteSyncState | null,
  myDeviceId: string
): boolean => {
  if (!state || !state.runnerDeviceId) return false;
  if (state.runnerDeviceId === myDeviceId) return false;
  return Date.now() - (state.runnerOnlineAtMs || 0) <= RUNNER_ONLINE_TIMEOUT_MS;
};

/**
 * ดึงสถานะบอทล่าสุด (moneylust_bot_state.json) จาก GitHub Gist แบบไม่ติดแคช (cache: 'no-store' + ?_t=)
 * 
 * @returns Promise<{ success: boolean; state: BotRemoteSyncState | null; updatedAt: string | null }>
 */
export const fetchBotRemoteState = async (): Promise<{
  success: boolean;
  state: BotRemoteSyncState | null;
  updatedAt: string | null;
}> => {
  const { token, gistId } = getGistSyncConfig();
  if (!token || !gistId) {
    return { success: false, state: null, updatedAt: null };
  }

  try {
    const res = await fetch(`https://api.github.com/gists/${gistId}?_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    });

    if (!res.ok) {
      return { success: false, state: null, updatedAt: null };
    }

    const gistData = await res.json();
    const fileObj = gistData?.files?.[BOT_REMOTE_FILENAME];
    if (!fileObj) {
      return { success: true, state: null, updatedAt: gistData?.updated_at || null };
    }

    let rawContent: string = typeof fileObj.content === 'string' ? fileObj.content : '';
    if (fileObj.truncated && fileObj.raw_url) {
      const rawRes = await fetch(`${fileObj.raw_url}${fileObj.raw_url.includes('?') ? '&' : '?'}_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (rawRes.ok) {
        rawContent = await rawRes.text();
      }
    }

    if (!rawContent) {
      return { success: true, state: null, updatedAt: gistData?.updated_at || null };
    }

    const parsed = JSON.parse(rawContent) as BotRemoteSyncState;
    if (!parsed || typeof parsed !== 'object' || !parsed.account) {
      return { success: true, state: null, updatedAt: gistData?.updated_at || null };
    }

    return {
      success: true,
      state: parsed,
      updatedAt: gistData?.updated_at || null,
    };
  } catch {
    return { success: false, state: null, updatedAt: null };
  }
};

/**
 * อัปโหลดสถานะบอทล่าสุด (moneylust_bot_state.json) ขึ้น GitHub Gist เดิม (ไม่กระทบไฟล์แผน/พอร์ตจริง)
 * 
 * @param state - วัตถุ BotRemoteSyncState ที่ต้องการอัปโหลด
 * @returns Promise<{ success: boolean; updatedAt: string | null }>
 */
export const pushBotRemoteState = async (
  state: BotRemoteSyncState
): Promise<{ success: boolean; updatedAt: string | null }> => {
  const { token, gistId } = getGistSyncConfig();
  if (!token || !gistId) {
    return { success: false, updatedAt: null };
  }

  try {
    const compactState: BotRemoteSyncState = {
      ...state,
      logs: Array.isArray(state.logs) ? state.logs.slice(0, 150) : [],
      pushedAtMs: Date.now(),
    };

    const res = await fetch(`https://api.github.com/gists/${gistId}`, {
      method: 'PATCH',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        files: {
          [BOT_REMOTE_FILENAME]: {
            content: JSON.stringify(compactState),
          },
        },
      }),
    });

    if (!res.ok) {
      return { success: false, updatedAt: null };
    }

    const updated = await res.json();
    return { success: true, updatedAt: updated?.updated_at || null };
  } catch {
    return { success: false, updatedAt: null };
  }
};

export interface BotVersionSnapshot {
  id: string;
  /** เวอร์ชันของกฎบอท เช่น v1.32.0 */
  botVersion: string;
  /** วันที่และเวลาที่บันทึก (DD/MM/YYYY HH:mm) */
  savedAt: string;
  /** Unix timestamp (ms) */
  savedAtMs: number;
  /** ชื่ออุปกรณ์ที่กดบันทึก */
  savedBy: string;
  /** บันทึกย่อของรอบทดสอบ (ไม่บังคับ) */
  note?: string;
  /** สรุปผลการเทรดของรอบนั้นเพื่อเทียบข้ามเวอร์ชันได้ทันที */
  summary: {
    initialCash: number;
    totalEquity: number;
    netPL: number;
    netPLPercent: number;
    totalTrades: number;
    sellTrades: number;
    winTrades: number;
    lossTrades: number;
    winRatePercent: number;
    totalFees: number;
    openPositionsCount: number;
  };
  /** ค่าตั้งค่ากฎบอทที่ใช้ในรอบนั้น */
  config: BotConfig;
  /** รายการประวัติเทรดทั้งหมดของรอบนั้น */
  trades: PaperTradeRecord[];
}

/**
 * สร้างวัตถุ BotVersionSnapshot จากสถานะพอร์ตจำลองและกฎบอทปัจจุบัน
 * (ใช้ร่วมกันทั้งการกดบันทึกด้วยมือและการบันทึกอัตโนมัติตอนปิดตลาดประจำวัน)
 * 
 * @param account - สถานะพอร์ตจำลองปัจจุบัน
 * @param config - ค่าตั้งค่ากฎบอทปัจจุบัน
 * @param deviceLabel - ชื่ออุปกรณ์ที่ทำการบันทึก
 * @param note - บันทึกย่อของรอบทดสอบ (ไม่บังคับ)
 * @returns BotVersionSnapshot พร้อมข้อมูลสรุปผลและประวัติเทรดทั้งหมด
 */
export const buildBotVersionSnapshot = (
  account: PaperAccountState,
  config: BotConfig,
  deviceLabel: string,
  note?: string
): BotVersionSnapshot => {
  const openMarketValue = account.positions.reduce((sum, p) => sum + p.shares * p.currentPrice, 0);
  const totalEquity = Number((account.availableCash + openMarketValue).toFixed(2));
  const netPL = Number((totalEquity - account.initialCash).toFixed(2));
  const netPLPercent =
    account.initialCash > 0 ? Number(((netPL / account.initialCash) * 100).toFixed(2)) : 0;

  const sellTradesList = account.trades.filter((t) => t.side === 'SELL');
  const winTrades = sellTradesList.filter((t) => (t.realizedPL ?? 0) > 0).length;
  const lossTrades = sellTradesList.filter((t) => (t.realizedPL ?? 0) <= 0).length;
  const winRatePercent =
    sellTradesList.length > 0 ? Number(((winTrades / sellTradesList.length) * 100).toFixed(1)) : 0;
  const totalFees = Number(account.trades.reduce((sum, t) => sum + (t.fee || 0), 0).toFixed(2));

  return {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    botVersion: `v${APP_VERSION}`,
    savedAt: dayjs().format('DD/MM/YYYY HH:mm'),
    savedAtMs: Date.now(),
    savedBy: deviceLabel,
    note: note?.trim() || undefined,
    summary: {
      initialCash: account.initialCash,
      totalEquity,
      netPL,
      netPLPercent,
      totalTrades: account.trades.length,
      sellTrades: sellTradesList.length,
      winTrades,
      lossTrades,
      winRatePercent,
      totalFees,
      openPositionsCount: account.positions.length,
    },
    config,
    trades: account.trades,
  };
};

/**
 * ดึงรายการประวัติการเทรดรายเวอร์ชัน (moneylust_bot_version_history.json) จาก GitHub Gist
 * 
 * @returns Promise<{ success: boolean; snapshots: BotVersionSnapshot[]; message?: string }>
 */
export const fetchBotVersionHistory = async (): Promise<{
  success: boolean;
  snapshots: BotVersionSnapshot[];
  message?: string;
}> => {
  const { token, gistId } = getGistSyncConfig();
  if (!token || !gistId) {
    try {
      const cachedRaw = localStorage.getItem(STORAGE_VERSION_HISTORY_CACHE_KEY);
      const cached = cachedRaw ? (JSON.parse(cachedRaw) as BotVersionSnapshot[]) : [];
      return {
        success: false,
        snapshots: Array.isArray(cached) ? cached : [],
        message: 'ยังไม่ได้ตั้งค่า GitHub Gist Sync',
      };
    } catch {
      return { success: false, snapshots: [], message: 'ยังไม่ได้ตั้งค่า GitHub Gist Sync' };
    }
  }

  try {
    const res = await fetch(`https://api.github.com/gists/${gistId}?_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) {
      return { success: false, snapshots: [], message: `GitHub API Error (${res.status})` };
    }

    const gistData = await res.json();
    const fileObj = gistData?.files?.[BOT_VERSION_HISTORY_FILENAME];
    if (!fileObj) {
      return { success: true, snapshots: [] };
    }

    let rawContent: string = typeof fileObj.content === 'string' ? fileObj.content : '';
    if (fileObj.truncated && fileObj.raw_url) {
      const rawRes = await fetch(
        `${fileObj.raw_url}${fileObj.raw_url.includes('?') ? '&' : '?'}_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (rawRes.ok) {
        rawContent = await rawRes.text();
      }
    }

    const parsed = rawContent ? (JSON.parse(rawContent) as BotVersionSnapshot[]) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    try {
      localStorage.setItem(STORAGE_VERSION_HISTORY_CACHE_KEY, JSON.stringify(list));
    } catch {
      // ignore storage quota errors
    }
    return { success: true, snapshots: list };
  } catch (err: any) {
    return { success: false, snapshots: [], message: err?.message || 'ไม่สามารถเชื่อมต่อ GitHub Gist ได้' };
  }
};

/**
 * บันทึก Snapshot ประวัติการเทรดของกฎเวอร์ชันปัจจุบันลงไฟล์ moneylust_bot_version_history.json บน GitHub Gist
 * (เก็บย้อนหลังสูงสุด 50 รอบ เพื่อใช้เปรียบเทียบประสิทธิภาพแต่ละเวอร์ชันในอนาคต)
 * 
 * @param snapshot - ข้อมูลสรุปผล, ค่าตั้งค่ากฎ และประวัติเทรดของรอบที่ต้องการบันทึก
 * @returns Promise<{ success: boolean; snapshots: BotVersionSnapshot[]; message?: string }>
 */
export const saveBotVersionSnapshotToGit = async (
  snapshot: BotVersionSnapshot
): Promise<{
  success: boolean;
  snapshots: BotVersionSnapshot[];
  message?: string;
}> => {
  const { token, gistId } = getGistSyncConfig();
  if (!token || !gistId) {
    return {
      success: false,
      snapshots: [],
      message: 'กรุณาเชื่อมต่อ GitHub Gist Sync ก่อนบันทึกประวัติลง Git',
    };
  }

  try {
    const existingRes = await fetchBotVersionHistory();
    const currentList = existingRes.success ? existingRes.snapshots : [];
    const nextList = [snapshot, ...currentList].slice(0, 50);

    const res = await fetch(`https://api.github.com/gists/${gistId}`, {
      method: 'PATCH',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        files: {
          [BOT_VERSION_HISTORY_FILENAME]: {
            content: JSON.stringify(nextList, null, 2),
          },
        },
      }),
    });

    if (!res.ok) {
      return { success: false, snapshots: currentList, message: `บันทึกไม่สำเร็จ (HTTP ${res.status})` };
    }

    try {
      localStorage.setItem(STORAGE_VERSION_HISTORY_CACHE_KEY, JSON.stringify(nextList));
    } catch {
      // ignore storage quota errors
    }

    return { success: true, snapshots: nextList };
  } catch (err: any) {
    return { success: false, snapshots: [], message: err?.message || 'เกิดข้อผิดพลาดในการบันทึกลง GitHub Gist' };
  }
};

/**
 * ลบรายการ Snapshot ประวัติการเทรดรายเวอร์ชันที่เลือกออกจากไฟล์ moneylust_bot_version_history.json บน GitHub Gist
 * และอัปเดตแคชในเครื่องให้ตรงกัน
 *
 * @param snapshotId - รหัส id ของ Snapshot ที่ต้องการลบ
 * @returns Promise<{ success: boolean; snapshots: BotVersionSnapshot[]; message?: string }>
 */
export const deleteBotVersionSnapshotFromGit = async (
  snapshotId: string
): Promise<{
  success: boolean;
  snapshots: BotVersionSnapshot[];
  message?: string;
}> => {
  const { token, gistId } = getGistSyncConfig();
  if (!token || !gistId) {
    return {
      success: false,
      snapshots: [],
      message: 'กรุณาเชื่อมต่อ GitHub Gist Sync ก่อนลบประวัติบน Git',
    };
  }

  try {
    const existingRes = await fetchBotVersionHistory();
    if (!existingRes.success) {
      return {
        success: false,
        snapshots: existingRes.snapshots,
        message: existingRes.message || 'ไม่สามารถดึงรายการล่าสุดจาก GitHub Gist ได้',
      };
    }

    const nextList = existingRes.snapshots.filter((item) => item.id !== snapshotId);

    const res = await fetch(`https://api.github.com/gists/${gistId}`, {
      method: 'PATCH',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        files: {
          [BOT_VERSION_HISTORY_FILENAME]: {
            content: JSON.stringify(nextList, null, 2),
          },
        },
      }),
    });

    if (!res.ok) {
      return {
        success: false,
        snapshots: existingRes.snapshots,
        message: `ลบรายการไม่สำเร็จ (HTTP ${res.status})`,
      };
    }

    try {
      localStorage.setItem(STORAGE_VERSION_HISTORY_CACHE_KEY, JSON.stringify(nextList));
    } catch {
      // ignore storage quota errors
    }

    return { success: true, snapshots: nextList };
  } catch (err: any) {
    return {
      success: false,
      snapshots: [],
      message: err?.message || 'เกิดข้อผิดพลาดในการลบประวัติบน GitHub Gist',
    };
  }
};

/**
 * ดึงรายการบันทึกยอดฝาก/ถอนเงินต้นของพอร์ตจริง Webull Real (moneylust_webull_real_ledger.json) จาก GitHub Gist
 * พร้อมอัปเดตแคชใน localStorage อัตโนมัติหากดึงสำเร็จ
 *
 * @returns Promise<{ success: boolean; entries: T[]; message?: string }> รายการฝาก/ถอนเงินต้น
 */
export const fetchWebullCapitalLedgerFromGit = async <T = any>(): Promise<{
  success: boolean;
  entries: T[];
  message?: string;
}> => {
  const { token, gistId } = getGistSyncConfig();
  if (!token || !gistId) {
    return { success: false, entries: [], message: 'ยังไม่ได้ตั้งค่า GitHub Gist Sync' };
  }

  try {
    const res = await fetch(`https://api.github.com/gists/${gistId}?_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) {
      return { success: false, entries: [], message: `GitHub API Error (${res.status})` };
    }

    const gistData = await res.json();
    const fileObj = gistData?.files?.[WEBULL_CAPITAL_LEDGER_FILENAME];
    if (!fileObj) {
      return { success: true, entries: [] };
    }

    let rawContent: string = typeof fileObj.content === 'string' ? fileObj.content : '';
    if (fileObj.truncated && fileObj.raw_url) {
      const rawRes = await fetch(
        `${fileObj.raw_url}${fileObj.raw_url.includes('?') ? '&' : '?'}_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (rawRes.ok) {
        rawContent = await rawRes.text();
      }
    }

    const parsed = rawContent ? (JSON.parse(rawContent) as T[]) : [];
    const entries = Array.isArray(parsed) ? parsed : [];
    try {
      localStorage.setItem(STORAGE_WEBULL_LEDGER_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage quota errors
    }
    return { success: true, entries };
  } catch (err: any) {
    return {
      success: false,
      entries: [],
      message: err?.message || 'ไม่สามารถดึงยอดเงินต้นจาก GitHub Gist ได้',
    };
  }
};

/**
 * บันทึกรายการฝาก/ถอนเงินต้นของพอร์ตจริง Webull Real ลงไฟล์ moneylust_webull_real_ledger.json บน GitHub Gist
 * และอัปเดตแคชใน localStorage ให้ตรงกันทันที
 *
 * @param entries - รายการฝาก/ถอนเงินต้นทั้งหมดที่ต้องการบันทึก
 * @returns Promise<{ success: boolean; message?: string }> สถานะการบันทึก
 */
export const saveWebullCapitalLedgerToGit = async <T = any>(
  entries: T[]
): Promise<{ success: boolean; message?: string }> => {
  try {
    localStorage.setItem(STORAGE_WEBULL_LEDGER_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }

  const { token, gistId } = getGistSyncConfig();
  if (!token || !gistId) {
    return { success: false, message: 'ยังไม่ได้ตั้งค่า GitHub Gist Sync' };
  }

  try {
    const res = await fetch(`https://api.github.com/gists/${gistId}`, {
      method: 'PATCH',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        files: {
          [WEBULL_CAPITAL_LEDGER_FILENAME]: {
            content: JSON.stringify(entries, null, 2),
          },
        },
      }),
    });

    if (!res.ok) {
      return { success: false, message: `บันทึกยอดเงินต้นไม่สำเร็จ (HTTP ${res.status})` };
    }
    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'เกิดข้อผิดพลาดในการบันทึกยอดเงินต้นลง GitHub Gist',
    };
  }
};

