/**
 * Component: SidebarBotMascotCard
 * ส่วนท้าย Sidebar แสดงน้องมาสคอต LustBot แบบกลมกลืนไร้ขอบเข้ากับพื้นหลัง Sidebar
 * พร้อมแอนิเมชันสื่ออารมณ์ตามสถานะจริงของบอทโดยไม่ต้องใช้ข้อความบอกสถานะ:
 * - เปิดบอท (Active): น้องลอยตัว (Levitation) + ออร่ามรกตเรืองแสง + ประกายแสงลอยขึ้นรอบตัว
 * - ปิดบอท (Resting): น้องนั่งพักผ่อนหายใจเบาๆ + ตัวอักษร z / Z ลอยขึ้นช้าๆ
 * - แสดงมาสคอตเฉพาะหน้าจอ Desktop (!isMobile) เพื่อคงความลื่นไหลบนมือถือ
 */

import React, { useEffect, useRef, useState } from 'react';
import { Box, Stack, Tooltip, Typography, keyframes, useTheme } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../routes/paths';
import { APP_VERSION } from '../utils/version';

export const BOT_STATUS_STORAGE_KEY = 'moneylust_paper_bot_running';
export const BOT_STATUS_EVENT = 'moneylust-bot-status-changed';

const floatActive = keyframes`
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-7px); }
`;

const breatheRest = keyframes`
  0%, 100% { transform: scale(1) translateY(0px); }
  50% { transform: scale(1.022) translateY(-1.5px); }
`;

const auraPulse = keyframes`
  0%, 100% { opacity: 0.42; transform: scale(0.94); }
  50% { opacity: 0.85; transform: scale(1.06); }
`;

const zzzFloat = keyframes`
  0% { opacity: 0; transform: translate(0px, 6px) scale(0.7); }
  30% { opacity: 0.88; }
  100% { opacity: 0; transform: translate(11px, -22px) scale(1.12); }
`;

const sparkRise = keyframes`
  0% { opacity: 0; transform: translateY(8px) scale(0.5); }
  40% { opacity: 0.95; }
  100% { opacity: 0; transform: translateY(-20px) scale(1.1); }
`;

interface SidebarBotMascotCardProps {
  /** true หากเป็นหน้าจอมือถือ (จะซ่อนรูปและแอนิเมชันเพื่อลดภาระเครื่องและโหลดไว) */
  isMobile: boolean;
}

/**
 * ส่วนท้าย Sidebar รวมมาสคอต LustBot แบบไร้ขอบกลมกลืนพื้นหลัง (เฉพาะ Desktop) และแถบเวอร์ชัน MoneyLust
 *
 * @param props - สถานะหน้าจอมือถือ
 * @returns JSX Element ส่วนท้าย Sidebar
 */
