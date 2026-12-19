/**
 * Utility: usMarketTime.ts
 * รวบรวมฟังก์ชันคำนวณเวลาทำการตลาดหุ้นสหรัฐฯ (NYSE/NASDAQ)
 * ตรวจจับ Daylight Saving Time (DST) และคำนวณช่วงเวลาเข้าซื้อที่ปรับตามฤดูกาล
 */

import { getMarketHolidayForUsDate } from './finnhubMarketHolidays';

export interface TradingWindowItem {
  id: number;
  timeRange: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  title: string;
  desc: string;
  badgeLabel: string;
  badgeColor: 'primary' | 'success' | 'warning' | 'error' | 'default';
  isDowntrend: boolean;
}

export interface UsMarketSeasonInfo {
  isDst: boolean;
  tzName: string;
  seasonName: string;
  seasonPeriod: string;
  marketOpenTimeStr: string;
  marketCloseTimeStr: string;
  marketHoursDesc: string;
  isMarketOpenNow: boolean;
  windows: TradingWindowItem[];
}

export interface ActiveTradingWindow {
  text: string;
  isHot: boolean;
  windowId: number;
}

/**
 * ตรวจสอบว่าวันที่ที่ระบุอยู่ในช่วงเวลา Daylight Saving Time (DST) ของสหรัฐฯ หรือไม่
 * โดยใช้ Intl.DateTimeFormat ของ Timezone America/New_York (EDT = DST, EST = Standard Time)
 * 
 * @param date - วันที่ที่ต้องการตรวจสอบ (ค่าเริ่มต้น: เวลาปัจจุบัน)
 * @returns true หากอยู่ในช่วง DST (ฤดูร้อน มี.ค. - พ.ย.), false หากเป็น Standard Time (ฤดูหนาว พ.ย. - มี.ค.)
 */
export const isUsDaylightSavingTime = (date: Date = new Date()): boolean => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      timeZoneName: 'short',
      hour: 'numeric',
      minute: 'numeric',
    }).formatToParts(date);

    const tzPart = parts.find((p) => p.type === 'timeZoneName');
    const tzName = tzPart ? tzPart.value : '';
    return tzName === 'EDT' || tzName.includes('Daylight');
  } catch (error) {
    console.warn('Could not determine US DST from Intl, falling back to month check:', error);
    // Fallback: มีนาคม (เดือน 2) ถึง พฤศจิกายน (เดือน 10)
    const month = date.getMonth();
    return month >= 2 && month <= 10;
  }
};

/**
 * ตรวจสอบว่าตลาดหุ้นสหรัฐฯ (NYSE/NASDAQ) กำลังเปิดทำการอยู่ ณ เวลาปัจจุบันหรือไม่ (เวลาไทย)
 * 
 * - ช่วง DST (มี.ค. - พ.ย.): เปิด 20:30 - 03:00 น.
 * - ช่วง Standard Time (พ.ย. - มี.ค.): เปิด 21:30 - 04:00 น.
 * - ไม่รวมวันเสาร์และวันอาทิตย์ (ตามเวลาสหรัฐฯ)
 * 
 * @param date - เวลาปัจจุบัน
 * @returns true หากตลาดเปิดทำการอยู่
 */
export const isUsMarketOpen = (date: Date = new Date()): boolean => {
  // ดึงเวลาปัจจุบันในนิวยอร์ก (America/New_York)
  const nyDateStr = date.toLocaleString('en-US', { timeZone: 'America/New_York' });
  const nyDate = new Date(nyDateStr);

  const nyDay = nyDate.getDay();
  // ตลาดปิดทำการวันเสาร์ (6) และวันอาทิตย์ (0)
  if (nyDay === 0 || nyDay === 6) {
    return false;
  }

  // เวลาทำการปกติของตลาดสหรัฐฯ คือ 09:30 - 16:00 น. (ET)
  const nyHours = nyDate.getHours();
  const nyMinutes = nyDate.getMinutes();
  const currentNyMinutes = nyHours * 60 + nyMinutes;

  const marketOpenMinutes = 9 * 60 + 30; // 09:30
  const marketCloseMinutes = 16 * 60; // 16:00

  return currentNyMinutes >= marketOpenMinutes && currentNyMinutes < marketCloseMinutes;
};

