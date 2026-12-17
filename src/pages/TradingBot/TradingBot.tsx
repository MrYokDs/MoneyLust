/** Route: /bot */
/**
 * Page Component: TradingBot.tsx
 * หน้าควบคุมบอทเทรดจำลอง (Paper Trading Bot) และพอร์ตจำลองอิงราคาจริงจาก Webull OpenAPI
 * ค่าเริ่มต้นของบอทจะเป็น "ปิดอยู่ (false)" เสมอ ผู้ใช้ต้องกดเปิดเองเท่านั้น
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Box, Container, Grid } from '@mui/material';
import { useSnackbar } from 'notistack';
import dayjs from 'dayjs';
import { useAppSelector } from '../../store';
import { getCachedExchangeRate } from '../../utils/exchangeRate';
import { calculatePortfolioSummary } from '../../utils/stockMath';
import { fetchWebullScreener } from '../../utils/webullService';
import {
  BotConfig,
  BotLogEntry,
  DEFAULT_BOT_CONFIG,
  PaperAccountState,
} from './types';
import BotHeaderBar from './sections/BotHeaderBar';
import PaperPortfolioCards from './sections/PaperPortfolioCards';
import BotConfigPanel from './sections/BotConfigPanel';
import BotPositionsAndLogSection from './sections/BotPositionsAndLogSection';
import PaperAccountSettingsModal from './sections/PaperAccountSettingsModal';

const STORAGE_BOT_CONFIG_KEY = 'moneylust_paper_bot_config';
const STORAGE_PAPER_ACCOUNT_KEY = 'moneylust_paper_bot_account';
const DEFAULT_PAPER_CASH = 2000;
const DEFAULT_PAPER_TARGET = 5000;

/**
 * โหลดค่าตั้งค่าบอทจาก LocalStorage (หากไม่มีจะใช้ DEFAULT_BOT_CONFIG)
 * 
 * @returns BotConfig ค่าตั้งค่ากลยุทธ์บอท
 */
const loadSavedBotConfig = (): BotConfig => {
  try {
    const raw = localStorage.getItem(STORAGE_BOT_CONFIG_KEY);
    if (!raw) return DEFAULT_BOT_CONFIG;
    return { ...DEFAULT_BOT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_BOT_CONFIG;
  }
};

/**
 * โหลดสถานะพอร์ตจำลองจาก LocalStorage (หากไม่มีจะสร้างพอร์ตเริ่มต้น $2,000)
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
  const [config, setConfig] = useState<BotConfig>(loadSavedBotConfig);
  const [paperAccount, setPaperAccount] = useState<PaperAccountState>(loadSavedPaperAccount);
  const [logs, setLogs] = useState<BotLogEntry[]>([
    {
      id: 'init-log',
      timestamp: dayjs().format('HH:mm:ss'),
      level: 'info',
      message: 'ระบบพร้อมใช้งาน (สถานะบอท: ปิดอยู่) — ตั้งค่ากลยุทธ์แล้วกด "เปิดบอท (Start)" เพื่อเริ่มสแกนตลาด',
    },
  ]);
  const [lastScanTime, setLastScanTime] = useState<string | null>(null);
  const scanInFlightRef = useRef<boolean>(false);

  // บันทึกค่าตั้งค่าบอทลง LocalStorage ทุกครั้งที่เปลี่ยน
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BOT_CONFIG_KEY, JSON.stringify(config));
    } catch {
      // ignore
    }
  }, [config]);

  // บันทึกสถานะพอร์ตจำลองลง LocalStorage ทุกครั้งที่เปลี่ยน
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PAPER_ACCOUNT_KEY, JSON.stringify(paperAccount));
    } catch {
      // ignore
    }
  }, [paperAccount]);

  /**
   * เพิ่มบันทึกข้อความใหม่ลงใน Activity Log (จำกัด 100 รายการล่าสุด)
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
      },
      ...prev.slice(0, 99),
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
   * สลับสถานะเปิด/ปิดการทำงานของบอท
   * 
   * @returns void
   */
  const handleToggleBot = (): void => {
    setIsRunning((prev) => {
      const next = !prev;
      if (next) {
        appendLog('success', `เปิดการทำงานบอทแล้ว (โหมด: ${config.strategyMode.toUpperCase()} | ช่วงสแกน: ${config.scanPeriod})`);
        enqueueSnackbar('เปิดบอทจำลองแล้ว — เริ่มสแกนตลาดด้วย Webull API', { variant: 'success' });
      } else {
        appendLog('warning', 'หยุดการทำงานบอทชั่วคราวแล้ว');
        enqueueSnackbar('ปิดการทำงานบอทแล้ว', { variant: 'info' });
      }
      return next;
    });
  };

  // เมื่อผู้ใช้กดเปิดบอท ให้เริ่มสแกนตลาดจาก Webull API ทุกๆ 5 วินาที (แสดงผลใน Log เตรียมพร้อมเชื่อม Logic ซื้อ-ขาย)
  useEffect(() => {
    if (!isRunning) return;

    const runMarketScan = async (): Promise<void> => {
      if (scanInFlightRef.current) return;
      scanInFlightRef.current = true;
      try {
        const res = await fetchWebullScreener('gainers', config.scanPeriod);
        setLastScanTime(dayjs().format('HH:mm:ss'));

        if (res.success && Array.isArray(res.data)) {
          const matched = res.data.filter(
            (item) =>
              item.price >= config.minPrice &&
              item.price <= config.maxPrice &&
              item.changePercent >= config.minChangePercent &&
              item.volume >= config.minVolume
          );
          const topSymbols = matched.slice(0, 5).map((s) => `${s.symbol} ($${s.price})`).join(', ');
          appendLog(
            matched.length > 0 ? 'success' : 'info',
            matched.length > 0
              ? `สแกนพบ ${matched.length} ตัวผ่านเกณฑ์: ${topSymbols}${matched.length > 5 ? ' ...' : ''} (รอเชื่อมต่อ Logic ส่งออเดอร์)`
              : `สแกนตลาดแล้ว (${res.data.length} ตัว) — ยังไม่พบหุ้นที่ตรงเกณฑ์ราคา/Volume ที่ตั้งไว้`
          );
        } else {
          appendLog('warning', `ไม่สามารถดึงข้อมูลตลาดได้: ${res.message || 'Webull API ไม่ตอบสนอง'}`);
        }
      } catch {
        appendLog('error', 'เกิดข้อผิดพลาดระหว่างเชื่อมต่อ Webull API');
      } finally {
        scanInFlightRef.current = false;
      }
    };

    void runMarketScan();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void runMarketScan();
      }
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [isRunning, config, appendLog]);

  return (
    <Box sx={{ py: 3, px: { xs: 1.5, sm: 3 }, minHeight: '100vh' }}>
      <Container maxWidth="xl" disableGutters>
        {/* 1. แถบควบคุมบอท + เลือกพอร์ต + เปิด/ปิดบอท */}
        <BotHeaderBar
          isRunning={isRunning}
          onToggleBot={handleToggleBot}
          selectedPortfolioId={paperAccount.selectedPortfolioId}
          portfolios={portfolios}
          onSelectPortfolio={handleSelectPortfolio}
          onResetPaperAccount={handleResetPaperAccount}
          lastScanTime={lastScanTime}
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
      </Container>
    </Box>
  );
};

export default TradingBot;