export const SidebarBotMascotCard: React.FC<SidebarBotMascotCardProps> = ({ isMobile }) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const isLight = theme.palette.mode === 'light';

  const [isBotRunning, setIsBotRunning] = useState<boolean>(() => {
    try {
      return localStorage.getItem(BOT_STATUS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const mascotAreaRef = useRef<HTMLDivElement | null>(null);
  const [dynamicSize, setDynamicSize] = useState<number>(142);

  // คำนวณขนาดน้อง LustBot อัตโนมัติตามพื้นที่ว่างที่เหลือใน Sidebar (Desktop only)
  useEffect(() => {
    if (isMobile) return;
    const el = mascotAreaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const updateSize = (height: number, width: number) => {
      const bound = Math.min(height * 0.78, width - 16);
      const next = Math.round(Math.max(108, Math.min(205, bound)));
      setDynamicSize((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
    };

    const rect = el.getBoundingClientRect();
    if (rect.height > 0 && rect.width > 0) {
      updateSize(rect.height, rect.width);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateSize(entry.contentRect.height, entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMobile]);

  useEffect(() => {
    const handleStatusEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<{ isRunning?: boolean }>;
      if (typeof customEv.detail?.isRunning === 'boolean') {
        setIsBotRunning(customEv.detail.isRunning);
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === BOT_STATUS_STORAGE_KEY) {
        setIsBotRunning(ev.newValue === '1');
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
        pt: isMobile ? 1 : 0.5,
        flex: isMobile ? '0 0 auto' : '1 1 auto',
        minHeight: isMobile ? 'auto' : 190,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
      }}
    >
      {/* มาสคอต LustBot แบบกลมกลืนไร้กรอบ — จัดกึ่งกลางพื้นที่ว่างและขยายขนาดอัตโนมัติ (เฉพาะ Desktop) */}
      {!isMobile && (
        <Box
          ref={mascotAreaRef}
          sx={{
            flex: 1,
            minHeight: 130,
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <Tooltip
            title={isBotRunning ? 'LustBot กำลังเฝ้าตลาด — คลิกเพื่อไปหน้าบอท' : 'LustBot กำลังพักผ่อน — คลิกเพื่อไปเปิดบอท'}
            arrow
            placement="right"
          >
            <Box
              onClick={() => navigate(PATHS.BOT)}
              sx={{
                position: 'relative',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                mx: 'auto',
                width: dynamicSize + 12,
                height: dynamicSize,
                cursor: 'pointer',
                userSelect: 'none',
                transition: 'width 0.25s ease, height 0.25s ease',
                '&:hover .lustbot-img': {
                  filter: isBotRunning
                    ? 'brightness(1.08) saturate(1.12)'
                    : 'brightness(1.02) saturate(1.02)',
                },
              }}
            >
              {/* ออร่าบรรยากาศด้านหลัง — ปรับขนาดตามอวาตาร์อัตโนมัติ */}
              <Box
                sx={{
                  position: 'absolute',
                  width: Math.round(dynamicSize * 0.9),
                  height: Math.round(dynamicSize * 0.9),
                  borderRadius: '50%',
                  background: isBotRunning
                    ? 'radial-gradient(circle, rgba(16,185,129,0.34) 0%, rgba(56,189,248,0.14) 48%, transparent 72%)'
                    : 'radial-gradient(circle, rgba(56,189,248,0.12) 0%, rgba(16,185,129,0.05) 52%, transparent 74%)',
                  filter: 'blur(12px)',
                  animation: isBotRunning ? `${auraPulse} 2.6s ease-in-out infinite` : 'none',
                  willChange: 'transform, opacity',
                  transition: 'width 0.25s ease, height 0.25s ease',
                  pointerEvents: 'none',
                }}
              />

              {/* รูปน้อง LustBot ใช้ Radial Mask เบลอขอบให้ละลายกลมกลืนกับพื้นหลัง Sidebar */}
              <Box
                sx={{
                  position: 'relative',
                  width: dynamicSize,
                  height: dynamicSize,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'width 0.25s ease, height 0.25s ease',
                  animation: isBotRunning
                    ? `${floatActive} 2.8s ease-in-out infinite`
                    : `${breatheRest} 4.4s ease-in-out infinite`,
                  willChange: 'transform',
                }}
              >
              <Box
                component="img"
                className="lustbot-img"
                src={isBotRunning ? '/bot-avatar.jpg' : '/bot-avatar-rest.jpg'}
                alt={isBotRunning ? 'LustBot Active' : 'LustBot Resting'}
                loading="lazy"
                sx={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  borderRadius: '50%',
                  display: 'block',
                  maskImage: 'radial-gradient(circle at 50% 48%, rgba(0,0,0,1) 46%, rgba(0,0,0,0.82) 58%, rgba(0,0,0,0) 73%)',
                  WebkitMaskImage:
                    'radial-gradient(circle at 50% 48%, rgba(0,0,0,1) 46%, rgba(0,0,0,0.82) 58%, rgba(0,0,0,0) 73%)',
                  filter: isBotRunning
                    ? 'brightness(1.02) saturate(1.08)'
                    : 'brightness(0.9) saturate(0.88)',
                  transition: 'filter 0.3s ease',
                }}
              />
            </Box>

            {/* แอนิเมชันประกายพลังงานลอยขึ้นรอบตัวตอนกำลังทำงาน */}
            {isBotRunning && (
              <>
                <Box
                  sx={{
                    position: 'absolute',
                    left: 22,
                    bottom: 34,
                    width: 5,
                    height: 5,
                    borderRadius: '50%',
                    bgcolor: '#34d399',
                    boxShadow: '0 0 8px #10b981',
                    animation: `${sparkRise} 2.2s ease-out infinite`,
                    pointerEvents: 'none',
                  }}
                />
                <Box
                  sx={{
                    position: 'absolute',
                    right: 24,
                    bottom: 42,
                    width: 4,
                    height: 4,
                    borderRadius: '50%',
                    bgcolor: '#38bdf8',
                    boxShadow: '0 0 8px #38bdf8',
                    animation: `${sparkRise} 2.5s ease-out 0.8s infinite`,
                    opacity: 0,
                    pointerEvents: 'none',
                  }}
                />
                <Box
                  sx={{
                    position: 'absolute',
                    right: 34,
                    top: 32,
                    width: 3.5,
                    height: 3.5,
                    borderRadius: '50%',
                    bgcolor: '#fbbf24',
                    boxShadow: '0 0 7px #f59e0b',
                    animation: `${sparkRise} 2.8s ease-out 1.4s infinite`,
                    opacity: 0,
                    pointerEvents: 'none',
                  }}
                />
              </>
            )}

            {/* แอนิเมชัน Zzz ลอยขึ้นเบาๆ สื่อว่าน้องกำลังพักผ่อน (ไม่ใช้ข้อความป้าย) */}
            {!isBotRunning && (
              <>
                <Typography
                  component="span"
                  sx={{
                    position: 'absolute',
                    top: 22,
                    right: 24,
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    fontFamily: 'Prompt',
                    color: 'rgba(148, 163, 184, 0.85)',
                    animation: `${zzzFloat} 3.2s ease-out infinite`,
                    pointerEvents: 'none',
                  }}
                >
                  z
                </Typography>
                <Typography
                  component="span"
                  sx={{
                    position: 'absolute',
                    top: 14,
                    right: 16,
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    fontFamily: 'Prompt',
                    color: 'rgba(56, 189, 248, 0.78)',
                    animation: `${zzzFloat} 3.2s ease-out 1.05s infinite`,
                    opacity: 0,
                    pointerEvents: 'none',
                  }}
                >
                  z
                </Typography>
                <Typography
                  component="span"
                  sx={{
                    position: 'absolute',
                    top: 6,
                    right: 10,
                    fontSize: '0.96rem',
                    fontWeight: 800,
                    fontFamily: 'Prompt',
                    color: 'rgba(16, 185, 129, 0.75)',
                    animation: `${zzzFloat} 3.2s ease-out 2.1s infinite`,
                    opacity: 0,
                    pointerEvents: 'none',
                  }}
                >
                  Z
                </Typography>
              </>
            )}
          </Box>
        </Tooltip>
        </Box>
      )}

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