export interface UsMarket23hSessionStatus {
  /** true หากตลาดอยู่ในช่วงเปิดซื้อขาย (Pre-Market / ตลาดปกติ / After-Hours) */
  isTradingActive: boolean;
  /** ชื่อรอบตลาดปัจจุบัน */
  session: 'PRE_MARKET' | 'REGULAR' | 'AFTER_HOURS' | 'OVERNIGHT' | 'DAILY_PAUSE' | 'WEEKEND' | 'HOLIDAY';
  /** ป้ายภาษาไทยสำหรับแสดงใน Log */
  labelThai: string;
  /** ช่วงเวลา Screener ที่เหมาะสมที่สุดสำหรับรอบนั้น */
  scanPeriod: 'preMarket' | '1d' | 'afterHours';
}

/**
 * แปลงวันที่เป็นสตริง YYYY-MM-DD ตามเวลา New York (America/New_York)
 * 
 * @param date - วันที่และเวลาที่ต้องการแปลง
 * @returns สตริง YYYY-MM-DD ฝั่งสหรัฐฯ
 */
export const getUsNyDateIso = (date: Date = new Date()): string => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
};

/**
 * ตรวจสอบสถานะรอบตลาดหุ้นสหรัฐฯ โดยเปิดทำงานเฉพาะ 3 ช่วงหลักที่มีสภาพคล่องจริง (จันทร์–ศุกร์)
 * เชื่อมต่อปฏิทินวันหยุดและวันเปิดครึ่งวันจากแหล่งเดียวกับ "โน้ตเตือนสติ -> วันหยุดตลาด" (Finnhub + มาตรฐาน US):
 * - วันหยุดเต็มวัน (Holiday) และ เสาร์–อาทิตย์ -> พักการยิง API อัตโนมัติ
 * - วันเปิดครึ่งวัน (Early Close ปิด 13:00 ET เช่น 24 ธ.ค.) -> PM 04:00–09:29, ตลาดปกติ 09:30–12:59, AF 13:00–16:59 ET
 * - วันทำการปกติ -> PM 04:00–09:29, ตลาดปกติ 09:30–15:59, AF 16:00–19:59 ET
 * 
 * @param date - เวลาปัจจุบัน
 * @returns UsMarket23hSessionStatus สถานะรอบตลาดและโหมด Screener ที่ตรงรอบจริง
 */
