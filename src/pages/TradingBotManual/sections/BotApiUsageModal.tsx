/**
 * Route: /bot/manual
 * Section: BotApiUsageModal (หน้าต่าง Popup แสดงรายการ API ทั้งหมดที่บอทเรียกใช้, หน้าที่, โควตา และระดับความเสี่ยง Rate Limit)
 */

import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Stack,
  Typography,
  Button,
  Chip,
  IconButton,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  useTheme,
} from '@mui/material';
import { Activity, X } from 'lucide-react';
import { APP_VERSION } from '../../../utils/version';

interface BotApiUsageModalProps {
  /** สถานะเปิด/ปิดหน้าต่าง Popup */
  open: boolean;
  /** ฟังก์ชันปิดหน้าต่าง Popup */
  onClose: () => void;
}

interface ApiUsageRow {
  name: string;
  endpoint: string;
  purpose: string;
  rateAndCache: string;
  riskLabel: string;
  riskColor: 'success' | 'info' | 'warning';
}

/**
 * หน้าต่าง Popup Modal แสดงรายการ API ทั้งหมดที่บอทใช้งานจริง พร้อมอัตราการเรียก แคช และระดับความเสี่ยงติด Rate Limit
 *
 * @param props - สถานะเปิด/ปิดและ Callback ปิดหน้าต่าง
 * @returns JSX Element หน้าต่างแสดงรายละเอียด API และ Rate Limit
 */
