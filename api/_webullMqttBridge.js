/**
 * Local Node.js Bridge: api/_webullMqttBridge.js
 * เชื่อมต่อ Webull Thailand OpenAPI MQTT Streaming (mqtts://data-api.webull.co.th:1883)
 * แบบระดับเสี้ยววินาที (Sub-second Real-Time Snapshot) และส่งต่อให้หน้าบอทบน Localhost ผ่าน Server-Sent Events (SSE)
 * - ใช้ WEBULL_APP_KEY / WEBULL_APP_SECRET ฝั่ง Node.js บนเครื่องเท่านั้น (ไม่รั่วไหลออกเบราว์เซอร์)
 * - ถอดรหัส Protobuf ของ Webull Snapshot โดยตรง (ไม่ต้องพึ่งคอมไพเลอร์ .proto ภายนอก)
 */

import mqtt from 'mqtt';
import { executeWebullRequest, getWebullCredentials } from './_webullCore.js';

const MQTT_BROKER_URL = 'mqtts://data-api.webull.co.th:1883';

let mqttClient = null;
let mqttSessionId = '';
let isMqttConnected = false;
let totalTicksReceived = 0;
let lastTickAtMs = 0;
let lastErrorMsg = null;

/** รายชื่อหุ้นที่ต้องการ Subscribe แยกตามหน้า (bot / market / planner) เพื่อไม่ให้หน้าอื่นมาทับรายชื่อของบอท */
const scopedDesiredSymbols = new Map();
/** รวมรายชื่อหุ้นทั้งหมดจากทุก Scope ที่ต้องการ Subscribe ปัจจุบัน */
let desiredSymbols = new Set();
/** รายชื่อหุ้นที่ Subscribe สำเร็จแล้วบน Session ปัจจุบัน */
let activeSubscribedSymbols = new Set();
/** กลุ่ม SSE Response ที่กำลังฟังราคาสดจากเบราว์เซอร์ */
const sseClients = new Set();

/**
 * อ่านค่า Varint ตามมาตรฐาน Protobuf wire format
 *
 * @param {Uint8Array} buf - ข้อมูลไบต์ Protobuf
 * @param {number} offset - ตำแหน่งเริ่มต้น
 * @returns {{ value: number, nextOffset: number }} ค่าที่อ่านได้และตำแหน่งถัดไป
 */
function readVarint(buf, offset) {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length) {
    const byte = buf[pos++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) break;
    shift += 7;
    if (shift > 35) break;
  }
  return { value: result >>> 0, nextOffset: pos };
}

/**
 * ถอดรหัสฟิลด์ Protobuf แบบ Length-Delimited (wireType = 2) เป็นแผนที่ fieldNumber -> Uint8Array
 *
 * @param {Uint8Array} buf - บัฟเฟอร์ Protobuf
 * @returns {Map<number, Uint8Array>} แผนที่หมายเลขฟิลด์และข้อมูลดิบ
 */
function parseProtobufFields(buf) {
  const fields = new Map();
  let pos = 0;
  while (pos < buf.length) {
    const tagInfo = readVarint(buf, pos);
    pos = tagInfo.nextOffset;
    const fieldNumber = tagInfo.value >>> 3;
    const wireType = tagInfo.value & 0x07;
    if (fieldNumber === 0) break;

    if (wireType === 0) {
      const v = readVarint(buf, pos);
      pos = v.nextOffset;
    } else if (wireType === 1) {
      pos += 8;
    } else if (wireType === 2) {
      const lenInfo = readVarint(buf, pos);
      pos = lenInfo.nextOffset;
      const end = Math.min(buf.length, pos + lenInfo.value);
      fields.set(fieldNumber, buf.subarray(pos, end));
      pos = end;
    } else if (wireType === 5) {
      pos += 4;
    } else {
      break;
    }
  }
  return fields;
}

/**
 * แปลงไบต์เป็นข้อความ UTF-8 อย่างปลอดภัย
 *
 * @param {Uint8Array | undefined} bytes - ไบต์ข้อความ
 * @returns {string} ข้อความ UTF-8
 */
function bytesToStr(bytes) {
  if (!bytes || bytes.length === 0) return '';
  return Buffer.from(bytes).toString('utf8');
}

/**
 * ถอดรหัส Webull OpenAPI Snapshot Protobuf Message (Basic + Snapshot fields)
 * ตามสคีมาอย่างเป็นทางการของ Webull OpenAPI
 *
 * @param {Buffer} payload - ไบต์ข้อมูลจาก MQTT topic 'snapshot'
 * @returns {object | null} ข้อมูลราคาสดที่พร้อมส่งให้บอท
 */