export const getUsMarket23hSessionStatus = (date: Date = new Date()): UsMarket23hSessionStatus => {
  const nyDateStr = date.toLocaleString('en-US', { timeZone: 'America/New_York' });
  const nyDate = new Date(nyDateStr);
  const nyDay = nyDate.getDay(); // 0 = Sun, 1 = Mon, ..., 5 = Fri, 6 = Sat
  const currentNyMinutes = nyDate.getHours() * 60 + nyDate.getMinutes();

  // 1. วันเสาร์และวันอาทิตย์ -> ปิดตลาดสุดสัปดาห์
  if (nyDay === 0 || nyDay === 6) {
    return {
      isTradingActive: false,
      session: 'WEEKEND',
      labelThai: 'วันหยุดสุดสัปดาห์ (ตลาดเปิดอีกครั้งจันทร์ 04:00 ET Pre-Market)',
      scanPeriod: 'preMarket',
    };
  }

  // 2. ตรวจสอบวันหยุดนักขัตฤกษ์ / วันเปิดครึ่งวัน (ตรงกับโน้ตเตือนสติ 100%)
  const nyDateIso = getUsNyDateIso(date);
  const holiday = getMarketHolidayForUsDate(nyDateIso);

  if (holiday && holiday.isClosedAllDay && !holiday.isBankHolidayOnly) {
    return {
      isTradingActive: false,
      session: 'HOLIDAY',
      labelThai: `วันหยุดตลาดหุ้นสหรัฐฯ: ${holiday.eventNameTh} (ปิดเต็มวัน — พักบอทอัตโนมัติ)`,
      scanPeriod: 'preMarket',
    };
  }

  // กำหนดเวลาปิดตลาดปกติและปิด After-Hours (กรณีวันเปิดครึ่งวัน ปิดปกติ 13:00 ET และปิด AF 17:00 ET)
  const isEarlyClose = Boolean(holiday && holiday.isEarlyClose && !holiday.isBankHolidayOnly);
  const regularCloseMinutes = isEarlyClose ? 13 * 60 : 16 * 60;
  const afterHoursCloseMinutes = isEarlyClose ? 17 * 60 : 20 * 60;

  // 3. ช่วง Overnight / พักตลาดนอกรอบ PM-1d-AF -> พักอัตโนมัติ
  if (currentNyMinutes >= afterHoursCloseMinutes || currentNyMinutes < 4 * 60) {
    return {
      isTradingActive: false,
      session: 'DAILY_PAUSE',
      labelThai: isEarlyClose
        ? `จบช่วงวันเปิดครึ่งวัน (${holiday?.eventNameTh} ปิด AF 17:00 ET) — พักบอทรอ Pre-Market 04:00 ET`
        : 'นอกช่วง PM / ตลาดปกติ / AF (20:00–04:00 ET) — พักบอทรอเปิด Pre-Market 04:00 ET',
      scanPeriod: 'afterHours',
    };
  }

  // 4. Pre-Market (04:00 – 09:29 ET)
  if (currentNyMinutes >= 4 * 60 && currentNyMinutes < 9 * 60 + 30) {
    return {
      isTradingActive: true,
      session: 'PRE_MARKET',
      labelThai: isEarlyClose
        ? `Pre-Market วันครึ่งวัน (${holiday?.eventNameTh})`
        : 'Pre-Market (04:00–09:30 ET)',
      scanPeriod: 'preMarket',
    };
  }

  // 5. Regular Market (09:30 – 15:59 ET หรือ 12:59 ET วันครึ่งวัน)
  if (currentNyMinutes >= 9 * 60 + 30 && currentNyMinutes < regularCloseMinutes) {
    return {
      isTradingActive: true,
      session: 'REGULAR',
      labelThai: isEarlyClose
        ? `ตลาดปกติเปิดครึ่งวัน 09:30–13:00 ET (${holiday?.eventNameTh})`
        : 'ตลาดปกติ (09:30–16:00 ET)',
      scanPeriod: '1d',
    };
  }

  // 6. After-Hours (16:00 – 19:59 ET หรือ 13:00 – 16:59 ET วันครึ่งวัน)
  return {
    isTradingActive: true,
    session: 'AFTER_HOURS',
    labelThai: isEarlyClose
      ? `After-Hours วันครึ่งวัน 13:00–17:00 ET (${holiday?.eventNameTh})`
      : 'After-Hours (16:00–20:00 ET)',
    scanPeriod: 'afterHours',
  };
};

/**
 * ระบุช่วงเวลาสแกน Webull Screener ที่ตรงกับรอบตลาดหุ้นสหรัฐฯ ปัจจุบันโดยอัตโนมัติ (ตามเวลา New York)
 * 
 * @param date - เวลาปัจจุบัน
 * @returns ช่วงเวลาสแกนที่ตรงกับตลาดจริง ณ ขณะนั้น
 */
export const getLiveUsMarketScanPeriod = (date: Date = new Date()): 'preMarket' | '1d' | 'afterHours' => {
  return getUsMarket23hSessionStatus(date).scanPeriod;
};

/**
 * ระบุช่วงเวลาย่อยของตลาดหุ้นสหรัฐฯ ณ จังหวะเข้าซื้อ (อิงเวลา New York ET)
 * สำหรับบันทึกในประวัติเทรดและ CSV เพื่อใช้วิเคราะห์ว่าช่วงเวลาใดมีโอกาสชนะหรือแพ้สูงกว่าปกติ
 * เช่น ช่วงเพิ่งเปิด PM, PM ใกล้เปิดตลาด, ตลาดปกติเพิ่งเปิด, ตลาดปกติใกล้ปิด, หรือ AF เพิ่งเปิด
 * 
 * @param date - วันที่และเวลาที่ต้องการจำแนก (ค่าเริ่มต้นคือเวลาปัจจุบัน)
 * @returns ป้ายชื่อช่วงเวลาย่อยของตลาดภาษาไทยพร้อมกรอบเวลา ET
 */
