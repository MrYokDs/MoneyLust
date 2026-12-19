/** Route: /webull-real */
/**
 * Page: WebullRealPortfolio.tsx
 * หน้าแสดงข้อมูลพอร์ตจริงจาก Webull Thailand OpenAPI แบบอ่านอย่างเดียว (100% Read-Only):
 * - หน่วยเงินเริ่มต้นเป็น THB (฿) ตรงกับแอป Webull Thailand พร้อมปุ่มสลับ THB ฿ ↔ USD $ ทั้งหน้า
 * - อัปเดตราคาสด Real-Time 2 ชั้น: MQTT ระดับเสี้ยววินาที (บน Localhost) + Auto-Refresh ยอดเงิน/ออเดอร์ทุก 30 วินาที
 * - รายการหุ้นที่ถือจริง (Positions), คำสั่งตั้งรอ (Open Orders), ประวัติซื้อขาย (Order History)
 * - ระบบบันทึกฝาก/ถอนเงินต้น (Capital Ledger) สำหรับคำนวณกำไร/ขาดทุนรวมจริงตั้งแต่เริ่ม
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Container,
  Grid,
  Stack,
  Typography,
  Button,
  Chip,
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tab,
  ToggleButtonGroup,
  ToggleButton,
  Tooltip,
  IconButton,
  useTheme,
} from '@mui/material';
import {
  Briefcase,
  Clock,
  Eye,
  EyeOff,
  History,
  Radio,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import dayjs from 'dayjs';
import { useSnackbar } from 'notistack';
import GlassCard from '../../components/GlassCard';
import { formatCurrency } from '../../utils/stockMath';
import { fetchLiveExchangeRate, getCachedExchangeRate } from '../../utils/exchangeRate';
import { listenWebullMqttSnapshots, subscribeMqttScope } from '../../utils/webullMqttClient';
import {
  fetchWebullCapitalLedgerFromGit,
  isBotRemoteSyncConfigured,
  saveWebullCapitalLedgerToGit,
} from '../../utils/botRemoteSync';
import { CapitalTransferEntry, WebullRealAccountPayload } from './types';
import CapitalLedgerModal, { convertCapitalEntryAmount } from './sections/CapitalLedgerModal';

const CAPITAL_LEDGER_STORAGE_KEY = 'moneylust_webull_real_capital_ledger';
const DISPLAY_CURRENCY_STORAGE_KEY = 'moneylust_webull_real_display_currency';

/**
 * โหลดรายการฝาก/ถอนเงินต้นจาก LocalStorage
 *
 * @returns CapitalTransferEntry[] รายการฝาก/ถอนที่บันทึกไว้
 */
