/**
 * Route: /bot/manual
 * Section: ManualExitAndSizingSection (ส่วนที่ 4-6 ของคู่มือบอท: การแบ่งไม้สูงสุด 2 ไม้, กฎขาย TP 5%->2.5% หลัง 12 นาทีแบบ NBBO, SL -10%, Time-Stop, Trade Halts และค่าธรรมเนียม Webull TH)
 */

import React from 'react';
import {
  Box,
  Grid,
  Stack,
  Typography,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Alert,
  useTheme,
} from '@mui/material';
import { Layers, TrendingUp, OctagonAlert, Receipt } from 'lucide-react';
import GlassCard from '../../../components/GlassCard';

/**
 * แสดงรายละเอียดการบริหารงบและแบ่งไม้ถัวสูงสุด 2 ไม้, กฎขายทำกำไร/ตัดขาดทุน/Time-Stop,
 * ระบบตรวจจับ Trade Halts สด และสูตรค่าธรรมเนียมจริงของ Webull Thailand พร้อมเคสตัวอย่าง
 * 
 * @returns JSX Element ส่วนที่ 4-6 ของคู่มือบอท
 */
export const ManualExitAndSizingSection: React.FC = () => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  return (
    <Stack spacing={3}>
      {/* 4. การบริหารงบและการแบ่งไม้สูงสุด 2 ไม้ */}
      <GlassCard id="sec-sizing" sx={{ p: { xs: 2.25, sm: 3 }, borderRadius: '18px' }}>
        <Stack direction="row" alignItems="center" spacing={1.25} mb={1.5}>
          <Layers size={20} color="#38bdf8" />
          <Typography variant="h6" fontWeight={700} fontFamily="Prompt">
            4. การจัดสรรงบ &amp; การแบ่งไม้ถัวเฉลี่ย (สูงสุด 2 ไม้)
          </Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary" fontFamily="Prompt" mb={2}>
          ถือพร้อมกันสูงสุด <strong>2 ตัว</strong> (งบต่อตัว = <code>พอร์ตรวม ÷ 2</code> และไม่เกิน 1% Market Cap) เงินสดที่เหลือจากการซื้อไม้แรกสามารถนำไปเข้าตัวที่ 2 ต่อได้ทันที:
        </Typography>

        <TableContainer sx={{ borderRadius: '12px', border: `1px solid ${borderColor}`, mb: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: subtleBg }}>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>% บวกตอนเข้าซื้อไม้แรก</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>จำนวนไม้</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>แนวรับไม้ 2</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>SL จริง (เมื่อครบทุกไม้)</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 600, fontSize: '0.76rem' }}>&lt; +80%</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem' }}>1 ไม้ (100% งบ)</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', color: 'text.secondary' }}>—</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', color: 'error.main', fontWeight: 700 }}>-10% จากทุนเฉลี่ย</TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 600, fontSize: '0.76rem' }}>+80% ถึง +150%</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', color: 'info.main', fontWeight: 700 }}>2 ไม้เท่ากัน (50/50)</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', color: 'warning.main', fontWeight: 700 }}>-10% จากราคาไม้ 1</TableCell>
                <TableCell align="center" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', color: 'error.main', fontWeight: 700 }}>-10% จากทุนเฉลี่ยรวม</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>

        <Box sx={{ p: 1.75, borderRadius: '12px', border: '1px solid rgba(56, 189, 248, 0.3)', backgroundColor: 'rgba(56, 189, 248, 0.05)' }}>
          <Typography variant="caption" fontWeight={700} fontFamily="Prompt" sx={{ color: '#38bdf8', display: 'block', mb: 0.5, fontSize: '0.76rem' }}>
            ตัวอย่างเคสจริง: แบ่ง 2 ไม้ช่วยดึงทุนพลิกเป็นกำไร (พอร์ต $300 → งบต่อตัว $150)
          </Typography>
          <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.6, display: 'block' }}>
            • <strong>ไม้ 1/2:</strong> หุ้น BGLC บวก +112% เข้าซื้อที่ <code>$1.200</code> ใช้เงิน $75 (ได้ ~62 หุ้น) → บอทตั้งแนวรับไม้ 2 ที่ <code>$1.080 (-10%)</code> (ยังไม่ตัดขาดทุน)<br />
            • <strong>ไม้ 2/2:</strong> ราคาย่อลงต่ำกว่า $1.080 → บอทรับไม้ถัวอีก $75 ที่ <code>$1.080</code> (ได้ ~69 หุ้น) → <strong>ทุนเฉลี่ยใหม่ลดลงเหลือ $1.137</strong> และตั้ง SL จริงที่ <code>$1.023 (-10%)</code><br />
            • <strong>ปิดทำกำไร:</strong> ราคาเด้งขึ้นมาแค่ <code>$1.170</code> (ยังต่ำกว่าไม้แรก $1.200!) แต่สูงกว่าทุนเฉลี่ยใหม่ → <strong>ปิดขายทำกำไรสุทธิได้ทันที!</strong>
          </Typography>
        </Box>
      </GlassCard>

      {/* 5. เกณฑ์การขายออก (TP 5% -> 2.5% หลัง 12 นาที, NBBO, SL, Time-Stop) */}
      <GlassCard id="sec-exit" sx={{ p: { xs: 2.25, sm: 3 }, borderRadius: '18px' }}>
        <Stack direction="row" alignItems="center" spacing={1.25} mb={1.5}>
          <TrendingUp size={20} color="#10b981" />
          <Typography variant="h6" fontWeight={700} fontFamily="Prompt">
            5. เกณฑ์ขายทำกำไร, ลดเป้าหลัง 12 นาที (NBBO), ตัดขาดทุน และ Time-Stop
          </Typography>
        </Stack>

        <Grid container spacing={2} mb={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Box sx={{ p: 2, borderRadius: '14px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg, height: '100%' }}>
              <Typography variant="subtitle2" fontWeight={700} fontFamily="Prompt" sx={{ color: '#10b981', mb: 1 }}>
                Take Profit สุทธิ +5% → ลดเหลือ +2.5% หลัง 12 นาที
              </Typography>
              <Stack spacing={0.8}>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.55 }}>
                  • <strong>12 นาทีแรกของไม้ล่าสุด:</strong> ตั้งเป้ากำไรสุทธิ <strong>+5%</strong> (บวกเผื่อค่าธรรมเนียมฝั่งขาย Webull จริงครบแล้ว)
                </Typography>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.55 }}>
                  • <strong>เกิน 12 นาทีทำการ:</strong> ลดเป้าลงครึ่งหนึ่งเหลือ <strong>+2.5%</strong> (ขึ้นป้าย <code>(½)</code>) และบันทึกเวลาเปลี่ยนคำสั่ง <code>tpHalvedAtMs</code> เพื่อเช็กเฉพาะแท่งเทียนหลังเวลาเปลี่ยนจริงเท่านั้น
                </Typography>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.55 }}>
                  • <strong>เคสราคาจริง (NBBO):</strong> หากตอนครบ 12 นาที ราคาตลาดจริงอยู่ที่ <code>+3.8%</code> (สูงกว่าครึ่งเป้า +2.5% อยู่แล้ว) บอทจะบันทึกขายตาม <strong>ราคาตลาดจริง +3.8%</strong> ทันทีเหมือนตลาดจริง!
                </Typography>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.55 }}>
                  • <strong>หากรับไม้ถัว 2/2:</strong> รีเซ็ตเป้านับ 12 นาทีใหม่กลับเป็น <strong>+5%</strong> จากทุนเฉลี่ยใหม่
                </Typography>
              </Stack>
            </Box>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <Box sx={{ p: 2, borderRadius: '14px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg, height: '100%' }}>
              <Typography variant="subtitle2" fontWeight={700} fontFamily="Prompt" sx={{ color: '#ef4444', mb: 1 }}>
                Stop Loss -10% &amp; กฎปล่อยหุ้นซึม (Time-Stop)
              </Typography>
              <Stack spacing={0.8}>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.55 }}>
                  • <strong>Stop Loss -10%:</strong> ทำงานเมื่อเข้าครบทุกไม้แล้ว (หากเกิด Gap Down หลุด SL จะรอเช็กรอบถัดไปแล้วตัดขาย ณ ราคาจริง)
                </Typography>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.55 }}>
                  • <strong>ถือครบ 1 ชม. ทำการ (ไม่ขาดทุน):</strong> หากมีกำไรสุทธิ &gt; 0% → ขายทำกำไรออกทันทีเพื่อเอาเงินไปหมุนต่อ
                </Typography>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.55 }}>
                  • <strong>ถือเกิน 1 ชม. (ขาดทุนแต่ไม่ถึง SL):</strong> เข้าโหมดรอฟื้นสูงสุด <strong>3 ชม. ทำการ</strong> (ไม่นับ Overnight/วันหยุด) — หากระหว่างนี้เด้งกลับมามีกำไรสุทธิถึง <strong>+2%</strong> จะขายออกทันที ถ้าครบ 3 ชม. ยังไม่ฟื้นจะขายปลดล็อกทุน
                </Typography>
              </Stack>
            </Box>
          </Grid>
        </Grid>

        <Alert severity="success" sx={{ borderRadius: '10px', fontFamily: 'Prompt', fontSize: '0.76rem' }}>
          <strong>ความเข้มงวดในการแมตช์คิว (Strict Execution) &amp; ปุ่มขายมือแบบสมจริง:</strong> ฝั่งขาย TP และปุ่ม <strong>"ขายทันที" (Manual Sell Limit)</strong> ต้องมีราคาตลาดจริงหลังจุดส่งคำสั่ง <strong>สูงกว่า (&gt;)</strong> ราคา Limit จึงจะถือว่าขายออก และฝั่ง Buy Limit ต้องลงไป <strong>ต่ำกว่า (&lt;)</strong> ราคาตั้งซื้อจริงเท่านั้น — หากกดขายมือแล้วราคาไม่จับคู่สักที สามารถกดปุ่ม <strong>"ให้บอทจัดการต่อ"</strong> เพื่อยกเลิกและคืนให้บอทบริหาร TP/SL ตามกฎเดิมได้ทันที
        </Alert>
      </GlassCard>

      {/* 6. ระบบตรวจจับ Trade Halts & ค่าธรรมเนียม Webull Thailand */}
      <GlassCard id="sec-halts-fees" sx={{ p: { xs: 2.25, sm: 3 }, borderRadius: '18px' }}>
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Stack direction="row" alignItems="center" spacing={1} mb={1.25}>
              <OctagonAlert size={20} color="#ef4444" />
              <Typography variant="h6" fontWeight={700} fontFamily="Prompt" fontSize="1rem">
                6. ระบบตรวจจับ Trade Halts สด (Nasdaq)
              </Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.74rem', lineHeight: 1.6, display: 'block', mb: 1.25 }}>
              ดึงฟีดประกาศระงับการซื้อขายสดจาก <code>nasdaqtrader.com</code> (ฟรี, แคช 20 วิ) ครอบคลุมทุกรหัส:
            </Typography>
            <Stack direction="row" flexWrap="wrap" gap={0.6} mb={1.25}>
              {['LUDP (พักผันผวน 5-10 น.)', 'M (NYSE Pause)', 'T1/T2 (รอข่าว)', 'T12 (ขอข้อมูลเพิ่ม)', 'H10 (SEC ระงับ)'].map((label) => (
                <Chip key={label} size="small" color="error" variant="outlined" label={label} sx={{ height: 21, fontSize: '0.66rem', fontFamily: 'Prompt' }} />
              ))}
            </Stack>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.55, display: 'block' }}>
              • <strong>ฝั่งซื้อ:</strong> ข้ามหุ้นติด Halt ทุกตัวและยกเลิกคำสั่งตั้งรอทันที<br />
              • <strong>ฝั่งถือครอง:</strong> แช่แข็งคำสั่งทั้งหมด (ห้ามขาย TP/SL/Time-Stop/ขายมือ) พร้อมขึ้นป้ายแดง <code>HALT &lt;CODE&gt;</code> จนกว่าตลาดจะปลดระงับจริง + มี <strong>Stale Candle Guard</strong> ห้ามขายที่ราคาค้างหากแท่งเทียนหยุดเดินเกิน 5 นาที
            </Typography>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <Stack direction="row" alignItems="center" spacing={1} mb={1.25}>
              <Receipt size={20} color="#f59e0b" />
              <Typography variant="h6" fontWeight={700} fontFamily="Prompt" fontSize="1rem">
                7. สูตรค่าธรรมเนียมจริง Webull Thailand (Auto)
              </Typography>
            </Stack>
            <Box sx={{ p: 1.75, borderRadius: '12px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg }}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.65, display: 'block' }}>
                • <strong>ฝั่งซื้อ (BUY):</strong> Com <code>0.10%</code> + VAT <code>7%</code> ของ Com + CAT <code>$0.000003/หุ้น</code><br />
                • <strong>ฝั่งขาย (SELL):</strong> Com <code>0.10%</code> + VAT <code>7%</code> + SEC <code>0.0000206×มูลค่า</code> (ขั้นต่ำ $0.01) + FINRA TAF <code>$0.000166/หุ้น</code> (ขั้นต่ำ $0.01) + CAT<br /><br />
                <strong>ตัวอย่างบิลจริง (ซื้อ–ขาย 200 หุ้น @ $0.80 = $160):</strong><br />
                ค่าธรรมเนียมซื้อ ≈ <code>$0.17</code> | ค่าธรรมเนียมขาย ≈ <code>$0.22</code> → บอทคำนวณบวกเผื่อไว้ในราคา TP อัตโนมัติเพื่อให้ได้กำไรสุทธิครบ +5.00% เป๊ะ!
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </GlassCard>
    </Stack>
  );
};

export default ManualExitAndSizingSection;

