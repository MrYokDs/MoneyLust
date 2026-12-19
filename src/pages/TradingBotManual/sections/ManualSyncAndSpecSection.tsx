/**
 * Route: /bot/manual
 * Section: ManualSyncAndSpecSection (ส่วนที่ 8-9 ของคู่มือบอท: ซิงก์ข้ามอุปกรณ์ GitHub Gist, Auto EOD Git Archive และตารางสรุปค่าเริ่มต้นทั้งหมด)
 */

import React from 'react';
import {
  Box,
  Grid,
  Stack,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  useTheme,
} from '@mui/material';
import { Cloud, Settings2 } from 'lucide-react';
import GlassCard from '../../../components/GlassCard';
import { DEFAULT_BOT_CONFIG } from '../../TradingBot/types';

/**
 * แสดงรายละเอียดการซิงก์ข้ามอุปกรณ์ผ่าน GitHub Gist, ระบบบันทึกสรุปปิดตลาดอัตโนมัติ (Auto EOD Archive)
 * และตารางสรุปค่าเริ่มต้นทั้งหมดของบอท
 * 
 * @returns JSX Element ส่วนที่ 8-9 ของคู่มือบอท
 */
export const ManualSyncAndSpecSection: React.FC = () => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const defaultSpecs: [string, string, string][] = [
    ['รอบเช็กตลาด (Scan Interval)', `ทุก ${DEFAULT_BOT_CONFIG.scanIntervalSeconds} วินาที`, 'แบ่งชุดดึง Bars/News ทีละ 4 ตัว + แคชกัน Rate Limit'],
    ['โฟกัสหุ้น (Top Gainers)', `Top ${DEFAULT_BOT_CONFIG.topRankLimit} ตัว`, 'ไล่สแกนจากอันดับ #1 ลงไป #10 อัตโนมัติตามช่วงตลาด'],
    ['Volume ขั้นต่ำ / เพดานพุ่งเกิน', `${DEFAULT_BOT_CONFIG.minVolume.toLocaleString()} หุ้น / +${DEFAULT_BOT_CONFIG.pennyMaxSpikePercent}%`, 'จับหุ้นช่วงตลาดเปิดใหม่ได้ไว และไม่ไล่ซื้อเกิน +150%'],
    ['เกณฑ์ย่อตัวขั้นต่ำ (2 จุด)', `≥ -${DEFAULT_BOT_CONFIG.minPullbackFromHighPercent}%`, 'ต้องย่อ ≥ -15% จากทั้งยอดวันและยอด 30 นาทีล่าสุด'],
    ['เช็กรายวินาที (Continuous Drop)', 'ไหลลงต่อเนื่อง ≥ 15 วินาที', 'ย้อนตรวจราคารายวินาทีก่อนส่งคำสั่งซื้อเพื่อกันรับมีด'],
    ['ถือพร้อมกันสูงสุด / แบ่งไม้', `สูงสุด ${DEFAULT_BOT_CONFIG.maxOpenPositions} ตัว / ≤ 2 ไม้`, '< 80% เข้า 1 ไม้เต็ม | ≥ 80% แบ่ง 2 ไม้เท่ากัน (รับไม้ 2 ที่ -10%)'],
    ['เป้ากำไร (TP) & ลดครึ่งหลังครบเวลา', `+${DEFAULT_BOT_CONFIG.takeProfitPercent}% → +${(DEFAULT_BOT_CONFIG.takeProfitPercent / 2).toFixed(1)}% (เกิน ${DEFAULT_BOT_CONFIG.tpHalfAfterMinutes} น.)`, 'กำไรสุทธิหลังหักค่าธรรมเนียม Webull TH + ขายจริงตาม NBBO'],
    ['ตัดขาดทุน (SL) & Time-Stop', `-${DEFAULT_BOT_CONFIG.stopLossPercent}% / 1 ชม. & 3 ชม.`, '1 ชม. ไม่ขาดทุนขายเลย | ขาดทุนรอฟื้น 3 ชม. (เด้ง +2% ขายทันที)'],
    ['โหมดบังคับซื้อ 1 นาที', 'เปิด (สลับปิดได้)', 'รีเซ็ตนาฬิกา 1 นาทีใหม่ทุกครั้งหลังขาย/พอร์ตเต็ม เลือกตัวปลอดภัยสุดสดๆ'],
  ];

  return (
    <Stack spacing={3}>
      {/* 8. ซิงก์ข้ามเครื่อง & Auto EOD Git Archive */}
      <GlassCard id="sec-sync" sx={{ p: { xs: 2.25, sm: 3 }, borderRadius: '18px' }}>
        <Stack direction="row" alignItems="center" spacing={1.25} mb={1.5}>
          <Cloud size={20} color="#38bdf8" />
          <Typography variant="h6" fontWeight={700} fontFamily="Prompt">
            8. ซิงก์ข้ามอุปกรณ์ &amp; บันทึกประวัติรายเวอร์ชันลง Git อัตโนมัติ
          </Typography>
        </Stack>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Box sx={{ p: 2, borderRadius: '14px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg, height: '100%' }}>
              <Typography variant="subtitle2" fontWeight={700} fontFamily="Prompt" mb={0.75}>
                ซิงก์ข้ามคอมฯ ↔ มือถือ (Single-Runner Lock)
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.6, display: 'block' }}>
                • เชื่อมต่อผ่าน GitHub Gist เดียวกัน (<code>moneylust_bot_state.json</code> — แยกจากพอร์ตจริง)<br />
                • <strong>มีเครื่องหลักยิง API แค่ 1 เครื่อง:</strong> เครื่องรอง (เช่น มือถือ) อัปเดตทุก 15 วิ ดูพอร์ตและกดสั่งหยุด/เปิดระยะไกลได้ทันทีโดยไม่ยิง API ซ้ำซ้อน<br />
                • <strong>Auto-Failover:</strong> หากเครื่องหลักดับเกิน 90 วิ เครื่องรองที่เปิดอยู่จะรับช่วงต่อเป็นเครื่องหลักอัตโนมัติพร้อมแจ้งเตือน
              </Typography>
            </Box>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Box sx={{ p: 2, borderRadius: '14px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg, height: '100%' }}>
              <Typography variant="subtitle2" fontWeight={700} fontFamily="Prompt" mb={0.75}>
                บันทึกประวัติรายเวอร์ชัน &amp; Auto EOD Archive
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.6, display: 'block' }}>
                • ทุกออเดอร์และ Log ประทับตรา <strong>เวอร์ชันกฎบอท (`vX.Y.Z`)</strong> เพื่อเปรียบเทียบประสิทธิภาพได้ชัดเจน<br />
                • กดปุ่ม <strong>บันทึก/เทียบเวอร์ชัน (Git)</strong> เพื่อเซฟและดูตารางเทียบผลข้ามเวอร์ชัน + โหลด CSV ย้อนหลังได้สูงสุด 50 รอบ<br />
                • <strong>Auto EOD:</strong> เมื่อตลาดปิดประจำวัน บอทจะบันทึกสรุปผลวันนั้นลง <code>moneylust_bot_version_history.json</code> ให้อัตโนมัติวันละ 1 ครั้ง
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </GlassCard>

      {/* 9. ตารางสรุปค่าเริ่มต้นทั้งหมด */}
      <GlassCard id="sec-defaults" sx={{ p: { xs: 2.25, sm: 3 }, borderRadius: '18px' }}>
        <Stack direction="row" alignItems="center" spacing={1.25} mb={1.5}>
          <Settings2 size={20} color="#10b981" />
          <Typography variant="h6" fontWeight={700} fontFamily="Prompt">
            9. ตารางสรุปค่าเริ่มต้นของบอททั้งหมด
          </Typography>
        </Stack>
        <TableContainer sx={{ borderRadius: '12px', border: `1px solid ${borderColor}` }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: subtleBg }}>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>หัวข้อเงื่อนไข</TableCell>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>ค่าเริ่มต้น</TableCell>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>รายละเอียดการทำงาน</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {defaultSpecs.map(([name, val, desc]) => (
                <TableRow key={name}>
                  <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 600, fontSize: '0.75rem' }}>{name}</TableCell>
                  <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.75rem', color: '#10b981', whiteSpace: 'nowrap' }}>{val}</TableCell>
                  <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.74rem', color: 'text.secondary' }}>{desc}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </GlassCard>
    </Stack>
  );
};

export default ManualSyncAndSpecSection;

