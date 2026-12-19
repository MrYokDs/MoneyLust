/**
 * Route: /bot/manual
 * Page: TradingBotManual (หน้าคู่มือการทำงานของบอทเทรดจำลอง MoneyLust อย่างละเอียดพร้อมเคสตัวอย่างและ Avatar บอท)
 */

import React, { useState } from 'react';
import {
  Box,
  Container,
  Stack,
  Typography,
  Chip,
  Button,
  useTheme,
} from '@mui/material';
import { Activity, ArrowLeft, BookOpen, FlaskConical } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import GlassCard from '../../components/GlassCard';
import { PATHS } from '../../routes/paths';
import { APP_VERSION } from '../../utils/version';
import BotApiUsageModal from './sections/BotApiUsageModal';
import BotResearchRoadmapModal from './sections/BotResearchRoadmapModal';
import ManualEntryAndRiskSection from './sections/ManualEntryAndRiskSection';
import ManualExitAndSizingSection from './sections/ManualExitAndSizingSection';
import ManualSyncAndSpecSection from './sections/ManualSyncAndSpecSection';

/**
 * หน้าคู่มือการทำงานและเงื่อนไขบอทเทรดจำลอง (Paper Trading Bot Manual)
 * เปิดในแท็บใหม่จากหน้า /bot เพื่ออธิบายกลไกการทำงานทุกขั้นตอนพร้อมตัวอย่างเคสจริง
 * 
 * @returns JSX Element หน้าคู่มือการทำงานของบอท
 */
