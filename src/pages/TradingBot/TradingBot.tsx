/** Route: /bot */
/**
 * Page Component: TradingBot.tsx
 * หน้าควบคุมบอทเทรดจำลอง (Paper Trading Bot) และพอร์ตจำลองอิงราคาจริงจาก Webull OpenAPI
 * เชื่อมต่อเครื่องยนต์เทรดจำลองเต็มรูปแบบ (Top 10 Gainers, เวลาตามโน้ต, แบ่งไม้ Dynamic 60/90/120%, เพดาน 1% Market Cap, Auto SL)
 * ค่าเริ่มต้นของบอทจะเป็น "ปิดอยู่ (false)" เสมอ ผู้ใช้ต้องกดเปิดเองเท่านั้น
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Alert, Box, Container, Grid } from '@mui/material';
import { useSnackbar } from 'notistack';
import dayjs from 'dayjs';
import { useAppSelector } from '../../store';
import { getCachedExchangeRate } from '../../utils/exchangeRate';
import { calculatePortfolioSummary } from '../../utils/stockMath';
import {
  checkActiveTradingWindow,
  getUsMarket23hSessionStatus,
  getUsMarketSeasonInfo,
  getUsNyDateIso,
  isWithinPreCloseWindow,
} from '../../utils/usMarketTime';
import { fetchFinnhubHolidays } from '../../utils/finnhubMarketHolidays';
import {
  BotRemoteSyncState,
  buildBotVersionSnapshot,
  fetchBotRemoteState,
  getCurrentDeviceLabel,
  getOrCreateDeviceId,
  isAnotherRunnerOnline,
  isBotRemoteSyncConfigured,
  isLocalhostRunnerHost,
  pushBotRemoteState,
  saveBotVersionSnapshotToGit,
} from '../../utils/botRemoteSync';
import { GIST_CONFIG_CHANGED_EVENT } from '../../utils/githubGistSync';
import { fetchActiveMarketHalts } from '../../utils/marketHaltsService';
import { BOT_STATUS_EVENT, BOT_STATUS_STORAGE_KEY } from '../../components/SidebarBotMascotCard';
import { APP_VERSION } from '../../utils/version';
import {
  applyMqttTickToIntradayBarsCache,
  fetchWebullIntradayBars,
  fetchWebullScreener,
  fetchWebullStockQuote,
  getWebullApiRateStatus,
  ScreenerStockItem,
} from '../../utils/webullService';
import {
  analyzePullbackFromBars,
  evaluateCandidateEligibility,
  fetchPositiveNewsCatalyst,
  findStaleProfitablePositionToRotate,
  getPreviousClosePrice,
  isFreshBreakoutCandidate,
  NewsCatalystResult,
  PriceTickPoint,
  PullbackAnalysisResult,
  replayPositionWithBars,
  selectSafestFallbackCandidate,
  simulateBuyExecution,
  simulateSellExecution,
  summarizeMissedEntryRules,
} from '../../utils/tradingBotEngine';
import {
  BotConfig,
  BotLogEntry,
  DEFAULT_BOT_CONFIG,
  PaperAccountState,
  PaperPosition,
  PendingBuyOrder,
} from './types';
import BotHeaderBar from './sections/BotHeaderBar';
import PaperPortfolioCards from './sections/PaperPortfolioCards';
import BotConfigPanel from './sections/BotConfigPanel';
import BotPositionsAndLogSection from './sections/BotPositionsAndLogSection';
import { BotVersionArchiveDialog } from './sections/BotVersionArchiveDialog';
import PaperAccountSettingsModal from './sections/PaperAccountSettingsModal';

const STORAGE_BOT_CONFIG_KEY = 'moneylust_paper_bot_config';
const STORAGE_PAPER_ACCOUNT_KEY = 'moneylust_paper_bot_account';
const STORAGE_BOT_LOGS_KEY = 'moneylust_paper_bot_logs';
const STORAGE_BOT_PENDING_ORDER_KEY = 'moneylust_paper_bot_pending_order';
const STORAGE_LAST_AUTO_ARCHIVE_DATE_KEY = 'moneylust_bot_last_auto_archive_ny_date';
const DEFAULT_PAPER_CASH = 2000;
const DEFAULT_PAPER_TARGET = 5000;
/** ระยะเวลารอสูงสุด (1 นาที) หากยังหาตัวตรงกฎ 100% ไม่ได้และยังมีโควต้า/เงินสดเหลือ บอทจะบังคับเลือกตัวที่ปลอดภัยใกล้เคียงกฎที่สุดอัตโนมัติ */
const FALLBACK_WAIT_MS = 1 * 60_000;

/**
 * โหลด Activity Log ที่บันทึกไว้จาก LocalStorage เพื่อไม่ให้ข้อมูลหายเมื่อรีเฟรชหน้าเว็บ
 * 
 * @returns BotLogEntry[] รายการ Activity Log ล่าสุด
 */
const loadSavedBotLogs = (): BotLogEntry[] => {
  try {
    const raw = localStorage.getItem(STORAGE_BOT_LOGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.slice(0, 300);
      }
    }
  } catch {
    // ignore
  }
  return [
    {
      id: 'init-log',
      timestamp: dayjs().format('HH:mm:ss'),
      level: 'info',
      message: 'ระบบพร้อมใช้งาน (สถานะบอท: ปิดอยู่) — ตั้งค่ากลยุทธ์แล้วกด "เปิดบอท (Start)" เพื่อเริ่มทำงาน',
    },
  ];
};

/**
 * โหลดคำสั่งตั้งรอ Buy Limit ที่ค้างไว้ก่อนหน้าจาก LocalStorage เพื่อเช็กจับคู่ย้อนหลังเมื่อเปิดบอทต่อ
 * 
 * @returns PendingBuyOrder | null
 */
const loadSavedPendingBuyOrder = (): PendingBuyOrder | null => {
  try {
    const raw = localStorage.getItem(STORAGE_BOT_PENDING_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.symbol && parsed.limitPrice > 0) {
      return parsed as PendingBuyOrder;
    }
  } catch {
    // ignore
  }
  return null;
};

/**
 * บันทึกหรือลบคำสั่งตั้งรอ Buy Limit ลง LocalStorage
 * 
 * @param order - คำสั่งตั้งรอที่ต้องการบันทึก หรือ null เพื่อลบออก
 * @returns void
 */
const persistPendingBuyOrder = (order: PendingBuyOrder | null): void => {
  try {
    if (order) {
      localStorage.setItem(STORAGE_BOT_PENDING_ORDER_KEY, JSON.stringify(order));
    } else {
      localStorage.removeItem(STORAGE_BOT_PENDING_ORDER_KEY);
    }
  } catch {
    // ignore
  }
};

/**
 * โหลดค่าตั้งค่าบอทจาก LocalStorage (หากไม่มีจะใช้ DEFAULT_BOT_CONFIG)
 * 
 * @returns BotConfig ค่าตั้งค่ากลยุทธ์บอท
 */
const loadSavedBotConfig = (): BotConfig => {
  try {
    const raw = localStorage.getItem(STORAGE_BOT_CONFIG_KEY);
    if (!raw) return DEFAULT_BOT_CONFIG;
    const parsed = JSON.parse(raw);
    // อัปเกรดค่าเริ่มต้น Volume จาก 500k เดิมเป็น 1M
    if (parsed.minVolume === 500000) {
      parsed.minVolume = DEFAULT_BOT_CONFIG.minVolume;
    }
    // ปิดเวลาเข้าซื้อตามโน้ตเป็นค่าเริ่มต้นเพื่อเก็บข้อมูลการเทรดทุกช่วงเวลา (Migrate ครั้งเดียว)
    const noteOffFlag = 'moneylust_bot_note_window_off_v1';
    if (!localStorage.getItem(noteOffFlag)) {
      parsed.useTradingNoteWindow = false;
      localStorage.setItem(noteOffFlag, '1');
    }
    // อัปเดตค่าเริ่มต้นใหม่: เป้ากำไร 2.5%, ปิด Auto Stop Loss, ยอมรับขาดทุนสูงสุด 10% (Migrate ครั้งเดียว)
    const tpSlMigrateFlag = 'moneylust_bot_tp25_sl10_v1';
    if (!localStorage.getItem(tpSlMigrateFlag)) {
      parsed.takeProfitPercent = 2.5;
      parsed.autoStopLossFromProfit = false;
      parsed.stopLossPercent = 10;
      localStorage.setItem(tpSlMigrateFlag, '1');
    }
    // อัปเดตค่าเริ่มต้นใหม่: รอบเช็กตลาด 15 วินาที (Migrate ครั้งเดียว)
    const scan15sFlag = 'moneylust_bot_scan_15s_v1';
    if (!localStorage.getItem(scan15sFlag)) {
      parsed.scanIntervalSeconds = 15;
      localStorage.setItem(scan15sFlag, '1');
    }
    // ปิด Trailing Stop เป็นค่าเริ่มต้น (ล็อกขายทันทีที่ TP +2.5%) และปรับกำไรขั้นต่ำสลับพอร์ตเป็น 1% (Migrate ครั้งเดียว)
    const trailingOffFlag = 'moneylust_bot_trailing_off_v1';
    if (!localStorage.getItem(trailingOffFlag)) {
      parsed.useTrailingStop = false;
      parsed.trailingStopPercent = 1.5;
      if (typeof parsed.rotationMinProfitPercent !== 'number' || parsed.rotationMinProfitPercent >= 2.5) {
        parsed.rotationMinProfitPercent = 1;
      }
      localStorage.setItem(trailingOffFlag, '1');
    }
    // ปรับเวลารอฟื้นจากขาดทุน (Time-Stop) จาก 6 ชม. เหลือ 3 ชม. ทำการ (Migrate ครั้งเดียว)
    const timeStop3hFlag = 'moneylust_bot_timestop_3h_v1';
    if (!localStorage.getItem(timeStop3hFlag)) {
      parsed.timeStopHours = 3;
      localStorage.setItem(timeStop3hFlag, '1');
    }
    // ปรับเป้ากำไร (TP) ค่าเริ่มต้นเป็น 5% ตามผล Backtest (R:R 1:2) (Migrate ครั้งเดียว)
    const tp5MigrateFlag = 'moneylust_bot_tp5_v1';
    if (!localStorage.getItem(tp5MigrateFlag)) {
      parsed.takeProfitPercent = 5;
      localStorage.setItem(tp5MigrateFlag, '1');
    }
    // โหมดโมเมนตัมและแบ่งไม้ถัวยังอยู่ในช่วงพัฒนา จึงบังคับใช้โหมดผสมผสาน (hybrid) เป็นหลัก
    parsed.strategyMode = 'hybrid';
    // แปลงค่าช่วงตลาดเดิม (preMarket/1d/afterHours) เป็นโหมดอัตโนมัติ (auto) เว้นแต่ผู้ใช้ล็อก 5m ไว้
    parsed.scanPeriod = parsed.scanPeriod === '5m' ? '5m' : 'auto';
    // บังคับค่าคอมมิชชันพื้นฐาน 0.10% ตามโครงสร้างจริง Webull Thailand (Auto)
    parsed.feePercent = 0.1;
    // ปรับค่าเริ่มต้น v1.30.0: Volume ขั้นต่ำ 10k, ถือพร้อมกันสูงสุด 4 ตัว, สแกนทุก 2 วินาที (Migrate ครั้งเดียว)
    const v130DefaultsFlag = 'moneylust_bot_v130_defaults_v1';
    if (!localStorage.getItem(v130DefaultsFlag)) {
      parsed.minVolume = 10_000;
      parsed.maxOpenPositions = 4;
      parsed.scanIntervalSeconds = 2;
      localStorage.setItem(v130DefaultsFlag, '1');
    }
    // ปรับค่าเริ่มต้น v1.31.0: เป้ากำไรเริ่มต้น 10% และลดเป้ากำไรครึ่งหนึ่งเมื่อถือเกิน 15 นาทีทำการ (Migrate ครั้งเดียว)
    const v131TpFlag = 'moneylust_bot_v131_tp10_v1';
    if (!localStorage.getItem(v131TpFlag)) {
      parsed.takeProfitPercent = 10;
      parsed.tpHalfAfterMinutes = 15;
      localStorage.setItem(v131TpFlag, '1');
    }
    // ปรับเกณฑ์ห้ามซื้อบนยอดดอย / ย่อตัวขั้นต่ำจาก 10% เป็น 15% (Migrate ครั้งเดียว)
    const v1313PullbackFlag = 'moneylust_bot_v1313_pullback15_v1';
    if (!localStorage.getItem(v1313PullbackFlag)) {
      parsed.minPullbackFromHighPercent = 15;
      localStorage.setItem(v1313PullbackFlag, '1');
    }
    // ปรับค่าเริ่มต้น v1.33.0: ถือสูงสุด 2 ตัว, เป้ากำไรเริ่มต้น 5% (Migrate ครั้งเดียว)
    const v133TuningFlag = 'moneylust_bot_v133_tuning_v1';
    if (!localStorage.getItem(v133TuningFlag)) {
      parsed.maxOpenPositions = 2;
      parsed.takeProfitPercent = 5;
      parsed.tpHalfAfterMinutes = 12;
      localStorage.setItem(v133TuningFlag, '1');
    }
    // ปรับเวลาลดเป้ากำไรครึ่งหนึ่งจาก 15 นาที เป็น 12 นาที ตามผล Backtest (Migrate ครั้งเดียว)
    const v1361TpHalfFlag = 'moneylust_bot_v1361_tphalf12_v1';
    if (!localStorage.getItem(v1361TpHalfFlag)) {
      parsed.tpHalfAfterMinutes = 12;
      localStorage.setItem(v1361TpHalfFlag, '1');
    }
    const v1472Scan15Flag = 'moneylust_bot_v1472_scan15_v1';
    if (!localStorage.getItem(v1472Scan15Flag)) {
      parsed.scanIntervalSeconds = 1.5;
      localStorage.setItem(v1472Scan15Flag, '1');
    }
    const v1491MinChg20Flag = 'moneylust_bot_v1491_minchg20_v1';
    if (!localStorage.getItem(v1491MinChg20Flag)) {
      parsed.minChangePercent = 20;
      localStorage.setItem(v1491MinChg20Flag, '1');
    }
    return { ...DEFAULT_BOT_CONFIG, ...parsed };
  } catch {
    return DEFAULT_BOT_CONFIG;
  }
};

/**
 * โหลดสถานะพอร์ตจำลองจาก LocalStorage (หากไม่มีจะสร้างพอร์ตเริ่มต้น $2,000 เป้าหมาย $5,000)
 * 
 * @returns PaperAccountState สถานะพอร์ตจำลอง
 */
const loadSavedPaperAccount = (): PaperAccountState => {
  try {
    const raw = localStorage.getItem(STORAGE_PAPER_ACCOUNT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        selectedPortfolioId: parsed.selectedPortfolioId || 'paper-default',
        initialCash: Number(parsed.initialCash) > 0 ? Number(parsed.initialCash) : DEFAULT_PAPER_CASH,
        targetEquity: Number(parsed.targetEquity) > 0 ? Number(parsed.targetEquity) : DEFAULT_PAPER_TARGET,
        availableCash: Number(parsed.availableCash) >= 0 ? Number(parsed.availableCash) : DEFAULT_PAPER_CASH,
        positions: Array.isArray(parsed.positions) ? parsed.positions : [],
        trades: Array.isArray(parsed.trades) ? parsed.trades : [],
      };
    }
  } catch {
    // ignore
  }
  return {
    selectedPortfolioId: 'paper-default',
    initialCash: DEFAULT_PAPER_CASH,
    targetEquity: DEFAULT_PAPER_TARGET,
    availableCash: DEFAULT_PAPER_CASH,
    positions: [],
    trades: [],
  };
};

