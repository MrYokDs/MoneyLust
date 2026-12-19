/**
 * Utility: webullMqttClient.ts
 * ตัวจัดการท่อรับราคาสดระดับเสี้ยววินาที (Webull TH MQTT ผ่าน Local SSE /api/webull/stream) แบบ Singleton
 * ใช้ร่วมกันได้ทุกหน้าบน Localhost (/market, /planner ฯลฯ) โดยแยก Scope ไม่ให้ทับกับหน้า /bot
 * และไม่เปิดการเชื่อมต่อใดๆ เมื่อรันบนเว็บออนไลน์ (Vercel / มือถือ)
 */

import { isLocalhostRunnerHost } from './botRemoteSync';

export interface WebullMqttSnapshotTick {
  symbol: string;
  price: number;
  preClose: number;
  high: number;
  low: number;
  volume: number;
  changePercent: number;
  timestampMs: number;
}

type SnapshotListener = (tick: WebullMqttSnapshotTick) => void;
type StatusListener = (connected: boolean) => void;

let sharedEventSource: EventSource | null = null;
let sharedConnected = false;
const snapshotListeners = new Set<SnapshotListener>();
const statusListeners = new Set<StatusListener>();
const lastSentScopeKeys = new Map<string, string>();

/**
 * เปิดท่อ EventSource กลางเพียง 1 เส้นเมื่อมีอย่างน้อย 1 Listener ใช้งานอยู่บน Localhost
 *
 * @returns void
 */
const ensureSharedEventSource = (): void => {
  if (!isLocalhostRunnerHost() || typeof window === 'undefined' || sharedEventSource) return;

  const es = new EventSource('/api/webull/stream');
  sharedEventSource = es;

  es.addEventListener('status', (ev) => {
    try {
      const st = JSON.parse((ev as MessageEvent).data) as { connected?: boolean };
      sharedConnected = Boolean(st.connected);
      statusListeners.forEach((cb) => cb(sharedConnected));
    } catch {
      // ignore malformed status
    }
  });

  es.addEventListener('snapshot', (ev) => {
    try {
      const tick = JSON.parse((ev as MessageEvent).data) as WebullMqttSnapshotTick;
      if (!tick?.symbol || !Number.isFinite(tick.price) || tick.price <= 0) return;
      snapshotListeners.forEach((cb) => cb(tick));
    } catch {
      // ignore malformed snapshot
    }
  });

  es.onerror = () => {
    sharedConnected = false;
    statusListeners.forEach((cb) => cb(false));
  };
};

/**
 * ปิดท่อ EventSource กลางอัตโนมัติหากไม่มีหน้าไหนฟังอยู่แล้ว
 *
 * @returns void
 */
const cleanupSharedEventSourceIfIdle = (): void => {
  if (snapshotListeners.size === 0 && statusListeners.size === 0 && sharedEventSource) {
    sharedEventSource.close();
    sharedEventSource = null;
    sharedConnected = false;
  }
};

/**
 * สั่ง Subscribe หรือล้างรายชื่อหุ้นในท่อ Webull MQTT สำหรับ Scope ที่ระบุ (ทำงานเฉพาะ Localhost)
 *
 * @param scope - ชื่อกลุ่มหน้า เช่น 'market', 'planner', 'bot'
 * @param symbols - รายชื่อรหัสหุ้นที่ต้องการติดตาม (ส่ง [] เพื่อล้างการติดตามของหน้านั้น)
 * @returns Promise<void>
 */
export const subscribeMqttScope = async (scope: string, symbols: string[]): Promise<void> => {
  if (!isLocalhostRunnerHost()) return;

  const normalized = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  ).sort();
  const key = normalized.join(',');
  if (lastSentScopeKeys.get(scope) === key) return;
  lastSentScopeKeys.set(scope, key);

  try {
    await fetch('/api/webull/stream/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope, symbols: normalized }),
    });
  } catch {
    // ignore if local server is restarting
  }
};

/**
 * ลงทะเบียนรับราคาสดระดับเสี้ยววินาทีจากท่อ MQTT กลาง (คืนฟังก์ชันยกเลิกเมื่อ Unmount)
 *
 * @param onTick - Callback เมื่อมีราคาสดใหม่เข้ามา
 * @param onStatusChange - Callback แจ้งสถานะเชื่อมต่อ MQTT (ไม่บังคับ)
 * @returns () => void ฟังก์ชันยกเลิกการรับฟัง
 */
export const listenWebullMqttSnapshots = (
  onTick: SnapshotListener,
  onStatusChange?: StatusListener
): (() => void) => {
  if (!isLocalhostRunnerHost()) {
    onStatusChange?.(false);
    return () => {};
  }

  snapshotListeners.add(onTick);
  if (onStatusChange) {
    statusListeners.add(onStatusChange);
    onStatusChange(sharedConnected);
  }
  ensureSharedEventSource();

  return () => {
    snapshotListeners.delete(onTick);
    if (onStatusChange) {
      statusListeners.delete(onStatusChange);
    }
    cleanupSharedEventSourceIfIdle();
  };
};

/**
 * ตรวจสอบว่าท่อ MQTT กลางกำลังเชื่อมต่ออยู่หรือไม่
 *
 * @returns boolean true หากเชื่อมต่ออยู่
 */
export const isWebullMqttConnected = (): boolean => sharedConnected;

