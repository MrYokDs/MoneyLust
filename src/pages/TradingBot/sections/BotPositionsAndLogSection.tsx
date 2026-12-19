/**
 * Route: /bot
 * Section: BotPositionsAndLogSection (แท็บแสดงหุ้นที่ถืออยู่พร้อมปุ่มขายมือ ประวัติคำสั่งซื้อขาย และบันทึกการทำงานสดของบอท)
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  Stack,
  Typography,
  Button,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  TablePagination,
  Chip,
  Tooltip,
  useTheme,
} from '@mui/material';
import { Briefcase, History, Terminal, Trash2, Download, GitCommitHorizontal } from 'lucide-react';
import GlassCard from '../../../components/GlassCard';
import { formatCurrency } from '../../../utils/stockMath';
import { BotLogEntry, PaperPosition, PaperTradeRecord } from '../types';

interface BotPositionsAndLogSectionProps {
  /** สถานะกำลังทำงานของบอท */
  isRunning: boolean;
  /** รายการหุ้นที่บอทกำลังถืออยู่ */
  positions: PaperPosition[];
  /** ประวัติคำสั่งซื้อขายจำลอง */
  trades: PaperTradeRecord[];
  /** บันทึกกิจกรรมสดของบอท */
  logs: BotLogEntry[];
  /** ฟังก์ชันล้างบันทึก Log */
  onClearLogs: () => void;
  /** ฟังก์ชันกดขายปิดสถานะหุ้นจำลองด้วยมือ */
  onManualClosePosition: (positionId: string) => void;
  /** ฟังก์ชันเปิดหน้าต่างบันทึกและเปรียบเทียบประวัติรายเวอร์ชันบน Git */
  onOpenVersionArchive?: () => void;
}

/**
 * แสดงข้อมูลสถานะพอร์ตจำลองแบบแท็บ (หุ้นที่ถือ / ประวัติเทรด / Live Activity Log)
 * 
 * @param props - รายการหุ้น ประวัติซื้อขาย บันทึกการทำงาน และ Callback ขายมือ
 * @returns JSX Element แผงแสดงผลแบบ 3 แท็บ
 */
