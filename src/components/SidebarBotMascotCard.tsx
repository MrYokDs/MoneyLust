/**
 * Component: SidebarBotMascotCard
 * การ์ดส่วนท้าย Sidebar แสดงน้องมาสคอต LustBot พร้อมแอนิเมชันตามสถานะการทำงานจริงของบอท
 * - เปิดบอท (Active): น้องลอยตัวพร้อมออร่าสีเขียวมรกต + ประกายแสง + ป้าย "กำลังเฝ้าตลาด..."
 * - ปิดบอท (Resting): น้องนั่ง/นอนพักผ่อนพร้อมฟองตัวอักษร Zzz ลอยเบาๆ + ป้าย "กำลังพักผ่อน"
 * - แสดงเฉพาะบนหน้าจอคอมพิวเตอร์ (!isMobile) เพื่อคงความลื่นไหลและประหยัดแบนด์วิดท์บนมือถือ
 */

import React, { useEffect, useState } from 'react';
import { Box, Chip, Stack, Tooltip, Typography, keyframes, useTheme } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../routes/paths';
import { APP_VERSION } from '../utils/version';

export const BOT_STATUS_STORAGE_KEY = 'moneylust_paper_bot_running';
export const BOT_STATUS_EVENT = 'moneylust-bot-status-changed';

const floatActive = keyframes`
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-5px); }
`;

const breatheRest = keyframes`
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.025); }
`;

const glowPulse = keyframes`
  0%, 100% { opacity: 0.45; transform: scale(0.98); }
  50% { opacity: 0.9; transform: scale(1.04); }
`;

const zzzFloat = keyframes`
  0% { opacity: 0; transform: translate(0px, 4px) scale(0.75); }
  35% { opacity: 0.95; }
  100% { opacity: 0; transform: translate(8px, -16px) scale(1.1); }
`;

