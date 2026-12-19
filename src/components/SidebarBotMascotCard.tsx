/**
 * Component: SidebarBotMascotCard
 * ส่วนท้าย Sidebar แสดงแถบชื่อแอป MoneyLust และป้ายเวอร์ชัน (ยึดด้านล่างสุดของ Sidebar)
 * พร้อมคงการ export BOT_STATUS_STORAGE_KEY และ BOT_STATUS_EVENT เพื่อซิงก์สถานะบอทกับคอมโพเนนต์อื่น
 */

import React, { useEffect, useState } from 'react';
import { Box, Stack, Typography, useTheme } from '@mui/material';
import { APP_VERSION } from '../utils/version';
import { getUsMarket23hSessionStatus } from '../utils/usMarketTime';

export const BOT_STATUS_STORAGE_KEY = 'moneylust_paper_bot_running';
export const BOT_STATUS_EVENT = 'moneylust-bot-status-changed';

interface SidebarBotMascotCardProps {
  /** true หากเป็นหน้าจอมือถือ */
  isMobile: boolean;
}

/**
 * ส่วนท้าย Sidebar แสดงเส้นคั่นบางๆ ชื่อแอป MoneyLust และป้ายเวอร์ชัน (เปลี่ยนสีเขียวสว่างเมื่อบอททำงาน)
 *
 * @param props - สถานะหน้าจอมือถือ
 * @returns JSX Element ส่วนท้าย Sidebar
 */
export const SidebarBotMascotCard: React.FC<SidebarBotMascotCardProps> = ({ isMobile }) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';

  const [isBotRunning, setIsBotRunning] = useState<boolean>(() => {
    try {
      return localStorage.getItem(BOT_STATUS_STORAGE_KEY) === '1' && getUsMarket23hSessionStatus().isTradingActive;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleStatusEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<{ isRunning?: boolean }>;
      if (typeof customEv.detail?.isRunning === 'boolean') {
        setIsBotRunning(customEv.detail.isRunning);
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === BOT_STATUS_STORAGE_KEY) {
        setIsBotRunning(ev.newValue === '1' && getUsMarket23hSessionStatus().isTradingActive);
      }
    };
    window.addEventListener(BOT_STATUS_EVENT, handleStatusEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(BOT_STATUS_EVENT, handleStatusEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return (
    <Box
      sx={{
        px: 2,
        pb: 2,
        pt: 1,
        mt: 'auto',
        flexShrink: 0,
      }}
    >
      {/* เส้นคั่นบางเฉียบแบบจางหัวท้ายให้กลมกลืนกับพื้นหลัง */}
      <Box
        sx={{
          height: '1px',
          mb: 1.25,
          background: isLight
            ? 'linear-gradient(90deg, transparent 0%, rgba(15,23,42,0.1) 50%, transparent 100%)'
            : 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.09) 50%, transparent 100%)',
        }}
      />

      {/* แถบชื่อแอป & เวอร์ชันดีไซน์มินิมอลไร้กรอบ */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        sx={{ px: 0.5 }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="caption"
            fontWeight={700}
            fontFamily="Prompt"
            sx={{
              display: 'block',
              fontSize: '0.78rem',
              lineHeight: 1.2,
              background: 'linear-gradient(90deg, #10b981 0%, #38bdf8 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            MoneyLust
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            fontFamily="Prompt"
            sx={{
              display: 'block',
              fontSize: '0.66rem',
              opacity: 0.65,
              mt: 0.2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            ระบบแบ่งไม้ซื้อถัวเฉลี่ยหุ้น
          </Typography>
        </Box>

        <Typography
          component="span"
          sx={{
            px: 0.85,
            py: 0.25,
            borderRadius: '8px',
            fontSize: '0.64rem',
            fontFamily: 'monospace',
            fontWeight: 700,
            letterSpacing: '0.02em',
            color: isBotRunning && !isMobile ? '#34d399' : '#10b981',
            backgroundColor: isLight ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.1)',
            border: `1px solid ${isLight ? 'rgba(16, 185, 129, 0.2)' : 'rgba(16, 185, 129, 0.22)'}`,
            flexShrink: 0,
          }}
        >
          v{APP_VERSION}
        </Typography>
      </Stack>
    </Box>
  );
};

export default SidebarBotMascotCard;
