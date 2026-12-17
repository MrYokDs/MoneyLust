/**
 * Utility: usMarketTime.ts
 * รวบรวมฟังก์ชันคำนวณเวลาทำการตลาดหุ้นสหรัฐฯ (NYSE/NASDAQ)
 * ตรวจจับ Daylight Saving Time (DST) และคำนวณช่วงเวลาเข้าซื้อที่ปรับตามฤดูกาล
 */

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
  /** true หากตลาดอยู่ในช่วงเปิดซื้อขาย (รวม 23/5 Overnight) */
  isTradingActive: boolean;
  /** ชื่อรอบตลาดปัจจุบัน */
  session: 'PRE_MARKET' | 'REGULAR' | 'AFTER_HOURS' | 'OVERNIGHT' | 'DAILY_PAUSE' | 'WEEKEND';
  /** ป้ายภาษาไทยสำหรับแสดงใน Log */
  labelThai: string;
  /** ช่วงเวลา Screener ที่เหมาะสมที่สุดสำหรับรอบนั้น */
  scanPeriod: 'preMarket' | '1d' | 'afterHours';
}

/**
 * ตรวจสอบสถานะรอบตลาดหุ้นสหรัฐฯ แบบ 23 ชั่วโมง (23/5 Schedule ตามเวลา New York):
 * - วันหยุดสุดสัปดาห์: ศุกร์ 20:00 ET -> อาทิตย์ 20:59 ET (พักการยิง API)
 * - ช่วงพักเคลียร์ระบบประจำวัน (1 ชม.): จันทร์–พฤหัสฯ 20:00 – 20:59 ET (พักการยิง API)
 * - Overnight (23h): อาทิตย์–พฤหัสฯ 21:00 – 03:59 ET
 * - Pre-Market: จันทร์–ศุกร์ 04:00 – 09:29 ET
 * - Regular (ตลาดปกติ): จันทร์–ศุกร์ 09:30 – 15:59 ET
 * - After-Hours: จันทร์–ศุกร์ 16:00 – 19:59 ET
 * 
 * @param date - เวลาปัจจุบัน
 * @returns UsMarket23hSessionStatus สถานะตลาด 23 ชม. และโหมด Screener ที่ตรงรอบจริง
 */
export const getUsMarket23hSessionStatus = (date: Date = new Date()): UsMarket23hSessionStatus => {
  const nyDateStr = date.toLocaleString('en-US', { timeZone: 'America/New_York' });
  const nyDate = new Date(nyDateStr);
  const nyDay = nyDate.getDay(); // 0 = Sun, 1 = Mon, ..., 5 = Fri, 6 = Sat
  const currentNyMinutes = nyDate.getHours() * 60 + nyDate.getMinutes();

  // 1. วันเสาร์ทั้งวัน -> ปิดตลาดสุดสัปดาห์
  if (nyDay === 6) {
    return {
      isTradingActive: false,
      session: 'WEEKEND',
      labelThai: 'วันหยุดสุดสัปดาห์ (ตลาดปิดถึงวันอาทิตย์ 21:00 ET)',
      scanPeriod: 'afterHours',
    };
  }

  // 2. วันอาทิตย์: ปิดจนถึง 20:59 ET, เปิด Overnight ตั้งแต่ 21:00 ET เป็นต้นไป
  if (nyDay === 0) {
    if (currentNyMinutes < 21 * 60) {
      return {
        isTradingActive: false,
        session: 'WEEKEND',
        labelThai: 'วันหยุดสุดสัปดาห์ (ตลาด Overnight เปิดวันอาทิตย์ 21:00 ET)',
        scanPeriod: 'afterHours',
      };
    }
    return {
      isTradingActive: true,
      session: 'OVERNIGHT',
      labelThai: 'Overnight 23 ชม. (อาทิตย์ 21:00 ET+)',
      scanPeriod: 'afterHours',
    };
  }

  // 3. วันศุกร์ตั้งแต่ 20:00 ET เป็นต้นไป -> ปิดตลาดสุดสัปดาห์
  if (nyDay === 5 && currentNyMinutes >= 20 * 60) {
    return {
      isTradingActive: false,
      session: 'WEEKEND',
      labelThai: 'ปิดตลาดสุดสัปดาห์ (ศุกร์หลัง 20:00 ET)',
      scanPeriod: 'afterHours',
    };
  }

  // 4. จันทร์ - พฤหัสฯ ช่วง 20:00 - 20:59 ET -> ช่วงพักเคลียร์ระบบประจำวัน 1 ชม. (ตลาด 23 ชม.)
  if (currentNyMinutes >= 20 * 60 && currentNyMinutes < 21 * 60) {
    return {
      isTradingActive: false,
      session: 'DAILY_PAUSE',
      labelThai: 'ช่วงพักเคลียร์ระบบประจำวัน 1 ชม. (20:00–21:00 ET)',
      scanPeriod: 'afterHours',
    };
  }

  // 5. ช่วง Overnight (21:00 - 03:59 ET)
  if (currentNyMinutes >= 21 * 60 || currentNyMinutes < 4 * 60) {
    return {
      isTradingActive: true,
      session: 'OVERNIGHT',
      labelThai: 'Overnight 23 ชม. (21:00–04:00 ET)',
      scanPeriod: 'afterHours',
    };
  }

  // 6. Pre-Market (04:00 - 09:29 ET)
  if (currentNyMinutes >= 4 * 60 && currentNyMinutes < 9 * 60 + 30) {
    return {
      isTradingActive: true,
      session: 'PRE_MARKET',
      labelThai: 'Pre-Market (04:00–09:30 ET)',
      scanPeriod: 'preMarket',
    };
  }

  // 7. Regular Market (09:30 - 15:59 ET)
  if (currentNyMinutes >= 9 * 60 + 30 && currentNyMinutes < 16 * 60) {
    return {
      isTradingActive: true,
      session: 'REGULAR',
      labelThai: 'ตลาดปกติ (09:30–16:00 ET)',
      scanPeriod: '1d',
    };
  }

  // 8. After-Hours (16:00 - 19:59 ET)
  return {
    isTradingActive: true,
    session: 'AFTER_HOURS',
    labelThai: 'After-Hours (16:00–20:00 ET)',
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