export const getUsMarketDetailedTimeBucket = (date: Date = new Date()): string => {
  const status = getUsMarket23hSessionStatus(date);
  const nyDateStr = date.toLocaleString('en-US', { timeZone: 'America/New_York' });
  const nyDate = new Date(nyDateStr);
  const mins = nyDate.getHours() * 60 + nyDate.getMinutes();

  if (status.session === 'PRE_MARKET') {
    if (mins < 5 * 60) return 'PM เปิดใหม่ (04:00–05:00 ET)';
    if (mins < 8 * 60 + 30) return 'PM กลางช่วง (05:00–08:30 ET)';
    return 'PM ใกล้เปิดตลาด (08:30–09:30 ET)';
  }

  if (status.session === 'REGULAR') {
    const nyDateIso = getUsNyDateIso(date);
    const holiday = getMarketHolidayForUsDate(nyDateIso);
    const isEarlyClose = Boolean(holiday && holiday.isEarlyClose && !holiday.isBankHolidayOnly);
    const closeMins = isEarlyClose ? 13 * 60 : 16 * 60;

    if (mins < 10 * 60 + 30) return '1D เปิดตลาด (09:30–10:30 ET)';
    if (mins >= closeMins - 60) {
      return isEarlyClose ? '1D ใกล้ปิดครึ่งวัน (12:00–13:00 ET)' : '1D ใกล้ปิดตลาด (15:00–16:00 ET)';
    }
    return '1D กลางวัน (10:30–15:00 ET)';
  }

  if (status.session === 'AFTER_HOURS') {
    const nyDateIso = getUsNyDateIso(date);
    const holiday = getMarketHolidayForUsDate(nyDateIso);
    const isEarlyClose = Boolean(holiday && holiday.isEarlyClose && !holiday.isBankHolidayOnly);
    const afStart = isEarlyClose ? 13 * 60 : 16 * 60;
    const afEnd = isEarlyClose ? 17 * 60 : 20 * 60;

    if (mins < afStart + 60) return isEarlyClose ? 'AF ครึ่งวันเปิดใหม่ (13:00–14:00 ET)' : 'AF เปิดใหม่ (16:00–17:00 ET)';
    if (mins >= afEnd - 60) return isEarlyClose ? 'AF ครึ่งวันใกล้ปิด (16:00–17:00 ET)' : 'AF ใกล้ปิด (19:00–20:00 ET)';
    return isEarlyClose ? 'AF ครึ่งวันกลางช่วง (14:00–16:00 ET)' : 'AF กลางช่วง (17:00–19:00 ET)';
  }

  return status.session;
};

/**
 * คำนวณระยะเวลาถือครองจริงเฉพาะช่วงที่ตลาดเปิดทำการ (จันทร์–ศุกร์ 04:00–20:00 ET: Pre-Market + Regular + After-Hours)
 * โดยไม่นับรวมช่วง Overnight (20:00–04:00 ET) และวันหยุดเสาร์–อาทิตย์ ที่บอทพักการทำงาน
 * 
 * @param startMs - เวลาเริ่มต้น (Unix timestamp ms)
 * @param endMs - เวลาสิ้นสุด (Unix timestamp ms, ค่าเริ่มต้นคือปัจจุบัน)
 * @returns ระยะเวลาทำการจริงหน่วยมิลลิวินาที (ms)
 */
export const calculateActiveTradingMs = (startMs: number, endMs: number = Date.now()): number => {
  if (!startMs || endMs <= startMs) return 0;

  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  let totalActiveMs = 0;
  let probeMs = startMs;
  const maxDays = 60;

  for (let i = 0; i < maxDays; i++) {
    const parts = Object.fromEntries(fmt.formatToParts(new Date(probeMs)).map((p) => [p.type, p.value]));
    const weekday = parts.weekday || 'Mon';
    const hour = parseInt(parts.hour || '0', 10) % 24;
    const minute = parseInt(parts.minute || '0', 10);
    const second = parseInt(parts.second || '0', 10);

    const nyMidnightMs = probeMs - (hour * 3600 + minute * 60 + second) * 1000;
    if (nyMidnightMs > endMs) break;

    const isWeekday = weekday !== 'Sat' && weekday !== 'Sun';
    if (isWeekday) {
      const nyDateIso = getUsNyDateIso(new Date(probeMs));
      const holiday = getMarketHolidayForUsDate(nyDateIso);
      const isClosedHoliday = Boolean(holiday && holiday.isClosedAllDay && !holiday.isBankHolidayOnly);
      if (!isClosedHoliday) {
        const isEarlyClose = Boolean(holiday && holiday.isEarlyClose && !holiday.isBankHolidayOnly);
        const dayActiveStartMs = nyMidnightMs + 4 * 3600_000; // 04:00 ET (Pre-Market)
        const dayActiveEndMs = nyMidnightMs + (isEarlyClose ? 17 : 20) * 3600_000; // 17:00 ET วันครึ่งวัน หรือ 20:00 ET วันปกติ
        const overlapStart = Math.max(startMs, dayActiveStartMs);
        const overlapEnd = Math.min(endMs, dayActiveEndMs);
        if (overlapEnd > overlapStart) {
          totalActiveMs += overlapEnd - overlapStart;
        }
      }
    }

    // ขยับไปยังวันถัดไปของเวลา NY (บวก 26 ชม. จากเที่ยงคืนเพื่อข้ามรอยต่อ DST ได้ปลอดภัย)
    probeMs = nyMidnightMs + 26 * 3600_000;
  }

  return totalActiveMs;
};