const dotPulse = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.85); }
`;

interface SidebarBotMascotCardProps {
  /** true หากเป็นหน้าจอมือถือ (จะซ่อนรูปและแอนิเมชันเพื่อลดภาระเครื่องและโหลดไว) */
  isMobile: boolean;
}

/**
 * การ์ดส่วนท้าย Sidebar รวมมาสคอต LustBot (เฉพาะ Desktop) และป้ายเวอร์ชัน MoneyLust
 * 
 * @param props - สถานะหน้าจอมือถือ
 * @returns JSX Element การ์ดส่วนท้าย Sidebar
 */
export const SidebarBotMascotCard: React.FC<SidebarBotMascotCardProps> = ({ isMobile }) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.07)';

  const [isBotRunning, setIsBotRunning] = useState<boolean>(() => {
    try {
      return localStorage.getItem(BOT_STATUS_STORAGE_KEY) === '1';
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
    <Box sx={{ px: 2, pb: 2, pt: 1 }}>
      <Box
        sx={{
          p: isMobile ? 1.5 : 1.75,
          borderRadius: '16px',
          position: 'relative',
          overflow: 'hidden',
          background: isLight
            ? 'linear-gradient(160deg, rgba(16,185,129,0.06) 0%, rgba(15,23,42,0.02) 100%)'
            : isBotRunning
              ? 'linear-gradient(160deg, rgba(16,185,129,0.12) 0%, rgba(15,23,42,0.55) 60%, rgba(56,189,248,0.08) 100%)'
              : 'linear-gradient(160deg, rgba(30,41,59,0.45) 0%, rgba(15,23,42,0.65) 100%)',
          border: `1px solid ${isBotRunning && !isMobile ? 'rgba(16, 185, 129, 0.32)' : borderColor}`,
          transition: 'border-color 0.25s ease, background 0.25s ease',
        }}
      >
        {/* แสดงมาสคอต LustBot + แอนิเมชันเฉพาะบนคอมพิวเตอร์ (!isMobile) */}
        {!isMobile && (
          <Tooltip
            title={isBotRunning ? 'LustBot กำลังเฝ้าตลาดให้คุณ — คลิกไปหน้าบอท' : 'LustBot กำลังพักผ่อน — คลิกเพื่อไปเปิดบอท'}
            arrow
            placement="right"
          >
            <Stack
              alignItems="center"
              onClick={() => navigate(PATHS.BOT)}
              sx={{ cursor: 'pointer', mb: 1.5, position: 'relative' }}
            >
              {/* กรอบรูปน้องบอท + ออร่าเรืองแสง */}
              <Box sx={{ position: 'relative', width: 96, height: 96, mb: 1 }}>
                {/* วงแหวนออร่าด้านหลังตอนกำลังทำงาน */}
                {isBotRunning && (
                  <Box
                    sx={{
                      position: 'absolute',
                      inset: -4,
                      borderRadius: '24px',
                      background: 'radial-gradient(circle, rgba(16,185,129,0.45) 0%, rgba(56,189,248,0.18) 55%, transparent 75%)',
                      filter: 'blur(6px)',
                      animation: `${glowPulse} 2.4s ease-in-out infinite`,
                      willChange: 'transform, opacity',
                      pointerEvents: 'none',
                    }}
                  />
                )}

                {/* ตัวรูปน้อง LustBot */}
                <Box
                  sx={{
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                    borderRadius: '22px',
                    p: '2.5px',
                    background: isBotRunning
                      ? 'linear-gradient(135deg, #10b981 0%, #38bdf8 55%, #f59e0b 100%)'
                      : isLight
                        ? 'linear-gradient(135deg, rgba(100,116,139,0.35), rgba(148,163,184,0.2))'
                        : 'linear-gradient(135deg, rgba(148,163,184,0.3), rgba(56,189,248,0.15))',
                    animation: isBotRunning
                      ? `${floatActive} 2.8s ease-in-out infinite`
                      : `${breatheRest} 4.2s ease-in-out infinite`,
                    willChange: 'transform',
                    boxShadow: isBotRunning
                      ? '0 8px 22px rgba(16, 185, 129, 0.28)'
                      : '0 6px 16px rgba(0, 0, 0, 0.25)',
                  }}
                >
                  <Box
                    component="img"
                    src={isBotRunning ? '/bot-avatar.jpg' : '/bot-avatar-rest.jpg'}
                    alt={isBotRunning ? 'LustBot Active' : 'LustBot Resting'}
                    loading="lazy"
                    sx={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      borderRadius: '19.5px',
                      display: 'block',
                      filter: isBotRunning ? 'none' : 'brightness(0.92) saturate(0.9)',
                      transition: 'filter 0.3s ease',
                    }}
                  />
                </Box>

                {/* ฟองตัวอักษร Zzz ลอยขึ้นเบาๆ ตอนน้องพักผ่อน */}
                {!isBotRunning && (
                  <>
                    <Typography
                      component="span"
                      sx={{
                        position: 'absolute',
                        top: 2,
                        right: -4,
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        fontFamily: 'Prompt',
                        color: '#38bdf8',
                        animation: `${zzzFloat} 2.6s ease-out infinite`,
                        pointerEvents: 'none',
                      }}
                    >
                      z
                    </Typography>
                    <Typography
                      component="span"
                      sx={{
                        position: 'absolute',
                        top: -6,
                        right: 4,
                        fontSize: '0.86rem',
                        fontWeight: 800,
                        fontFamily: 'Prompt',
                        color: '#10b981',
                        animation: `${zzzFloat} 2.6s ease-out 1.1s infinite`,
                        opacity: 0,
                        pointerEvents: 'none',
                      }}
                    >
                      Z
                    </Typography>
                  </>
                )}
              </Box>

              {/* ป้ายสถานะสดของน้องบอท */}
              <Stack
                direction="row"
                alignItems="center"
                spacing={0.65}
                sx={{
                  px: 1.15,
                  py: 0.3,
                  borderRadius: '999px',
                  backgroundColor: isBotRunning
                    ? 'rgba(16, 185, 129, 0.16)'
                    : isLight
                      ? 'rgba(100, 116, 139, 0.1)'
                      : 'rgba(148, 163, 184, 0.12)',
                  border: `1px solid ${isBotRunning ? 'rgba(16, 185, 129, 0.4)' : borderColor}`,
                }}
              >
                <Box
                  sx={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    bgcolor: isBotRunning ? '#10b981' : '#94a3b8',
                    boxShadow: isBotRunning ? '0 0 8px #10b981' : 'none',
                    animation: isBotRunning ? `${dotPulse} 1.4s ease-in-out infinite` : 'none',
                  }}
                />
                <Typography
                  variant="caption"
                  fontFamily="Prompt"
                  sx={{
                    fontSize: '0.67rem',
                    fontWeight: 700,
                    color: isBotRunning ? '#10b981' : 'text.secondary',
                    lineHeight: 1.1,
                  }}
                >
                  {isBotRunning ? 'LustBot เฝ้าตลาดอยู่' : 'LustBot กำลังพักผ่อน'}
                </Typography>
              </Stack>
            </Stack>
          </Tooltip>
        )}

        {/* แถบชื่อแอป & เลขเวอร์ชันดีไซน์ใหม่ */}
        <Box
          sx={{
            pt: isMobile ? 0 : 1.1,
            borderTop: isMobile ? 'none' : `1px solid ${borderColor}`,
          }}
        >
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.75} mb={0.35}>
            <Typography
              variant="caption"
              fontWeight={700}
              fontFamily="Prompt"
              sx={{
                fontSize: '0.78rem',
                background: 'linear-gradient(90deg, #10b981 0%, #38bdf8 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              MoneyLust
            </Typography>
            <Chip
              size="small"
              label={`v${APP_VERSION}`}
              sx={{
                height: 19,
                fontSize: '0.64rem',
                fontFamily: 'monospace',
                fontWeight: 700,
                bgcolor: isLight ? 'rgba(16, 185, 129, 0.12)' : 'rgba(16, 185, 129, 0.16)',
                color: '#10b981',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                '& .MuiChip-label': { px: 0.75 },
              }}
            />
          </Stack>
          <Typography
            variant="caption"
            color="text.secondary"
            fontFamily="Prompt"
            sx={{ display: 'block', fontSize: '0.68rem', opacity: 0.85 }}
          >
            ระบบแบ่งไม้ซื้อถัวเฉลี่ยหุ้น
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};

export default SidebarBotMascotCard;