export const BotPositionsAndLogSection: React.FC<BotPositionsAndLogSectionProps> = ({
  isRunning,
  positions,
  trades,
  logs,
  onClearLogs,
  onManualClosePosition,
  onOpenVersionArchive,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const [activeTab, setActiveTab] = useState<number>(0);
  const [posPage, setPosPage] = useState<number>(0);
  const [posRowsPerPage, setPosRowsPerPage] = useState<number>(10);
  const [tradePage, setTradePage] = useState<number>(0);
  const [tradeRowsPerPage, setTradeRowsPerPage] = useState<number>(10);

  // รีเซ็ตหน้าหากจำนวนรายการลดลงจนเกินหน้าปัจจุบัน
  useEffect(() => {
    const maxPosPage = Math.max(0, Math.ceil(positions.length / posRowsPerPage) - 1);
    if (posPage > maxPosPage) setPosPage(maxPosPage);
  }, [positions.length, posPage, posRowsPerPage]);

  useEffect(() => {
    const maxTradePage = Math.max(0, Math.ceil(trades.length / tradeRowsPerPage) - 1);
    if (tradePage > maxTradePage) setTradePage(maxTradePage);
  }, [trades.length, tradePage, tradeRowsPerPage]);

  /**
   * สกัดค่า % เข้าซื้อไม้แรกของประวัติเทรด (รองรับทั้งฟิลด์ใหม่ entryChangePercent และดึงจากข้อความเหตุผลเก่า)
   * 
   * @param trade - รายการประวัติคำสั่งซื้อขาย
   * @returns ตัวเลข % ที่เข้าไม้แรก หรือ undefined หากไม่มีข้อมูล
   */
  const resolveTradeEntryPercent = (trade: PaperTradeRecord): number | undefined => {
    if (typeof trade.entryChangePercent === 'number' && Number.isFinite(trade.entryChangePercent)) {
      return trade.entryChangePercent;
    }
    const match = trade.reason?.match(/Top Gainer\s*\+?(-?\d+(?:\.\d+)?)%/i);
    if (match) {
      const parsed = parseFloat(match[1]);
      if (Number.isFinite(parsed)) return parsed;
    }
    return undefined;
  };

  const paginatedPositions = positions.slice(
    posPage * posRowsPerPage,
    posPage * posRowsPerPage + posRowsPerPage
  );
  const paginatedTrades = trades.slice(
    tradePage * tradeRowsPerPage,
    tradePage * tradeRowsPerPage + tradeRowsPerPage
  );

  const tabs = [
    { idx: 0, label: `หุ้นที่ถืออยู่ (${positions.length})`, icon: <Briefcase size={15} /> },
    { idx: 1, label: `ประวัติเทรด (${trades.length})`, icon: <History size={15} /> },
    { idx: 2, label: `Activity Log (${logs.length})`, icon: <Terminal size={15} /> },
  ];

  const getLogColor = (level: BotLogEntry['level']): string => {
    switch (level) {
      case 'success':
        return '#10b981';
      case 'warning':
        return '#f59e0b';
      case 'error':
        return '#ef4444';
      default:
        return isLight ? '#334155' : '#cbd5e1';
    }
  };

  /**
   * ส่งออกประวัติคำสั่งซื้อขายทั้งหมดเป็นไฟล์ CSV สำหรับวิเคราะห์ข้อมูลย้อนหลัง
   * 
   * @returns void
   */
  const handleExportTradesCsv = (): void => {
    if (trades.length === 0) return;
    const headers = [
      'เวลาทำรายการ',
      'ฝั่ง',
      'หุ้น',
      'ไม้',
      'เข้าไม้แรกตอน (%)',
      'จำนวนหุ้น',
      'ราคา ($)',
      'มูลค่ารวม ($)',
      'ค่าธรรมเนียม ($)',
      'รายละเอียดค่าธรรมเนียม',
      'เวลาเข้าซื้อ',
      'ต้นทุนเฉลี่ย ($)',
      'ระยะเวลาถือ (นาที)',
      'กำไร/ขาดทุน ($)',
      'กำไร/ขาดทุน (%)',
      'เวอร์ชันกฎบอท',
      'ช่วงเวลาตลาดตอนเข้าซื้อ',
      'ที่มาการเข้าซื้อ',
      'กฎที่ขาด (โหมดบังคับซื้อ)',
      'เหตุผล',
    ];
    const rows = trades.map((t) => [
      t.executedAt,
      t.side === 'CANCELLED' ? 'CANCELLED' : `${t.side} LIMIT`,
      t.symbol,
      t.trancheLabel || '-',
      resolveTradeEntryPercent(t) !== undefined ? `+${resolveTradeEntryPercent(t)!.toFixed(1)}%` : '-',
      t.shares,
      t.price.toFixed(4),
      (t.totalAmount ?? t.shares * t.price).toFixed(2),
      t.fee.toFixed(4),
      `"${(t.feeBreakdown || '-').replace(/"/g, '""')}"`,
      t.boughtAt || '-',
      t.avgCostAtSell !== undefined ? t.avgCostAtSell.toFixed(4) : '-',
      t.heldMinutes !== undefined ? t.heldMinutes : '-',
      t.realizedPL !== undefined ? t.realizedPL.toFixed(2) : '-',
      t.realizedPLPercent !== undefined ? `${t.realizedPLPercent.toFixed(2)}%` : '-',
      t.botVersion || '-',
      `"${(t.marketSessionLabel || '-').replace(/"/g, '""')}"`,
      `"${(t.entrySourceLabel || '-').replace(/"/g, '""')}"`,
      `"${(t.missedRules || '-').replace(/"/g, '""')}"`,
      `"${(t.reason || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `moneylust_bot_trades_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  /**
   * ส่งออก Activity Log ทั้งหมดเป็นไฟล์ข้อความ (.txt) สำหรับตรวจสอบและเก็บประวัติย้อนหลัง
   * 
   * @returns void
   */
  const handleExportActivityLogs = (): void => {
    if (logs.length === 0) return;
    const lines = logs.map(
      (l) => `[${l.timestamp}]${l.botVersion ? ` [${l.botVersion}]` : ''} [${l.level.toUpperCase()}] ${l.message}`
    );
    const content = '\uFEFF' + lines.join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `moneylust_bot_logs_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <GlassCard sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '16px', height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Segmented Tabs */}
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} gap={1.5} mb={2}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 0.5,
            p: 0.5,
            borderRadius: '10px',
            backgroundColor: subtleBg,
            border: `1px solid ${borderColor}`,
            width: { xs: '100%', sm: 'auto' },
          }}
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.idx;
            return (
              <Button
                key={tab.idx}
                onClick={() => setActiveTab(tab.idx)}
                startIcon={tab.icon}
                sx={{
                  py: 0.7,
                  px: { xs: 1, sm: 1.5 },
                  minHeight: 34,
                  borderRadius: '8px',
                  fontFamily: 'Prompt',
                  fontSize: { xs: '0.72rem', sm: '0.78rem' },
                  fontWeight: 600,
                  textTransform: 'none',
                  whiteSpace: 'nowrap',
                  color: selected ? (isLight ? '#0f172a' : '#f8fafc') : 'text.secondary',
                  backgroundColor: selected ? (isLight ? '#ffffff' : 'rgba(255, 255, 255, 0.09)') : 'transparent',
                  boxShadow: 'none',
                  '&:hover': {
                    boxShadow: 'none',
                    transform: 'none',
                    backgroundColor: selected
                      ? isLight
                        ? '#ffffff'
                        : 'rgba(255, 255, 255, 0.11)'
                      : 'rgba(255, 255, 255, 0.04)',
                  },
                }}
              >
                {tab.label}
              </Button>
            );
          })}
        </Box>

        {activeTab === 1 && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ alignSelf: { xs: 'flex-end', sm: 'center' } }}>
            {onOpenVersionArchive && (
              <Button
                size="small"
                variant="outlined"
                color="primary"
                startIcon={<GitCommitHorizontal size={13} />}
                onClick={onOpenVersionArchive}
                sx={{
                  fontFamily: 'Prompt',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  textTransform: 'none',
                  borderRadius: '8px',
                  whiteSpace: 'nowrap',
                }}
              >
                บันทึก/เทียบเวอร์ชัน (Git)
              </Button>
            )}
            {trades.length > 0 && (
              <Button
                size="small"
                variant="outlined"
                color="success"
                startIcon={<Download size={13} />}
                onClick={handleExportTradesCsv}
                sx={{
                  fontFamily: 'Prompt',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  textTransform: 'none',
                  borderRadius: '8px',
                  whiteSpace: 'nowrap',
                }}
              >
                Export CSV
              </Button>
            )}
          </Stack>
        )}

        {activeTab === 2 && logs.length > 0 && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ alignSelf: { xs: 'flex-end', sm: 'center' } }}>
            <Button
              size="small"
              variant="outlined"
              color="info"
              startIcon={<Download size={13} />}
              onClick={handleExportActivityLogs}
              sx={{
                fontFamily: 'Prompt',
                fontSize: '0.74rem',
                fontWeight: 600,
                textTransform: 'none',
                borderRadius: '8px',
                whiteSpace: 'nowrap',
              }}
            >
              Export Log
            </Button>
            <Button
              size="small"
              color="inherit"
              startIcon={<Trash2 size={13} />}
              onClick={onClearLogs}
              sx={{
                fontFamily: 'Prompt',
                fontSize: '0.74rem',
                textTransform: 'none',
                borderRadius: '8px',
                opacity: 0.7,
                '&:hover': { opacity: 1, transform: 'none' },
              }}
            >
              ล้าง Log
            </Button>
          </Stack>
        )}
      </Stack>

      {/* TAB 0: หุ้นที่บอทถืออยู่ */}
      {activeTab === 0 && (
        <Box sx={{ flex: 1 }}>
          {positions.length === 0 ? (
            <Box
              sx={{
                py: 7,
                px: 2,
                textAlign: 'center',
                borderRadius: '12px',
                border: `1px dashed ${borderColor}`,
                backgroundColor: subtleBg,
              }}
            >
              <Briefcase size={28} style={{ opacity: 0.4, marginBottom: 8 }} />
              <Typography variant="body2" fontWeight={600} fontFamily="Prompt" mb={0.5}>
                ยังไม่มีหุ้นที่บอทถือครองอยู่ในพอร์ตจำลอง
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                {isRunning
                  ? 'บอทกำลังสแกน Top Gainers และรอจังหวะเข้าซื้อตามเงื่อนไขที่ตั้งไว้'
                  : 'บอทยังปิดอยู่ — ตั้งค่ากลยุทธ์ด้านซ้ายแล้วกด "เปิดบอท (Start)" ด้านบน'}
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>หุ้น / ไม้</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>จำนวน</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>ต้นทุน / ล่าสุด</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>TP / SL</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>กำไร/ขาดทุน</TableCell>
                    <TableCell align="center" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>จัดการ</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paginatedPositions.map((pos) => {
                    const pl = (pos.currentPrice - pos.avgCost) * pos.shares;
                    const plPct = pos.avgCost > 0 ? ((pos.currentPrice - pos.avgCost) / pos.avgCost) * 100 : 0;
                    return (
                      <TableRow key={pos.id}>
                        <TableCell>
                          <Stack direction="row" alignItems="center" spacing={0.75} flexWrap="wrap">
                            <Typography variant="body2" fontWeight={700} fontFamily="Prompt">
                              {pos.symbol}
                            </Typography>
                            <Chip
                              size="small"
                              label={`ไม้ ${pos.tranchesFilled}/${pos.maxTranches}`}
                              sx={{ height: 19, fontSize: '0.66rem', fontFamily: 'Prompt', fontWeight: 600 }}
                            />
                            {pos.haltStatus && (
                              <Tooltip
                                title={`${pos.haltStatus.reasonThai} (ตั้งแต่ ${pos.haltStatus.haltTime} ET) — แช่แข็งคำสั่งทั้งหมดจนกว่าจะกลับมาเปิดซื้อขาย`}
                                arrow
                              >
                                <Chip
                                  size="small"
                                  color="error"
                                  label={`HALT ${pos.haltStatus.code}`}
                                  sx={{ height: 19, fontSize: '0.63rem', fontFamily: 'monospace', fontWeight: 700 }}
                                />
                              </Tooltip>
                            )}
                            {pos.manualSellLimitPrice && pos.manualSellLimitPrice > 0 && (
                              <Tooltip
                                title={`ตั้งขาย Manual Sell Limit ที่ $${pos.manualSellLimitPrice.toFixed(3)} — รอราคาตลาดจริงหลังจุดส่งคำสั่งขึ้นทะลุสูงกว่า $${pos.manualSellLimitPrice.toFixed(3)} จึงจะถือว่าขายสำเร็จ (กด "ให้บอทจัดการต่อ" หากต้องการยกเลิก)`}
                                arrow
                              >
                                <Chip
                                  size="small"
                                  color="warning"
                                  variant="outlined"
                                  label={`รอขาย Limit $${pos.manualSellLimitPrice.toFixed(3)}`}
                                  sx={{ height: 19, fontSize: '0.63rem', fontFamily: 'Prompt', fontWeight: 700 }}
                                />
                              </Tooltip>
                            )}
                          </Stack>
                          <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.68rem', display: 'block' }}>
                            เข้าตอน +{pos.entryChangePercent.toFixed(1)}%
                            {pos.tranchesFilled < pos.maxTranches
                              ? ` · รับไม้ถัดไป $${pos.stopLossPrice.toFixed(3)} (ตามแนว SL)`
                              : ''}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.8rem' }}>
                          <Box>{pos.shares.toLocaleString()}</Box>
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.67rem', display: 'block' }}>
                            ใช้เงิน {formatCurrency(pos.avgCost * pos.shares, 'USD', false)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.78rem' }}>
                          <Box>{formatCurrency(pos.avgCost, 'USD', false, 36.5, 3)}</Box>
                          <Box sx={{ color: 'info.main', fontWeight: 600 }}>
                            {formatCurrency(pos.currentPrice, 'USD', false, 36.5, 3)}
                          </Box>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.74rem' }}>
                          <Box sx={{ color: 'success.main' }}>
                            {formatCurrency(pos.takeProfitPrice, 'USD', false, 36.5, 3)}
                            {pos.tpHalvedAfterTimeout && (
                              <Box component="span" sx={{ fontSize: '0.62rem', color: 'warning.main', ml: 0.4 }}>
                                (½)
                              </Box>
                            )}
                          </Box>
                          <Box sx={{ color: 'error.main' }}>{formatCurrency(pos.stopLossPrice, 'USD', false, 36.5, 3)}</Box>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem', color: pl >= 0 ? 'success.main' : 'error.main' }}>
                          <Box>
                            {pl >= 0 ? '+' : ''}
                            {formatCurrency(pl, 'USD', false)}
                          </Box>
                          <Box sx={{ fontSize: '0.7rem' }}>
                            ({plPct >= 0 ? '+' : ''}
                            {plPct.toFixed(2)}%)
                          </Box>
                        </TableCell>
                        <TableCell align="center">
                          <Tooltip
                            title={
                              pos.haltStatus
                                ? 'หุ้นกำลังติด Halt ไม่สามารถส่งคำสั่งซื้อขายได้'
                                : pos.manualSellLimitPrice
                                  ? `ยกเลิกคำสั่งรอขาย Limit $${pos.manualSellLimitPrice.toFixed(3)} และคืนให้บอทจัดการตามกฎต่อ`
                                  : `ส่งคำสั่ง Manual Sell Limit ณ ราคาปัจจุบัน ($${pos.currentPrice.toFixed(3)}) และรอราคาตลาดจริงทะลุผ่าน`
                            }
                            arrow
                          >
                            <span>
                              <Button
                                size="small"
                                variant="outlined"
                                color={pos.manualSellLimitPrice ? 'info' : 'error'}
                                disabled={Boolean(pos.haltStatus)}
                                onClick={() => onManualClosePosition(pos.id)}
                                sx={{
                                  borderRadius: '8px',
                                  fontFamily: 'Prompt',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  textTransform: 'none',
                                  py: 0.25,
                                  px: 1,
                                  minWidth: 0,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {pos.haltStatus
                                  ? 'ติด Halt'
                                  : pos.manualSellLimitPrice
                                    ? 'ให้บอทจัดการต่อ'
                                    : 'ขายทันที'}
                              </Button>
                            </span>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {positions.length > 0 && (
            <TablePagination
              component="div"
              count={positions.length}
              page={posPage}
              onPageChange={(_, newPage) => setPosPage(newPage)}
              rowsPerPage={posRowsPerPage}
              onRowsPerPageChange={(e) => {
                setPosRowsPerPage(parseInt(e.target.value, 10));
                setPosPage(0);
              }}
              rowsPerPageOptions={[5, 10, 20, 50]}
              labelRowsPerPage="แสดงต่อหน้า:"
              labelDisplayedRows={({ from, to, count }) => `${from}-${to} จาก ${count}`}
              sx={{
                borderTop: `1px solid ${borderColor}`,
                '& .MuiTablePagination-toolbar': { minHeight: 44, px: 1 },
                '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows, & .MuiTablePagination-select': {
                  fontFamily: 'Prompt',
                  fontSize: '0.74rem',
                },
              }}
            />
          )}
        </Box>
      )}

      {/* TAB 1: ประวัติคำสั่งซื้อขาย */}
      {activeTab === 1 && (
        <Box sx={{ flex: 1 }}>
          {trades.length === 0 ? (
            <Box
              sx={{
                py: 7,
                px: 2,
                textAlign: 'center',
                borderRadius: '12px',
                border: `1px dashed ${borderColor}`,
                backgroundColor: subtleBg,
              }}
            >
              <History size={28} style={{ opacity: 0.4, marginBottom: 8 }} />
              <Typography variant="body2" fontWeight={600} fontFamily="Prompt" mb={0.5}>
                ยังไม่มีประวัติคำสั่งซื้อขายจำลอง
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                เมื่อบอทส่งคำสั่งซื้อหรือขาย รายการพร้อมค่าธรรมเนียมและ Slippage จะแสดงที่นี่
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>เวลาซื้อ / ขาย</TableCell>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>ฝั่ง / หุ้น</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>จำนวน / ราคา / มูลค่า</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>กำไร/ขาดทุน (%)</TableCell>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>เหตุผล</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paginatedTrades.map((trade) => {
                    const totalVal = trade.totalAmount ?? trade.shares * trade.price;
                    const entryPct = resolveTradeEntryPercent(trade);
                    return (
                      <TableRow key={trade.id}>
                        <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                          <Box>
                            {trade.executedAt}
                            {trade.botVersion && (
                              <Typography
                                component="span"
                                variant="caption"
                                sx={{
                                  ml: 0.6,
                                  px: 0.55,
                                  py: 0.1,
                                  borderRadius: '4px',
                                  fontSize: '0.6rem',
                                  fontFamily: 'monospace',
                                  fontWeight: 700,
                                  backgroundColor: isLight ? 'rgba(99, 102, 241, 0.1)' : 'rgba(139, 92, 246, 0.18)',
                                  color: isLight ? '#4f46e5' : '#c4b5fd',
                                }}
                              >
                                {trade.botVersion}
                              </Typography>
                            )}
                          </Box>
                          {trade.side === 'SELL' && trade.boughtAt && (
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.66rem', display: 'block' }}>
                              ซื้อ: {trade.boughtAt}
                              {trade.heldMinutes !== undefined ? ` (${trade.heldMinutes} น.)` : ''}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.6} alignItems="center">
                            <Chip
                              size="small"
                              label={trade.side === 'CANCELLED' ? 'ยกเลิกคำสั่ง' : `${trade.side} LIMIT`}
                              color={trade.side === 'BUY' ? 'info' : trade.side === 'SELL' ? 'success' : 'warning'}
                              variant={trade.side === 'CANCELLED' ? 'outlined' : 'filled'}
                              sx={{ height: 20, fontSize: '0.63rem', fontWeight: 700, fontFamily: 'Prompt' }}
                            />
                            <Typography variant="body2" fontWeight={700} fontFamily="Prompt" fontSize="0.8rem">
                              {trade.symbol}
                            </Typography>
                          </Stack>
                          {(trade.trancheLabel || entryPct !== undefined) && (
                            <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.66rem', display: 'block' }}>
                              {trade.trancheLabel || ''}
                              {entryPct !== undefined
                                ? `${trade.trancheLabel ? ' · ' : ''}เข้าตอน ${entryPct >= 0 ? '+' : ''}${entryPct.toFixed(1)}%`
                                : ''}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
                          <Box>
                            {trade.shares.toLocaleString()} หุ้น @ {formatCurrency(trade.price, 'USD', false, 36.5, 3)}
                          </Box>
                          <Typography
                            variant="caption"
                            sx={{
                              fontSize: '0.71rem',
                              fontWeight: 700,
                              color: trade.side === 'BUY' ? 'info.main' : trade.side === 'SELL' ? 'success.main' : 'text.secondary',
                              display: 'block',
                            }}
                          >
                            {trade.side === 'BUY' ? 'ใช้เงินเข้าซื้อ' : trade.side === 'SELL' ? 'มูลค่าขาย' : 'งบตั้งรอ'}{' '}
                            {formatCurrency(totalVal, 'USD', false)}
                            <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary', ml: 0.5 }}>
                              (ค่าธรรมเนียม ${trade.fee.toFixed(2)})
                            </Box>
                          </Typography>
                          {trade.feeBreakdown && (
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.61rem', opacity: 0.78, display: 'block' }}>
                              {trade.feeBreakdown}
                            </Typography>
                          )}
                          {trade.side === 'SELL' && trade.avgCostAtSell !== undefined && (
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.66rem', display: 'block' }}>
                              ทุนเฉลี่ย {formatCurrency(trade.avgCostAtSell, 'USD', false, 36.5, 3)}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontFamily: 'Prompt',
                            fontWeight: 700,
                            fontSize: '0.78rem',
                            whiteSpace: 'nowrap',
                            color:
                              trade.realizedPL === undefined
                                ? 'text.secondary'
                                : trade.realizedPL >= 0
                                ? 'success.main'
                                : 'error.main',
                          }}
                        >
                          {trade.realizedPL !== undefined ? (
                            <>
                              <Box>
                                {trade.realizedPL >= 0 ? '+' : ''}
                                {formatCurrency(trade.realizedPL, 'USD', false)}
                              </Box>
                              {trade.realizedPLPercent !== undefined && (
                                <Typography variant="caption" fontWeight={700} sx={{ fontSize: '0.7rem', color: 'inherit' }}>
                                  ({trade.realizedPLPercent >= 0 ? '+' : ''}
                                  {trade.realizedPLPercent.toFixed(2)}%)
                                </Typography>
                              )}
                            </>
                          ) : (
                            '-'
                          )}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.72rem', color: 'text.secondary', minWidth: 200 }}>
                          {(trade.entrySourceLabel || trade.marketSessionLabel) && (
                            <Stack direction="row" flexWrap="wrap" gap={0.45} mb={0.4}>
                              {trade.side === 'BUY' && trade.entrySourceLabel && (
                                <Chip
                                  size="small"
                                  label={trade.entrySourceLabel}
                                  color={
                                    trade.entrySourceLabel.includes('บังคับซื้อ')
                                      ? 'warning'
                                      : trade.entrySourceLabel.includes('ตรงกฎ 100%')
                                        ? 'success'
                                        : trade.entrySourceLabel.includes('เคสพิเศษ')
                                          ? 'secondary'
                                          : 'info'
                                  }
                                  variant="outlined"
                                  sx={{ height: 18, fontSize: '0.62rem', fontWeight: 700, fontFamily: 'Prompt' }}
                                />
                              )}
                              {trade.marketSessionLabel && (
                                <Chip
                                  size="small"
                                  label={trade.marketSessionLabel}
                                  variant="outlined"
                                  sx={{
                                    height: 18,
                                    fontSize: '0.6rem',
                                    fontFamily: 'Prompt',
                                    borderColor,
                                    color: 'text.secondary',
                                  }}
                                />
                              )}
                            </Stack>
                          )}
                          {trade.side === 'BUY' && trade.missedRules && (
                            <Typography
                              variant="caption"
                              sx={{
                                display: 'block',
                                fontSize: '0.66rem',
                                fontWeight: 600,
                                color: 'warning.main',
                                mb: 0.25,
                              }}
                            >
                              ขาดกฎ: {trade.missedRules}
                            </Typography>
                          )}
                          {trade.reason}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {trades.length > 0 && (
            <TablePagination
              component="div"
              count={trades.length}
              page={tradePage}
              onPageChange={(_, newPage) => setTradePage(newPage)}
              rowsPerPage={tradeRowsPerPage}
              onRowsPerPageChange={(e) => {
                setTradeRowsPerPage(parseInt(e.target.value, 10));
                setTradePage(0);
              }}
              rowsPerPageOptions={[10, 20, 50, 100]}
              labelRowsPerPage="แสดงต่อหน้า:"
              labelDisplayedRows={({ from, to, count }) => `${from}-${to} จาก ${count}`}
              sx={{
                borderTop: `1px solid ${borderColor}`,
                '& .MuiTablePagination-toolbar': { minHeight: 44, px: 1 },
                '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows, & .MuiTablePagination-select': {
                  fontFamily: 'Prompt',
                  fontSize: '0.74rem',
                },
              }}
            />
          )}
        </Box>
      )}

      {/* TAB 2: Live Activity Log */}
      {activeTab === 2 && (
        <Box
          sx={{
            flex: 1,
            minHeight: 280,
            maxHeight: 520,
            overflowY: 'auto',
            p: 1.75,
            borderRadius: '12px',
            backgroundColor: isLight ? '#f8fafc' : 'rgba(0, 0, 0, 0.35)',
            border: `1px solid ${borderColor}`,
            fontFamily: 'monospace',
          }}
        >
          {logs.length === 0 ? (
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
              ยังไม่มีบันทึกการทำงาน — กดปุ่ม &quot;เปิดบอท (Start)&quot; ด้านบนเพื่อเริ่มสแกนและจำลองการเทรด
            </Typography>
          ) : (
            <Stack spacing={0.85}>
              {logs.map((entry) => (
                <Box key={entry.id} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                  <Typography
                    variant="caption"
                    sx={{ fontFamily: 'monospace', fontSize: '0.72rem', color: 'text.secondary', flexShrink: 0 }}
                  >
                    [{entry.timestamp}]
                    {entry.botVersion ? ` [${entry.botVersion}]` : ''}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', color: getLogColor(entry.level), lineHeight: 1.45 }}
                  >
                    {entry.message}
                  </Typography>
                </Box>
              ))}
            </Stack>
          )}
        </Box>
      )}
    </GlassCard>
  );
};

export default BotPositionsAndLogSection;
