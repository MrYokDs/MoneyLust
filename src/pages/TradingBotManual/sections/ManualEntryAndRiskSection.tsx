/**
 * Route: /bot/manual
 * Section: ManualEntryAndRiskSection (ส่วนที่ 1-4 ของคู่มือบอท: ตารางเวลา 23 ชม., ด่านคัดกรองเข้าซื้อ 3 ด่าน + เคสตัวอย่าง, กฎข่าว + Pre-T12 และโหมดพิเศษ/สำรอง 1 นาที)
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
import { Clock, Filter, ShieldAlert, Sparkles, CheckCircle2, XCircle } from 'lucide-react';
import GlassCard from '../../../components/GlassCard';

/**
 * แสดงรายละเอียดตารางเวลาทำงาน, ด่านคัดกรองเข้าซื้อ 3 ด่าน, กฎข่าว 2 ระดับ,
 * เกราะกัน Pre-T12 และกฎพิเศษ/โหมดสำรอง 1 นาที พร้อมตัวอย่างเคสจริง
 * 
 * @returns JSX Element ส่วนที่ 1-4 ของคู่มือบอท
 */
export const ManualEntryAndRiskSection: React.FC = () => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  return (
    <Stack spacing={3}>
      {/* 1. ตารางเวลาทำงานอัตโนมัติ */}
      <GlassCard id="sec-schedule" sx={{ p: { xs: 2.25, sm: 3 }, borderRadius: '18px' }}>
        <Stack direction="row" alignItems="center" spacing={1.25} mb={1.5}>
          <Clock size={20} color="#38bdf8" />
          <Typography variant="h6" fontWeight={700} fontFamily="Prompt">
            1. ตารางเวลาทำงานอัตโนมัติ &amp; วันหยุดตลาดสหรัฐฯ
          </Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary" fontFamily="Prompt" mb={2}>
          บอทคำนวณเวลาฝั่งนิวยอร์ก (Auto DST ฤดูร้อน/ฤดูหนาว) และเชื่อมปฏิทินวันหยุด + วันเปิดครึ่งวันอัตโนมัติทุกวัน สลับช่วง Screener เองโดยไม่ต้องมากดเปลี่ยน:
        </Typography>

        <TableContainer sx={{ borderRadius: '12px', border: `1px solid ${borderColor}`, mb: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: subtleBg }}>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>ช่วงตลาด (เวลา ET)</TableCell>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>เวลาไทย (หนาว / ร้อน)</TableCell>
                <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.78rem' }}>การทำงานของบอท</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {[
                ['Pre-Market (04:00–09:29)', '16:00–21:29 / 15:00–20:29', 'เปิดสแกนช่วง Pre-Market ทุก 1.5 วินาที (รับราคาสด MQTT เสี้ยววินาที)'],
                ['ตลาดปกติ 1D (09:30–15:59)', '21:30–03:59 / 20:30–02:59', 'สลับมาสแกน 1-Day อัตโนมัติ (วันครึ่งวันปิด 13:00 ET)'],
                ['After-Hours (16:00–19:59)', '04:00–07:59 / 03:00–06:59', 'สแกน After-Hours (งดเปิดไม้ใหม่ 30 นาทีท้าย 19:30–19:59 ET)'],
                ['Overnight / วันหยุด / ส.–อา.', '08:00–15:59 / ตลอดวันหยุด', 'พักยิง API อัตโนมัติ + บันทึกสรุปวันลง Git Archive แล้วเปิดเองเมื่อเข้า PM'],
              ].map(([et, th, desc]) => (
                <TableRow key={et}>
                  <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 600, fontSize: '0.76rem' }}>{et}</TableCell>
                  <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.75rem', color: 'text.secondary' }}>{th}</TableCell>
                  <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.75rem' }}>{desc}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        <Alert severity="info" sx={{ borderRadius: '10px', fontFamily: 'Prompt', fontSize: '0.78rem' }}>
          <strong>ตัวอย่างวันครึ่งวัน (เช่น 24 ธ.ค. คริสต์มาสอีฟ):</strong> บอทปรับเวลาปิดตลาดปกติเป็น <code>13:00 ET</code> (01:00 น. ไทย), After-Hours ปิด <code>17:00 ET</code> (05:00 น. ไทย), เลื่อนเวลางดซื้อ 30 นาทีท้ายเป็น <code>16:30–17:00 ET</code> และวันที่ 25 ธ.ค. หยุดพักเต็มวันอัตโนมัติ
        </Alert>
      </GlassCard>

      {/* 2. ด่านคัดกรองหุ้นเข้าซื้อ 3 ด่าน + ตัวอย่างเคสจริง */}
      <GlassCard id="sec-entry" sx={{ p: { xs: 2.25, sm: 3 }, borderRadius: '18px' }}>
        <Stack direction="row" alignItems="center" spacing={1.25} mb={1.5}>
          <Filter size={20} color="#10b981" />
          <Typography variant="h6" fontWeight={700} fontFamily="Prompt">
            2. ด่านคัดกรองหุ้นเข้าซื้อ 3 ด่าน (Top 10 Gainers ไล่จาก #1 → #10)
          </Typography>
        </Stack>

        <Grid container spacing={2} mb={2.5}>
          {[
            {
              step: 'ด่านที่ 1: พื้นฐาน & กฎ Webull',
              color: '#38bdf8',
              items: [
                'บวกขั้นต่ำ ≥ +20% จากวันก่อนหน้า และ Volume ≥ 10,000 หุ้น (10k)',
                'ห้ามซื้อหุ้นที่พุ่งเกิน +150% ทุกตัว (กันดอยสูง)',
                'หุ้นราคา < $1.00 ต้องซื้อครบทีละ 100 หุ้น และงบไม่เกิน 1% Market Cap',
                'ห้ามซื้อซ้ำตัวที่ยังถืออยู่ และห้ามซื้อหุ้นที่กำลังติด Halt ทุกประเภท',
              ],
            },
            {
              step: 'ด่านที่ 2: ย่อตัว -15% ทั้ง 2 จุด',
              color: '#10b981',
              items: [
                'ห้ามซื้อภายใน 15% จากยอดสูงสุดของทั้งวัน (รวม AF/PM/ปกติ)',
                'ห้ามซื้อภายใน 15% จากยอดสูงสุดรอบ 30 นาทีล่าสุด',
                'ต้องย่อตัว ≥ -15% พร้อมกันทั้ง 2 จุด เพื่อไม่ไล่ซื้อบนยอดดอย',
                'บล็อกทันทีหากร่วงจากยอดวันลึกเกิน -65% (กันหุ้นปั่นเสี่ยง Pre-T12)',
              ],
            },
            {
              step: 'ด่านที่ 3: ไหลลงต่อเนื่อง 15 วิ',
              color: '#f59e0b',
              items: [
                'บอทเก็บราคาระดับเสี้ยววินาทีจากท่อ MQTT (และเช็กทุก 1.5 วิ) สะสมไว้ในความจำย้อนหลัง 60 วินาที',
                'เมื่อผ่านด่าน 1–2 แล้ว จะย้อนดูราคา 15 วินาทีก่อนตัดสินใจซื้อ',
                'ต้องเห็นราคาไหลลงต่อเนื่อง ≥ 15 วินาทีโดยไม่ดีดกลับก่อน',
                'ยืนยันครบทั้ง 3 ด่าน → เข้าซื้อทันทีพร้อมป้ายสีเขียว "ตรงกฎ 100%"',
              ],
            },
          ].map((card) => (
            <Grid key={card.step} size={{ xs: 12, md: 4 }}>
              <Box
                sx={{
                  p: 2,
                  height: '100%',
                  borderRadius: '14px',
                  border: `1px solid ${borderColor}`,
                  backgroundColor: subtleBg,
                }}
              >
                <Typography variant="subtitle2" fontWeight={700} fontFamily="Prompt" sx={{ color: card.color, mb: 1 }}>
                  {card.step}
                </Typography>
                <Stack spacing={0.75}>
                  {card.items.map((text) => (
                    <Typography key={text} variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.74rem', lineHeight: 1.55 }}>
                      • {text}
                    </Typography>
                  ))}
                </Stack>
              </Box>
            </Grid>
          ))}
        </Grid>

        {/* ตัวอย่างเคสคัดกรองจริง */}
        <Typography variant="subtitle2" fontWeight={700} fontFamily="Prompt" mb={1}>
          ตัวอย่างเคสการตัดสินใจจริงในรอบสแกน:
        </Typography>
        <Grid container spacing={1.5}>
          {[
            {
              ok: true,
              title: 'เคสผ่าน 100%: หุ้น BGLC (+112.3% | $1.230)',
              detail: 'ยอดวัน $1.449 (-15.1%) และยอด 30 น. $1.449 (-15.1%) + ราคาไหลลงต่อเนื่อง 20 วิ ($1.280 → $1.230) + ไม่มีข่าวร้ายวิกฤต → บอทส่งคำสั่งซื้อทันทีติดป้าย "ตรงกฎ 100%"',
            },
            {
              ok: false,
              title: 'เคสโดนปัดตก: หุ้น JUNS (+214.7% | $3.150)',
              detail: 'ราคาปัจจุบันพุ่งเกินเพดาน +150% → บอทข้ามทันที (ไม่นำไปคิดแม้ในโหมดสำรอง 1 นาที)',
            },
            {
              ok: false,
              title: 'เคสโดนปัดตก: หุ้น TKLF (+64.1% | $2.380)',
              detail: 'ยอดวัน $3.080 (-22.7% ผ่าน) แต่ยอด 30 น. $2.380 (-0.0% อยู่บนยอดดอย!) → ไม่ผ่าน 2 จุดพร้อมกัน บอทข้ามและไม่ไล่ซื้อ',
            },
            {
              ok: false,
              title: 'เคสโดนบล็อก Pre-T12: หุ้น CNEY (+42.5% | $3.960)',
              detail: 'ยอดวันเคยปั่นไป $13.770 แล้วทุบร่วง -71.2% (> 65%) + มีประวัติข่าว Minimum Bid Price → บอทบล็อกเด็ดขาดทุกโหมด กันติด T12 Halt',
            },
          ].map((ex) => (
            <Grid key={ex.title} size={{ xs: 12, sm: 6 }}>
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: '12px',
                  border: `1px solid ${ex.ok ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.25)'}`,
                  backgroundColor: ex.ok ? 'rgba(16, 185, 129, 0.06)' : 'rgba(239, 68, 68, 0.04)',
                  height: '100%',
                }}
              >
                <Stack direction="row" spacing={0.75} alignItems="center" mb={0.5}>
                  {ex.ok ? <CheckCircle2 size={15} color="#10b981" /> : <XCircle size={15} color="#ef4444" />}
                  <Typography variant="caption" fontWeight={700} fontFamily="Prompt" sx={{ fontSize: '0.76rem' }}>
                    {ex.title}
                  </Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.72rem', lineHeight: 1.5, display: 'block' }}>
                  {ex.detail}
                </Typography>
              </Box>
            </Grid>
          ))}
        </Grid>
      </GlassCard>

      {/* 3. กฎคัดกรองข่าว 2 ระดับ & โหมดพิเศษ / บังคับซื้อ 1 นาที */}
      <GlassCard id="sec-special" sx={{ p: { xs: 2.25, sm: 3 }, borderRadius: '18px' }}>
        <Stack direction="row" alignItems="center" spacing={1.25} mb={1.5}>
          <Sparkles size={20} color="#a855f7" />
          <Typography variant="h6" fontWeight={700} fontFamily="Prompt">
            3. กฎกรองข่าว 2 ระดับ, เคสพิเศษ และโหมดสำรองครบ 1 นาที
          </Typography>
        </Stack>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Box sx={{ p: 2, borderRadius: '14px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg, height: '100%' }}>
              <Stack direction="row" alignItems="center" spacing={0.75} mb={1}>
                <ShieldAlert size={16} color="#ef4444" />
                <Typography variant="subtitle2" fontWeight={700} fontFamily="Prompt">
                  กรองข่าว 2 ระดับ (Webull + Yahoo สำรอง)
                </Typography>
              </Stack>
              <Stack spacing={1}>
                <Box>
                  <Chip size="small" color="error" label="ข่าวร้ายวิกฤต — บล็อกทุกกรณี" sx={{ height: 20, fontSize: '0.67rem', fontFamily: 'Prompt', mb: 0.4 }} />
                  <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ display: 'block', fontSize: '0.73rem' }}>
                    Bankruptcy, Delisting, SEC Probe, Fraud, <strong>Minimum Bid Price, Nasdaq Compliance, Deficiency Notice, Hearings Panel, Trading Suspension</strong> (สแกนข่าวล่าสุดทั้งหมดไม่จำกัดแค่ 24 ชม.)
                  </Typography>
                </Box>
                <Box>
                  <Chip size="small" color="warning" variant="outlined" label="ข่าวเพิ่มทุน/ลบอ่อน — ยืดหยุ่นตามจังหวะ" sx={{ height: 20, fontSize: '0.67rem', fontFamily: 'Prompt', mb: 0.4 }} />
                  <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ display: 'block', fontSize: '0.73rem' }}>
                    Offering, Dilution, Missed Earnings → <strong>บล็อกตอนหุ้นเพิ่งพุ่ง</strong> แต่ยอมให้เก็งกำไรจังหวะย่อตัวได้พร้อมขึ้นป้ายเตือน ⚠️
                  </Typography>
                </Box>
              </Stack>
            </Box>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <Box sx={{ p: 2, borderRadius: '14px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg, height: '100%' }}>
              <Typography variant="subtitle2" fontWeight={700} fontFamily="Prompt" mb={1}>
                3 โหมดเสริมเพื่อให้บอทจับจังหวะตลาดได้ตลอดเวลา
              </Typography>
              <Stack spacing={0.9}>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.5 }}>
                  • <strong>เคสพิเศษเพิ่งพุ่ง + สลับพอร์ต:</strong> หากหุ้นเพิ่งพุ่ง ≥ +5% ใน 5 นาที (ทั้งวัน ≤ +25%) และมีข่าวดีจริง → เข้าซื้อทันที (หากพอร์ตเต็มและมีตัวเก่าถือเกิน 20 น. ที่กำไร ≥ +1% จะสลับขายตัวเก่าที่ถือค้างนานสุด 1 ตัวเพื่อเข้าตัวข่าวดี)
                </Typography>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.5 }}>
                  • <strong>ตั้งคำสั่งรอ Buy Limit (-15%):</strong> ถ้ารอบแรกยังไม่เจอตัวตรงกฎ 100% จะเลือกตัวที่ใกล้เกณฑ์ -15% ที่สุดมาตั้งรอเช็กทุก 1.5 วิ จนครบ 1 นาที (ราคาต้องลงต่ำกว่า `&lt;` ราคาตั้งรอจึงจะแมตช์)
                </Typography>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.73rem', lineHeight: 1.5 }}>
                  • <strong>โหมดสำรองบังคับซื้อ 1 นาที (เปิด/ปิดได้):</strong> นับเวลา 1 นาทีใหม่ทุกครั้งหลังขายหรือพอร์ตเต็ม หากครบ 1 นาทียังไม่แมตช์จะให้คะแนนความปลอดภัยสดจาก Top 10 ณ วินาทีนั้น แล้วเข้าซื้อตัวที่คะแนนสูงสุดพร้อมป้าย <strong>&ldquo;บังคับซื้อ (โหมดสำรอง 1 น.)&rdquo;</strong>
                </Typography>
              </Stack>
            </Box>
          </Grid>
        </Grid>
      </GlassCard>
    </Stack>
  );
};

export default ManualEntryAndRiskSection;

