/** Route: /webull-real */
/**
 * Page: WebullRealPortfolio.tsx
 * หน้าแสดงข้อมูลพอร์ตจริงจาก Webull Thailand OpenAPI แบบอ่านอย่างเดียว (100% Read-Only):
 * - มูลค่าพอร์ตรวม (Net Equity), เงินสดคงเหลือ / Buying Power, กำไรขาดทุนลอยตัว
 * - รายการหุ้นที่ถือจริง (Positions), คำสั่งตั้งรอ (Open Orders), ประวัติซื้อขาย (Order History)
 * - ระบบบันทึกฝาก/ถอนเงินต้น (Capital Ledger) สำหรับคำนวณกำไร/ขาดทุนรวมจริงตั้งแต่เริ่ม
 */

import React, { useCallback, useEffect, useState } from 'react';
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
  useTheme,
} from '@mui/material';
import {
  Briefcase,
  Clock,
  History,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import dayjs from 'dayjs';
import GlassCard from '../../components/GlassCard';
import { formatCurrency } from '../../utils/stockMath';
import { fetchLiveExchangeRate, getCachedExchangeRate } from '../../utils/exchangeRate';
import { CapitalTransferEntry, WebullRealAccountPayload } from './types';
import CapitalLedgerModal from './sections/CapitalLedgerModal';

const CAPITAL_LEDGER_STORAGE_KEY = 'moneylust_webull_real_capital_ledger';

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
 * หน้าพอร์ตจริง Webull Real เชื่อมข้อมูลสดจาก Webull Thailand OpenAPI (Read-Only 100%)
 *
 * @returns JSX Element หน้าพอร์ตจริง Webull Real
 */
export const WebullRealPortfolio: React.FC = () => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const [payload, setPayload] = useState<WebullRealAccountPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<number>(0);
  const [exchangeRate, setExchangeRate] = useState<number>(() => getCachedExchangeRate());
  const [capitalEntries, setCapitalEntries] = useState<CapitalTransferEntry[]>(loadSavedCapitalLedger);
  const [openLedgerModal, setOpenLedgerModal] = useState<boolean>(false);

  /**
   * ดึงข้อมูลพอร์ตจริงล่าสุดจาก /api/webull/account (Read-Only GET)
   */
  const fetchRealAccount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/webull/account', { cache: 'no-store' });
      const data = (await res.json()) as WebullRealAccountPayload;
      setPayload(data);
    } catch (err: any) {
      setPayload({
        success: false,
        message: err?.message || 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ดึงข้อมูลพอร์ต Webull จริงได้',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRealAccount();
    void fetchLiveExchangeRate().then((rate) => {
      if (rate && rate > 0) setExchangeRate(rate);
    });
  }, [fetchRealAccount]);

  /**
   * บันทึกการเปลี่ยนแปลงรายการฝาก/ถอนเงินต้นลง LocalStorage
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
  };

  const summary = payload?.summary;
  const positions = payload?.positions || [];
  const openOrders = payload?.openOrders || [];
  const historyOrders = payload?.historyOrders || [];

  const totalDeposit = capitalEntries
    .filter((e) => e.type === 'DEPOSIT')
    .reduce((sum, e) => sum + e.amountUsd, 0);
  const totalWithdraw = capitalEntries
    .filter((e) => e.type === 'WITHDRAW')
    .reduce((sum, e) => sum + e.amountUsd, 0);
  const netPrincipal = totalDeposit - totalWithdraw;
  const hasPrincipal = netPrincipal > 0 && summary !== undefined;
  const totalRealizedAndUnrealizedPL = hasPrincipal ? summary.totalNetEquity - netPrincipal : 0;
  const totalReturnPercent = hasPrincipal ? (totalRealizedAndUnrealizedPL / netPrincipal) * 100 : 0;

  return (
    <Box sx={{ py: 3, px: { xs: 1.5, sm: 3 }, minHeight: '100vh' }}>
      <Container maxWidth="xl" disableGutters>
        {/* แถบหัวข้อพอร์ตจริง */}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'stretch', sm: 'center' }}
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
                    label={`${payload.account.accountType} · ${payload.account.maskedAccountNumber}`}
                    sx={{ height: 22, fontSize: '0.68rem', fontFamily: 'monospace', fontWeight: 700 }}
                  />
                )}
              </Stack>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                เชื่อมต่อข้อมูลบัญชีจริงจาก Webull Thailand OpenAPI (อ่านอย่างเดียว ไม่ส่งคำสั่งซื้อขายหรือโอนเงิน)
                {payload?.fetchedAt ? ` · อัปเดตเมื่อ ${dayjs(payload.fetchedAt).format('HH:mm:ss')}` : ''}
              </Typography>
            </Box>
          </Stack>

          <Stack direction="row" spacing={1} alignItems="center">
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
              onClick={() => void fetchRealAccount()}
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
                มูลค่าพอร์ตรวม (Net Equity)
              </Typography>
              <Typography variant="h5" fontWeight={800} fontFamily="Prompt" sx={{ mt: 0.5 }}>
                {summary ? formatCurrency(summary.totalNetEquity, 'USD', false) : '-'}
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                {summary ? `≈ ${formatCurrency(summary.totalNetEquity * exchangeRate, 'THB', false)}` : 'รอโหลดข้อมูล'}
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
                    {formatCurrency(netPrincipal, 'USD', false)}
                  </Typography>
                  <Typography
                    variant="caption"
                    fontWeight={700}
                    fontFamily="Prompt"
                    sx={{ color: totalRealizedAndUnrealizedPL >= 0 ? 'success.main' : 'error.main' }}
                  >
                    {totalRealizedAndUnrealizedPL >= 0 ? '+' : ''}
                    {formatCurrency(totalRealizedAndUnrealizedPL, 'USD', false)} ({totalReturnPercent >= 0 ? '+' : ''}
                    {totalReturnPercent.toFixed(2)}%)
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
                เงินสดคงเหลือ / Buying Power
              </Typography>
              <Typography variant="h5" fontWeight={800} fontFamily="Prompt" sx={{ mt: 0.5 }}>
                {summary ? formatCurrency(summary.totalCashBalance, 'USD', false) : '-'}
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" mt={0.25}>
                {(summary?.currencyAssets || []).map((a) => (
                  <Typography key={a.currency} variant="caption" color="text.secondary" fontFamily="monospace" sx={{ fontSize: '0.68rem' }}>
                    {a.currency}: {a.cashBalance.toFixed(2)} (BP {a.buyingPower.toFixed(2)})
                  </Typography>
                ))}
              </Stack>
            </GlassCard>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <GlassCard sx={{ p: 2, borderRadius: '16px', height: '100%' }}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                กำไร/ขาดทุนลอยตัว (Unrealized P/L)
              </Typography>
              <Typography
                variant="h5"
                fontWeight={800}
                fontFamily="Prompt"
                sx={{
                  mt: 0.5,
                  color: !summary ? 'text.primary' : summary.totalUnrealizedPL >= 0 ? 'success.main' : 'error.main',
                }}
              >
                {summary
                  ? `${summary.totalUnrealizedPL >= 0 ? '+' : ''}${formatCurrency(summary.totalUnrealizedPL, 'USD', false)}`
                  : '-'}
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                มูลค่าหุ้นที่ถือ: {summary ? formatCurrency(summary.totalMarketValue, 'USD', false) : '-'}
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
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>มูลค่าตลาด</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>กำไร/ขาดทุน</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {positions.map((pos) => (
                      <TableRow key={pos.positionId}>
                        <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700 }}>
                          {pos.symbol}
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.66rem' }}>
                            {pos.instrumentType} · {pos.currency}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.8rem' }}>
                          {pos.quantity.toLocaleString()}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.8rem' }}>
                          {formatCurrency(pos.costPriceWithFees, 'USD', false, exchangeRate, 4)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.8rem', fontWeight: 600, color: 'info.main' }}>
                          {formatCurrency(pos.lastPrice, 'USD', false, exchangeRate, 4)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.8rem' }}>
                          {formatCurrency(pos.marketValue, 'USD', false)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontFamily: 'Prompt',
                            fontWeight: 700,
                            fontSize: '0.8rem',
                            color: pos.unrealizedPL >= 0 ? 'success.main' : 'error.main',
                          }}
                        >
                          <Box>
                            {pos.unrealizedPL >= 0 ? '+' : ''}
                            {formatCurrency(pos.unrealizedPL, 'USD', false)}
                          </Box>
                          <Box sx={{ fontSize: '0.68rem' }}>
                            ({pos.unrealizedPLPercent >= 0 ? '+' : ''}
                            {pos.unrealizedPLPercent.toFixed(2)}%)
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}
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
                          {ord.placeTime || '-'}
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
                          {ord.filledQuantity}/{ord.totalQuantity}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', fontWeight: 600 }}>
                          {ord.limitPrice ? formatCurrency(ord.limitPrice, 'USD', false, exchangeRate, 4) : '-'}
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
                        {ord.placeTime || '-'}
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
                        {ord.filledQuantity}/{ord.totalQuantity}
                      </TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', fontWeight: 600 }}>
                        {ord.filledPrice
                          ? formatCurrency(ord.filledPrice, 'USD', false, exchangeRate, 4)
                          : ord.limitPrice
                            ? formatCurrency(ord.limitPrice, 'USD', false, exchangeRate, 4)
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
        />
      </Container>
    </Box>
  );
};

export default WebullRealPortfolio;