export const BotApiUsageModal: React.FC<BotApiUsageModalProps> = ({ open, onClose }) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.09)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const apiRows: ApiUsageRow[] = [
    {
      name: 'Webull TH MQTT Streaming',
      endpoint: 'mqtts://data-api.webull.co.th:1883',
      purpose: 'รับราคาสด (SNAPSHOT Level 1 ฟรี) ระดับเสี้ยววินาที ใช้ร่วมกันทั้งหน้า /bot, /market และ /planner (แยก Scope ไม่ทับกัน)',
      rateAndCache: '0 REST/นาที (1 Connection เดียวรวมสูงสุด 50 หุ้น · โควตาสูงสุด 5 Connections)',
      riskLabel: 'ต่ำมาก (0% REST)',
      riskColor: 'success',
    },
    {
      name: 'Webull OpenAPI Screener',
      endpoint: '/api/webull/screener',
      purpose: 'สแกนรายชื่อหุ้น Top 10 Gainers อัตโนมัติตามช่วงตลาด (Pre-Market / 1D / After-Hours)',
      rateAndCache: 'แคช 8 วิเมื่อ MQTT ออนไลน์ (~7–8 ครั้ง/นาที) · โหมดไม่มี MQTT ยิงทุก 1.5 วิ',
      riskLabel: 'ต่ำมาก',
      riskColor: 'success',
    },
    {
      name: 'Webull OpenAPI 1m Bars',
      endpoint: '/api/webull/bars',
      purpose: 'ดึงประวัติแท่งเทียน 1 นาทีครั้งแรก แล้วประกอบแท่งปัจจุบัน (OHLC) สดระดับเสี้ยววินาทีจากท่อ MQTT อัตโนมัติ',
      rateAndCache: 'ขยายแคช 10 น. เมื่อ MQTT ออนไลน์ (~1–2 ครั้ง/นาที) · ไม่มี MQTT แคช 55 วิ',
      riskLabel: 'ต่ำมาก',
      riskColor: 'success',
    },
    {
      name: 'Webull OpenAPI Stock Quote',
      endpoint: '/api/webull/quote',
      purpose: 'ดึงราคาและข้อมูลพื้นฐานรายตัว (เฉพาะกรณีหุ้นที่ถือหลุดจาก Top 10 และไม่มี Tick ใน MQTT)',
      rateAndCache: 'แคช 10 วิ/หุ้น (~0–3 ครั้ง/นาที)',
      riskLabel: 'ต่ำมาก',
      riskColor: 'success',
    },
    {
      name: 'Webull OpenAPI News',
      endpoint: '/api/webull/news',
      purpose: 'ตรวจข่าวร้ายวิกฤต / ประวัติ Nasdaq Compliance (กัน Pre-T12) และตรวจข่าวดีสำหรับเคสพิเศษ',
      rateAndCache: 'แคชในหน่วยความจำ + แบ่งชุดดึง (~1–2 ครั้ง/นาที)',
      riskLabel: 'ต่ำมาก',
      riskColor: 'success',
    },
    {
      name: 'Nasdaq Trader Trade Halts',
      endpoint: '/api/market/halts',
      purpose: 'ดึงประกาศระงับซื้อขายสดทุกรหัส (LUDP, M, T1, T2, T12, H10) เพื่อห้ามซื้อและแช่แข็งหุ้นที่ถือ',
      rateAndCache: 'ฟีด RSS สาธารณะฟรี · แคช 20 วิ (~3 ครั้ง/นาที)',
      riskLabel: 'ต่ำมาก (ฟรี)',
      riskColor: 'success',
    },
    {
      name: 'Finnhub Holidays & GitHub Gist',
      endpoint: '/api/market/holidays · api.github.com/gists',
      purpose: 'เช็กวันหยุด/วันครึ่งวันตลาดสหรัฐฯ และซิงก์สถานะบอทข้ามเครื่อง + เก็บประวัติรายเวอร์ชัน (Git Archive)',
      rateAndCache: 'วันหยุดแคช 12 ชม. · Gist ซิงก์ทุก 15–30 วิ (โควตา GitHub 5,000 ครั้ง/ชม.)',
      riskLabel: 'ต่ำมาก',
      riskColor: 'success',
    },
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: '18px',
          backgroundImage: 'none',
          border: `1px solid ${borderColor}`,
        },
      }}
    >
      <DialogTitle sx={{ pb: 1.25 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
          <Stack direction="row" alignItems="center" spacing={1.25}>
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'rgba(16, 185, 129, 0.14)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                color: '#10b981',
              }}
            >
              <Activity size={19} />
            </Box>
            <Box>
              <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
                <Typography variant="subtitle1" fontWeight={700} fontFamily="Prompt">
                  API ที่ใช้งานในบอท &amp; สถานะความเสี่ยง Rate Limit
                </Typography>
                <Chip
                  size="small"
                  label={`v${APP_VERSION}`}
                  color="success"
                  variant="outlined"
                  sx={{ height: 20, fontSize: '0.68rem', fontFamily: 'monospace', fontWeight: 700 }}
                />
              </Stack>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                สรุปทุก Endpoint ที่บอทเรียกใช้ อัตราการยิงจริง กลไกแคช และมาตรการป้องกัน Rate Limit
              </Typography>
            </Box>
          </Stack>
          <IconButton size="small" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </Stack>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor }}>
        <Alert
          severity="success"
          sx={{
            mb: 2,
            borderRadius: '12px',
            fontFamily: 'Prompt',
            fontSize: '0.78rem',
          }}
        >
          <strong>ภาพรวมความเสี่ยง Rate Limit ปัจจุบัน: ต่ำมาก (ปลอดภัยสำหรับการรันยาวทั้งวัน)</strong> — เมื่อรันบน{' '}
          <code>MoneyLust (Local)</code> พร้อมท่อ MQTT + Live Candle Builder ยอดยิง Webull REST เฉลี่ยอยู่ที่ประมาณ{' '}
          <strong>~8–12 ครั้ง/นาที</strong> (ต่ำกว่าเพดาน ~60 ครั้ง/นาทีกว่า 5 เท่า) พร้อมระบบ{' '}
          <strong>Soft Cooldown ล่วงหน้าเมื่อแตะ 50 ครั้ง/นาที</strong> (พักสั้น 6–20 วิ + แจ้งใน Log) และ{' '}
          <strong>Hard Cooldown 10 นาที</strong> หากเจอ HTTP 429
        </Alert>

        <TableContainer sx={{ borderRadius: '12px', border: `1px solid ${borderColor}` }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: subtleBg }}>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>API / Endpoint</TableCell>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>ใช้ทำอะไร</TableCell>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem' }}>อัตราการเรียก &amp; แคช</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                  ความเสี่ยง Limit
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {apiRows.map((row) => (
                <TableRow key={row.name}>
                  <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.74rem', minWidth: 185 }}>
                    <Typography variant="caption" fontWeight={700} fontFamily="Prompt" sx={{ display: 'block', fontSize: '0.76rem' }}>
                      {row.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace', fontSize: '0.67rem' }}>
                      {row.endpoint}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.73rem', color: 'text.secondary', minWidth: 230 }}>
                    {row.purpose}
                  </TableCell>
                  <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.72rem', minWidth: 195 }}>
                    {row.rateAndCache}
                  </TableCell>
                  <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                    <Chip
                      size="small"
                      label={row.riskLabel}
                      color={row.riskColor}
                      variant="outlined"
                      sx={{ height: 21, fontSize: '0.67rem', fontFamily: 'Prompt', fontWeight: 700 }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        <Box sx={{ mt: 2, p: 1.5, borderRadius: '12px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg }}>
          <Typography variant="caption" fontWeight={700} fontFamily="Prompt" sx={{ display: 'block', mb: 0.4, fontSize: '0.75rem' }}>
            รองรับการต่อยอดสู่การเทรดจริงในอนาคต (Live Trading Readiness)
          </Typography>
          <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.72rem', lineHeight: 1.6, display: 'block' }}>
            • Webull Thailand OpenAPI แยกโควตา Rate Limit ระหว่าง <strong>Market Data</strong> กับ <strong>Order / Account</strong> ออกจากกัน และให้บริการทั้ง REST, MQTT (ราคาสด) และ gRPC (แจ้งสถานะออเดอร์สด) <strong>ฟรี 0 บาท</strong> ไม่มีค่าเรียก API เพิ่มเติม<br />
            • เพราะปัจจุบันเราลดการยิง REST Market Data ลงเหลือ ~10–18 ครั้ง/นาทีด้วย MQTT แล้ว จึงมีโควตาเหลือเฟือสำหรับการส่ง/แก้/ยกเลิกคำสั่งซื้อขายจริงในอนาคต
          </Typography>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.25 }}>
        <Button
          onClick={onClose}
          variant="contained"
          color="success"
          sx={{ fontFamily: 'Prompt', fontWeight: 700, textTransform: 'none', borderRadius: '10px', px: 2.5 }}
        >
          เข้าใจแล้ว
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default BotApiUsageModal;

