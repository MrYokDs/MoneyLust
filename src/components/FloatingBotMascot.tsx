/**
 * Component: FloatingBotMascot
 * มาสคอตน้อง LustBot แบบลอยมุมขวาล่าง (Desktop เท่านั้น) ขนาดกะทัดรัด 76px
 * พร้อมปุ่มย่อ/ซ่อน (Minimize) ให้เป็นแท็บแคปซูลเล็กๆ ไม่บังข้อมูลสำคัญ
 * - เปิดบอท (Active): น้องลอยตัว (Levitation) + ออร่ามรกตเรืองแสง + ประกายแสงลอยขึ้นรอบตัว
 * - ปิดบอท (Resting): น้องนั่งพักผ่อนหายใจเบาๆ + ตัวอักษร z / Z ลอยขึ้นช้าๆ
 */

import React, { useEffect, useState } from 'react';
import { Box, IconButton, Typography, keyframes, useTheme } from '@mui/material';
import { Bot, ChevronUp, Minus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../routes/paths';
import { BOT_STATUS_EVENT, BOT_STATUS_STORAGE_KEY } from './SidebarBotMascotCard';

const MASCOT_MINIMIZED_STORAGE_KEY = 'moneylust_floating_mascot_minimized';
const MASCOT_SIZE = 76;

const floatActive = keyframes`
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-5px); }
`;

const breatheRest = keyframes`
  0%, 100% { transform: scale(1) translateY(0px); }
  50% { transform: scale(1.028) translateY(-1.5px); }
`;

const auraPulse = keyframes`
  0%, 100% { opacity: 0.42; transform: scale(0.94); }
  50% { opacity: 0.85; transform: scale(1.08); }
`;

const zzzFloat = keyframes`
  0% { opacity: 0; transform: translate(0px, 4px) scale(0.7); }
  30% { opacity: 0.9; }
  100% { opacity: 0; transform: translate(8px, -16px) scale(1.1); }
`;

const sparkRise = keyframes`
  0% { opacity: 0; transform: translateY(6px) scale(0.5); }
  40% { opacity: 0.95; }
  100% { opacity: 0; transform: translateY(-14px) scale(1.1); }
`;

interface FloatingBotMascotProps {
  /** true หากเป็นหน้าจอมือถือ (จะไม่แสดงมาสคอตลอยเพื่อลดภาระเครื่องและไม่บังพื้นที่จอเล็ก) */
  isMobile: boolean;
}

/**
 * มาสคอตน้อง LustBot แบบลอยมุมขวาล่างขนาดกะทัดรัดพร้อมปุ่มย่อ/ขยาย (แสดงเฉพาะ Desktop)
 *
 * @param props - สถานะหน้าจอมือถือ
 * @returns JSX Element มาสคอตลอยหรือ null เมื่ออยู่บนมือถือ
 */
export const FloatingBotMascot: React.FC<FloatingBotMascotProps> = ({ isMobile }) => {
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

  const [isMinimized, setIsMinimized] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MASCOT_MINIMIZED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  // ซิงก์สถานะเปิด/ปิดบอทแบบเรียลไทม์จาก Custom Event และข้ามแท็บผ่าน storage event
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
      } else if (ev.key === MASCOT_MINIMIZED_STORAGE_KEY) {
        setIsMinimized(ev.newValue === '1');
      }
    };
    window.addEventListener(BOT_STATUS_EVENT, handleStatusEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(BOT_STATUS_EVENT, handleStatusEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  /**
   * สลับสถานะย่อหรือขยายน้องมาสคอต และบันทึกลง localStorage
   *
   * @param nextMinimized - true เพื่อย่อเป็นแคปซูล, false เพื่อขยายกลับมาเป็นตัวน้อง
   * @returns void
   */
  const handleToggleMinimized = (nextMinimized: boolean): void => {
    setIsMinimized(nextMinimized);
    try {
      localStorage.setItem(MASCOT_MINIMIZED_STORAGE_KEY, nextMinimized ? '1' : '0');
    } catch {
      // ข้ามกรณี localStorage ใช้งานไม่ได้
    }
  };

  if (isMobile) return null;

  // โหมดย่อ: แท็บแคปซูลเล็กกะทัดรัดแบบ Glassmorphism มุมขวาล่าง
  if (isMinimized) {
    return (
      <Box
        onClick={() => handleToggleMinimized(false)}
        role="button"
        tabIndex={0}
        aria-label="แสดงน้อง LustBot"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleToggleMinimized(false);
          }
        }}
        sx={{
          position: 'fixed',
          right: 14,
          bottom: 16,
          zIndex: 1150,
          height: 30,
          px: 1.1,
          borderRadius: '999px',
          display: 'flex',
          alignItems: 'center',
          gap: 0.65,
          cursor: 'pointer',
          userSelect: 'none',
          backgroundColor: isLight
            ? 'rgba(255, 255, 255, 0.82)'
            : 'rgba(15, 23, 42, 0.78)',
          backdropFilter: 'blur(12px)',
          border: `1px solid ${
            isBotRunning
              ? 'rgba(16, 185, 129, 0.45)'
              : isLight
              ? 'rgba(15, 23, 42, 0.14)'
              : 'rgba(255, 255, 255, 0.14)'
          }`,
          boxShadow: isBotRunning
            ? '0 4px 16px rgba(16, 185, 129, 0.25)'
            : '0 4px 14px rgba(0, 0, 0, 0.22)',
          color: isBotRunning ? '#10b981' : 'text.secondary',
          transition: 'all 0.2s ease',
          '&:hover': {
            transform: 'translateY(-1px)',
            borderColor: isBotRunning ? '#10b981' : 'rgba(56, 189, 248, 0.5)',
            color: isBotRunning ? '#34d399' : 'text.primary',
          },
        }}
      >
        <Box
          sx={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            bgcolor: isBotRunning ? '#10b981' : 'rgba(148, 163, 184, 0.75)',
            boxShadow: isBotRunning ? '0 0 8px #10b981' : 'none',
          }}
        />
        <Bot size={14} />
        <ChevronUp size={13} />
      </Box>
    );
  }

  // โหมดขยาย: มาสคอตน้อง LustBot ขนาด 76px ลอยไร้ขอบมุมขวาล่าง พร้อมปุ่มย่อขนาดเล็ก
  return (
    <Box
      sx={{
        position: 'fixed',
        right: 20,
        bottom: 20,
        zIndex: 1150,
        width: MASCOT_SIZE + 6,
        height: MASCOT_SIZE + 6,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
        '&:hover .mascot-minimize-btn': {
          opacity: 1,
        },
        '&:hover .lustbot-floating-img': {
          filter: isBotRunning
            ? 'brightness(1.08) saturate(1.12)'
            : 'brightness(1.02) saturate(1.02)',
        },
      }}
    >
      {/* ปุ่มย่อ/ซ่อนมุมบนขวา — ปกติโปร่งแสงเบาๆ และชัดขึ้นเมื่อเอาเมาส์วาง */}
      <IconButton
        className="mascot-minimize-btn"
        size="small"
        aria-label="ย่อน้อง LustBot"
        onClick={(e) => {
          e.stopPropagation();
          handleToggleMinimized(true);
        }}
        sx={{
          position: 'absolute',
          top: -2,
          right: -2,
          zIndex: 2,
          width: 20,
          height: 20,
          p: 0,
          opacity: 0.38,
          backgroundColor: isLight
            ? 'rgba(255, 255, 255, 0.9)'
            : 'rgba(15, 23, 42, 0.88)',
          border: `1px solid ${
            isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.18)'
          }`,
          color: 'text.secondary',
          transition: 'opacity 0.2s ease, transform 0.15s ease, color 0.15s ease',
          '&:hover': {
            opacity: 1,
            color: 'text.primary',
            backgroundColor: isLight
              ? 'rgba(241, 245, 249, 0.98)'
              : 'rgba(30, 41, 59, 0.98)',
            transform: 'scale(1.08)',
          },
        }}
      >
        <Minus size={11} />
      </IconButton>

      {/* พื้นที่คลิกตัวน้อง LustBot เพื่อไปหน้าบอท (ไม่ใส่ Tooltip ตามความต้องการผู้ใช้) */}
      <Box
        onClick={() => navigate(PATHS.BOT)}
        sx={{
          position: 'relative',
          width: MASCOT_SIZE + 6,
          height: MASCOT_SIZE,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        {/* ออร่าบรรยากาศด้านหลัง */}
        <Box
          sx={{
            position: 'absolute',
            width: Math.round(MASCOT_SIZE * 0.92),
            height: Math.round(MASCOT_SIZE * 0.92),
            borderRadius: '50%',
            background: isBotRunning
              ? 'radial-gradient(circle, rgba(16,185,129,0.36) 0%, rgba(56,189,248,0.16) 50%, transparent 74%)'
              : 'radial-gradient(circle, rgba(56,189,248,0.14) 0%, rgba(16,185,129,0.06) 54%, transparent 74%)',
            filter: 'blur(9px)',
            animation: isBotRunning ? `${auraPulse} 2.6s ease-in-out infinite` : 'none',
            willChange: 'transform, opacity',
            pointerEvents: 'none',
          }}
        />

        {/* รูปน้อง LustBot แบบไร้ขอบด้วย Radial Mask */}
        <Box
          sx={{
            position: 'relative',
            width: MASCOT_SIZE,
            height: MASCOT_SIZE,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            animation: isBotRunning
              ? `${floatActive} 2.8s ease-in-out infinite`
              : `${breatheRest} 4.4s ease-in-out infinite`,
            willChange: 'transform',
          }}
        >
          <Box
            component="img"
            className="lustbot-floating-img"
            src={isBotRunning ? '/bot-avatar.jpg' : '/bot-avatar-rest.jpg'}
            alt={isBotRunning ? 'LustBot Active' : 'LustBot Resting'}
            loading="lazy"
            sx={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              borderRadius: '50%',
              display: 'block',
              maskImage:
                'radial-gradient(circle at 50% 48%, rgba(0,0,0,1) 46%, rgba(0,0,0,0.84) 58%, rgba(0,0,0,0) 73%)',
              WebkitMaskImage:
                'radial-gradient(circle at 50% 48%, rgba(0,0,0,1) 46%, rgba(0,0,0,0.84) 58%, rgba(0,0,0,0) 73%)',
              filter: isBotRunning
                ? 'brightness(1.03) saturate(1.08)'
                : 'brightness(0.92) saturate(0.9)',
              transition: 'filter 0.3s ease',
            }}
          />
        </Box>

        {/* ประกายพลังงานลอยขึ้นรอบตัวตอนกำลังทำงาน */}
        {isBotRunning && (
          <>
            <Box
              sx={{
                position: 'absolute',
                left: 8,
                bottom: 14,
                width: 4,
                height: 4,
                borderRadius: '50%',
                bgcolor: '#34d399',
                boxShadow: '0 0 7px #10b981',
                animation: `${sparkRise} 2.2s ease-out infinite`,
                pointerEvents: 'none',
              }}
            />
            <Box
              sx={{
                position: 'absolute',
                right: 10,
                bottom: 20,
                width: 3.5,
                height: 3.5,
                borderRadius: '50%',
                bgcolor: '#38bdf8',
                boxShadow: '0 0 7px #38bdf8',
                animation: `${sparkRise} 2.5s ease-out 0.8s infinite`,
                opacity: 0,
                pointerEvents: 'none',
              }}
            />
            <Box
              sx={{
                position: 'absolute',
                right: 16,
                top: 12,
                width: 3,
                height: 3,
                borderRadius: '50%',
                bgcolor: '#fbbf24',
                boxShadow: '0 0 6px #f59e0b',
                animation: `${sparkRise} 2.8s ease-out 1.4s infinite`,
                opacity: 0,
                pointerEvents: 'none',
              }}
            />
          </>
        )}

        {/* แอนิเมชัน Zzz ลอยขึ้นเบาๆ สื่อว่าน้องกำลังพักผ่อน */}
        {!isBotRunning && (
          <>
            <Typography
              component="span"
              sx={{
                position: 'absolute',
                top: 12,
                right: 14,
                fontSize: '0.58rem',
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
                top: 6,
                right: 8,
                fontSize: '0.68rem',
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
                top: 1,
                right: 4,
                fontSize: '0.78rem',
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
    </Box>
  );
};

export default FloatingBotMascot;