function decodeWebullSnapshotProtobuf(payload) {
  try {
    const root = parseProtobufFields(payload);
    const basicBytes = root.get(1);
    if (!basicBytes) return null;

    const basic = parseProtobufFields(basicBytes);
    const symbol = bytesToStr(basic.get(1)).trim().toUpperCase();
    if (!symbol) return null;

    const timestampStr = bytesToStr(basic.get(3));
    const tradeTime = Number(bytesToStr(root.get(2)) || 0);
    const regPrice = parseFloat(bytesToStr(root.get(3)) || '0');
    const high = parseFloat(bytesToStr(root.get(5)) || '0');
    const low = parseFloat(bytesToStr(root.get(6)) || '0');
    const preClose = parseFloat(bytesToStr(root.get(7)) || '0');
    const regVolume = parseFloat(bytesToStr(root.get(8)) || '0');
    const regChangeRatio = parseFloat(bytesToStr(root.get(10)) || '0');

    const extTradeTime = Number(bytesToStr(root.get(11)) || 0);
    const extPrice = parseFloat(bytesToStr(root.get(12)) || '0');
    const extVolume = parseFloat(bytesToStr(root.get(15)) || '0');
    const extChangeRatio = parseFloat(bytesToStr(root.get(17)) || '0');

    const ovnTradeTime = Number(bytesToStr(root.get(18)) || 0);
    const ovnPrice = parseFloat(bytesToStr(root.get(19)) || '0');
    const ovnVolume = parseFloat(bytesToStr(root.get(22)) || '0');
    const ovnChangeRatio = parseFloat(bytesToStr(root.get(24)) || '0');

    // เลือกราคาที่อัปเดตล่าสุดจริงระหว่าง Regular / Extended (Pre/After) / Overnight
    const candidates = [
      { price: regPrice, volume: regVolume, changeRatio: regChangeRatio, ts: tradeTime },
      { price: extPrice, volume: extVolume || regVolume, changeRatio: extChangeRatio, ts: extTradeTime },
      { price: ovnPrice, volume: ovnVolume || regVolume, changeRatio: ovnChangeRatio, ts: ovnTradeTime },
    ].filter((c) => Number.isFinite(c.price) && c.price > 0);

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.ts - a.ts);
    const latest = candidates[0];

    const changePercent =
      preClose > 0
        ? ((latest.price - preClose) / preClose) * 100
        : Number.isFinite(latest.changeRatio)
          ? latest.changeRatio * 100
          : 0;

    return {
      symbol,
      price: latest.price,
      preClose: Number.isFinite(preClose) ? preClose : 0,
      high: Number.isFinite(high) ? high : 0,
      low: Number.isFinite(low) ? low : 0,
      volume: Number.isFinite(latest.volume) ? latest.volume : 0,
      changePercent: Number(changePercent.toFixed(2)),
      timestampMs: Number(timestampStr) || Date.now(),
    };
  } catch {
    return null;
  }
}

/**
 * กระจายข้อมูล SSE ไปยังหน้าเบราว์เซอร์ที่เชื่อมต่ออยู่ทั้งหมด
 *
 * @param {string} eventName - ชื่ออีเวนต์ SSE ('snapshot' | 'status')
 * @param {object} data - ข้อมูล JSON
 */