export const TradingBotManual: React.FC = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.1)';
  const [openResearchModal, setOpenResearchModal] = useState<boolean>(false);
  const [openApiModal, setOpenApiModal] = useState<boolean>(false);

  const quickNavItems = [
    { id: 'sec-schedule', label: '1. ตารางเวลา & วันหยุด' },
    { id: 'sec-entry', label: '2. ด่านคัดกรอง 3 ด่าน + เคสจริง' },
    { id: 'sec-special', label: '3. กฎข่าว & โหมดสำรอง 1 น.' },
    { id: 'sec-sizing', label: '4. แบ่งไม้สูงสุด 2 ไม้' },
    { id: 'sec-exit', label: '5. TP 5%→2.5% (12น.) & SL' },
    { id: 'sec-halts-fees', label: '6–7. Trade Halts & ค่าธรรมเนียม' },
    { id: 'sec-sync', label: '8. ซิงก์ข้ามเครื่อง & Auto Git' },
    { id: 'sec-defaults', label: '9. สรุปค่าเริ่มต้น' },
  ];

  /**
   * เลื่อนหน้าจอไปยังหัวข้อที่เลือกอย่างนุ่มนวล
   * 
   * @param sectionId - รหัส id ของกล่องหัวข้อเป้าหมาย
   */
  const scrollToSection = (sectionId: string): void => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <Box sx={{ py: { xs: 2.5, sm: 4 }, minHeight: '100vh' }}>
      <Container maxWidth="lg">
        {/* แถบนำทางด้านบน */}
        <Stack direction="row" alignItems="center" justifyContent="space-between" mb={2.5} gap={1} flexWrap="wrap">
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<ArrowLeft size={15} />}
            onClick={() => navigate(PATHS.BOT)}
            sx={{
              fontFamily: 'Prompt',
              fontSize: '0.8rem',
              fontWeight: 600,
              textTransform: 'none',
              borderRadius: '10px',
              borderColor,
            }}
          >
            กลับไปหน้าบอท
          </Button>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            <Chip
              size="small"
              clickable
              icon={<FlaskConical size={13} />}
              label="สิ่งที่บอทกำลังวิจัย (3 หัวข้อ)"
              color="secondary"
              variant="outlined"
              onClick={() => setOpenResearchModal(true)}
              sx={{
                fontFamily: 'Prompt',
                fontSize: '0.72rem',
                fontWeight: 600,
                bgcolor: 'rgba(6, 182, 212, 0.1)',
                transition: 'all 0.2s ease',
                '&:hover': {
                  bgcolor: 'rgba(6, 182, 212, 0.2)',
                  transform: 'translateY(-1px)',
                },
              }}
            />
            <Chip
              size="small"
              clickable
              icon={<Activity size={13} />}
              label="API ที่ใช้งาน & โควตา Limit"
              color="success"
              variant="outlined"
              onClick={() => setOpenApiModal(true)}
              sx={{
                fontFamily: 'Prompt',
                fontSize: '0.72rem',
                fontWeight: 600,
                bgcolor: 'rgba(16, 185, 129, 0.1)',
                transition: 'all 0.2s ease',
                '&:hover': {
                  bgcolor: 'rgba(16, 185, 129, 0.2)',
                  transform: 'translateY(-1px)',
                },
              }}
            />
            <Chip
              size="small"
              label={`กฎเวอร์ชัน v${APP_VERSION}`}
              color="primary"
              sx={{ fontFamily: 'monospace', fontSize: '0.72rem', fontWeight: 700 }}
            />
          </Stack>
        </Stack>

        {/* Hero Card พร้อม Avatar บอทแฟนตาซีเท่ๆ น่ารัก */}
        <GlassCard
          sx={{
            p: { xs: 2.5, sm: 3.5 },
            mb: 3,
            borderRadius: '22px',
            border: '1px solid rgba(16, 185, 129, 0.28)',
            background: isLight
              ? 'linear-gradient(135deg, rgba(16,185,129,0.08) 0%, rgba(56,189,248,0.07) 100%)'
              : 'linear-gradient(135deg, rgba(16,185,129,0.12) 0%, rgba(15,23,42,0.75) 55%, rgba(56,189,248,0.1) 100%)',
          }}
        >
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 2.5, md: 3.5 }} alignItems="center">
            {/* กรอบ Avatar บอท */}
            <Box
              sx={{
                position: 'relative',
                width: { xs: 150, sm: 176 },
                height: { xs: 150, sm: 176 },
                flexShrink: 0,
                borderRadius: '28px',
                p: '3px',
                background: 'linear-gradient(135deg, #10b981 0%, #38bdf8 55%, #f59e0b 100%)',
                boxShadow: '0 12px 32px rgba(16, 185, 129, 0.28)',
              }}
            >
              <Box
                component="img"
                src="/bot-avatar.jpg"
                alt="MoneyLust Cyber-Mage Trading Bot Avatar"
                sx={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  borderRadius: '25px',
                  display: 'block',
                }}
              />
              <Chip
                size="small"
                label="LustBot AI"
                sx={{
                  position: 'absolute',
                  bottom: -10,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  height: 22,
                  fontSize: '0.68rem',
                  fontFamily: 'Prompt',
                  fontWeight: 700,
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.4)',
                }}
              />
            </Box>

            {/* คำแนะนำตัวและสารบัญลัด */}
            <Box sx={{ flex: 1, textAlign: { xs: 'center', md: 'left' } }}>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent={{ xs: 'center', md: 'flex-start' }}
                spacing={1}
                mb={0.75}
              >
                <BookOpen size={20} color="#10b981" />
                <Typography variant="h5" fontWeight={800} fontFamily="Prompt" sx={{ fontSize: { xs: '1.25rem', sm: '1.55rem' } }}>
                  คู่มือการทำงานบอทเทรด MoneyLust
                </Typography>
              </Stack>

              <Box
                sx={{
                  p: 1.5,
                  mb: 2,
                  borderRadius: '14px',
                  border: `1px solid ${borderColor}`,
                  backgroundColor: isLight ? 'rgba(255,255,255,0.65)' : 'rgba(15, 23, 42, 0.55)',
                }}
              >
                <Typography variant="body2" fontFamily="Prompt" sx={{ fontSize: '0.84rem', lineHeight: 1.65 }}>
                  &ldquo;สวัสดีครับ! ผมคือ <strong>LustBot (v{APP_VERSION})</strong> ผู้ช่วยสแกนตลาดหุ้นสหรัฐฯ แบบเรียลไทม์ระดับเสี้ยววินาที (MQTT)
                  หน้าที่ของผมคือจับจังหวะย่อตัวของหุ้น Top 10 Gainers, หลบยอดดอยและหุ้นเสี่ยง Halt/T12, แบ่งไม้ถัวอย่างมีวินัย
                  และล็อกกำไรสุทธิหลังหักค่าธรรมเนียม Webull จริงให้ครบทุกไม้ครับ!&rdquo;
                </Typography>
              </Box>

              {/* ปุ่มลัดข้ามหัวข้อ */}
              <Stack
                direction="row"
                flexWrap="wrap"
                useFlexGap
                gap={0.75}
                justifyContent={{ xs: 'center', md: 'flex-start' }}
              >
                {quickNavItems.map((nav) => (
                  <Chip
                    key={nav.id}
                    label={nav.label}
                    size="small"
                    clickable
                    onClick={() => scrollToSection(nav.id)}
                    variant="outlined"
                    sx={{
                      fontFamily: 'Prompt',
                      fontSize: '0.71rem',
                      fontWeight: 600,
                      borderColor,
                      '&:hover': {
                        borderColor: '#10b981',
                        color: '#10b981',
                        backgroundColor: 'rgba(16, 185, 129, 0.08)',
                      },
                    }}
                  />
                ))}
              </Stack>
            </Box>
          </Stack>
        </GlassCard>

        {/* เนื้อหาคู่มือครบทั้ง 9 ส่วน */}
        <Stack spacing={3}>
          <ManualEntryAndRiskSection />
          <ManualExitAndSizingSection />
          <ManualSyncAndSpecSection />
        </Stack>

        {/* Popup Modal แสดงรายการ API ที่ใช้งานและสถานะ Rate Limit */}
        <BotApiUsageModal
          open={openApiModal}
          onClose={() => setOpenApiModal(false)}
        />

        {/* Popup Modal แสดงสิ่งที่บอทกำลังเก็บข้อมูลวิจัย */}
        <BotResearchRoadmapModal
          open={openResearchModal}
          onClose={() => setOpenResearchModal(false)}
        />
      </Container>
    </Box>
  );
};

export default TradingBotManual;