/**
 * คอมโพเนนต์หน้าบอทเทรดจำลอง (Paper Trading Bot Dashboard)
 * 
 * @returns JSX Element หน้าจอควบคุมบอทและพอร์ตจำลอง
 */
export const TradingBot: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar();
  const portfolios = useAppSelector((state) => state.stockPlanner.portfolios);
  const savedPlans = useAppSelector((state) => state.stockPlanner.savedPlans);
  const currentParams = useAppSelector((state) => state.stockPlanner.currentParams);
  const exchangeRate = parseFloat(currentParams.exchangeRate) || getCachedExchangeRate();

  // ค่าเริ่มต้นของบอทต้องเป็น false (ปิดอยู่เสมอจนกว่าผู้ใช้จะกดเปิดเอง)
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [openAccountModal, setOpenAccountModal] = useState<boolean>(false);
  const [openVersionArchive, setOpenVersionArchive] = useState<boolean>(false);
  const [config, setConfig] = useState<BotConfig>(loadSavedBotConfig);
  const [paperAccount, setPaperAccount] = useState<PaperAccountState>(loadSavedPaperAccount);
  const [logs, setLogs] = useState<BotLogEntry[]>(loadSavedBotLogs);
  const [lastScanTime, setLastScanTime] = useState<string | null>(null);
  const [rateLimitUntilMs, setRateLimitUntilMs] = useState<number | null>(null);
  const [rateLimitRemainSec, setRateLimitRemainSec] = useState<number>(0);

  // สถานะการเชื่อมบอทข้ามเครื่อง (GitHub Gist Sync + Remote Control)
  const isLocalHost = isLocalhostRunnerHost();
  const [isRemoteSyncConnected, setIsRemoteSyncConnected] = useState<boolean>(isBotRemoteSyncConfigured);
  const [isRemoteMode, setIsRemoteMode] = useState<boolean>(() => !isLocalHost);
  const [isPrimaryRunnerOnline, setIsPrimaryRunnerOnline] = useState<boolean>(() => isLocalHost);
  const [mqttConnected, setMqttConnected] = useState<boolean>(false);
  const [remoteRunnerLabel, setRemoteRunnerLabel] = useState<string | null>(null);
  const [runnerAlertNotice, setRunnerAlertNotice] = useState<{
    severity: 'warning' | 'info';
    title: string;
    detail: string;
  } | null>(null);

  const myDeviceIdRef = useRef<string>(getOrCreateDeviceId());
  const myDeviceLabelRef = useRef<string>(getCurrentDeviceLabel());
  const scanInFlightRef = useRef<boolean>(false);
  const accountRef = useRef<PaperAccountState>(paperAccount);
  const configRef = useRef<BotConfig>(config);
  const logsRef = useRef<BotLogEntry[]>(logs);
  const lastScanTimeRef = useRef<string | null>(lastScanTime);
  const isRunningRef = useRef<boolean>(isRunning);
  const isRemoteModeRef = useRef<boolean>(isRemoteMode);
  const remoteStateRef = useRef<BotRemoteSyncState | null>(null);
  const lastControlAppliedAtRef = useRef<number>(0);
  const lastRemotePushMsRef = useRef<number>(0);
  const remoteSyncInFlightRef = useRef<boolean>(false);
  const isInitialRemotePullRef = useRef<boolean>(true);
  const lastWindowNoticeRef = useRef<number>(0);
  const rateLimitUntilRef = useRef<number | null>(null);
  const softRateLimitUntilRef = useRef<number | null>(null);
  const wasInHardCooldownRef = useRef<boolean>(false);
  const mqttConnectedRef = useRef<boolean>(false);
  const screenerCacheRef = useRef<{
    period: string;
    fetchedAtMs: number;
    data: ScreenerStockItem[];
  } | null>(null);
  const mqttLatestPricesRef = useRef<
    Record<string, { price: number; volume: number; changePercent: number; timestampMs: number }>
  >({});
  const mqttSubscribedKeyRef = useRef<string>('');
  const runBotCycleRef = useRef<((forceFallbackCheck?: boolean) => Promise<void>) | null>(null);
  const lastMqttTriggerMsRef = useRef<number>(0);
  const noPickSinceRef = useRef<number>(Date.now());
  const fallbackTimerRef = useRef<number | null>(null);
  const pendingBuyOrderRef = useRef<PendingBuyOrder | null>(loadSavedPendingBuyOrder());
  const lastAuditLogAtRef = useRef<number>(0);
  const slCooldownMapRef = useRef<Record<string, number>>({});
  const priceTickHistoryRef = useRef<Record<string, PriceTickPoint[]>>({});
  const insufficientBudgetLogMapRef = useRef<Record<string, number>>({});
  const lastAutoArchiveDateRef = useRef<string>(
    (() => {
      try {
        return localStorage.getItem(STORAGE_LAST_AUTO_ARCHIVE_DATE_KEY) || '';
      } catch {
        return '';
      }
    })()
  );

  // ซิงก์การอัปเกรดค่าเริ่มต้น (v1.49.2: รอบสแกน 1.5 วิ, % บวกขั้นต่ำ 20%) เข้า State ทันทีแม้ผ่าน HMR โดยไม่ต้องกด F5
  useEffect(() => {
    const applyFlag = 'moneylust_bot_v1492_sync_defaults_v1';
    try {
      if (localStorage.getItem(applyFlag)) return;
      localStorage.setItem(applyFlag, '1');
    } catch {
      return;
    }
    setConfig((prev) => {
      const next: BotConfig = {
        ...prev,
        scanIntervalSeconds: 1.5,
        minChangePercent: 20,
      };
      configRef.current = next;
      try {
        localStorage.setItem(STORAGE_BOT_CONFIG_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // นับถอยหลังสถานะ Rate Limit Cooldown บนหน้าเว็บ
  useEffect(() => {
    rateLimitUntilRef.current = rateLimitUntilMs;
    if (!rateLimitUntilMs) {
      setRateLimitRemainSec(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.ceil((rateLimitUntilMs - Date.now()) / 1000));
      setRateLimitRemainSec(diff);
      if (diff <= 0) {
        setRateLimitUntilMs(null);
      }
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [rateLimitUntilMs]);

  useEffect(() => {
    accountRef.current = paperAccount;
    try {
      localStorage.setItem(STORAGE_PAPER_ACCOUNT_KEY, JSON.stringify(paperAccount));
    } catch {
      // ignore
    }
  }, [paperAccount]);

  useEffect(() => {
    configRef.current = config;
    try {
      localStorage.setItem(STORAGE_BOT_CONFIG_KEY, JSON.stringify(config));
    } catch {
      // ignore
    }
  }, [config]);

  // บันทึก Activity Log ลง LocalStorage อัตโนมัติเพื่อให้คงอยู่แม้รีเฟรชหน้าเว็บ
  useEffect(() => {
    logsRef.current = logs;
    try {
      localStorage.setItem(STORAGE_BOT_LOGS_KEY, JSON.stringify(logs.slice(0, 300)));
    } catch {
      // ignore
    }
  }, [logs]);

  useEffect(() => {
    lastScanTimeRef.current = lastScanTime;
  }, [lastScanTime]);

  useEffect(() => {
    isRunningRef.current = isRunning;

    /**
     * ซิงก์สถานะการทำงานจริงของน้อง LustBot (ตื่นเฉพาะตอนเปิดบอทและตลาดเปิดเทรดจริง)
     * ช่วง Overnight / สุดสัปดาห์ / วันหยุดตลาดสหรัฐฯ น้องจะหลับพักผ่อนอัตโนมัติ
     *
     * @returns void
     */
    const syncMascotActiveStatus = (): void => {
      const isMascotActive = isRunning && getUsMarket23hSessionStatus().isTradingActive;
      try {
        localStorage.setItem(BOT_STATUS_STORAGE_KEY, isMascotActive ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent(BOT_STATUS_EVENT, { detail: { isRunning: isMascotActive } }));
    };

    syncMascotActiveStatus();
    if (!isRunning) return;

    const timerId = window.setInterval(syncMascotActiveStatus, 30_000);
    return () => {
      window.clearInterval(timerId);
    };
  }, [isRunning]);

  // เมื่อออกจากหน้า /bot ให้แจ้ง Sidebar ว่าบอทไม่ได้ทำงานอยู่บนหน้านี้แล้ว (น้องกลับมานอนพัก)
  useEffect(() => {
    return () => {
      try {
        localStorage.setItem(BOT_STATUS_STORAGE_KEY, '0');
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent(BOT_STATUS_EVENT, { detail: { isRunning: false } }));
    };
  }, []);

  useEffect(() => {
    isRemoteModeRef.current = isRemoteMode;
  }, [isRemoteMode]);

  // อัปเดตปฏิทินวันหยุดและวันเปิดครึ่งวันตลาดสหรัฐฯ อัตโนมัติตอนเปิดหน้าเว็บและทุกๆ 24 ชม. (ตรงกับโน้ตเตือนสติ)
  useEffect(() => {
    void fetchFinnhubHolidays();
    const dailyHolidayRefresh = window.setInterval(() => {
      void fetchFinnhubHolidays();
    }, 24 * 60 * 60 * 1000);
    return () => window.clearInterval(dailyHolidayRefresh);
  }, []);

  /**
   * เพิ่มบันทึกข้อความใหม่ลงใน Activity Log (จำกัด 300 รายการล่าสุดและเซฟลง LocalStorage)
   * 
   * @param level - ระดับของ Log ('info' | 'success' | 'warning' | 'error')
   * @param message - ข้อความรายละเอียด
   * @returns void
   */
  const appendLog = useCallback((level: BotLogEntry['level'], message: string): void => {
    setLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: dayjs().format('HH:mm:ss'),
        level,
        message,
        botVersion: `v${APP_VERSION}`,
      },
      ...prev.slice(0, 299),
    ]);
  }, []);

  /**
   * อัปเดตค่าตั้งค่าบอททีละฟิลด์
   * 
   * @param key - ชื่อฟิลด์ใน BotConfig
   * @param value - ค่าใหม่
   * @returns void
   */
  const handleChangeConfig = <K extends keyof BotConfig>(key: K, value: BotConfig[K]): void => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  /**
   * รีเซ็ตค่าตั้งค่ากลยุทธ์กลับเป็นค่าเริ่มต้น
   * 
   * @returns void
   */
  const handleResetConfig = (): void => {
    setConfig(DEFAULT_BOT_CONFIG);
    enqueueSnackbar('รีเซ็ตค่าตั้งค่ากลยุทธ์เป็นค่าเริ่มต้นแล้ว', { variant: 'info' });
  };

  /**
   * เปลี่ยนพอร์ตที่ใช้อ้างอิงยอดเงินเริ่มต้นสำหรับพอร์ตจำลอง (ไม่กระทบข้อมูลพอร์ตจริง)
   * 
   * @param portfolioId - รหัสพอร์ต ('paper-default' หรือ id ของพอร์ตในระบบ)
   * @returns void
   */
  const handleSelectPortfolio = (portfolioId: string): void => {
    let baseCash = DEFAULT_PAPER_CASH;
    let targetEquity = DEFAULT_PAPER_TARGET;
    let label = 'พอร์ตจำลองมาตรฐาน';

    if (portfolioId !== 'paper-default') {
      const target = portfolios.find((p) => p.id === portfolioId);
      if (target) {
        const summary = calculatePortfolioSummary(target, savedPlans, exchangeRate);
        baseCash = summary.currentPortfolioValue > 0 ? Number(summary.currentPortfolioValue.toFixed(2)) : DEFAULT_PAPER_CASH;
        targetEquity =
          target.growthPlan?.targetAmount && target.growthPlan.targetAmount > 0
            ? target.growthPlan.targetAmount
            : Math.max(Math.round(baseCash * 2), DEFAULT_PAPER_TARGET);
        label = `อ้างอิงพอร์ต ${target.name}`;
      }
    }

    setPaperAccount({
      selectedPortfolioId: portfolioId,
      initialCash: baseCash,
      targetEquity,
      availableCash: baseCash,
      positions: [],
      trades: [],
    });
    appendLog('info', `เปลี่ยนพอร์ตจำลองเป็น "${label}" (เงินตั้งต้น $${baseCash.toLocaleString()} | เป้าหมาย $${targetEquity.toLocaleString()})`);
    enqueueSnackbar(`สลับพอร์ตจำลองเป็น ${label} เรียบร้อย`, { variant: 'success' });
  };

  /**
   * บันทึกการตั้งค่าเงินต้นตั้งต้นและเป้าหมายใหม่ของพอร์ตจำลอง
   * 
   * @param initialCash - เงินต้นตั้งต้นใหม่ (USD)
   * @param targetEquity - เป้าหมายมูลค่าพอร์ตใหม่ (USD)
   * @param resetPositionsAndTrades - true หากต้องการล้างหุ้นที่ถือและประวัติเทรดเดิมออกด้วย
   * @returns void
   */
  const handleSaveAccountSettings = (
    initialCash: number,
    targetEquity: number,
    resetPositionsAndTrades: boolean
  ): void => {
    setPaperAccount((prev) => {
      const cashDelta = initialCash - prev.initialCash;
      return {
        ...prev,
        initialCash,
        targetEquity,
        availableCash: resetPositionsAndTrades ? initialCash : Math.max(0, prev.availableCash + cashDelta),
        positions: resetPositionsAndTrades ? [] : prev.positions,
        trades: resetPositionsAndTrades ? [] : prev.trades,
      };
    });
    appendLog(
      'info',
      `อัปเดตพอร์ตจำลอง: เงินต้น $${initialCash.toLocaleString()} | เป้าหมาย $${targetEquity.toLocaleString()}${resetPositionsAndTrades ? ' (รีเซ็ตประวัติใหม่)' : ''}`
    );
    enqueueSnackbar('บันทึกเงินต้นและเป้าหมายพอร์ตจำลองเรียบร้อยแล้ว', { variant: 'success' });
  };

  /**
   * รีเซ็ตยอดเงินสด หุ้นที่ถือ และประวัติเทรดของพอร์ตจำลองกลับไปที่เงินตั้งต้นเดิม
   * 
   * @returns void
   */
  const handleResetPaperAccount = (): void => {
    pendingBuyOrderRef.current = null;
    persistPendingBuyOrder(null);
    setPaperAccount((prev) => ({
      ...prev,
      availableCash: prev.initialCash,
      positions: [],
      trades: [],
    }));
    appendLog('warning', `รีเซ็ตพอร์ตจำลองกลับเป็นเงินสดเริ่มต้น $${paperAccount.initialCash.toLocaleString()} แล้ว`);
    enqueueSnackbar('รีเซ็ตพอร์ตจำลองเรียบร้อยแล้ว', { variant: 'info' });
  };

  /**
   * สลับโหมดคำสั่งขายด้วยมือ (Manual Sell Limit) กับโหมดให้บอทจัดการตามกฎต่อ:
   * - หากยังไม่ได้ตั้งขายมือ: ล็อกคำสั่ง Sell Limit ณ ราคาตลาดที่เห็นตอนนั้นจริง และรอพิสูจน์ว่าตลาดหลังจุดนี้ทะลุผ่าน (>) จริง
   * - หากตั้งขายมือค้างไว้แล้ว: ยกเลิกคำสั่งขายมือและคืนสิทธิ์ให้บอทจัดการ TP/SL/TimeStop ตามกฎดั้งเดิมต่อ
   * 
   * @param positionId - รหัสของ Position ที่ต้องการสลับโหมด
   * @returns void
   */
  const handleManualClosePosition = (positionId: string): void => {
    const pos = accountRef.current.positions.find((p) => p.id === positionId);
    if (!pos) return;
    if (pos.haltStatus) {
      enqueueSnackbar(
        `ไม่สามารถดำเนินการกับ ${pos.symbol} ได้ขณะนี้ เนื่องจากติด Halt (${pos.haltStatus.code}: ${pos.haltStatus.reasonThai})`,
        { variant: 'warning' }
      );
      return;
    }

    // กรณีตั้งรอขายด้วยมืออยู่แล้ว -> กดอีกครั้งเพื่อยกเลิกและคืนสิทธิ์ให้บอทจัดการตามกฎต่อ
    if (pos.manualSellLimitPrice && pos.manualSellLimitPrice > 0) {
      const prevLimit = pos.manualSellLimitPrice;
      const nowMs = Date.now();
      const updatedPositions = accountRef.current.positions.map((p) =>
        p.id === positionId
          ? {
              ...p,
              manualSellLimitPrice: undefined,
              manualSellSubmittedAtMs: undefined,
              lastEvaluatedAtMs: nowMs,
            }
          : p
      );
      const nextAccount = { ...accountRef.current, positions: updatedPositions };
      accountRef.current = nextAccount;
      setPaperAccount(nextAccount);
      appendLog(
        'info',
        `🤖 ยกเลิก Manual Sell Limit ${pos.symbol} (@ $${prevLimit.toFixed(3)}) — คืนสิทธิ์ให้บอทจัดการตามกฎต่อ (TP $${pos.takeProfitPrice.toFixed(3)} / SL $${pos.stopLossPrice.toFixed(3)})`
      );
      enqueueSnackbar(`คืนสิทธิ์ ${pos.symbol} ให้บอทจัดการตามกฎต่อแล้ว`, { variant: 'info' });
      return;
    }

    // กรณีปกติ -> ตั้งคำสั่ง Manual Sell Limit ณ ราคาที่เห็นจริงตอนกด และรอตลาดหลังจุดนี้ทะลุผ่าน (>) เพื่อยืนยันการจับคู่จริง
    const limitPrice = pos.currentPrice;
    const submittedAtMs = Date.now();
    const updatedPositions = accountRef.current.positions.map((p) =>
      p.id === positionId
        ? {
            ...p,
            manualSellLimitPrice: limitPrice,
            manualSellSubmittedAtMs: submittedAtMs,
          }
        : p
    );
    const nextAccount = { ...accountRef.current, positions: updatedPositions };
    accountRef.current = nextAccount;
    setPaperAccount(nextAccount);
    appendLog(
      'info',
      `📌 ส่งคำสั่ง Manual Sell Limit ${pos.symbol} (${pos.shares} หุ้น @ $${limitPrice.toFixed(3)}) — รอราคาตลาดจริงหลังจุดนี้ขึ้นสูงกว่า $${limitPrice.toFixed(3)} เพื่อยืนยันการจับคู่`
    );
    enqueueSnackbar(
      isRunningRef.current
        ? `ตั้งขาย Limit ${pos.symbol} @ $${limitPrice.toFixed(3)} แล้ว (รอราคาตลาดจริงทะลุผ่าน)`
        : `ตั้งขาย Limit ${pos.symbol} @ $${limitPrice.toFixed(3)} แล้ว (เปิดบอทเพื่อเริ่มตรวจจับคู่ราคาจริง)`,
      { variant: 'warning' }
    );
  };

  /**
   * อัปโหลดสถานะบอทปัจจุบันขึ้น GitHub Gist (moneylust_bot_state.json) เพื่อซิงค์ข้ามอุปกรณ์
   * 
   * @param overrides - ฟิลด์ที่ต้องการแทนที่เฉพาะจุด (เช่น desiredRunning หรือสลับสิทธิ์เครื่องหลัก)
   * @returns Promise<void>
   */
  const pushBotStateToCloud = useCallback(async (overrides?: Partial<BotRemoteSyncState>): Promise<void> => {
    if (!isBotRemoteSyncConfigured()) return;

    const nowMs = Date.now();
    const prevRemote = remoteStateRef.current;
    const isRemote = isRemoteModeRef.current && !overrides?.runnerDeviceId;

    const payload: BotRemoteSyncState = {
      version: 1,
      desiredRunning: overrides?.desiredRunning ?? isRunningRef.current,
      runnerDeviceId: overrides?.runnerDeviceId ?? (isRemote && prevRemote ? prevRemote.runnerDeviceId : myDeviceIdRef.current),
      runnerDeviceLabel: overrides?.runnerDeviceLabel ?? (isRemote && prevRemote ? prevRemote.runnerDeviceLabel : myDeviceLabelRef.current),
      runnerOnlineAtMs: overrides?.runnerOnlineAtMs ?? (isRemote && prevRemote ? prevRemote.runnerOnlineAtMs : nowMs),
      controlUpdatedAtMs: overrides?.controlUpdatedAtMs ?? (prevRemote?.controlUpdatedAtMs || nowMs),
      controlUpdatedBy: overrides?.controlUpdatedBy ?? (prevRemote?.controlUpdatedBy || myDeviceLabelRef.current),
      lastScanTime: overrides?.lastScanTime !== undefined ? overrides.lastScanTime : lastScanTimeRef.current,
      config: overrides?.config ?? configRef.current,
      account: overrides?.account ?? accountRef.current,
      logs: overrides?.logs ?? logsRef.current.slice(0, 150),
      pendingBuyOrder: overrides?.pendingBuyOrder !== undefined ? overrides.pendingBuyOrder : pendingBuyOrderRef.current,
      pushedAtMs: nowMs,
    };

    const res = await pushBotRemoteState(payload);
    if (res.success) {
      remoteStateRef.current = payload;
      lastRemotePushMsRef.current = nowMs;
    }
  }, []);

  /**
   * ย้ายสิทธิ์ "เครื่องหลัก (Primary Runner)" มารันบนอุปกรณ์ปัจจุบันอย่างชัดเจน
   * 
   * @returns void
   */
  const handleClaimRunner = (): void => {
    const nowMs = Date.now();
    lastControlAppliedAtRef.current = nowMs;
    setIsRemoteMode(false);
    isRemoteModeRef.current = false;
    setRemoteRunnerLabel(null);
    appendLog('info', `🖥️ ย้ายสิทธิ์เครื่องหลักมารันบน "${myDeviceLabelRef.current}" แล้ว`);
    enqueueSnackbar(`ย้ายสิทธิ์เครื่องหลักมาที่ ${myDeviceLabelRef.current} เรียบร้อย`, { variant: 'info' });
    void pushBotStateToCloud({
      runnerDeviceId: myDeviceIdRef.current,
      runnerDeviceLabel: myDeviceLabelRef.current,
      runnerOnlineAtMs: nowMs,
      controlUpdatedAtMs: nowMs,
      controlUpdatedBy: myDeviceLabelRef.current,
    });
  };

  /**
   * สลับสถานะเปิด/ปิดการทำงานของบอท (หากอยู่โหมดรีโมต จะส่งคำสั่งไปให้เครื่องหลักทำตามโดยไม่แย่งสิทธิ์เครื่องหลัก)
   * 
   * @returns void
   */
  const handleToggleBot = (): void => {
    const next = !isRunningRef.current;
    const nowMs = Date.now();
    lastControlAppliedAtRef.current = nowMs;

    // กฎเครื่องหลัก Localhost-Only: หากเปิดจากภายนอก (Vercel / มือถือ) และเครื่องหลัก Localhost ดับอยู่ ห้ามสั่งเปิดบอทเด็ดขาด!
    if (!isLocalHost) {
      if (!isPrimaryRunnerOnline) {
        enqueueSnackbar(
          'ไม่สามารถสั่งเปิดบอทได้ เนื่องจากเครื่องหลัก (Localhost) ปิดอยู่ — กรุณาเปิดเครื่องหลักที่บ้านก่อน',
          { variant: 'error', autoHideDuration: 6000 }
        );
        return;
      }
      if (remoteStateRef.current) {
        setIsRunning(next);
        isRunningRef.current = next;
        const targetLabel = remoteStateRef.current.runnerDeviceLabel || 'เครื่องหลัก (Localhost)';
        enqueueSnackbar(
          `ส่งคำสั่ง "${next ? 'เปิดบอท' : 'หยุดบอท'}" ไปยัง ${targetLabel} แล้ว (มีผลภายใน ~15 วิ)`,
          { variant: next ? 'success' : 'info' }
        );
        void pushBotStateToCloud({
          desiredRunning: next,
          controlUpdatedAtMs: nowMs,
          controlUpdatedBy: myDeviceLabelRef.current,
        });
      }
      return;
    }

    if (isRemoteModeRef.current && remoteStateRef.current) {
      setIsRunning(next);
      isRunningRef.current = next;
      const targetLabel = remoteStateRef.current.runnerDeviceLabel || 'เครื่องหลัก';
      enqueueSnackbar(
        `ส่งคำสั่ง "${next ? 'เปิดบอท' : 'หยุดบอท'}" ไปยัง ${targetLabel} แล้ว (มีผลภายใน ~15 วิ)`,
        { variant: next ? 'success' : 'info' }
      );
      void pushBotStateToCloud({
        desiredRunning: next,
        controlUpdatedAtMs: nowMs,
        controlUpdatedBy: myDeviceLabelRef.current,
      });
      return;
    }

    setIsRunning(next);
    isRunningRef.current = next;
    if (next) {
      lastWindowNoticeRef.current = 0;
      appendLog('success', `เปิดบอทแล้ว [กฎ v${APP_VERSION}] (Top ${config.topRankLimit} Gainers | โหมด ${config.strategyMode.toUpperCase()} | เป้ากำไรสุทธิ +${config.takeProfitPercent}% / SL -${config.stopLossPercent}%)`);
      enqueueSnackbar('เปิดบอทเทรดจำลองแล้ว — เริ่มทำงานทันที', { variant: 'success' });
    } else {
      appendLog('warning', 'หยุดการทำงานบอทชั่วคราวแล้ว');
      enqueueSnackbar('ปิดการทำงานบอทแล้ว', { variant: 'info' });
    }

    void pushBotStateToCloud({
      desiredRunning: next,
      runnerDeviceId: myDeviceIdRef.current,
      runnerDeviceLabel: myDeviceLabelRef.current,
      runnerOnlineAtMs: nowMs,
      controlUpdatedAtMs: nowMs,
      controlUpdatedBy: myDeviceLabelRef.current,
    });
  };

  // ลูปซิงค์สถานะบอทข้ามอุปกรณ์ + รีโมตสั่งเปิด/หยุด ทุกๆ 15 วินาทีผ่าน GitHub Gist เดิม
  useEffect(() => {
    const handleConfigChange = () => {
      setIsRemoteSyncConnected(isBotRemoteSyncConfigured());
    };
    window.addEventListener(GIST_CONFIG_CHANGED_EVENT, handleConfigChange);

    if (!isBotRemoteSyncConfigured()) {
      return () => window.removeEventListener(GIST_CONFIG_CHANGED_EVENT, handleConfigChange);
    }

    const pollRemoteSync = async (): Promise<void> => {
      if (remoteSyncInFlightRef.current) return;
      // เครื่องรองพักการดึงตอนพับจอ ส่วนเครื่องหลักยังคงดึงเพื่อรับคำสั่งหยุด/เปิดระยะไกลได้เสมอ
      if (isRemoteModeRef.current && document.visibilityState !== 'visible') return;

      remoteSyncInFlightRef.current = true;
      try {
        const res = await fetchBotRemoteState();
        if (!res.success) return;

        const remote = res.state;
        if (remote) {
          remoteStateRef.current = remote;
          const otherOnline = isAnotherRunnerOnline(remote, myDeviceIdRef.current);

          if (otherOnline) {
            // มีเครื่องหลักอีกเครื่องออนไลน์อยู่ -> เครื่องนี้เข้าสู่ "โหมดรีโมต" (0 Webull API calls!)
            setIsPrimaryRunnerOnline(true);
            if (!isRemoteModeRef.current) {
              setIsRemoteMode(true);
              isRemoteModeRef.current = true;
              const activeLabel = remote.runnerDeviceLabel || 'เครื่องหลัก';
              if (!isInitialRemotePullRef.current) {
                const switchMsg = `ตรวจพบเครื่องหลัก "${activeLabel}" ออนไลน์อยู่ — เครื่องนี้สลับเป็นโหมดรีโมตอัตโนมัติ (หยุดยิง Webull API ซ้ำ)`;
                appendLog('info', `📱 ${switchMsg}`);
                enqueueSnackbar(switchMsg, { variant: 'info', autoHideDuration: 6000 });
                setRunnerAlertNotice({
                  severity: 'info',
                  title: `สลับเป็นโหมดรีโมต (${activeLabel} กำลังเป็นเครื่องหลัก)`,
                  detail: 'เครื่องนี้หยุดยิง Webull API แล้ว และกำลังซิงค์ข้อมูลจากเครื่องหลักทุก 15 วินาที',
                });
              }
            }
            setRemoteRunnerLabel(remote.runnerDeviceLabel || 'เครื่องหลัก');
            setPaperAccount(remote.account);
            setConfig(remote.config);
            if (Array.isArray(remote.logs) && remote.logs.length > 0) {
              setLogs(remote.logs);
            }
            setLastScanTime(remote.lastScanTime);
            pendingBuyOrderRef.current = remote.pendingBuyOrder || null;
            // อัปเดตสวิตช์แสดงผลตามสถานะล่าสุด (ยกเว้นเพิ่งกดสั่งรีโมตไปภายใน 10 วิ)
            if (remote.controlUpdatedAtMs >= lastControlAppliedAtRef.current) {
              lastControlAppliedAtRef.current = remote.controlUpdatedAtMs;
              setIsRunning(remote.desiredRunning);
              isRunningRef.current = remote.desiredRunning;
            }
            isInitialRemotePullRef.current = false;
            return;
          }

          // กรณีเปิดจากภายนอก (ไม่ใช่ Localhost) และเครื่องหลัก Localhost ขาดการติดต่อไปแล้ว -> ห้ามรับช่วงต่อเป็นเครื่องหลัก!
          if (!isLocalHost) {
            setIsPrimaryRunnerOnline(false);
            setIsRemoteMode(true);
            isRemoteModeRef.current = true;
            setRemoteRunnerLabel(remote.runnerDeviceLabel || 'Localhost');
            setPaperAccount(remote.account);
            setConfig(remote.config);
            if (Array.isArray(remote.logs) && remote.logs.length > 0) {
              setLogs(remote.logs);
            }
            setLastScanTime(remote.lastScanTime);
            setIsRunning(false);
            isRunningRef.current = false;
            setRunnerAlertNotice({
              severity: 'warning',
              title: 'เครื่องหลัก (Localhost) ออฟไลน์ — บอทหยุดทำงานแล้ว',
              detail:
                'ตามกฎเครื่องหลัก บอทจะรันบนเครื่อง Localhost ที่บ้านเท่านั้น และไม่สามารถสั่งเปิดจากภายนอกได้จนกว่าเครื่องหลักจะกลับมาเปิด',
            });
            isInitialRemotePullRef.current = false;
            return;
          }

          // เครื่องนี้คือ Localhost และไม่มีเครื่องหลักอื่นออนไลน์ -> เป็น "เครื่องหลัก (Primary Runner)"
          setIsPrimaryRunnerOnline(true);
          if (isRemoteModeRef.current) {
            const prevRunner = remote.runnerDeviceLabel || 'เครื่องหลักเดิม';
            setIsRemoteMode(false);
            isRemoteModeRef.current = false;
            setRemoteRunnerLabel(null);
            const takeoverMsg = `เครื่องหลักเดิม (${prevRunner}) ขาดการติดต่อเกิน 90 วินาที — เครื่องนี้ (${myDeviceLabelRef.current}) รับช่วงต่อเป็น "เครื่องหลัก" อัตโนมัติแล้ว!`;
            appendLog('warning', `🖥️ ${takeoverMsg}`);
            enqueueSnackbar(takeoverMsg, { variant: 'warning', autoHideDuration: 8000 });
            setRunnerAlertNotice({
              severity: 'warning',
              title: `เครื่องนี้กลายเป็น "เครื่องหลัก (Primary Runner)" แทน ${prevRunner} แล้ว`,
              detail: isRunningRef.current
                ? 'เครื่องหลักเดิมปิดหรือขาดการติดต่อเกิน 90 วินาที — บอทกำลังรันต่อบนเครื่องนี้อัตโนมัติ (กรุณาเปิดหน้าเว็บนี้ค้างไว้หากต้องการให้บอททำงานต่อ)'
                : 'เครื่องหลักเดิมปิดหรือขาดการติดต่อเกิน 90 วินาที — เครื่องนี้รับสิทธิ์เครื่องหลักแทนแล้ว (สถานะบอทปัจจุบัน: ปิดอยู่)',
            });
            await pushBotStateToCloud({
              runnerDeviceId: myDeviceIdRef.current,
              runnerDeviceLabel: myDeviceLabelRef.current,
              runnerOnlineAtMs: Date.now(),
            });
          }

          // โหลดประวัติล่าสุดจาก Cloud ในครั้งแรกที่เปิดเครื่อง (หาก Cloud มีประวัติมากกว่าในเครื่องนี้)
          if (isInitialRemotePullRef.current) {
            isInitialRemotePullRef.current = false;
            if (
              remote.account &&
              (remote.account.trades.length > accountRef.current.trades.length ||
                (remote.account.positions.length > 0 && accountRef.current.positions.length === 0))
            ) {
              setPaperAccount(remote.account);
              accountRef.current = remote.account;
              if (Array.isArray(remote.logs) && remote.logs.length > 0) {
                setLogs(remote.logs);
                logsRef.current = remote.logs;
              }
              if (remote.pendingBuyOrder) {
                pendingBuyOrderRef.current = remote.pendingBuyOrder;
                persistPendingBuyOrder(remote.pendingBuyOrder);
              }
            }
            lastControlAppliedAtRef.current = Math.max(lastControlAppliedAtRef.current, remote.controlUpdatedAtMs || 0);
          } else if (remote.controlUpdatedAtMs > lastControlAppliedAtRef.current) {
            // ตรวจพบคำสั่งระยะไกลใหม่ (เช่น มือถือกดสั่งเปิด/หยุดบอท!)
            lastControlAppliedAtRef.current = remote.controlUpdatedAtMs;
            if (remote.desiredRunning !== isRunningRef.current) {
              setIsRunning(remote.desiredRunning);
              isRunningRef.current = remote.desiredRunning;
              appendLog(
                remote.desiredRunning ? 'success' : 'warning',
                `📡 รับคำสั่งระยะไกลจาก ${remote.controlUpdatedBy}: ${remote.desiredRunning ? 'เปิดบอท (Start)' : 'หยุดบอท (Stop)'}`
              );
              enqueueSnackbar(
                `รับคำสั่งจาก ${remote.controlUpdatedBy}: ${remote.desiredRunning ? 'เปิดบอทแล้ว' : 'หยุดบอทแล้ว'}`,
                { variant: remote.desiredRunning ? 'success' : 'info' }
              );
            }
            await pushBotStateToCloud({
              desiredRunning: remote.desiredRunning,
              runnerDeviceId: myDeviceIdRef.current,
              runnerDeviceLabel: myDeviceLabelRef.current,
              runnerOnlineAtMs: Date.now(),
            });
            return;
          }

          // ส่ง Heartbeat + ซิงค์ข้อมูลล่าสุดขึ้น GitHub ทุก ~30 วินาที (ไม่สร้าง Commit รัวทุก 15 วิ)
          if (Date.now() - lastRemotePushMsRef.current >= 30_000) {
            await pushBotStateToCloud({
              runnerDeviceId: myDeviceIdRef.current,
              runnerDeviceLabel: myDeviceLabelRef.current,
              runnerOnlineAtMs: Date.now(),
            });
          }
        } else {
          // ยังไม่เคยมีไฟล์บอทบน Gist -> สร้างไฟล์เริ่มต้นทันที
          isInitialRemotePullRef.current = false;
          await pushBotStateToCloud({
            runnerDeviceId: myDeviceIdRef.current,
            runnerDeviceLabel: myDeviceLabelRef.current,
            runnerOnlineAtMs: Date.now(),
          });
        }
      } finally {
        remoteSyncInFlightRef.current = false;
      }
    };

    void pollRemoteSync();
    const remoteTimer = window.setInterval(() => {
      void pollRemoteSync();
    }, 15_000);

    return () => {
      window.removeEventListener(GIST_CONFIG_CHANGED_EVENT, handleConfigChange);
      window.clearInterval(remoteTimer);
    };
  }, [appendLog, enqueueSnackbar, pushBotStateToCloud]);

  // ลูปทำงานหลักของบอทจำลองตามรอบที่ตั้งไว้ (รันเฉพาะบน Localhost เมื่อเปิดบอทและไม่ได้อยู่ในโหมดรีโมต)
  useEffect(() => {
    if (!isLocalHost || !isRunning || isRemoteMode) {
      runBotCycleRef.current = null;
      if (fallbackTimerRef.current) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      // คง pendingBuyOrderRef ไว้ใน LocalStorage เพื่อเช็กจับคู่ย้อนหลังเมื่อกดเปิดบอทต่อ
      return;
    }

    noPickSinceRef.current = Date.now();

    const triggerRateLimitCooldown = (reasonMsg?: string) => {
      const cooldownMs = 10 * 60_000; // พัก 10 นาทีอัตโนมัติ
      const until = Date.now() + cooldownMs;
      rateLimitUntilRef.current = until;
      wasInHardCooldownRef.current = true;
      setRateLimitUntilMs(until);
      appendLog('error', `⚠️ ถึงขีดจำกัด Rate Limit ของ Webull API (${reasonMsg || '429'}) — พักการยิง API อัตโนมัติ 10 นาที`);
      enqueueSnackbar('ถึงขีดจำกัด Rate Limit ของ Webull API — พักบอทอัตโนมัติ 10 นาที', {
        variant: 'error',
        autoHideDuration: 6000,
      });
    };

    const runBotCycle = async (forceFallbackCheck: boolean = false): Promise<void> => {
      if (scanInFlightRef.current) return;
      if (rateLimitUntilRef.current && Date.now() < rateLimitUntilRef.current) return;
      if (wasInHardCooldownRef.current) {
        wasInHardCooldownRef.current = false;
        rateLimitUntilRef.current = null;
        appendLog('info', '✅ พ้นช่วงพัก Rate Limit (429) 10 นาทีแล้ว — กลับมาสแกนตลาดต่อตามปกติ');
      }

      // ตรวจสอบช่วงพักคูลดาวน์สั้น (Near Rate Limit Soft Cooldown)
      if (softRateLimitUntilRef.current) {
        if (Date.now() < softRateLimitUntilRef.current) return;
        softRateLimitUntilRef.current = null;
        const resumedRate = getWebullApiRateStatus();
        appendLog(
          'info',
          `✅ พ้นช่วงคูลดาวน์สั้นแล้ว — กลับมาสแกนตลาดต่อตามปกติ (ความถี่ API ล่าสุด ${resumedRate.callsLast60s}/${resumedRate.softLimitPerMin} ครั้ง/นาที)`
        );
      }

      // หากจำนวนการยิง Webull API จริงในรอบ 60 วินาทีล่าสุดเข้าใกล้เพดาน -> ชะลอสั้นอัตโนมัติและแจ้งเตือนใน Log ก่อนชน 429
      const currentRateStatus = getWebullApiRateStatus();
      if (currentRateStatus.isNearLimit && !forceFallbackCheck) {
        const pauseSec = currentRateStatus.suggestedPauseSec;
        softRateLimitUntilRef.current = Date.now() + pauseSec * 1000;
        appendLog(
          'warning',
          `⏳ พักคูลดาวน์สั้น ${pauseSec} วินาที — ยิง Webull API ไปแล้ว ${currentRateStatus.callsLast60s}/${currentRateStatus.softLimitPerMin} ครั้งใน 1 นาที (ใกล้ขีดจำกัด Rate Limit ชะลอเพื่อป้องกัน 429)`
        );
        return;
      }

      // ตรวจสอบตารางตลาดหุ้นสหรัฐฯ แบบ 23 ชม. (23/5): พักอัตโนมัติช่วงสุดสัปดาห์ (ศุกร์ 20:00 - อาทิตย์ 21:00 ET) และช่วงพักเคลียร์ระบบ 1 ชม. (20:00 - 21:00 ET)
      const market23h = getUsMarket23hSessionStatus();
      if (!market23h.isTradingActive) {
        // บันทึกประวัติการเทรดประจำวันลง GitHub Gist Archive อัตโนมัติ (วันละ 1 ครั้งเมื่อตลาดปิดเข้าช่วง Overnight/Weekend)
        const nyDateIso = getUsNyDateIso();
        const isMarketCloseSession =
          market23h.session === 'OVERNIGHT' ||
          market23h.session === 'DAILY_PAUSE' ||
          market23h.session === 'WEEKEND';
        if (
          isMarketCloseSession &&
          isBotRemoteSyncConfigured() &&
          accountRef.current.trades.length > 0 &&
          lastAutoArchiveDateRef.current !== nyDateIso
        ) {
          lastAutoArchiveDateRef.current = nyDateIso;
          try {
            localStorage.setItem(STORAGE_LAST_AUTO_ARCHIVE_DATE_KEY, nyDateIso);
          } catch {
            // ignore storage errors
          }
          const eodSnapshot = buildBotVersionSnapshot(
            accountRef.current,
            configRef.current,
            myDeviceLabelRef.current,
            `ปิดตลาดอัตโนมัติ (EOD ${nyDateIso})`
          );
          const archiveRes = await saveBotVersionSnapshotToGit(eodSnapshot);
          if (archiveRes.success) {
            const { netPL, totalTrades } = eodSnapshot.summary;
            appendLog(
              'success',
              `💾 บันทึกสรุปปิดตลาดอัตโนมัติ (${nyDateIso}) กฎ ${eodSnapshot.botVersion} ลง Git สำเร็จ (${totalTrades} รายการ | P/L ${netPL >= 0 ? '+' : ''}$${netPL.toFixed(2)})`
            );
          } else {
            // หากบันทึกไม่สำเร็จ ให้ล้างค่าเพื่อให้ลองใหม่อัตโนมัติในรอบถัดไป
            lastAutoArchiveDateRef.current = '';
          }
        }

        if (Date.now() - lastWindowNoticeRef.current > 20 * 60_000) {
          lastWindowNoticeRef.current = Date.now();
          appendLog('info', `⏸️ ${market23h.labelThai} — พักการยิง API อัตโนมัติเพื่อกันราคาค้างและประหยัดโควต้า`);
        }
        return;
      }

      scanInFlightRef.current = true;
      try {
        // สลับช่วงเวลา Screener อัตโนมัติตามรอบตลาดสหรัฐฯ จริง 23 ชม. (Pre-Market -> ตลาดปกติ 1d -> After-Hours -> Overnight)
        const liveScanPeriod = config.scanPeriod === '5m' ? '5m' : market23h.scanPeriod;
        const cachedScreener = screenerCacheRef.current;
        const canReuseScreenerCache =
          mqttConnectedRef.current &&
          cachedScreener !== null &&
          cachedScreener.period === liveScanPeriod &&
          Date.now() - cachedScreener.fetchedAtMs < 8_000 &&
          cachedScreener.data.length > 0;

        let res: { success: boolean; data: ScreenerStockItem[]; isRateLimited?: boolean; message?: string };
        if (canReuseScreenerCache && cachedScreener) {
          res = { success: true, data: cachedScreener.data };
        } else {
          res = await fetchWebullScreener('gainers', liveScanPeriod);
          if (res.success && Array.isArray(res.data) && res.data.length > 0) {
            screenerCacheRef.current = {
              period: liveScanPeriod,
              fetchedAtMs: Date.now(),
              data: res.data,
            };
          }
        }
        setLastScanTime(dayjs().format('HH:mm:ss'));

        if (res.isRateLimited) {
          triggerRateLimitCooldown(res.message);
          return;
        }

        if (!res.success || !Array.isArray(res.data)) {
          appendLog('warning', `ไม่สามารถดึงข้อมูล Webull Screener ได้: ${res.message || 'API ไม่ตอบสนอง'}`);
          return;
        }

        const screenerMap = new Map<string, ScreenerStockItem>();
        res.data.forEach((item) => {
          // หากมีราคาสดระดับเสี้ยววินาทีจากท่อ MQTT ล่าสุด (< 10 วินาที) ให้ใช้ราคาสดจาก MQTT ทับทันที
          const mqttTick = mqttLatestPricesRef.current[item.symbol];
          if (mqttTick && Date.now() - mqttTick.timestampMs < 10_000 && mqttTick.price > 0) {
            screenerMap.set(item.symbol, {
              ...item,
              price: mqttTick.price,
              volume: mqttTick.volume > 0 ? mqttTick.volume : item.volume,
              changePercent: mqttTick.changePercent || item.changePercent,
            });
          } else {
            screenerMap.set(item.symbol, item);
          }
        });

        // ซิงก์รายชื่อหุ้นที่ถืออยู่ + Top Rank ให้ท่อ Local MQTT Subscribe รับราคาสดระดับเสี้ยววินาทีอัตโนมัติ
        if (isLocalHost) {
          const watchSet = new Set<string>();
          accountRef.current.positions.forEach((p) => watchSet.add(p.symbol));
          res.data.slice(0, Math.max(10, config.topRankLimit || 10)).forEach((item) => watchSet.add(item.symbol));
          const sortedWatch = Array.from(watchSet).sort();
          const watchKey = sortedWatch.join(',');
          if (watchKey && watchKey !== mqttSubscribedKeyRef.current) {
            mqttSubscribedKeyRef.current = watchKey;
            void fetch('/api/webull/stream/subscribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ scope: 'bot', symbols: sortedWatch }),
            }).catch(() => {
              // ignore if local stream bridge is reconnecting
            });
          }
        }

        // ดึงสถานะหุ้นที่กำลังติด Halt / Suspended สดจาก Nasdaq Trader RSS (แคช 20 วินาที ครอบคลุมทุกรหัส LUDP/M/T1/T2/T12/H10 ฯลฯ)
        const activeHaltsMap = await fetchActiveMarketHalts();

        let nextCash = accountRef.current.availableCash;
        let nextPositions: PaperPosition[] = [...accountRef.current.positions];
        const newTrades = [...accountRef.current.trades];
        let stateChanged = false;

        // 1. อัปเดตราคาจริง + ไล่ตรวจแท่งเทียน 1m ย้อนหลังตั้งแต่เวลาที่ส่งคำสั่งซื้อ เพื่อดูว่า TP / SL / ไม้ถัว เกิดก่อนกัน
        const remainingPositions: PaperPosition[] = [];
        const soldSymbolsThisCycle = new Set<string>();
        const replayBarCount = Math.max(15, config.scanIntervalMinutes * 3);

        for (const pos of nextPositions) {
          // 0. ตรวจสอบว่าหุ้นที่ถืออยู่กำลังติด Halt / Suspended ในตลาดจริงหรือไม่
          //    หากติด Halt (ไม่ว่ารหัสใด: LUDP, M, T1, T2, T12, H10 ฯลฯ) ให้แช่แข็งคำสั่งทั้งหมดเหมือนตลาดจริงจนกว่าจะปลดระงับ!
          const activeHalt = activeHaltsMap.get(pos.symbol);
          if (activeHalt) {
            const nextHaltStatus = {
              code: activeHalt.reasonCode,
              reasonThai: activeHalt.reasonThai,
              haltTime: activeHalt.haltTime,
            };
            const wasHaltedSame =
              pos.haltStatus?.code === nextHaltStatus.code &&
              pos.haltStatus?.haltTime === nextHaltStatus.haltTime;
            if (!wasHaltedSame) {
              stateChanged = true;
              appendLog(
                'warning',
                `⛔ ${pos.symbol} ติด Halt (${activeHalt.reasonCode}: ${activeHalt.reasonThai}) ตั้งแต่ ${activeHalt.haltTime} ET — แช่แข็งคำสั่งซื้อขายทั้งหมดจนกว่าจะกลับมาเปิดซื้อขาย`
              );
            }
            remainingPositions.push({ ...pos, haltStatus: nextHaltStatus });
            continue;
          }

          // หากก่อนหน้านี้ติด Halt แต่ตอนนี้ปลดระงับแล้ว -> ล้างสถานะ Halt และแจ้งเตือน
          let workingPos = pos;
          if (pos.haltStatus) {
            stateChanged = true;
            workingPos = { ...pos, haltStatus: null };
            appendLog(
              'info',
              `✅ ${pos.symbol} ปลดระงับ Halt (${pos.haltStatus.code}) แล้ว — กลับมาติดตามราคาและคำสั่งซื้อขายตามปกติ`
            );
          }

          let livePrice = workingPos.currentPrice;
          let liveVolume = config.minVolume;
          const fromScreener = screenerMap.get(workingPos.symbol);
          const mqttPosTick = mqttLatestPricesRef.current[workingPos.symbol];

          if (mqttPosTick && Date.now() - mqttPosTick.timestampMs < 10_000 && mqttPosTick.price > 0) {
            livePrice = mqttPosTick.price;
            liveVolume = mqttPosTick.volume > 0 ? mqttPosTick.volume : fromScreener?.volume || liveVolume;
          } else if (fromScreener && fromScreener.price > 0) {
            livePrice = fromScreener.price;
            liveVolume = fromScreener.volume;
          } else {
            const quoteRes = await fetchWebullStockQuote(workingPos.symbol);
            if (quoteRes.isRateLimited) {
              triggerRateLimitCooldown(quoteRes.message);
              remainingPositions.push(workingPos);
              continue;
            }
            if (quoteRes.success && quoteRes.data && quoteRes.data.currentPrice > 0) {
              livePrice = quoteRes.data.currentPrice;
              liveVolume = quoteRes.data.volume || liveVolume;
            }
          }

          // คำนวณจำนวนแท่ง 1m ที่ต้องดึงย้อนหลังให้ครอบคลุมถึงจังหวะก่อนหยุดบอท (แม้หยุดไปหลายชั่วโมงก็ไล่ตรวจครบ!)
          const lastCheckMs = workingPos.lastEvaluatedAtMs || workingPos.openedAtMs || Date.now();
          const gapMinutes = Math.ceil(Math.max(0, Date.now() - lastCheckMs) / 60_000) + 10;
          const posReplayBarCount = Math.min(1200, Math.max(replayBarCount, gapMinutes));

          // ดึงแท่งเทียน 1m ย้อนหลังเพื่อไล่ตรวจเหตุการณ์ตามลำดับเวลาจริงตั้งแต่หลังส่งคำสั่งซื้อ/ก่อนหยุดบอท
          const posBarsRes = await fetchWebullIntradayBars(workingPos.symbol, posReplayBarCount);
          if (posBarsRes.isRateLimited) {
            triggerRateLimitCooldown(posBarsRes.message);
            remainingPositions.push({ ...workingPos, currentPrice: livePrice });
            continue;
          }

          // ชั้นป้องกันที่ 2 (Stale Price Guard): หากแท่งเทียน 1m ล่าสุดค้างนิ่งเกิน 5 นาที (ไม่มีการซื้อขายจริงเลย เช่น เพิ่งโดน Halt แต่ฟีดยังไม่อัปเดต)
          // ห้ามจำลองขายด้วย Time-Stop หรือราคาค้าง ให้รอจนกว่าจะมีแท่งเทียนสดใหม่เกิดขึ้นจริง
          const posBars = posBarsRes.success ? posBarsRes.bars : [];
          const latestPosBarTs = posBars.length > 0 ? posBars[posBars.length - 1].timestampMs || 0 : 0;
          const isCandleFrozenStale = latestPosBarTs > 0 && Date.now() - latestPosBarTs > 5 * 60_000;
          if (isCandleFrozenStale) {
            remainingPositions.push({ ...workingPos, currentPrice: livePrice });
            continue;
          }

          const { decision, updatedPosition } = replayPositionWithBars(
            workingPos,
            posBars,
            livePrice,
            config
          );
          if (!pos.tpHalvedAfterTimeout && updatedPosition.tpHalvedAfterTimeout) {
            stateChanged = true;
            const halfMin = config.tpHalfAfterMinutes ?? 12;
            const initPct = pos.initialTakeProfitPercent ?? config.takeProfitPercent;
            const halvedPct = Number((initPct / 2).toFixed(2));
            appendLog(
              'info',
              `⏱️ ถือ ${pos.symbol} เกิน ${halfMin} นาที -> ลดเป้ากำไรลงครึ่งหนึ่ง (${initPct}% → ${halvedPct}%) | TP ใหม่ $${updatedPosition.takeProfitPrice.toFixed(3)}`
            );
          }
          if (
            livePrice !== pos.currentPrice ||
            updatedPosition.pendingStopLossBreached !== pos.pendingStopLossBreached ||
            updatedPosition.inLossRecoveryWait !== pos.inLossRecoveryWait
          ) {
            stateChanged = true;
          }

          if (decision.action === 'SELL') {
            if (config.enforceLiquidityCheck && liveVolume < Math.max(1000, updatedPosition.shares * 5)) {
              appendLog('warning', `${updatedPosition.symbol}: ถึงจุดขายแต่ Volume ตลาดต่ำ (${liveVolume.toLocaleString()}) รอสภาพคล่อง`);
              remainingPositions.push(updatedPosition);
            } else {
              // ขายด้วยราคาลิมิตที่ล็อกไว้ (หรือราคาล่าสุดกรณีหลุด SL ต่อเนื่อง)
              const { trade, netProceeds } = simulateSellExecution(updatedPosition, decision.limitPrice, decision.reason, config);
              nextCash = Number((nextCash + netProceeds).toFixed(2));
              newTrades.unshift(trade);
              soldSymbolsThisCycle.add(updatedPosition.symbol);
              stateChanged = true;
              const plVal = trade.realizedPL ?? 0;
              // หากโดน Stop Loss ที่ไม้สุดท้าย (ครบทุกไม้แล้ว) ให้บันทึก Cooldown รายตัวไว้ (ทำงานเมื่อเปิดสวิตช์ enableSlCooldown)
              const isFinalTrancheSl =
                updatedPosition.tranchesFilled >= updatedPosition.maxTranches &&
                plVal < 0 &&
                (decision.reason.includes('ตัดขาดทุน') || decision.reason.includes('SL'));
              if (isFinalTrancheSl) {
                const cdMin = Math.max(1, config.slCooldownMinutes || 15);
                slCooldownMapRef.current[updatedPosition.symbol] = Date.now() + cdMin * 60_000;
              }
              appendLog(
                plVal >= 0 ? 'success' : 'error',
                `ขาย ${updatedPosition.symbol} (${updatedPosition.shares} หุ้น @ $${trade.price.toFixed(3)}) | ${decision.reason} | P/L: ${plVal >= 0 ? '+' : ''}$${plVal.toFixed(2)}`
              );
            }
          } else if (decision.action === 'BUY_NEXT_TRANCHE') {
            const trancheBudget = Math.min(updatedPosition.allocatedBudget / updatedPosition.maxTranches, nextCash);
            const stockObj: ScreenerStockItem = {
              ...(fromScreener || {
                symbol: updatedPosition.symbol,
                name: updatedPosition.name,
                change: 0,
                changePercent: updatedPosition.entryChangePercent,
                volume: liveVolume,
                marketCap: 0,
                sparkline: [],
              }),
              price: decision.limitPrice,
            };
            const buyRes = simulateBuyExecution(
              stockObj,
              trancheBudget,
              updatedPosition.allocatedBudget,
              updatedPosition.maxTranches,
              config,
              updatedPosition,
              updatedPosition.entryRank,
              'ไม้ถัวเฉลี่ย'
            );
            if (buyRes) {
              nextCash = Number(Math.max(0, nextCash - buyRes.totalSpent).toFixed(2));
              remainingPositions.push(buyRes.position);
              newTrades.unshift(buyRes.trade);
              stateChanged = true;
              const nextSlLabel =
                buyRes.position.tranchesFilled < buyRes.position.maxTranches
                  ? `รับไม้ถัดไป $${buyRes.position.stopLossPrice.toFixed(3)}`
                  : `SL จริง $${buyRes.position.stopLossPrice.toFixed(3)}`;
              appendLog(
                'info',
                `ซื้อถัว ${buyRes.position.symbol} ไม้ ${buyRes.position.tranchesFilled}/${buyRes.position.maxTranches} (${buyRes.trade.shares.toLocaleString()} หุ้น @ $${buyRes.trade.price.toFixed(3)} | ใช้เงิน $${buyRes.totalSpent.toFixed(2)} | ทุนเฉลี่ยใหม่ $${buyRes.position.avgCost.toFixed(3)} | TP ใหม่ $${buyRes.position.takeProfitPrice.toFixed(3)} / ${nextSlLabel})`
              );
            } else {
              // กรณีเงินสดไม่พอรับไม้ถัดไปตามขั้นต่ำ -> ตัดขาดทุนจริงตาม SL เพื่อไม่ให้ปล่อยไหลไร้การป้องกัน
              const { trade, netProceeds } = simulateSellExecution(
                updatedPosition,
                decision.limitPrice,
                `Sell Limit ตัดขาดทุน (งบไม่พอรับไม้ถัวถัดไปที่ $${decision.limitPrice.toFixed(3)})`,
                config
              );
              nextCash = Number((nextCash + netProceeds).toFixed(2));
              newTrades.unshift(trade);
              soldSymbolsThisCycle.add(updatedPosition.symbol);
              stateChanged = true;
              const plVal = trade.realizedPL ?? 0;
              appendLog(
                'error',
                `ขายตัดขาดทุน ${updatedPosition.symbol} (${updatedPosition.shares} หุ้น @ $${trade.price.toFixed(3)}) เพราะงบไม่พอรับไม้ถัดไป | P/L: ${plVal >= 0 ? '+' : ''}$${plVal.toFixed(2)}`
              );
            }
          } else {
            remainingPositions.push(updatedPosition);
          }
        }
        nextPositions = remainingPositions;

        // รีเซ็ตตัวจับเวลาโหมดบังคับซื้อ 1 นาทีใหม่เสมอเมื่อพอร์ตเต็มโควต้า หรือเพิ่งขายหุ้นออกไปในรอบนี้
        // เพื่อไม่ให้เวลาค้างสะสมจากตอนถือเต็มโควต้ามาทำให้บังคับซื้อทันทีใน 2-3 วินาทีหลังขาย!
        if (nextPositions.length >= config.maxOpenPositions || soldSymbolsThisCycle.size > 0) {
          noPickSinceRef.current = Date.now();
          if (fallbackTimerRef.current) {
            window.clearTimeout(fallbackTimerRef.current);
            fallbackTimerRef.current = null;
          }
        }

        // 1.5 ตรวจสอบคำสั่งตั้งรอ Buy Limit จากรอบก่อน (เปิดค้างไว้เช็กจับคู่ทุก 2 วินาที จนกว่าจะจับคู่ได้หรือครบกำหนด 1 นาทีก่อนบังคับซื้อ)
        if (pendingBuyOrderRef.current && nextPositions.length < config.maxOpenPositions && nextCash >= 10) {
          const pending = pendingBuyOrderRef.current;

          if (
            nextPositions.some((p) => p.symbol === pending.symbol) ||
            soldSymbolsThisCycle.has(pending.symbol) ||
            activeHaltsMap.has(pending.symbol)
          ) {
            if (activeHaltsMap.has(pending.symbol)) {
              const h = activeHaltsMap.get(pending.symbol)!;
              appendLog('warning', `⛔ ยกเลิกคำสั่งตั้งรอ ${pending.symbol} เนื่องจากติด Halt (${h.reasonCode}: ${h.reasonThai})`);
            }
            pendingBuyOrderRef.current = null;
            persistPendingBuyOrder(null);
          } else {
            const pendGapMinutes = Math.ceil(Math.max(0, Date.now() - pending.createdAtMs) / 60_000) + 10;
            const pendReplayCount = Math.min(1200, Math.max(replayBarCount, pendGapMinutes));
            const pendBarsRes = await fetchWebullIntradayBars(pending.symbol, pendReplayCount);
            const liveScreener = screenerMap.get(pending.symbol);
            // ตรวจเฉพาะแท่ง 1m ที่เริ่มหลังนาทีที่ตั้งคำสั่ง (กัน Lookahead) และเข้มงวดสูงสุด: ราคาต้องลงไป "ต่ำกว่า" ราคาที่ตั้งไว้ (<) เท่านั้น
            const minPendBarMs = Math.floor(pending.createdAtMs / 60_000) * 60_000 + 60_000;
            const relevantPendBars = pendBarsRes.success
              ? pendBarsRes.bars.filter((b) => !b.timestampMs || b.timestampMs >= minPendBarMs)
              : [];
            const touchedLimitInBars = relevantPendBars.some((b) => b.low > 0 && b.low < pending.limitPrice);
            const touchedLimitLive = Boolean(liveScreener && liveScreener.price > 0 && liveScreener.price < pending.limitPrice);

            if (touchedLimitInBars || touchedLimitLive) {
              pendingBuyOrderRef.current = null;
              persistPendingBuyOrder(null);
              const fillStockObj: ScreenerStockItem = {
                symbol: pending.symbol,
                name: pending.name,
                price: pending.limitPrice,
                change: liveScreener?.change ?? pending.stockSnapshot.change,
                changePercent: liveScreener?.changePercent ?? pending.stockSnapshot.changePercent,
                volume: liveScreener?.volume ?? pending.stockSnapshot.volume,
                marketCap: liveScreener?.marketCap ?? pending.stockSnapshot.marketCap,
                sparkline: liveScreener?.sparkline ?? pending.stockSnapshot.sparkline,
              };
              const equalTrancheBudgetInclusive = Number((pending.allowedBudget / pending.maxTranches).toFixed(2));
              const firstTrancheBudget = Math.min(equalTrancheBudgetInclusive, nextCash);
              const buyRes = simulateBuyExecution(
                fillStockObj,
                firstTrancheBudget,
                pending.allowedBudget,
                pending.maxTranches,
                config,
                undefined,
                pending.entryRank,
                'จับคู่ตั้งรอ (-15%)'
              );
              if (buyRes) {
                nextCash = Number(Math.max(0, nextCash - buyRes.totalSpent).toFixed(2));
                nextPositions.push(buyRes.position);
                newTrades.unshift(buyRes.trade);
                stateChanged = true;
                noPickSinceRef.current = Date.now();
                if (fallbackTimerRef.current) {
                  window.clearTimeout(fallbackTimerRef.current);
                  fallbackTimerRef.current = null;
                }
                appendLog(
                  'success',
                  `✅ คำสั่งตั้งรอ Buy Limit [#${pending.entryRank}] ${pending.symbol} จับคู่สำเร็จ @ $${buyRes.trade.price.toFixed(3)} (${buyRes.trade.shares.toLocaleString()} หุ้น | ใช้เงิน $${buyRes.totalSpent.toFixed(2)} | แบ่ง ${pending.maxTranches} ไม้ | TP $${buyRes.position.takeProfitPrice.toFixed(3)} / SL $${buyRes.position.stopLossPrice.toFixed(3)})`
                );
              }
            } else {
              // ยกเลิกคำสั่งตั้งรอเฉพาะเมื่อถึงจังหวะครบกำหนด 1 นาทีก่อนบังคับซื้อเท่านั้น (ไม่ยกเลิกระหว่างรอทุก 2 วินาที)
              const reachedForcedBuyDeadline =
                forceFallbackCheck ||
                Date.now() - noPickSinceRef.current >= FALLBACK_WAIT_MS ||
                Date.now() - pending.createdAtMs >= FALLBACK_WAIT_MS;

              if (reachedForcedBuyDeadline) {
                pendingBuyOrderRef.current = null;
                persistPendingBuyOrder(null);
                const cancelReason = `ยกเลิกคำสั่งตั้งรอ Buy Limit [#${pending.entryRank}] (ตั้งเมื่อ ${pending.createdAt}) — รอครบ 1 นาทีแล้วราคายังไม่ลงต่ำกว่า $${pending.limitPrice.toFixed(3)} ก่อนเข้าโหมดบังคับซื้อ`;
                newTrades.unshift({
                  id: `cancel-${pending.symbol}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  symbol: pending.symbol,
                  side: 'CANCELLED',
                  orderType: 'LIMIT',
                  shares: 0,
                  price: pending.limitPrice,
                  totalAmount: 0,
                  fee: 0,
                  slippageCost: 0,
                  trancheLabel: `ตั้งรอ ไม้ 1/${pending.maxTranches}`,
                  entryChangePercent: pending.stockSnapshot.changePercent,
                  reason: cancelReason,
                  executedAt: dayjs().format('DD/MM HH:mm:ss'),
                  botVersion: `v${APP_VERSION}`,
                });
                stateChanged = true;
                appendLog('info', `⏳ ${cancelReason}`);
              }
            }
          }
        }

        // 2. ตรวจสอบช่วงเวลาเข้าซื้อตามโน้ตเตือนสติ และกฎงดเปิดไม้ใหม่ 30 นาทีสุดท้ายก่อนปิดตลาด After-Hours
        const now = new Date();
        const seasonInfo = getUsMarketSeasonInfo(now);
        const activeWindow = checkActiveTradingWindow(now, seasonInfo);
        const lateBlockMin = Math.max(5, config.lateAfterHoursBlockMinutes || 30);
        const latePreClose = config.enableBlockLateAfterHoursEntry
          ? isWithinPreCloseWindow(lateBlockMin, now)
          : { isPreClose: false, closeLabel: '' };
        const canEnterNewPosition = (!config.useTradingNoteWindow || Boolean(activeWindow)) && !latePreClose.isPreClose;

        if (!canEnterNewPosition) {
          if (Date.now() - lastWindowNoticeRef.current > 60_000) {
            lastWindowNoticeRef.current = Date.now();
            if (latePreClose.isPreClose) {
              appendLog(
                'info',
                `⏸️ ช่วง ${lateBlockMin} นาทีสุดท้ายก่อนปิดตลาด (${latePreClose.closeLabel}) — งดเปิดไม้ใหม่กันแรงเทขายปิดพอร์ต (ยังเฝ้าดูแลหุ้นที่ถืออยู่ ${nextPositions.length} ตัวปกติ)`
              );
            } else {
              const winText = seasonInfo.windows.map((w) => w.timeRange).join(' / ');
              appendLog('info', `อยู่นอกช่วงเวลาเข้าซื้อตามโน้ต (${winText} น.) — บอทเฝ้าดูแลเฉพาะหุ้นที่ถืออยู่ ${nextPositions.length} ตัว`);
            }
          }
        } else {
          // 3. สแกนเฉพาะ Top N ตัวแรก (ค่าเริ่มต้น 10 ตัวแรก) พร้อมเงื่อนไขพิเศษหุ้นเพิ่งพุ่ง (≤ 25%) + สลับพอร์ตเมื่อมีข่าวดี
          const currentTotalEquity =
            nextCash + nextPositions.reduce((sum, p) => sum + p.shares * p.currentPrice, 0);
          const topList = res.data.slice(0, config.topRankLimit);
          // บันทึกประวัติราคารายวินาที (เก็บย้อนหลัง 60 วินาทีต่อหุ้น) เพื่อตรวจเกณฑ์ดิ่งลงต่อเนื่อง 15 วินาที
          // หาก MQTT เพิ่งป้อน Tick ให้หุ้นตัวนั้นภายใน 1.5 วินาทีล่าสุด ให้ข้ามเพื่อไม่เก็บจุดซ้ำซ้อน
          const nowTickMs = Date.now();
          for (const item of topList) {
            if (item.price > 0) {
              const latestMqtt = mqttLatestPricesRef.current[item.symbol];
              if (latestMqtt && nowTickMs - latestMqtt.timestampMs < 1_500) {
                continue;
              }
              const prevTicks = priceTickHistoryRef.current[item.symbol] || [];
              const pruned = prevTicks.filter((pt) => nowTickMs - pt.ts <= 60_000);
              pruned.push({ ts: nowTickMs, price: item.price });
              priceTickHistoryRef.current[item.symbol] = pruned;
            }
          }
          let boughtCountThisCycle = 0;
          // แสดง Log รายละเอียดการข้ามหุ้น #1-#10 ทุกๆ 60 วินาที เพื่อไม่ให้ Activity Log ไหลเร็วเกินไปเมื่อสแกนทุก 10-15 วินาที
          const shouldEmitAuditLog = Date.now() - lastAuditLogAtRef.current >= 60_000;
          if (shouldEmitAuditLog) {
            lastAuditLogAtRef.current = Date.now();
          }

          // เก็บรายชื่อผู้สมัครที่ผ่านเกณฑ์ความปลอดภัยพื้นฐานไว้สำหรับโหมดสำรอง (เมื่อครบ 6 นาทียังไม่พบตัวตรงกฎ 100%)
          const fallbackPool: Array<{
            stock: ScreenerStockItem;
            entryRank: number;
            allowedBudget: number;
            cappedByMarketCap: boolean;
            maxTranches: number;
            pullback: PullbackAnalysisResult;
            news?: NewsCatalystResult;
          }> = [];

          // ดึงแท่งเทียน 1m เฉพาะหุ้นที่ "ผ่านด่านฟรี" แล้วเท่านั้น (ไม่ติด Halt / ไม่ติด SL Cooldown / ผ่าน Volume & เพดาน +150% / งบพอ)
          // และข้ามการดึงทั้งหมดหากพอร์ตเต็มโควต้าและไม่มีตัวพร้อมสลับพอร์ต -> ประหยัดการยิง /api/webull/bars ลงได้อีก 40-70%
          const hasOpenSlotOrRotation =
            nextPositions.length < config.maxOpenPositions ||
            (config.enableFreshNewsBreakout && Boolean(findStaleProfitablePositionToRotate(nextPositions, config)));

          if ((config.enablePullbackGuard || config.enableFreshNewsBreakout) && hasOpenSlotOrRotation) {
            const symbolsToPrefetch = topList
              .filter((c) => {
                if (nextPositions.some((p) => p.symbol === c.symbol) || soldSymbolsThisCycle.has(c.symbol)) {
                  return false;
                }
                if (activeHaltsMap.has(c.symbol)) return false;
                const cdUntil = slCooldownMapRef.current[c.symbol] || 0;
                if (config.enableSlCooldown && cdUntil > Date.now()) return false;
                if (nextPositions.length < config.maxOpenPositions) {
                  const preCheck = evaluateCandidateEligibility(c, config, nextCash, currentTotalEquity);
                  return preCheck.eligible;
                }
                return c.volume >= config.minVolume && c.changePercent <= config.pennyMaxSpikePercent;
              })
              .map((c) => c.symbol);
            const BATCH_SIZE = 4;
            for (let i = 0; i < symbolsToPrefetch.length; i += BATCH_SIZE) {
              const batch = symbolsToPrefetch.slice(i, i + BATCH_SIZE);
              const t0 = Date.now();
              await Promise.all(batch.map((sym) => fetchWebullIntradayBars(sym, 960)));
              if (i + BATCH_SIZE < symbolsToPrefetch.length && Date.now() - t0 > 50) {
                await new Promise((resolve) => window.setTimeout(resolve, 350));
              }
            }
          }

          for (let rankIdx = 0; rankIdx < topList.length; rankIdx++) {
            if (!hasOpenSlotOrRotation) break;
            const candidate = topList[rankIdx];
            const candidateRank = rankIdx + 1;
            const rankPrefix = `[สแกน #${candidateRank}] ${candidate.symbol} (+${candidate.changePercent.toFixed(1)}% | $${candidate.price.toFixed(3)})`;
            // ห้ามซื้อซ้ำตัวที่ยังถืออยู่ หรือเพิ่งปิดขายในรอบเดียวกัน (หากจะเข้าใหม่รอบหน้าต้องเริ่มประเมินเงื่อนไขทั้งหมดใหม่)
            if (nextPositions.some((p) => p.symbol === candidate.symbol) || soldSymbolsThisCycle.has(candidate.symbol)) {
              continue;
            }

            // ห้ามเข้าซื้อหุ้นที่กำลังติด Halt / Suspended ทุกประเภท (LUDP, M, T1, T2, T12, H10 ฯลฯ)
            const candidateHalt = activeHaltsMap.get(candidate.symbol);
            if (candidateHalt) {
              if (shouldEmitAuditLog && nextPositions.length < config.maxOpenPositions && nextCash >= 10) {
                appendLog(
                  'warning',
                  `${rankPrefix} -> ข้าม: ติด Halt (${candidateHalt.reasonCode}: ${candidateHalt.reasonThai})`
                );
              }
              continue;
            }

            // กฎเสริม (ปิดอยู่เป็นค่าเริ่มต้น): Cooldown หลังโดน Stop Loss ไม้สุดท้าย (ค่าเริ่มต้น 15 นาที)
            if (config.enableSlCooldown) {
              const cdUntil = slCooldownMapRef.current[candidate.symbol] || 0;
              if (cdUntil > Date.now()) {
                if (shouldEmitAuditLog && nextPositions.length < config.maxOpenPositions && nextCash >= 10) {
                  const remainMin = Math.ceil((cdUntil - Date.now()) / 60_000);
                  appendLog('info', `${rankPrefix} -> ข้าม: ติด Cooldown หลังโดน SL ไม้สุดท้าย (รออีก ~${remainMin} นาที)`);
                }
                continue;
              }
            }

            // ดึงแท่งเทียน 1m ย้อนหลัง 960 แท่ง (~16 ชม.) เพื่อครอบคลุมยอดสูงสุดตั้งแต่ After-Hours ก่อนหน้า -> Pre-Market -> ตลาดเปิด
            const barsRes =
              config.enablePullbackGuard || config.enableFreshNewsBreakout
                ? await fetchWebullIntradayBars(candidate.symbol, 960)
                : { success: false, bars: [] };
            const candidateBars = barsRes.success ? barsRes.bars : [];

            // ซิงก์ราคาล่าสุดจากแท่งเทียน 1m ที่สดใหม่ (ภายใน 15 นาที) เพื่อให้ราคาเข้าซื้อและ % ย่อตัวตรงกับตลาดจริง ณ วินาทีนั้นเสมอ
            const latestBar = candidateBars.length > 0 ? candidateBars[candidateBars.length - 1] : null;
            const isLatestBarFresh = Boolean(
              latestBar &&
              latestBar.close > 0 &&
              (!latestBar.timestampMs || Date.now() - latestBar.timestampMs <= 15 * 60_000)
            );

            // ช่วง Overnight 23 ชม. (21:00–04:00 ET): หุ้นบางตัวไม่ได้เปิดเทรด 24H หากไม่มีแท่งราคาสดใน 15 นาทีล่าสุดให้ข้ามทันที (กันซื้อราคาค้าง)
            if (market23h.session === 'OVERNIGHT' && !isLatestBarFresh) {
              if (nextPositions.length < config.maxOpenPositions && nextCash >= 10) {
                appendLog('info', `${rankPrefix} -> ข้าม: ไม่มีราคาซื้อขายสดในช่วง Overnight (ราคาล่าสุดค้างเกิน 15 นาที)`);
              }
              continue;
            }

            const prevCloseForSync = getPreviousClosePrice(candidate);
            let liveCandidate = candidate;
            const freshMqttCandidateTick = mqttLatestPricesRef.current[candidate.symbol];
            const hasFreshMqttTick = Boolean(
              freshMqttCandidateTick &&
              Date.now() - freshMqttCandidateTick.timestampMs < 10_000 &&
              freshMqttCandidateTick.price > 0
            );
            if (hasFreshMqttTick && freshMqttCandidateTick) {
              const syncedPrice = Number(freshMqttCandidateTick.price.toFixed(4));
              const syncedChange = prevCloseForSync > 0 ? Number((syncedPrice - prevCloseForSync).toFixed(4)) : candidate.change;
              const syncedChangePct =
                prevCloseForSync > 0
                  ? Number((((syncedPrice - prevCloseForSync) / prevCloseForSync) * 100).toFixed(2))
                  : candidate.changePercent;
              liveCandidate = {
                ...candidate,
                price: syncedPrice,
                change: syncedChange,
                changePercent: syncedChangePct,
              };
            } else if (isLatestBarFresh && latestBar) {
              const syncedPrice = Number(latestBar.close.toFixed(4));
              const syncedChange = prevCloseForSync > 0 ? Number((syncedPrice - prevCloseForSync).toFixed(4)) : candidate.change;
              const syncedChangePct =
                prevCloseForSync > 0
                  ? Number((((syncedPrice - prevCloseForSync) / prevCloseForSync) * 100).toFixed(2))
                  : candidate.changePercent;
              liveCandidate = {
                ...candidate,
                price: syncedPrice,
                change: syncedChange,
                changePercent: syncedChangePct,
              };
            }
            const liveRankPrefix = `[สแกน #${candidateRank}] ${liveCandidate.symbol} (+${liveCandidate.changePercent.toFixed(1)}% | $${liveCandidate.price.toFixed(3)})`;
            const isFreshBreakout = isFreshBreakoutCandidate(liveCandidate, candidateBars, config);

            // ตรวจว่ายังมีโควต้า/เงินสดพอ หรือต้องใช้โหมดสลับพอร์ต (Profit Rotation) สำหรับหุ้นข่าวดีที่เพิ่งพุ่ง
            const hasFreeSlot = nextPositions.length < config.maxOpenPositions;
            let entryTag = '';
            let rotatedOutPos: PaperPosition | null = null;

            if (!hasFreeSlot || nextCash < 10) {
              // กรณีเต็มโควต้าหรือเงินสดไม่พอ: อนุญาตให้สลับพอร์ตเฉพาะเมื่อเป็นหุ้นเพิ่งพุ่ง (≤ 25%) ที่มีข่าวดีจริง!
              if (!isFreshBreakout || !config.enableProfitRotationOnNews) {
                continue;
              }
              const stalePos = findStaleProfitablePositionToRotate(nextPositions, config);
              if (!stalePos) continue;

              const newsRes = await fetchPositiveNewsCatalyst(candidate.symbol);
              // สลับพอร์ตเพื่อเข้าหุ้นเพิ่งพุ่ง: บล็อกทั้งข่าวร้ายวิกฤตและข่าวเพิ่มทุน/ลบ
              if (newsRes.isCriticalBadNews || newsRes.isOfferingOrSoftBadNews) {
                appendLog('warning', `${rankPrefix} -> บล็อกสลับพอร์ต: พบ${newsRes.labelThai}`);
                continue;
              }
              if (!newsRes.hasPositiveNews) continue;

              rotatedOutPos = stalePos;
              entryTag = ` | ${newsRes.labelThai}: สลับจาก ${stalePos.symbol}`;
            }

            // คำนวณเงินสดที่พร้อมใช้ (รวมเงินที่จะได้จากการขายสลับพอร์ตถ้ามี)
            const simulatedCashAfterRotate = rotatedOutPos
              ? Number((nextCash + rotatedOutPos.shares * rotatedOutPos.currentPrice * (1 - config.feePercent / 100)).toFixed(2))
              : nextCash;

            const check = evaluateCandidateEligibility(
              liveCandidate,
              config,
              simulatedCashAfterRotate,
              currentTotalEquity
            );
            if (!check.eligible) {
              // วิจัยข้อ 1: หากหุ้นผ่านเกณฑ์พื้นฐานแต่ "เงินไม่พอซื้อขั้นต่ำ" ให้บันทึก Log แยกชัดเจน (ทุก 2 น./ตัว) พร้อมงบพอร์ตขั้นต่ำที่แนะนำ
              const isBudgetShortfall = Boolean(check.reason && check.reason.includes('ไม่พอซื้อขั้นต่ำ'));
              if (isBudgetShortfall && hasFreeSlot && nextCash >= 10) {
                const lastBudgetLogMs = insufficientBudgetLogMapRef.current[liveCandidate.symbol] || 0;
                if (Date.now() - lastBudgetLogMs >= 120_000) {
                  insufficientBudgetLogMapRef.current[liveCandidate.symbol] = Date.now();
                  appendLog(
                    'warning',
                    `💸 [เงินไม่พอซื้อ] ${liveRankPrefix} -> ${check.reason} (เงินสดคงเหลือ $${simulatedCashAfterRotate.toFixed(2)} | พอร์ตปัจจุบัน $${currentTotalEquity.toFixed(2)}) — ข้ามไปหาตัวอื่นแทน`
                  );
                }
              } else if (shouldEmitAuditLog && hasFreeSlot && nextCash >= 10) {
                appendLog('info', `${liveRankPrefix} -> ข้าม: ${check.reason}`);
              }
              continue;
            }

            const screenerHigh =
              Array.isArray(liveCandidate.sparkline) && liveCandidate.sparkline.length > 0
                ? Math.max(...liveCandidate.sparkline)
                : liveCandidate.price;

            // หากไม่ใช่หุ้นเพิ่งพุ่งจริงใน 5 นาทีล่าสุด (≤ 25% + ข่าวดี/เก็งกำไร) ต้องผ่านเกณฑ์วิเคราะห์กราฟย้อนหลัง (ไม่ซื้อยอดดอย 30 นาที + ช่วงย่อตัวทั้ง 2 จุด)
            let passedAsFreshBreakout = false;
            if (isFreshBreakout) {
              if (entryTag) {
                passedAsFreshBreakout = true;
              } else {
                const newsRes = await fetchPositiveNewsCatalyst(liveCandidate.symbol);
                // หุ้นเพิ่งพุ่ง 5 นาทีล่าสุด ≤ 25%: บล็อกข่าวร้ายวิกฤต/เพิ่มทุน และต้องมีข่าวดีหรือข่าวเก็งกำไรยืนยันจริง
                if (newsRes.isCriticalBadNews || newsRes.isOfferingOrSoftBadNews) {
                  appendLog('warning', `${liveRankPrefix} -> บล็อกตอนเพิ่งพุ่ง: พบ${newsRes.labelThai}`);
                  continue;
                }
                if (newsRes.hasPositiveNews) {
                  passedAsFreshBreakout = true;
                  entryTag = ` | หุ้นเพิ่งพุ่ง 5น. (ทั้งวัน ≤${config.freshBreakoutMaxPercent}%) + ${newsRes.labelThai}`;
                }
              }
            }

            if (!passedAsFreshBreakout && config.enablePullbackGuard) {
              const pullback = analyzePullbackFromBars(
                liveCandidate.price,
                candidateBars,
                screenerHigh,
                config,
                priceTickHistoryRef.current[candidate.symbol]
              );

              if (!pullback.canBuy) {
                if (shouldEmitAuditLog) {
                  appendLog(
                    'info',
                    `${liveRankPrefix} | ยอดวัน $${pullback.sessionHigh.toFixed(3)} (-${pullback.pullbackFromSessionHighPct.toFixed(1)}%) / 30น. $${pullback.windowHigh.toFixed(3)} (-${pullback.pullbackFromWindowHighPct.toFixed(1)}%) -> ข้าม: ${pullback.reason}`
                  );
                }
                // เก็บเข้ากลุ่มสำรอง (ผ่าน Volume/งบ/กฎ Penny และไม่ติดความเสี่ยงปั่นผิดปกติร่วง > 65% จากยอดวัน)
                if (hasFreeSlot && nextCash >= 10 && !pullback.isAbnormalCrashRisk) {
                  fallbackPool.push({
                    stock: liveCandidate,
                    entryRank: candidateRank,
                    allowedBudget: check.allowedBudget,
                    cappedByMarketCap: check.cappedByMarketCap,
                    maxTranches: check.maxTranches,
                    pullback,
                  });
                }
                continue;
              }

              // ช่วงย่อตัว: บล็อกเฉพาะข่าวร้ายวิกฤต (ล้มละลาย/SEC/Fraud/เพิกถอน) ส่วนข่าวเพิ่มทุนยอมให้เก็งกำไรได้พร้อมแจ้งเตือน
              const newsRes = await fetchPositiveNewsCatalyst(liveCandidate.symbol);
              if (newsRes.isCriticalBadNews) {
                appendLog('warning', `${liveRankPrefix} -> บล็อกข่าวร้ายวิกฤต: พบ${newsRes.labelThai}`);
                continue;
              }
              const newsTag = newsRes.isOfferingOrSoftBadNews
                ? ` | ⚠️ ${newsRes.labelThai} (เก็งกำไรช่วงย่อ)`
                : newsRes.hasPositiveNews
                  ? ` | ${newsRes.labelThai}`
                  : '';
              entryTag = ` | ${pullback.reason}${newsTag}`;
            }

            // หากต้องสลับพอร์ต ให้ดำเนินการขายทำกำไรตัวเก่าที่ค้างอยู่นานก่อน
            if (rotatedOutPos) {
              const { trade: sellTrade, netProceeds } = simulateSellExecution(
                rotatedOutPos,
                rotatedOutPos.currentPrice,
                `Sell Limit สลับพอร์ตทำกำไร (เข้าหุ้นข่าวดี ${liveCandidate.symbol})`,
                config
              );
              nextCash = Number((nextCash + netProceeds).toFixed(2));
              nextPositions = nextPositions.filter((p) => p.id !== rotatedOutPos!.id);
              newTrades.unshift(sellTrade);
              stateChanged = true;
              appendLog(
                'success',
                `สลับพอร์ต: ขายทำกำไร ${rotatedOutPos.symbol} @ $${sellTrade.price.toFixed(3)} (+$${(sellTrade.realizedPL ?? 0).toFixed(2)}) เพื่อเข้าหุ้นข่าวดี ${liveCandidate.symbol}`
              );
            }

            // แบ่งงบไม้เท่าๆ กันโดยคิดค่าธรรมเนียมรวมไว้ในงบแต่ละไม้เรียบร้อยแล้ว
            const equalTrancheBudgetInclusive = Number((check.allowedBudget / check.maxTranches).toFixed(2));
            const firstTrancheBudget = Math.min(equalTrancheBudgetInclusive, nextCash);
            const buySourceLabel = passedAsFreshBreakout
              ? 'เคสพิเศษ (เพิ่งพุ่ง+ข่าวดี)'
              : 'ตรงกฎ 100%';
            const buyRes = simulateBuyExecution(
              liveCandidate,
              firstTrancheBudget,
              check.allowedBudget,
              check.maxTranches,
              config,
              undefined,
              candidateRank,
              buySourceLabel
            );
            if (buyRes) {
              nextCash = Number(Math.max(0, nextCash - buyRes.totalSpent).toFixed(2));
              nextPositions.push(buyRes.position);
              newTrades.unshift(buyRes.trade);
              stateChanged = true;
              boughtCountThisCycle += 1;
              noPickSinceRef.current = Date.now();
              if (fallbackTimerRef.current) {
                window.clearTimeout(fallbackTimerRef.current);
                fallbackTimerRef.current = null;
              }
              if (pendingBuyOrderRef.current) {
                pendingBuyOrderRef.current = null;
                persistPendingBuyOrder(null);
              }
              appendLog(
                'success',
                `เข้าซื้อ ${liveCandidate.symbol} [${buyRes.position.marketSessionLabel || '-'}] (ปัจจุบัน +${liveCandidate.changePercent.toFixed(1)}% -> แบ่ง ${check.maxTranches} ไม้เท่ากัน${check.cappedByMarketCap ? ' | คุม 1% MCap' : ''}${entryTag}) จำนวน ${buyRes.trade.shares.toLocaleString()} หุ้น @ $${buyRes.trade.price.toFixed(3)} (ใช้เงิน $${buyRes.totalSpent.toFixed(2)}) | TP $${buyRes.position.takeProfitPrice.toFixed(3)} / SL $${buyRes.position.stopLossPrice.toFixed(3)}`
              );
            }
          }

          // 4. โหมดสำรองบังคับซื้อ (1 นาที): หากเปิดใช้งานและยังมีโควต้า/เงินสดเหลือ แต่ครบ 1 นาทียังเลือกหุ้นตรงกฎ 100% ไม่ได้เลย ให้บังคับเลือกตัวปลอดภัยใกล้เคียงกฎที่สุด
          if (
            config.enableForcedFallbackBuy !== false &&
            boughtCountThisCycle === 0 &&
            nextPositions.length < config.maxOpenPositions &&
            nextCash >= 10
          ) {
            const elapsedNoPickMs = Date.now() - noPickSinceRef.current;
            if (forceFallbackCheck || elapsedNoPickMs >= FALLBACK_WAIT_MS) {
              if (fallbackTimerRef.current) {
                window.clearTimeout(fallbackTimerRef.current);
                fallbackTimerRef.current = null;
              }
              if (pendingBuyOrderRef.current) {
                pendingBuyOrderRef.current = null;
                persistPendingBuyOrder(null);
              }

              // ดึงข่าวของหุ้นในกลุ่มสำรองแบบแบ่งชุดทีละ 4 ตัว (คุม Burst กัน 429 และไม่หน่วงถ้าติดแคช 2 นาที)
              const enrichedPool: Array<(typeof fallbackPool)[number] & { news: NewsCatalystResult }> = [];
              const NEWS_BATCH_SIZE = 4;
              for (let i = 0; i < fallbackPool.length; i += NEWS_BATCH_SIZE) {
                const batch = fallbackPool.slice(i, i + NEWS_BATCH_SIZE);
                const t0 = Date.now();
                const resolvedBatch = await Promise.all(
                  batch.map(async (item) => ({
                    ...item,
                    news: item.news || (await fetchPositiveNewsCatalyst(item.stock.symbol)),
                  }))
                );
                enrichedPool.push(...resolvedBatch);
                if (i + NEWS_BATCH_SIZE < fallbackPool.length && Date.now() - t0 > 50) {
                  await new Promise((resolve) => window.setTimeout(resolve, 350));
                }
              }

              const safest = selectSafestFallbackCandidate(enrichedPool, config);
              if (safest) {
                const matchedFallback = enrichedPool.find((e) => e.stock.symbol === safest.stock.symbol);
                const equalTrancheBudgetInclusive = Number((safest.allowedBudget / safest.maxTranches).toFixed(2));
                const firstTrancheBudget = Math.min(equalTrancheBudgetInclusive, nextCash);
                const missedRulesText = matchedFallback
                  ? summarizeMissedEntryRules(matchedFallback.pullback, config)
                  : safest.summaryReason;
                const buyRes = simulateBuyExecution(
                  safest.stock,
                  firstTrancheBudget,
                  safest.allowedBudget,
                  safest.maxTranches,
                  config,
                  undefined,
                  matchedFallback?.entryRank,
                  'บังคับซื้อ (โหมดสำรอง 1 น.)',
                  missedRulesText
                );
                if (buyRes) {
                  nextCash = Number(Math.max(0, nextCash - buyRes.totalSpent).toFixed(2));
                  nextPositions.push(buyRes.position);
                  newTrades.unshift(buyRes.trade);
                  stateChanged = true;
                  noPickSinceRef.current = Date.now();
                  appendLog(
                    'success',
                    `🛡️ เข้าซื้อ ${safest.stock.symbol} [${buyRes.position.marketSessionLabel || '-'}] (+${safest.stock.changePercent.toFixed(1)}% -> แบ่ง ${safest.maxTranches} ไม้เท่ากัน${safest.cappedByMarketCap ? ' | คุม 1% MCap' : ''} | ขาดกฎ: ${missedRulesText} | ${safest.summaryReason}) จำนวน ${buyRes.trade.shares.toLocaleString()} หุ้น @ $${buyRes.trade.price.toFixed(3)} (ใช้เงิน $${buyRes.totalSpent.toFixed(2)}) | TP $${buyRes.position.takeProfitPrice.toFixed(3)} / SL $${buyRes.position.stopLossPrice.toFixed(3)}`
                  );
                }
              } else {
                noPickSinceRef.current = Date.now();
                appendLog(
                  'info',
                  `ครบ 1 นาทีแล้ว แต่ยังไม่มีหุ้นใน Top ${config.topRankLimit} ที่ผ่านเกณฑ์ความปลอดภัยขั้นพื้นฐาน (Volume/งบขั้นต่ำ/ไม่ติดข่าววิกฤต) — รอตรวจรอบถัดไป`
                );
              }
            } else if (!fallbackTimerRef.current) {
              // ตั้งคำสั่งรอ Buy Limit ให้หุ้นที่ "เข้าใกล้กฎย่อตัว 100% มากที่สุด" (เหลือระยะย่อน้อยที่สุดเพื่อครบเกณฑ์ -10% ทั้ง 2 จุด)
              if (fallbackPool.length > 0 && !pendingBuyOrderRef.current) {
                const minPullbackPct = Math.max(1, config.minPullbackFromHighPercent || 15);
                const closestCandidates = fallbackPool
                  .map((item) => {
                    const refHigh = Math.min(item.pullback.sessionHigh, item.pullback.windowHigh);
                    const targetLimit = Number(Math.max(0.001, refHigh * (1 - minPullbackPct / 100)).toFixed(4));
                    const gapPct =
                      item.stock.price > 0 ? ((item.stock.price - targetLimit) / item.stock.price) * 100 : 999;
                    return { item, targetLimit, gapPct };
                  })
                  .filter((c) => c.targetLimit < c.item.stock.price && c.gapPct > 0)
                  .sort((a, b) => a.gapPct - b.gapPct || a.item.entryRank - b.item.entryRank);

                const bestNear = closestCandidates[0];
                if (bestNear) {
                  const topNear = bestNear.item;
                  const targetLimit = bestNear.targetLimit;
                  pendingBuyOrderRef.current = {
                    id: `pend-${topNear.stock.symbol}-${Date.now()}`,
                    symbol: topNear.stock.symbol,
                    name: topNear.stock.name,
                    entryRank: topNear.entryRank,
                    limitPrice: targetLimit,
                    allowedBudget: topNear.allowedBudget,
                    cappedByMarketCap: topNear.cappedByMarketCap,
                    maxTranches: topNear.maxTranches,
                    stockSnapshot: {
                      price: topNear.stock.price,
                      change: topNear.stock.change,
                      changePercent: topNear.stock.changePercent,
                      volume: topNear.stock.volume,
                      marketCap: topNear.stock.marketCap,
                      sparkline: topNear.stock.sparkline,
                    },
                    reason: `ตั้งรอ Buy Limit ตัวใกล้กฎที่สุด (เหลืออีก -${bestNear.gapPct.toFixed(1)}% ครบเกณฑ์ -${minPullbackPct}%)`,
                    createdAt: dayjs().format('HH:mm:ss'),
                    createdAtMs: Date.now(),
                  };
                  persistPendingBuyOrder(pendingBuyOrderRef.current);
                  appendLog(
                    'info',
                    `📌 ตั้งคำสั่งรอ Buy Limit ตัวใกล้กฎที่สุด [#${topNear.entryRank}] ${topNear.stock.symbol} @ $${targetLimit.toFixed(3)} (เหลืออีก -${bestNear.gapPct.toFixed(1)}% ครบเกณฑ์ -${minPullbackPct}% — เช็กจับคู่ในรอบถัดไป)`
                  );
                }
              }

              const waitMs = Math.max(5_000, FALLBACK_WAIT_MS - elapsedNoPickMs);
              appendLog(
                'info',
                `รอบนี้ยังไม่พบตัวตรงกฎ 100% — ตั้งเวลารอ ${Math.ceil(waitMs / 1000)} วินาที หากครบ 1 นาทียังไม่มีตัวตรงกฎจะบังคับเลือกตัวปลอดภัยใกล้เคียงกฎที่สุดอัตโนมัติ`
              );
              fallbackTimerRef.current = window.setTimeout(() => {
                fallbackTimerRef.current = null;
                void runBotCycle(true);
              }, waitMs);
            }
          }
        }

        if (stateChanged) {
          // กัน Race Condition: หากผู้ใช้เพิ่งกด "ขายทันที" หรือ "ให้บอทจัดการต่อ" ระหว่างที่รอบนี้กำลัง await API อยู่
          // ให้คงสถานะ manualSellLimitPrice / manualSellSubmittedAtMs ล่าสุดจาก accountRef.current ไว้เสมอ
          const latestManualStateById = new Map(
            accountRef.current.positions.map((p) => [
              p.id,
              {
                manualSellLimitPrice: p.manualSellLimitPrice,
                manualSellSubmittedAtMs: p.manualSellSubmittedAtMs,
              },
            ])
          );
          const mergedPositions = nextPositions.map((p) => {
            const latestManual = latestManualStateById.get(p.id);
            if (!latestManual) return p;
            return {
              ...p,
              manualSellLimitPrice: latestManual.manualSellLimitPrice,
              manualSellSubmittedAtMs: latestManual.manualSellSubmittedAtMs,
            };
          });

          const updatedAccount: PaperAccountState = {
            ...accountRef.current,
            availableCash: nextCash,
            positions: mergedPositions,
            trades: newTrades.slice(0, 500),
          };
          const tradeCountChanged = updatedAccount.trades.length !== accountRef.current.trades.length;
          setPaperAccount(updatedAccount);
          accountRef.current = updatedAccount;
          // หากมีการซื้อหรือขายเกิดขึ้น ให้ Push ขึ้น GitHub ทันทีเพื่อให้มือถือเห็นแบบ Real-time
          if (tradeCountChanged) {
            void pushBotStateToCloud({ account: updatedAccount });
          }
        }
      } catch {
        appendLog('error', 'เกิดข้อผิดพลาดระหว่างรันรอบสแกน Webull API');
      } finally {
        scanInFlightRef.current = false;
      }
    };

    runBotCycleRef.current = runBotCycle;
    void runBotCycle(false);
    const intervalMs = Math.max(1.5, config.scanIntervalSeconds || 1.5) * 1000;
    const intervalId = window.setInterval(() => {
      void runBotCycle(false);
    }, intervalMs);

    return () => {
      runBotCycleRef.current = null;
      window.clearInterval(intervalId);
      if (fallbackTimerRef.current) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
    };
  }, [isLocalHost, isRunning, isRemoteMode, config, appendLog, enqueueSnackbar, pushBotStateToCloud]);

  // ลูปเชื่อมท่อ Webull TH MQTT Streaming ระดับเสี้ยววินาที (ทำงานเฉพาะบน Localhost เครื่องหลักเท่านั้น)
  useEffect(() => {
    if (!isLocalHost || !isRunning || isRemoteMode) {
      setMqttConnected(false);
      mqttConnectedRef.current = false;
      if (isLocalHost && mqttSubscribedKeyRef.current) {
        mqttSubscribedKeyRef.current = '';
        void fetch('/api/webull/stream/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scope: 'bot', symbols: [] }),
        }).catch(() => {
          // ignore
        });
      }
      return;
    }

    const es = new EventSource('/api/webull/stream');

    es.addEventListener('status', (ev) => {
      try {
        const st = JSON.parse((ev as MessageEvent).data) as { connected?: boolean };
        const nextConn = Boolean(st.connected);
        setMqttConnected(nextConn);
        mqttConnectedRef.current = nextConn;
      } catch {
        // ignore parse error
      }
    });

    es.addEventListener('snapshot', (ev) => {
      try {
        const snap = JSON.parse((ev as MessageEvent).data) as {
          symbol: string;
          price: number;
          volume: number;
          changePercent: number;
          timestampMs: number;
        };
        if (!snap?.symbol || !snap.price || snap.price <= 0) return;

        const nowMs = Date.now();
        mqttLatestPricesRef.current[snap.symbol] = {
          price: snap.price,
          volume: snap.volume || 0,
          changePercent: snap.changePercent || 0,
          timestampMs: nowMs,
        };

        // ปั้นแท่งเทียน 1 นาทีแท่งปัจจุบัน (OHLC) สดระดับเสี้ยววินาทีจาก MQTT เพื่อลดการยิง REST /api/webull/bars ลง ~85%
        applyMqttTickToIntradayBarsCache(snap.symbol, snap.price, snap.volume || 0, nowMs);

        // เก็บประวัติราคาระดับเสี้ยววินาทีเข้า priceTickHistoryRef เพื่อให้กฎ "ไหลลงต่อเนื่อง 15 วิ" แม่นระดับ Tick!
        const prevTicks = priceTickHistoryRef.current[snap.symbol] || [];
        const trimmed = prevTicks.filter((pt) => nowMs - pt.ts <= 60_000);
        trimmed.push({ ts: nowMs, price: snap.price });
        priceTickHistoryRef.current[snap.symbol] = trimmed;

        // หากเป็นหุ้นที่บอทกำลังถืออยู่ -> อัปเดตราคาหน้าจอทันที และสั่งเช็กปิดออเดอร์ระดับเสี้ยววินาทีเมื่อทะลุ TP/SL/Manual Limit
        const heldPos = accountRef.current.positions.find((p) => p.symbol === snap.symbol && !p.haltStatus);
        if (heldPos) {
          if (Math.abs(heldPos.currentPrice - snap.price) > 0.00001) {
            setPaperAccount((prev) => ({
              ...prev,
              positions: prev.positions.map((p) =>
                p.symbol === snap.symbol ? { ...p, currentPrice: snap.price } : p
              ),
            }));
          }

          const hitManualSell =
            Boolean(heldPos.manualSellLimitPrice && heldPos.manualSellLimitPrice > 0) &&
            snap.price > (heldPos.manualSellLimitPrice || Infinity);
          const hitAutoExit =
            !heldPos.manualSellLimitPrice &&
            (snap.price > heldPos.takeProfitPrice || snap.price <= heldPos.stopLossPrice);

          if ((hitManualSell || hitAutoExit) && nowMs - lastMqttTriggerMsRef.current > 500) {
            lastMqttTriggerMsRef.current = nowMs;
            void runBotCycleRef.current?.(false);
          }
        }
      } catch {
        // ignore malformed frame
      }
    });

    es.onerror = () => {
      setMqttConnected(false);
      mqttConnectedRef.current = false;
    };

    return () => {
      es.close();
      setMqttConnected(false);
      mqttConnectedRef.current = false;
    };
  }, [isLocalHost, isRunning, isRemoteMode]);

  return (
    <Box sx={{ py: 3, px: { xs: 1.5, sm: 3 }, minHeight: '100vh' }}>
      <Container maxWidth="xl" disableGutters>
        {/* แถบแจ้งเตือนการสลับสิทธิ์เครื่องหลักอัตโนมัติ (Auto Failover / Remote Switch) */}
        {runnerAlertNotice && (
          <Alert
            severity={runnerAlertNotice.severity}
            onClose={() => setRunnerAlertNotice(null)}
            sx={{ mb: 2.5, borderRadius: '12px', fontFamily: 'Prompt', fontSize: '0.84rem' }}
          >
            <strong>{runnerAlertNotice.title}</strong> — {runnerAlertNotice.detail}
          </Alert>
        )}
        {/* แถบแจ้งเตือน Rate Limit พร้อมตัวนับถอยหลัง Cooldown */}
        {rateLimitUntilMs && rateLimitRemainSec > 0 && (
          <Alert
            severity="error"
            onClose={() => setRateLimitUntilMs(null)}
            sx={{ mb: 2.5, borderRadius: '12px', fontFamily: 'Prompt', fontSize: '0.84rem' }}
          >
            ⚠️ <strong>ถึงขีดจำกัด Rate Limit (429) ของ Webull API</strong> — บอทกำลังพักการยิง API อัตโนมัติเพื่อป้องกันการถูกบล็อก จะกลับมาทำงานต่อในอีก{' '}
            <strong>
              {Math.floor(rateLimitRemainSec / 60)} นาที {rateLimitRemainSec % 60} วินาที
            </strong>
          </Alert>
        )}
        {/* 1. แถบควบคุมบอท + เลือกพอร์ต + เปิด/ปิดบอท + สถานะรีโมตข้ามเครื่อง */}
        <BotHeaderBar
          isRunning={isRunning}
          onToggleBot={handleToggleBot}
          selectedPortfolioId={paperAccount.selectedPortfolioId}
          portfolios={portfolios}
          onSelectPortfolio={handleSelectPortfolio}
          onResetPaperAccount={handleResetPaperAccount}
          lastScanTime={lastScanTime}
          isRemoteSyncConnected={isRemoteSyncConnected}
          isRemoteMode={isRemoteMode}
          remoteRunnerLabel={remoteRunnerLabel}
          currentDeviceLabel={myDeviceLabelRef.current}
          onClaimRunner={handleClaimRunner}
          isLocalHost={isLocalHost}
          isPrimaryRunnerOnline={isPrimaryRunnerOnline}
          mqttConnected={mqttConnected}
        />

        {/* 2. การ์ดสรุปพอร์ตจำลอง + แถบเป้าหมาย */}
        <PaperPortfolioCards
          account={paperAccount}
          exchangeRate={exchangeRate}
          maxOpenPositions={config.maxOpenPositions}
          isRunning={isRunning}
          onEditAccountSettings={() => setOpenAccountModal(true)}
        />

        {/* 3. แผงตั้งค่ากลยุทธ์ (ซ้าย) + หุ้นที่ถือ/ประวัติ/Activity Log (ขวา) */}
        <Grid container spacing={2.5} alignItems="stretch">
          <Grid size={{ xs: 12, lg: 5 }}>
            <BotConfigPanel
              config={config}
              totalEquity={
                paperAccount.availableCash +
                paperAccount.positions.reduce((sum, p) => sum + p.shares * p.currentPrice, 0)
              }
              onChangeConfig={handleChangeConfig}
              onResetConfig={handleResetConfig}
              isRunning={isRunning}
            />
          </Grid>

          <Grid size={{ xs: 12, lg: 7 }}>
            <BotPositionsAndLogSection
              isRunning={isRunning}
              positions={paperAccount.positions}
              trades={paperAccount.trades}
              logs={logs}
              onClearLogs={() => setLogs([])}
              onManualClosePosition={handleManualClosePosition}
              onOpenVersionArchive={() => setOpenVersionArchive(true)}
            />
          </Grid>
        </Grid>

        {/* 4. หน้าต่างตั้งค่าเงินต้นและเป้าหมายพอร์ตจำลอง */}
        <PaperAccountSettingsModal
          open={openAccountModal}
          onClose={() => setOpenAccountModal(false)}
          currentInitialCash={paperAccount.initialCash}
          currentTargetEquity={paperAccount.targetEquity}
          exchangeRate={exchangeRate}
          onSave={handleSaveAccountSettings}
        />

        {/* 5. หน้าต่างบันทึกและเปรียบเทียบประวัติการเทรดรายเวอร์ชันกฎบอทลง GitHub Gist */}
        <BotVersionArchiveDialog
          open={openVersionArchive}
          onClose={() => setOpenVersionArchive(false)}
          account={paperAccount}
          config={config}
          isRemoteSyncConnected={isRemoteSyncConnected}
          deviceLabel={myDeviceLabelRef.current}
          onSavedLog={(msg) => appendLog('success', msg)}
        />
      </Container>
    </Box>
  );
};

export default TradingBot;