function broadcastSse(eventName, data) {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

/**
 * สร้างวัตถุสถานะปัจจุบันของท่อ MQTT Streaming
 *
 * @returns {object} สถานะการเชื่อมต่อและจำนวน Tick ที่ได้รับ
 */
function getStatusPayload() {
  return {
    connected: isMqttConnected,
    sessionId: mqttSessionId,
    subscribedSymbols: Array.from(activeSubscribedSymbols),
    totalTicksReceived,
    lastTickAtMs,
    lastError: lastErrorMsg,
  };
}

/**
 * ซิงก์รายชื่อหุ้นที่ต้องการติดตามกับ Webull OpenAPI Streaming Endpoint (/market-data/streaming/subscribe)
 *
 * @returns {Promise<void>}
 */
async function syncSubscriptionsWithWebull() {
  if (!isMqttConnected || !mqttSessionId) return;

  const toAdd = Array.from(desiredSymbols).filter((s) => !activeSubscribedSymbols.has(s));
  const toRemove = Array.from(activeSubscribedSymbols).filter((s) => !desiredSymbols.has(s));

  if (toRemove.length > 0) {
    try {
      await executeWebullRequest({
        method: 'POST',
        uri: '/market-data/streaming/unsubscribe',
        body: {
          session_id: mqttSessionId,
          category: 'US_STOCK',
          symbols: toRemove,
          sub_types: ['SNAPSHOT'],
        },
      });
      toRemove.forEach((s) => activeSubscribedSymbols.delete(s));
    } catch {
      // ignore unsubscribe error if session already refreshed
    }
  }

  if (toAdd.length > 0) {
    try {
      await executeWebullRequest({
        method: 'POST',
        uri: '/market-data/streaming/subscribe',
        body: {
          session_id: mqttSessionId,
          category: 'US_STOCK',
          symbols: toAdd,
          sub_types: ['SNAPSHOT'],
        },
      });
      toAdd.forEach((s) => activeSubscribedSymbols.add(s));
      lastErrorMsg = null;
      broadcastSse('status', getStatusPayload());
    } catch (err) {
      lastErrorMsg = err?.message || 'Subscribe failed';
      broadcastSse('status', getStatusPayload());
    }
  }
}

/**
 * เปิดการเชื่อมต่อ Webull Thailand MQTT Streaming แบบ Singleton (เชื่อมครั้งเดียวใช้ร่วมกัน)
 *
 * @returns {void}
 */
function ensureMqttConnected() {
  if (mqttClient) return;

  const { appKey } = getWebullCredentials();
  if (!appKey) {
    lastErrorMsg = 'ไม่พบ WEBULL_APP_KEY ใน .env.local';
    return;
  }

  mqttSessionId = `ml_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  mqttClient = mqtt.connect(MQTT_BROKER_URL, {
    clientId: mqttSessionId,
    username: appKey,
    password: '123',
    protocolVersion: 4,
    keepalive: 30,
    connectTimeout: 10_000,
    reconnectPeriod: 5_000,
  });

  mqttClient.on('connect', () => {
    isMqttConnected = true;
    lastErrorMsg = null;
    activeSubscribedSymbols = new Set();
    broadcastSse('status', getStatusPayload());
    void syncSubscriptionsWithWebull();
  });

  mqttClient.on('message', (topic, payload) => {
    const t = String(topic || '').toLowerCase();
    if (t === 'echo') return;
    if (t.includes('snapshot')) {
      const decoded = decodeWebullSnapshotProtobuf(payload);
      if (decoded && decoded.price > 0) {
        totalTicksReceived += 1;
        lastTickAtMs = Date.now();
        broadcastSse('snapshot', decoded);
      }
    }
  });

  mqttClient.on('close', () => {
    isMqttConnected = false;
    activeSubscribedSymbols = new Set();
    broadcastSse('status', getStatusPayload());
  });

  mqttClient.on('error', (err) => {
    lastErrorMsg = err?.message || 'MQTT connection error';
    broadcastSse('status', getStatusPayload());
  });
}

/**
 * HTTP Handler (SSE): GET /api/webull/stream
 * เปิดท่อรับข้อมูลราคาสดระดับเสี้ยววินาทีส่งตรงไปยังเบราว์เซอร์บน Localhost
 *
 * @param {object} req - Node IncomingMessage
 * @param {object} res - Node ServerResponse
 */
export function handleWebullStreamSse(req, res) {
  ensureMqttConnected();

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  sseClients.add(res);
  res.write(`event: status\ndata: ${JSON.stringify(getStatusPayload())}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`event: status\ndata: ${JSON.stringify(getStatusPayload())}\n\n`);
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 15_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
}

/**
 * HTTP Handler: POST /api/webull/stream/subscribe
 * อัปเดตรายชื่อหุ้นที่ต้องการให้ MQTT Streaming ติดตามราคาสดแยกตาม Scope ('bot' | 'market' | 'planner')
 * เพื่อไม่ให้หน้า /market หรือ /planner ไปลบรายชื่อหุ้นที่หน้า /bot กำลังติดตามอยู่ (รวมสูงสุด 50 ตัวพร้อมกัน)
 *
 * @param {object} req - Node IncomingMessage
 * @param {object} res - Node ServerResponse
 */
export async function handleWebullStreamSubscribe(req, res) {
  ensureMqttConnected();

  let rawBody = '';
  for await (const chunk of req) {
    rawBody += chunk;
  }

  try {
    const parsed = rawBody ? JSON.parse(rawBody) : {};
    const scope = typeof parsed.scope === 'string' && parsed.scope.trim() ? parsed.scope.trim().toLowerCase() : 'bot';
    const list = Array.isArray(parsed.symbols)
      ? parsed.symbols
          .map((s) => String(s || '').trim().toUpperCase())
          .filter(Boolean)
          .slice(0, 25)
      : [];

    if (list.length > 0) {
      scopedDesiredSymbols.set(scope, list);
    } else {
      scopedDesiredSymbols.delete(scope);
    }

    const merged = new Set();
    for (const syms of scopedDesiredSymbols.values()) {
      for (const s of syms) {
        if (merged.size < 50) merged.add(s);
      }
    }
    desiredSymbols = merged;
    await syncSubscriptionsWithWebull();

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ success: true, ...getStatusPayload() }));
  } catch (err) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ success: false, message: err?.message || 'Invalid payload' }));
  }
}

/**
 * HTTP Handler: GET /api/webull/stream/status
 * ส่งสถานะปัจจุบันของท่อ MQTT Streaming บน Localhost
 *
 * @param {object} _req - Node IncomingMessage
 * @param {object} res - Node ServerResponse
 */
export function handleWebullStreamStatus(_req, res) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ success: true, ...getStatusPayload() }));
}

