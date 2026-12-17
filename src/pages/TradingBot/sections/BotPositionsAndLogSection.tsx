/**
 * Route: /bot
 * Section: BotPositionsAndLogSection (แท็บแสดงหุ้นที่ถืออยู่ ประวัติคำสั่งซื้อขาย และบันทึกการทำงานสดของบอท)
 */

import React, { useState } from 'react';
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
  Chip,
  useTheme,
} from '@mui/material';
import { Briefcase, History, Terminal, Trash2 } from 'lucide-react';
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
}

/**
 * แสดงข้อมูลสถานะพอร์ตจำลองแบบแท็บ (หุ้นที่ถือ / ประวัติเทรด / Live Activity Log)
 * 
 * @param props - รายการหุ้น ประวัติซื้อขาย และบันทึกการทำงานของบอท
 * @returns JSX Element แผงแสดงผลแบบ 3 แท็บ
 */
export const BotPositionsAndLogSection: React.FC<BotPositionsAndLogSectionProps> = ({
  isRunning,
  positions,
  trades,
  logs,
  onClearLogs,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const [activeTab, setActiveTab] = useState<number>(0);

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

        {activeTab === 2 && logs.length > 0 && (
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
              alignSelf: { xs: 'flex-end', sm: 'center' },
              '&:hover': { opacity: 1, transform: 'none' },
            }}
          >
            ล้าง Log
          </Button>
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
                  ? 'บอทกำลังสแกนตลาดด้วย Webull API (พร้อมรอเชื่อมต่อ Logic ส่งออเดอร์ในขั้นตอนถัดไป)'
                  : 'บอทยังปิดอยู่ — ตั้งค่ากลยุทธ์ด้านซ้ายแล้วกด "เปิดบอท (Start)" ด้านบน'}
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>หุ้น</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>จำนวน</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>ต้นทุน</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>ราคาล่าสุด</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>TP / SL</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>P/L</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {positions.map((pos) => {
                    const pl = (pos.currentPrice - pos.avgCost) * pos.shares;
                    const plPct = pos.avgCost > 0 ? ((pos.currentPrice - pos.avgCost) / pos.avgCost) * 100 : 0;
                    return (
                      <TableRow key={pos.id}>
                        <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700 }}>{pos.symbol}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt' }}>{pos.shares}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt' }}>{formatCurrency(pos.avgCost, 'USD', false, 36.5, 3)}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt' }}>{formatCurrency(pos.currentPrice, 'USD', false, 36.5, 3)}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.75rem' }}>
                          {formatCurrency(pos.takeProfitPrice, 'USD', false, 36.5, 3)} / {formatCurrency(pos.stopLossPrice, 'USD', false, 36.5, 3)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, color: pl >= 0 ? 'success.main' : 'error.main' }}>
                          {pl >= 0 ? '+' : ''}
                          {formatCurrency(pl, 'USD', false)} ({plPct.toFixed(2)}%)
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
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
                เมื่อเชื่อมต่อ Logic การส่งออเดอร์แล้ว ประวัติการซื้อ-ขาย ค่าธรรมเนียม และ Slippage จะแสดงที่นี่
              </Typography>
            </Box>
          ) : (
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>เวลา</TableCell>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>ฝั่ง</TableCell>
                    <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>หุ้น</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>ราคา</TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.76rem' }}>กำไร/ขาดทุน</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {trades.map((trade) => (
                    <TableRow key={trade.id}>
                      <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.75rem' }}>{trade.executedAt}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={trade.side}
                          color={trade.side === 'BUY' ? 'info' : 'success'}
                          sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700 }}
                        />
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700 }}>{trade.symbol}</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt' }}>{formatCurrency(trade.price, 'USD', false, 36.5, 3)}</TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700 }}>
                        {trade.realizedPL !== undefined ? formatCurrency(trade.realizedPL, 'USD', false) : '-'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Box>
      )}

      {/* TAB 2: Live Activity Log */}
      {activeTab === 2 && (
        <Box
          sx={{
            flex: 1,
            minHeight: 260,
            maxHeight: 420,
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
              ยังไม่มีบันทึกการทำงาน — กดปุ่ม &quot;เปิดบอท (Start)&quot; ด้านบนเพื่อเริ่มดูผลสแกนตลาดแบบสด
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