/**
 * ตรวจสอบว่าเวลาปัจจุบันอยู่ในช่วง X นาทีสุดท้ายก่อนปิดตลาดของวันนั้นๆ หรือไม่ (รองรับทั้งวันปกติปิด 20:00 ET และวันครึ่งวันปิด 17:00 ET)
 * ใช้สำหรับฟีเจอร์เสริม "ตัดขายหุ้นที่ขาดทุนก่อนตลาดปิด 10 นาที" เพื่อป้องกันความเสี่ยง Gap Down ข้ามคืน
 * 
 * @param minutesBeforeClose - จำนวนนาทีก่อนตลาดปิด (ค่าเริ่มต้น 10 นาที)
 * @param date - เวลาปัจจุบัน
 * @returns { isPreClose: boolean; closeLabel: string }
 */
export const isWithinPreCloseWindow = (
  minutesBeforeClose: number = 10,
  date: Date = new Date()
): { isPreClose: boolean; closeLabel: string } => {
  const status = getUsMarket23hSessionStatus(date);
  if (!status.isTradingActive) {
    return { isPreClose: false, closeLabel: '' };
  }

  const nyDateStr = date.toLocaleString('en-US', { timeZone: 'America/New_York' });
  const nyDate = new Date(nyDateStr);
  const currentNyMinutes = nyDate.getHours() * 60 + nyDate.getMinutes();

  const nyDateIso = getUsNyDateIso(date);
  const holiday = getMarketHolidayForUsDate(nyDateIso);
  const isEarlyClose = Boolean(holiday && holiday.isEarlyClose && !holiday.isBankHolidayOnly);
  const closeMinutes = isEarlyClose ? 17 * 60 : 20 * 60;
  const safeWindow = Math.max(1, minutesBeforeClose);

  const isPreClose = currentNyMinutes >= closeMinutes - safeWindow && currentNyMinutes < closeMinutes;
  return {
    isPreClose,
    closeLabel: isEarlyClose ? '17:00 ET (วันครึ่งวัน)' : '20:00 ET',
  };
};

/**
 * ดึงข้อมูลฤดูกาลและช่วงเวลาทำการของตลาดสหรัฐฯ ตามเดือนปัจจุบัน
 * พร้อมคำนวณช่วงเวลาเข้าซื้อที่ปรับตามเวลาของแต่ละช่วงเดือน
 * 
 * @param date - วันที่และเวลาปัจจุบัน
 * @returns วัตถุ UsMarketSeasonInfo สรุปข้อมูลฤดูกาล เวลาเปิดปิด และช่วงเวลาเข้าซื้อ
 */