const loadSavedCapitalLedger = (): CapitalTransferEntry[] => {
  try {
    const raw = localStorage.getItem(CAPITAL_LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/**
 * โหลดหน่วยเงินแสดงผลที่ผู้ใช้เลือกล่าสุด (ค่าเริ่มต้น THB ให้ตรงกับแอป Webull Thailand)
 *
 * @returns 'THB' | 'USD' สกุลเงินแสดงผล
 */
const loadSavedDisplayCurrency = (): 'THB' | 'USD' => {
  try {
    return localStorage.getItem(DISPLAY_CURRENCY_STORAGE_KEY) === 'USD' ? 'USD' : 'THB';
  } catch {
    return 'THB';
  }
};

/**
 * แปลงยอดเงินระหว่างสกุลเงิน THB และ USD โดยใช้อัตราแลกเปลี่ยนที่กำหนด
 *
 * @param amount - จำนวนเงินต้นทาง
 * @param fromCur - สกุลเงินต้นทาง ('THB' | 'USD')
 * @param toCur - สกุลเงินปลายทาง ('THB' | 'USD')
 * @param fxRate - อัตราแลกเปลี่ยน THB ต่อ 1 USD
 * @returns number ยอดเงินหลังแปลง
 */
const convertMoney = (
  amount: number,
  fromCur: 'THB' | 'USD',
  toCur: 'THB' | 'USD',
  fxRate: number
): number => {
  if (fromCur === toCur) return amount;
  const safeFx = fxRate > 0 ? fxRate : 34.5;
  return fromCur === 'USD' ? amount * safeFx : amount / safeFx;
};

/**
 * แปลงเวลาส่ง/ทำรายการจาก Webull OpenAPI (รองรับทั้ง Unix timestamp 10/13 หลักและ ISO string)
 * ให้อยู่ในรูปแบบวันที่-เวลาอ่านง่าย DD/MM/YYYY HH:mm:ss
 *
 * @param rawTime - ค่าเวลาดิบจากฟิลด์ placeTime
 * @returns string วันที่และเวลาที่จัดรูปแบบแล้ว หรือ '-' หากไม่มีข้อมูล
 */
const formatOrderPlaceTime = (rawTime: string): string => {
  const trimmed = (rawTime || '').trim();
  if (!trimmed) return '-';
  if (/^\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    const ms = trimmed.length <= 10 ? num * 1000 : num;
    const d = dayjs(ms);
    return d.isValid() ? d.format('DD/MM/YYYY HH:mm:ss') : trimmed;
  }
  const d = dayjs(trimmed);
  return d.isValid() ? d.format('DD/MM/YYYY HH:mm:ss') : trimmed;
};

/**
 * หน้าพอร์ตจริง Webull Real เชื่อมข้อมูลสดจาก Webull Thailand OpenAPI (Read-Only 100%)
 *
 * @returns JSX Element หน้าพอร์ตจริง Webull Real
 */
export const WebullRealPortfolio: React.FC = () => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const { enqueueSnackbar } = useSnackbar();
  const [payload, setPayload] = useState<WebullRealAccountPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<number>(0);
  const [exchangeRate, setExchangeRate] = useState<number>(() => getCachedExchangeRate());
  const [displayCurrency, setDisplayCurrency] = useState<'THB' | 'USD'>(loadSavedDisplayCurrency);
  const [hideSensitive, setHideSensitive] = useState<boolean>(true);
  const [isMqttLive, setIsMqttLive] = useState<boolean>(false);
  const [capitalEntries, setCapitalEntries] = useState<CapitalTransferEntry[]>(loadSavedCapitalLedger);
  const [openLedgerModal, setOpenLedgerModal] = useState<boolean>(false);

  /**
   * ซ่อนตัวเลขสำคัญเมื่อเปิดโหมดความเป็นส่วนตัว (ค่าเริ่มต้นซ่อนไว้ทั้งหมด)
   *
   * @param valueText - ข้อความตัวเลขที่ต้องการแสดงหรือซ่อน
   * @returns string ข้อความจริงหรือ '••••••'
   */
  const maskVal = (valueText: string): string => (hideSensitive ? '••••••' : valueText);

  /**
   * ดึงข้อมูลพอร์ตจริงล่าสุดจาก /api/webull/account (Read-Only GET)
   *
   * @param silent - true หากเป็นการรีเฟรชอัตโนมัติเบื้องหลัง (ไม่ขึ้น Spinner ทับตาราง)
   */
  const fetchRealAccount = useCallback(async (silent: boolean = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/webull/account', { cache: 'no-store' });
      const data = (await res.json()) as WebullRealAccountPayload;
      setPayload(data);
    } catch (err: any) {
      if (!silent) {
        setPayload({
          success: false,
          message: err?.message || 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ดึงข้อมูลพอร์ต Webull จริงได้',
        });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // โหลดครั้งแรก + ดึงเรตแลกเปลี่ยน + โหลดยอดเงินต้นจาก GitHub Gist + Auto-Refresh เบื้องหลังทุก 30 วินาทีเมื่อแท็บเปิดอยู่
  useEffect(() => {
    void fetchRealAccount(false);
    void fetchLiveExchangeRate().then((rate) => {
      if (rate && rate > 0) setExchangeRate(rate);
    });
    if (isBotRemoteSyncConfigured()) {
      void fetchWebullCapitalLedgerFromGit<CapitalTransferEntry>().then((res) => {
        if (res.success && res.entries.length > 0) {
          setCapitalEntries(res.entries);
        }
      });
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchRealAccount(true);
      }
    }, 30_000);

    return () => window.clearInterval(timer);
  }, [fetchRealAccount]);

  const positionSymbolsKey = useMemo(
    () =>
      (payload?.positions || [])
        .map((p) => p.symbol)
        .sort()
        .join(','),
    [payload?.positions]
  );

  // ซิงก์รายชื่อหุ้นที่ถือจริงเข้า Scope 'webull-real' ของท่อ MQTT (เฉพาะ Localhost)
  useEffect(() => {
    if (!positionSymbolsKey) {
      void subscribeMqttScope('webull-real', []);
      return;
    }
    void subscribeMqttScope('webull-real', positionSymbolsKey.split(','));
    return () => {
      void subscribeMqttScope('webull-real', []);
    };
  }, [positionSymbolsKey]);

  // รับราคาสดระดับเสี้ยววินาทีจากท่อ MQTT และคำนวณ P/L กับมูลค่าพอร์ตรวมสดๆ ทันที (0 REST Call!)
  useEffect(() => {
    const unsubscribe = listenWebullMqttSnapshots(
      (tick) => {
        setPayload((prev) => {
          if (!prev?.success || !prev.summary || !prev.positions?.length) return prev;
          const idx = prev.positions.findIndex((p) => p.symbol === tick.symbol);
          if (idx === -1) return prev;

          const target = prev.positions[idx];
          if (Math.abs(target.lastPrice - tick.price) < 0.00001) return prev;

          const baseCur: 'THB' | 'USD' = prev.summary.baseCurrency === 'USD' ? 'USD' : 'THB';
          const fx = prev.summary.impliedFxRate || exchangeRate || 34.5;
          const prevMarketValInBase = convertMoney(target.marketValue, target.currency === 'THB' ? 'THB' : 'USD', baseCur, fx);

          const nextMarketValue = target.quantity * tick.price;
          const nextUnrealizedPL = nextMarketValue - target.totalCost;
          const nextUnrealizedPLPct = target.totalCost > 0 ? (nextUnrealizedPL / target.totalCost) * 100 : 0;
          const nextMarketValInBase = convertMoney(nextMarketValue, target.currency === 'THB' ? 'THB' : 'USD', baseCur, fx);
          const deltaInBase = nextMarketValInBase - prevMarketValInBase;

          const nextPositions = [...prev.positions];
          nextPositions[idx] = {
            ...target,
            lastPrice: tick.price,
            marketValue: nextMarketValue,
            unrealizedPL: nextUnrealizedPL,
            unrealizedPLPercent: nextUnrealizedPLPct,
          };

          const nextTotalMarketValue = Number((prev.summary.totalMarketValue + deltaInBase).toFixed(2));
          const nextTotalNetEquity = Number((nextTotalMarketValue + prev.summary.totalCashBalance).toFixed(2));
          const nextTotalUnrealizedPL = Number((prev.summary.totalUnrealizedPL + deltaInBase).toFixed(2));

          return {
            ...prev,
            fetchedAt: new Date().toISOString(),
            summary: {
              ...prev.summary,
              totalMarketValue: nextTotalMarketValue,
              totalNetEquity: nextTotalNetEquity,
              totalUnrealizedPL: nextTotalUnrealizedPL,
            },
            positions: nextPositions,
          };
        });
      },
      (connected) => setIsMqttLive(connected)
    );

    return unsubscribe;
  }, [exchangeRate]);

  /**
   * สลับหน่วยเงินแสดงผล THB ฿ ↔ USD $ และจดจำไว้ใน LocalStorage
   *
   * @param next - หน่วยเงินใหม่ที่ผู้ใช้เลือก
   */
  const handleChangeDisplayCurrency = (next: 'THB' | 'USD'): void => {
    setDisplayCurrency(next);
    try {
      localStorage.setItem(DISPLAY_CURRENCY_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  /**
   * บันทึกการเปลี่ยนแปลงรายการฝาก/ถอนเงินต้นลง LocalStorage และซิงก์ขึ้น GitHub Gist อัตโนมัติ
   *
   * @param nextEntries - รายการฝาก/ถอนชุดใหม่
   */
  const handleChangeCapitalEntries = (nextEntries: CapitalTransferEntry[]): void => {
    setCapitalEntries(nextEntries);
    try {
      localStorage.setItem(CAPITAL_LEDGER_STORAGE_KEY, JSON.stringify(nextEntries));
    } catch {
      // ignore storage errors
    }
    if (isBotRemoteSyncConfigured()) {
      void saveWebullCapitalLedgerToGit(nextEntries).then((res) => {
        if (res.success) {
          enqueueSnackbar('บันทึกยอดเงินต้นลง Git สำเร็จ', { variant: 'success' });
        } else {
          enqueueSnackbar(res.message || 'บันทึกยอดเงินต้นลง Git ไม่สำเร็จ', { variant: 'warning' });
        }
      });
    }
  };

  const summary = payload?.summary;
  const baseCurrency: 'THB' | 'USD' = summary?.baseCurrency === 'USD' ? 'USD' : 'THB';
  const effectiveFxRate = summary?.impliedFxRate || exchangeRate || 34.5;
  const altCurrency: 'THB' | 'USD' = displayCurrency === 'THB' ? 'USD' : 'THB';

  const formatInDisplay = (amount: number, sourceCur: 'THB' | 'USD' = baseCurrency, decimals: number = 2): string =>
    formatCurrency(convertMoney(amount, sourceCur, displayCurrency, effectiveFxRate), displayCurrency, false, effectiveFxRate, decimals);

  const formatInAlt = (amount: number, sourceCur: 'THB' | 'USD' = baseCurrency): string =>
    formatCurrency(convertMoney(amount, sourceCur, altCurrency, effectiveFxRate), altCurrency, false, effectiveFxRate, 2);

  const positions = payload?.positions || [];
  const openOrders = payload?.openOrders || [];
  const historyOrders = payload?.historyOrders || [];

  const totalDeposit = capitalEntries
    .filter((e) => e.type === 'DEPOSIT')
    .reduce((sum, e) => sum + convertCapitalEntryAmount(e, displayCurrency, effectiveFxRate), 0);
  const totalWithdraw = capitalEntries
    .filter((e) => e.type === 'WITHDRAW')
    .reduce((sum, e) => sum + convertCapitalEntryAmount(e, displayCurrency, effectiveFxRate), 0);
  const netPrincipal = totalDeposit - totalWithdraw;
  const hasPrincipal = netPrincipal > 0 && summary !== undefined;
  const netEquityInDisplay = summary ? convertMoney(summary.totalNetEquity, baseCurrency, displayCurrency, effectiveFxRate) : 0;
  const totalRealizedAndUnrealizedPL = hasPrincipal ? netEquityInDisplay - netPrincipal : 0;
  const totalReturnPercent = hasPrincipal ? (totalRealizedAndUnrealizedPL / netPrincipal) * 100 : 0;

  return (
    <Box sx={{ py: 3, px: { xs: 1.5, sm: 3 }, minHeight: '100vh' }}>
      <Container maxWidth="xl" disableGutters>
        {/* แถบหัวข้อพอร์ตจริง */}
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'stretch', md: 'center' }}
          gap={2}
          mb={3}
        >
          <Stack direction="row" alignItems="center" spacing={1.5}>
            <Box
              sx={{
                width: 42,
                height: 42,
                borderRadius: '12px',
                backgroundColor: 'rgba(16, 185, 129, 0.16)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                color: '#10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Briefcase size={22} />
            </Box>
            <Box>
              <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
                <Typography variant="h5" fontWeight={700} fontFamily="Prompt" sx={{ fontSize: { xs: '1.15rem', sm: '1.35rem' } }}>
                  Webull Real
                </Typography>
                <Chip
                  size="small"
                  icon={<ShieldCheck size={13} />}
                  label="Read-Only API"
                  color="success"
                  variant="outlined"
                  sx={{ height: 22, fontSize: '0.68rem', fontFamily: 'Prompt', fontWeight: 700 }}
                />
                {payload?.account && (
                  <Chip
                    size="small"
                    label={`${payload.account.accountType} · ${hideSensitive ? '••••••••' : payload.account.maskedAccountNumber}`}
                    sx={{ height: 22, fontSize: '0.68rem', fontFamily: 'monospace', fontWeight: 700 }}
                  />
                )}
                <Tooltip title={hideSensitive ? 'แสดงข้อมูลยอดเงินและจำนวนหุ้น' : 'ซ่อนข้อมูลยอดเงินและจำนวนหุ้น'} arrow>
                  <IconButton
                    size="small"
                    onClick={() => setHideSensitive((prev) => !prev)}
                    sx={{
                      width: 26,
                      height: 26,
                      border: `1px solid ${borderColor}`,
                      color: hideSensitive ? 'text.secondary' : '#10b981',
                      '&:hover': {
                        borderColor: '#10b981',
                        color: '#10b981',
                      },
                    }}
                  >
                    {hideSensitive ? <EyeOff size={14} /> : <Eye size={14} />}
                  </IconButton>
                </Tooltip>
                {isMqttLive && (
                  <Tooltip title="ราคาหุ้นที่ถือและมูลค่าพอร์ตอัปเดตสดระดับเสี้ยววินาทีผ่าน Webull TH MQTT (และรีเฟรชยอดเงิน/ออเดอร์ทุก 30 วิ)" arrow>
                    <Chip
                      size="small"
                      icon={<Radio size={12} />}
                      label="MQTT สด"
                      color="success"
                      sx={{ height: 22, fontSize: '0.68rem', fontFamily: 'Prompt', fontWeight: 700 }}
                    />
                  </Tooltip>
                )}
              </Stack>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                เชื่อมต่อข้อมูลบัญชีจริงจาก Webull Thailand (รีเฟรชยอดเงิน/ออเดอร์อัตโนมัติทุก 30 วิ)
                {payload?.fetchedAt ? ` · อัปเดตเมื่อ ${dayjs(payload.fetchedAt).format('HH:mm:ss')}` : ''}
                {` · เรต 1 USD = ${effectiveFxRate.toFixed(2)} THB`}
              </Typography>
            </Box>
          </Stack>

          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {/* ปุ่มสลับหน่วยเงิน THB ฿ / USD $ เหมือนแอป Webull */}
            <ToggleButtonGroup
              exclusive
              size="small"
              value={displayCurrency}
              onChange={(_, next) => {
                if (next) handleChangeDisplayCurrency(next);
              }}
              sx={{
                height: 38,
                borderRadius: '10px',
                '& .MuiToggleButton-root': {
                  fontFamily: 'Prompt',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  px: 1.5,
                  textTransform: 'none',
                },
              }}
            >
              <ToggleButton value="THB" color="success">
                THB ฿
              </ToggleButton>
              <ToggleButton value="USD" color="info">
                USD $
              </ToggleButton>
            </ToggleButtonGroup>

            <Button
              size="small"
              variant="outlined"
              color="primary"
              startIcon={<Wallet size={15} />}
              onClick={() => setOpenLedgerModal(true)}
              sx={{
                fontFamily: 'Prompt',
                fontWeight: 600,
                fontSize: '0.8rem',
                textTransform: 'none',
                borderRadius: '10px',
                minHeight: 38,
                px: 1.75,
                whiteSpace: 'nowrap',
              }}
            >
              บันทึกฝาก/ถอนเงินต้น
            </Button>
            <Button
              size="small"
              variant="contained"
              color="success"
              startIcon={loading ? <CircularProgress size={14} color="inherit" /> : <RefreshCw size={15} />}
              onClick={() => void fetchRealAccount(false)}
              disabled={loading}
              sx={{
                fontFamily: 'Prompt',
                fontWeight: 600,
                fontSize: '0.8rem',
                textTransform: 'none',
                borderRadius: '10px',
                minHeight: 38,
                px: 1.75,
                whiteSpace: 'nowrap',
              }}
            >
              รีเฟรชสด
            </Button>
          </Stack>
        </Stack>

        {/* แจ้งเตือนข้อผิดพลาดหากยังเชื่อมต่อไม่ได้ */}
        {!loading && payload && !payload.success && (
          <Alert severity="warning" sx={{ mb: 2.5, borderRadius: '12px', fontFamily: 'Prompt', fontSize: '0.84rem' }}>
            {payload.message || 'ไม่สามารถดึงข้อมูลบัญชี Webull จริงได้'} — ตรวจสอบการตั้งค่า{' '}
            <code>WEBULL_APP_KEY</code> / <code>WEBULL_APP_SECRET</code> ในไฟล์ <code>.env.local</code> หรือ Vercel Environment Variables
          </Alert>
        )}

        {/* 4 การ์ดสรุป KPI พอร์ตจริง */}
        <Grid container spacing={2} mb={3}>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <GlassCard sx={{ p: 2, borderRadius: '16px', height: '100%' }}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                มูลค่าพอร์ตรวม (Net Equity · {displayCurrency})
              </Typography>
              <Typography variant="h5" fontWeight={800} fontFamily="Prompt" sx={{ mt: 0.5 }}>
                {summary ? maskVal(formatInDisplay(summary.totalNetEquity)) : '-'}
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                {summary ? (hideSensitive ? '≈ ••••••' : `≈ ${formatInAlt(summary.totalNetEquity)}`) : 'รอโหลดข้อมูล'}
              </Typography>
            </GlassCard>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <GlassCard sx={{ p: 2, borderRadius: '16px', height: '100%' }}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                เงินต้นสุทธิ (ฝาก − ถอน) &amp; P/L รวมจริง
              </Typography>
              {hasPrincipal ? (
                <>
                  <Typography variant="h5" fontWeight={800} fontFamily="Prompt" sx={{ mt: 0.5 }}>
                    {maskVal(formatCurrency(netPrincipal, displayCurrency, false))}
                  </Typography>
                  <Typography
                    variant="caption"
                    fontWeight={700}
                    fontFamily="Prompt"
                    sx={{
                      color: hideSensitive
                        ? 'text.secondary'
                        : totalRealizedAndUnrealizedPL >= 0
                          ? 'success.main'
                          : 'error.main',
                    }}
                  >
                    {hideSensitive
                      ? '•••••• (••••%)'
                      : `${totalRealizedAndUnrealizedPL >= 0 ? '+' : ''}${formatCurrency(totalRealizedAndUnrealizedPL, displayCurrency, false)} (${totalReturnPercent >= 0 ? '+' : ''}${totalReturnPercent.toFixed(2)}%)`}
                  </Typography>
                </>
              ) : (
                <>
                  <Typography variant="h6" fontWeight={700} fontFamily="Prompt" sx={{ mt: 0.5, color: 'text.secondary' }}>
                    ยังไม่ได้กรอกเงินต้น
                  </Typography>
                  <Typography
                    variant="caption"
                    color="primary.main"
                    fontFamily="Prompt"
                    sx={{ cursor: 'pointer', fontWeight: 600 }}
                    onClick={() => setOpenLedgerModal(true)}
                  >
                    กดปุ่ม &ldquo;บันทึกฝาก/ถอนเงินต้น&rdquo; เพื่อเริ่มคำนวณ
                  </Typography>
                </>
              )}
            </GlassCard>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <GlassCard sx={{ p: 2, borderRadius: '16px', height: '100%' }}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                เงินสดคงเหลือ ({displayCurrency})
              </Typography>
              <Typography variant="h5" fontWeight={800} fontFamily="Prompt" sx={{ mt: 0.5 }}>
                {summary ? maskVal(formatInDisplay(summary.totalCashBalance)) : '-'}
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" mt={0.25}>
                {(summary?.currencyAssets || []).map((a) => (
                  <Typography key={a.currency} variant="caption" color="text.secondary" fontFamily="monospace" sx={{ fontSize: '0.68rem' }}>
                    {a.currency}: {hideSensitive ? '••••' : a.cashBalance.toFixed(2)}
                  </Typography>
                ))}
              </Stack>
            </GlassCard>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <GlassCard sx={{ p: 2, borderRadius: '16px', height: '100%' }}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                กำไร/ขาดทุนลอยตัว (Open P&amp;L · {displayCurrency})
              </Typography>
              <Typography
                variant="h5"
                fontWeight={800}
                fontFamily="Prompt"
                sx={{
                  mt: 0.5,
                  color:
                    !summary || hideSensitive
                      ? 'text.primary'
                      : summary.totalUnrealizedPL >= 0
                        ? 'success.main'
                        : 'error.main',
                }}
              >
                {summary
                  ? hideSensitive
                    ? '••••••'
                    : `${summary.totalUnrealizedPL >= 0 ? '+' : ''}${formatInDisplay(summary.totalUnrealizedPL)}`
                  : '-'}
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                มูลค่าหุ้นที่ถือ: {summary ? maskVal(formatInDisplay(summary.totalMarketValue)) : '-'}
              </Typography>
            </GlassCard>
          </Grid>
        </Grid>

        {/* แท็บแสดงหุ้นที่ถือจริง / คำสั่งตั้งรอ / ประวัติซื้อขาย */}
        <GlassCard sx={{ p: { xs: 1.5, sm: 2.5 }, borderRadius: '18px' }}>
          <Tabs
            value={activeTab}
            onChange={(_, v) => setActiveTab(v)}
            sx={{ mb: 2, borderBottom: `1px solid ${borderColor}` }}
          >
            <Tab
              icon={<TrendingUp size={15} />}
              iconPosition="start"
              label={`หุ้นที่ถือจริง (${positions.length})`}
              sx={{ fontFamily: 'Prompt', fontWeight: 600, textTransform: 'none', minHeight: 42 }}
            />
            <Tab
              icon={<Clock size={15} />}
              iconPosition="start"
              label={`คำสั่งตั้งรอ (${openOrders.length})`}
              sx={{ fontFamily: 'Prompt', fontWeight: 600, textTransform: 'none', minHeight: 42 }}
            />
            <Tab
              icon={<History size={15} />}
              iconPosition="start"
              label={`ประวัติซื้อขาย (${historyOrders.length})`}
              sx={{ fontFamily: 'Prompt', fontWeight: 600, textTransform: 'none', minHeight: 42 }}
            />
          </Tabs>

          {loading ? (
            <Stack alignItems="center" py={6} spacing={1}>
              <CircularProgress size={28} />
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                กำลังดึงข้อมูลบัญชีจริงจาก Webull Thailand OpenAPI...
              </Typography>
            </Stack>
          ) : activeTab === 0 ? (
            positions.length === 0 ? (
              <Box sx={{ py: 5, textAlign: 'center', borderRadius: '12px', border: `1px dashed ${borderColor}`, backgroundColor: subtleBg }}>
                <Typography variant="body2" fontFamily="Prompt" fontWeight={600}>
                  ไม่มีหุ้นที่ถือครองอยู่ในบัญชี Webull จริงขณะนี้
                </Typography>
              </Box>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>หุ้น</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>จำนวน</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>ทุนเฉลี่ย (รวมค่าธรรมเนียม)</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>ราคาล่าสุด</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>มูลค่าตลาด ({displayCurrency})</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>กำไร/ขาดทุน ({displayCurrency})</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {positions.map((pos) => {
                      const posCur: 'THB' | 'USD' = pos.currency === 'THB' ? 'THB' : 'USD';
                      return (
                        <TableRow key={pos.positionId}>
                          <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700 }}>
                            {pos.symbol}
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.66rem' }}>
                              {pos.instrumentType} · {posCur}
                            </Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.8rem' }}>
                            {maskVal(pos.quantity.toLocaleString())}
                          </TableCell>
                          <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.8rem' }}>
                            {maskVal(formatCurrency(pos.costPriceWithFees, posCur, false, effectiveFxRate, 4))}
                          </TableCell>
                          <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.8rem', fontWeight: 600, color: 'info.main' }}>
                            {maskVal(formatCurrency(pos.lastPrice, posCur, false, effectiveFxRate, 4))}
                          </TableCell>
                          <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.8rem' }}>
                            {maskVal(formatInDisplay(pos.marketValue, posCur))}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{
                              fontFamily: 'Prompt',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                              color: hideSensitive
                                ? 'text.secondary'
                                : pos.unrealizedPL >= 0
                                  ? 'success.main'
                                  : 'error.main',
                            }}
                          >
                            <Box>
                              {hideSensitive
                                ? '••••••'
                                : `${pos.unrealizedPL >= 0 ? '+' : ''}${formatInDisplay(pos.unrealizedPL, posCur)}`}
                            </Box>
                            <Box sx={{ fontSize: '0.68rem' }}>
                              {hideSensitive
                                ? '(••••%)'
                                : `(${pos.unrealizedPLPercent >= 0 ? '+' : ''}${pos.unrealizedPLPercent.toFixed(2)}%)`}
                            </Box>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )
          ) : activeTab === 1 ? (
            openOrders.length === 0 ? (
              <Box sx={{ py: 5, textAlign: 'center', borderRadius: '12px', border: `1px dashed ${borderColor}`, backgroundColor: subtleBg }}>
                <Typography variant="body2" fontFamily="Prompt" fontWeight={600}>
                  ไม่มีคำสั่งตั้งรอค้างอยู่ขณะนี้
                </Typography>
              </Box>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>เวลาส่ง</TableCell>
                      <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>ฝั่ง / หุ้น</TableCell>
                      <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>ประเภท</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>จำนวน</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>ราคา Limit</TableCell>
                      <TableCell align="center" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>สถานะ</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {openOrders.map((ord) => (
                      <TableRow key={ord.orderId}>
                        <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
                          {formatOrderPlaceTime(ord.placeTime)}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                          <Chip
                            size="small"
                            label={ord.side}
                            color={ord.side === 'BUY' ? 'info' : 'success'}
                            sx={{ height: 19, fontSize: '0.64rem', fontWeight: 700, mr: 0.75 }}
                          />
                          <strong>{ord.symbol}</strong>
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.74rem' }}>{ord.orderType || '-'}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem' }}>
                          {maskVal(`${ord.filledQuantity}/${ord.totalQuantity}`)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', fontWeight: 600 }}>
                          {ord.limitPrice ? maskVal(formatCurrency(ord.limitPrice, 'USD', false, effectiveFxRate, 4)) : '-'}
                        </TableCell>
                        <TableCell align="center">
                          <Chip size="small" variant="outlined" label={ord.status} sx={{ height: 20, fontSize: '0.65rem', fontFamily: 'monospace' }} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )
          ) : historyOrders.length === 0 ? (
            <Box sx={{ py: 5, textAlign: 'center', borderRadius: '12px', border: `1px dashed ${borderColor}`, backgroundColor: subtleBg }}>
              <Typography variant="body2" fontFamily="Prompt" fontWeight={600}>
                ยังไม่มีประวัติคำสั่งซื้อขายจาก Webull OpenAPI
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>เวลาทำรายการ</TableCell>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>ฝั่ง / หุ้น</TableCell>
                    <TableCell align="center" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>สถานะ</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>จำนวนแมตช์ / ทั้งหมด</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>ราคาแมตช์</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {historyOrders.map((ord) => (
                    <TableRow key={ord.orderId}>
                      <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
                        {formatOrderPlaceTime(ord.placeTime)}
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                        <Chip
                          size="small"
                          label={ord.side}
                          color={ord.side === 'BUY' ? 'info' : 'success'}
                          sx={{ height: 19, fontSize: '0.64rem', fontWeight: 700, mr: 0.75 }}
                        />
                        <strong>{ord.symbol}</strong>
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          size="small"
                          variant="outlined"
                          color={ord.status === 'FILLED' ? 'success' : ord.status === 'CANCELLED' ? 'default' : 'warning'}
                          label={ord.status}
                          sx={{ height: 20, fontSize: '0.65rem', fontFamily: 'monospace' }}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem' }}>
                        {maskVal(`${ord.filledQuantity}/${ord.totalQuantity}`)}
                      </TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', fontWeight: 600 }}>
                        {ord.filledPrice
                          ? maskVal(formatCurrency(ord.filledPrice, 'USD', false, effectiveFxRate, 4))
                          : ord.limitPrice
                            ? maskVal(formatCurrency(ord.limitPrice, 'USD', false, effectiveFxRate, 4))
                            : '-'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </GlassCard>

        {/* Modal บันทึกฝาก/ถอนเงินต้น */}
        <CapitalLedgerModal
          open={openLedgerModal}
          onClose={() => setOpenLedgerModal(false)}
          entries={capitalEntries}
          onChangeEntries={handleChangeCapitalEntries}
          displayCurrency={displayCurrency}
          fxRate={effectiveFxRate}
        />
      </Container>
    </Box>
  );
};

export default WebullRealPortfolio;