export const getUsMarketSeasonInfo = (date: Date = new Date()): UsMarketSeasonInfo => {
  const isDst = isUsDaylightSavingTime(date);
  const isMarketOpenNow = isUsMarketOpen(date);

  // กำหนดเวลาเปิด-ปิดตลาดตามฤดูกาล
  const marketOpenTimeStr = isDst ? '20:30' : '21:30';
  const marketCloseTimeStr = isDst ? '03:00' : '04:00';
  const seasonName = isDst ? 'Daylight Saving Time (DST)' : 'Standard Time (เวลาปกติ)';
  const seasonPeriod = isDst ? 'มี.ค. - พ.ย.' : 'พ.ย. - มี.ค.';

  // คำนวณช่วงเวลาเข้าซื้อ:
  // - ช่วง DST (ตลาดฤดูนี้ เช่น มี.ค. - พ.ย.): 04:25 - 04:35 น. (เวลาที่เหมาะที่สุด), 05:25 - 05:35 น. (เฉพาะกราฟขาลง)
  // - ช่วง Standard Time (พ.ย. - มี.ค.): ปรับเวลาตามรอบตลาดเลื่อน 1 ชม. ➔ 05:25 - 05:35 น., 06:25 - 06:35 น.
  const hourOffset = isDst ? 0 : 1;

  const windows: TradingWindowItem[] = [
    {
      id: 1,
      timeRange: `${String(4 + hourOffset).padStart(2, '0')}:25 - ${String(4 + hourOffset).padStart(2, '0')}:35`,
      startHour: 4 + hourOffset,
      startMinute: 25,
      endHour: 4 + hourOffset,
      endMinute: 35,
      title: 'เวลาที่เหมาะแก่การเข้าซื้อที่สุด (Best Time Entry)',
      desc: 'จังหวะเข้าซื้อที่ดีที่สุดตามรอบเวลาตลาดฤดูนี้',
      badgeLabel: 'Best Time',
      badgeColor: 'success',
      isDowntrend: false,
    },
    {
      id: 2,
      timeRange: `${String(5 + hourOffset).padStart(2, '0')}:25 - ${String(5 + hourOffset).padStart(2, '0')}:35`,
      startHour: 5 + hourOffset,
      startMinute: 25,
      endHour: 5 + hourOffset,
      endMinute: 35,
      title: 'เฉพาะเมื่อกราฟเป็นขาลง (Downtrend Entry)',
      desc: 'รอสัญญาณแท่งเทียนรอบย่อเมื่อกราฟเป็นขาลง',
      badgeLabel: 'Downtrend',
      badgeColor: 'warning',
      isDowntrend: true,
    },
  ];

  return {
    isDst,
    tzName: isDst ? 'EDT' : 'EST',
    seasonName,
    seasonPeriod,
    marketOpenTimeStr,
    marketCloseTimeStr,
    marketHoursDesc: `${marketOpenTimeStr} - ${marketCloseTimeStr} น.`,
    isMarketOpenNow,
    windows,
  };
};

/**
 * ตรวจสอบว่าเวลาปัจจุบัน (Date) ตรงกับช่วงเวลาเข้าซื้อช่วงใดหรือไม่
 * 
 * @param date - เวลาปัจจุบัน
 * @param seasonInfo - ข้อมูลช่วงเวลาและฤดูกาล
 * @returns วัตถุแจ้งเตือนสถานะ หรือ null หากไม่อยู่ในช่วงเวลา
 */
export const checkActiveTradingWindow = (
  date: Date,
  seasonInfo: UsMarketSeasonInfo
): { text: string; isHot: boolean; windowId: number } | null => {
  const currentHours = date.getHours();
  const currentMinutes = date.getMinutes();
  const currentSeconds = date.getSeconds();

  const currentTotalSeconds = currentHours * 3600 + currentMinutes * 60 + currentSeconds;

  for (const w of seasonInfo.windows) {
    const startSec = w.startHour * 3600 + w.startMinute * 60;
    const endSec = w.endHour * 3600 + w.endMinute * 60;

    // รองรับทั้งเวลาเช้ามืด (03:xx / 04:xx / 05:xx) และบ่าย (15:xx / 16:xx / 17:xx)
    const afternoonStartSec = (w.startHour + 12) * 3600 + w.startMinute * 60;
    const afternoonEndSec = (w.endHour + 12) * 3600 + w.endMinute * 60;

    const isMatchMorning = currentTotalSeconds >= startSec && currentTotalSeconds <= endSec;
    const isMatchAfternoon = currentTotalSeconds >= afternoonStartSec && currentTotalSeconds <= afternoonEndSec;

    if (isMatchMorning || isMatchAfternoon) {
      return {
        text: `⚡ กำลังอยู่ในช่วง ${w.timeRange} น. (${w.badgeLabel})!`,
        isHot: true,
        windowId: w.id,
      };
    }
  }

  return null;
};
