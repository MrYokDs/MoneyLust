/**
 * Component: FloatingBotMascot
 * มาสคอตน้อง LustBot แบบลอยมุมขวาล่าง (Desktop เท่านั้น) ปรับขนาดได้ (64px–184px, ค่าเริ่มต้น 104px)
 * พร้อมแถบปุ่มแคปซูล ลดขนาด / เพิ่มขนาด / ย่อซ่อน ไม่บังข้อมูลสำคัญและจำค่าขนาดไว้ใน localStorage
 * รองรับช่องข้อความบทสนทนาแบบการ์ตูน (Comic Speech Bubble) เมื่อมีแจ้งเตือนระบบส่งเข้ามา
 * - เปิดบอท (Active): น้องลอยตัว (Levitation) + ออร่ามรกตเรืองแสง + ประกายแสงลอยขึ้นรอบตัว
 * - ปิดบอท (Resting): น้องนั่งพักผ่อนหายใจเบาๆ + ตัวอักษร z / Z ลอยขึ้นช้าๆ
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, IconButton, Typography, keyframes, useTheme } from '@mui/material';
import { Bot, ChevronUp, Minus, Plus, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PATHS } from '../routes/paths';
import { getUsMarket23hSessionStatus } from '../utils/usMarketTime';
import { BOT_STATUS_EVENT, BOT_STATUS_STORAGE_KEY } from './SidebarBotMascotCard';
import {
  MASCOT_SPEECH_EVENT,
  MascotSpeechPayload,
  getSpeechVariantMeta,
  setFloatingMascotVisible,
} from './MascotAwareSnackbar';

const MASCOT_MINIMIZED_STORAGE_KEY = 'moneylust_floating_mascot_minimized';
const MASCOT_SIZE_STORAGE_KEY = 'moneylust_floating_mascot_size';
const DEFAULT_MASCOT_SIZE = 104;
const MIN_MASCOT_SIZE = 64;
const MAX_MASCOT_SIZE = 184;
const MASCOT_SIZE_STEP = 16;
const MAX_SPEECH_BUBBLES = 2;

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

const comicBubbleIn = keyframes`
  0% { opacity: 0; transform: translateY(8px) scale(0.82); }
  65% { opacity: 1; transform: translateY(-2px) scale(1.03); }
  100% { opacity: 1; transform: translateY(0px) scale(1); }
`;

/**
 * บีบค่าขนาดมาสคอตให้อยู่ในช่วงที่กำหนด
 *
 * @param rawValue - ค่าขนาดที่อ่านได้หรือคำนวณใหม่ (พิกเซล)
 * @returns ค่าขนาดที่ถูก clamp ให้อยู่ระหว่าง MIN_MASCOT_SIZE และ MAX_MASCOT_SIZE
 */
const clampMascotSize = (rawValue: number): number => {
  if (!Number.isFinite(rawValue)) return DEFAULT_MASCOT_SIZE;
  return Math.max(MIN_MASCOT_SIZE, Math.min(MAX_MASCOT_SIZE, Math.round(rawValue)));
};

interface FloatingBotMascotProps {
  /** true หากเป็นหน้าจอมือถือ (จะไม่แสดงมาสคอตลอยเพื่อลดภาระเครื่องและไม่บังพื้นที่จอเล็ก) */
  isMobile: boolean;
}

/**
 * มาสคอตน้อง LustBot แบบลอยมุมขวาล่าง ปรับขนาดเพิ่ม-ลด ย่อ/ขยาย และแสดงช่องข้อความการ์ตูน (Desktop)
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
      return localStorage.getItem(BOT_STATUS_STORAGE_KEY) === '1' && getUsMarket23hSessionStatus().isTradingActive;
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

  const [mascotSize, setMascotSize] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(MASCOT_SIZE_STORAGE_KEY);
      return saved ? clampMascotSize(Number(saved)) : DEFAULT_MASCOT_SIZE;
    } catch {
      return DEFAULT_MASCOT_SIZE;
    }
  });

  const [speechQueue, setSpeechQueue] = useState<MascotSpeechPayload[]>([]);
  const speechTimersRef = useRef<Map<string, number>>(new Map());

  /**
   * ลบข้อความออกจากคิวช่องสนทนาพร้อมยกเลิกตัวจับเวลาที่ผูกอยู่
   *
   * @param speechId - รหัสข้อความแจ้งเตือนที่ต้องการปิด
   * @returns void
   */
  const dismissSpeech = useCallback((speechId: string): void => {
    const timer = speechTimersRef.current.get(speechId);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      speechTimersRef.current.delete(speechId);
    }
    setSpeechQueue((prev) => prev.filter((item) => item.id !== speechId));
  }, []);

  // เคลียร์ช่องข้อความและ timer ทั้งหมด
  const clearAllSpeeches = useCallback((): void => {
    speechTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    speechTimersRef.current.clear();
    setSpeechQueue([]);
  }, []);

  // แจ้งสถานะการแสดงผลจริงของน้องให้ระบบแจ้งเตือน MascotAwareSnackbar ทราบ
  useEffect(() => {
    const visible = !isMobile && !isMinimized;
    setFloatingMascotVisible(visible);
    if (!visible) {
      clearAllSpeeches();
    }
    return () => {
      setFloatingMascotVisible(false);
    };
  }, [isMobile, isMinimized, clearAllSpeeches]);

  // รับข้อความแจ้งเตือนให้แสดงเป็นช่องบทสนทนาการ์ตูนเหนือน้อง (กันซ้ำด้วย id)
  useEffect(() => {
    const handleSpeechEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<MascotSpeechPayload>;
      const detail = customEv.detail;
      if (!detail || !detail.id || !detail.message) return;

      setSpeechQueue((prev) => {
        if (prev.some((item) => item.id === detail.id)) return prev;
        const next = [...prev, detail];
        if (next.length > MAX_SPEECH_BUBBLES) {
          const dropped = next.shift();
          if (dropped) {
            const droppedTimer = speechTimersRef.current.get(dropped.id);
            if (droppedTimer !== undefined) {
              window.clearTimeout(droppedTimer);
              speechTimersRef.current.delete(dropped.id);
            }
          }
        }
        return next;
      });

      if (!speechTimersRef.current.has(detail.id)) {
        const duration = Math.max(2600, detail.autoHideDuration || 3200);
        const timerId = window.setTimeout(() => {
          dismissSpeech(detail.id);
        }, duration);
        speechTimersRef.current.set(detail.id, timerId);
      }
    };

    window.addEventListener(MASCOT_SPEECH_EVENT, handleSpeechEvent);
    return () => {
      window.removeEventListener(MASCOT_SPEECH_EVENT, handleSpeechEvent);
      clearAllSpeeches();
    };
  }, [dismissSpeech, clearAllSpeeches]);

  // ซิงก์สถานะเปิด/ปิดบอท สถานะย่อ และขนาดมาสคอตข้ามแท็บ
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
      } else if (ev.key === MASCOT_MINIMIZED_STORAGE_KEY) {
        setIsMinimized(ev.newValue === '1');
      } else if (ev.key === MASCOT_SIZE_STORAGE_KEY && ev.newValue !== null) {
        setMascotSize(clampMascotSize(Number(ev.newValue)));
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

  /**
   * ปรับขนาดน้องมาสคอตเพิ่มหรือลดทีละ delta พิกเซล พร้อมบันทึกค่าลง localStorage
   *
   * @param delta - ค่าการเปลี่ยนแปลงขนาด (เช่น +16 หรือ -16)
   * @returns void
   */
  const handleResizeMascot = (delta: number): void => {
    setMascotSize((prev) => {
      const next = clampMascotSize(prev + delta);
      try {
        localStorage.setItem(MASCOT_SIZE_STORAGE_KEY, String(next));
      } catch {
        // ข้ามกรณี localStorage ใช้งานไม่ได้
      }
      return next;
    });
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

  const sizeScale = mascotSize / 104;
  const bubbleBg = isLight ? 'rgba(255, 255, 255, 0.97)' : 'rgba(15, 23, 42, 0.94)';
  const controlBtnSx = {
    width: 20,
    height: 20,
    p: 0,
    color: 'text.secondary',
    transition: 'background-color 0.15s ease, color 0.15s ease, transform 0.15s ease',
    '&:hover': {
      color: 'text.primary',
      backgroundColor: isLight
        ? 'rgba(15, 23, 42, 0.08)'
        : 'rgba(255, 255, 255, 0.12)',
      transform: 'scale(1.06)',
    },
    '&.Mui-disabled': {
      opacity: 0.35,
      color: 'text.disabled',
    },
  };

  // โหมดขยาย: มาสคอตน้อง LustBot ลอยไร้ขอบมุมขวาล่าง พร้อมช่องข้อความบทสนทนาการ์ตูนและแถบปุ่มควบคุม
  return (
    <Box
      sx={{
        position: 'fixed',
        right: 20,
        bottom: 20,
        zIndex: 1150,
        width: mascotSize + 8,
        height: mascotSize + 8,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
        transition: 'width 0.2s ease, height 0.2s ease',
        '&:hover .mascot-controls': {
          opacity: 1,
        },
        '&:hover .lustbot-floating-img': {
          filter: isBotRunning
            ? 'brightness(1.08) saturate(1.12)'
            : 'brightness(1.02) saturate(1.02)',
        },
      }}
    >
      {/* ช่องข้อความบทสนทนาแบบการ์ตูน (Comic Speech Bubble) ลอยขึ้นเหนือหัวน้อง */}
      {speechQueue.length > 0 && (
        <Box
          sx={{
            position: 'absolute',
            bottom: 'calc(100% + 12px)',
            right: 4,
            zIndex: 3,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: 0.75,
            pointerEvents: 'none',
          }}
        >
          {speechQueue.map((item, idx) => {
            const isBottomBubble = idx === speechQueue.length - 1;
            const meta = getSpeechVariantMeta(item.variant);
            return (
              <Box
                key={item.id}
                role="status"
                aria-live="polite"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissSpeech(item.id);
                }}
                sx={{
                  position: 'relative',
                  pointerEvents: 'auto',
                  cursor: 'pointer',
                  minWidth: 150,
                  maxWidth: 268,
                  px: 1.5,
                  py: 1,
                  borderRadius: '16px 16px 4px 16px',
                  backgroundColor: bubbleBg,
                  backdropFilter: 'blur(12px)',
                  border: `1.5px solid ${meta.color}`,
                  boxShadow: isLight
                    ? `0 8px 22px rgba(15, 23, 42, 0.14), 0 0 0 1px ${meta.glow}`
                    : `0 10px 26px rgba(0, 0, 0, 0.48), 0 0 16px ${meta.glow}`,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 0.85,
                  transformOrigin: 'bottom right',
                  animation: `${comicBubbleIn} 0.28s cubic-bezier(0.22, 1, 0.36, 1) both`,
                  transition: 'opacity 0.15s ease, transform 0.15s ease',
                  '&:hover': {
                    transform: 'translateY(-1px)',
                  },
                }}
              >
                <Box
                  sx={{
                    color: meta.color,
                    display: 'flex',
                    alignItems: 'center',
                    mt: '2px',
                    flexShrink: 0,
                  }}
                >
                  {meta.icon}
                </Box>
                <Typography
                  variant="body2"
                  sx={{
                    fontFamily: 'Prompt',
                    fontSize: '0.78rem',
                    fontWeight: 500,
                    lineHeight: 1.42,
                    color: isLight ? '#0f172a' : '#f1f5f9',
                    wordBreak: 'break-word',
                  }}
                >
                  {item.message}
                </Typography>

                {/* หางช่องข้อความการ์ตูนชี้ลงมาที่ตัวน้อง LustBot */}
                {isBottomBubble && (
                  <Box
                    sx={{
                      position: 'absolute',
                      bottom: -6,
                      right: 22,
                      width: 10,
                      height: 10,
                      backgroundColor: bubbleBg,
                      borderRight: `1.5px solid ${meta.color}`,
                      borderBottom: `1.5px solid ${meta.color}`,
                      transform: 'rotate(45deg)',
                      pointerEvents: 'none',
                    }}
                  />
                )}
              </Box>
            );
          })}
        </Box>
      )}

      {/* แถบปุ่มควบคุมแคปซูลขนาดเล็ก: ลดขนาด / เพิ่มขนาด / ย่อซ่อน */}
      <Box
        className="mascot-controls"
        onClick={(e) => e.stopPropagation()}
        sx={{
          position: 'absolute',
          top: -6,
          right: -4,
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          gap: '2px',
          px: '3px',
          py: '2px',
          borderRadius: '999px',
          opacity: 0.28,
          backgroundColor: isLight
            ? 'rgba(255, 255, 255, 0.88)'
            : 'rgba(15, 23, 42, 0.84)',
          backdropFilter: 'blur(10px)',
          border: `1px solid ${
            isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.16)'
          }`,
          boxShadow: isLight
            ? '0 2px 8px rgba(15, 23, 42, 0.1)'
            : '0 2px 10px rgba(0, 0, 0, 0.35)',
          transition: 'opacity 0.2s ease',
        }}
      >
        <IconButton
          size="small"
          aria-label="ลดขนาดน้อง LustBot"
          disabled={mascotSize <= MIN_MASCOT_SIZE}
          onClick={(e) => {
            e.stopPropagation();
            handleResizeMascot(-MASCOT_SIZE_STEP);
          }}
          sx={controlBtnSx}
        >
          <Minus size={11} />
        </IconButton>

        <IconButton
          size="small"
          aria-label="เพิ่มขนาดน้อง LustBot"
          disabled={mascotSize >= MAX_MASCOT_SIZE}
          onClick={(e) => {
            e.stopPropagation();
            handleResizeMascot(MASCOT_SIZE_STEP);
          }}
          sx={controlBtnSx}
        >
          <Plus size={11} />
        </IconButton>

        <IconButton
          size="small"
          aria-label="ย่อซ่อนน้อง LustBot"
          onClick={(e) => {
            e.stopPropagation();
            handleToggleMinimized(true);
          }}
          sx={{
            ...controlBtnSx,
            '&:hover': {
              color: '#f87171',
              backgroundColor: 'rgba(248, 113, 113, 0.14)',
              transform: 'scale(1.06)',
            },
          }}
        >
          <X size={11} />
        </IconButton>
      </Box>

      {/* พื้นที่คลิกตัวน้อง LustBot เพื่อไปหน้าบอท (ไม่ใส่ Tooltip ตามความต้องการผู้ใช้) */}
      <Box
        onClick={() => navigate(PATHS.BOT)}
        sx={{
          position: 'relative',
          width: mascotSize + 8,
          height: mascotSize,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: 'width 0.2s ease, height 0.2s ease',
        }}
      >
        {/* ออร่าบรรยากาศด้านหลัง */}
        <Box
          sx={{
            position: 'absolute',
            width: Math.round(mascotSize * 0.92),
            height: Math.round(mascotSize * 0.92),
            borderRadius: '50%',
            background: isBotRunning
              ? 'radial-gradient(circle, rgba(16,185,129,0.36) 0%, rgba(56,189,248,0.16) 50%, transparent 74%)'
              : 'radial-gradient(circle, rgba(56,189,248,0.14) 0%, rgba(16,185,129,0.06) 54%, transparent 74%)',
            filter: `blur(${Math.round(9 * sizeScale)}px)`,
            animation: isBotRunning ? `${auraPulse} 2.6s ease-in-out infinite` : 'none',
            willChange: 'transform, opacity',
            transition: 'width 0.2s ease, height 0.2s ease',
            pointerEvents: 'none',
          }}
        />

        {/* รูปน้อง LustBot แบบไร้ขอบด้วย Radial Mask */}
        <Box
          sx={{
            position: 'relative',
            width: mascotSize,
            height: mascotSize,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'width 0.2s ease, height 0.2s ease',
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
                left: Math.round(mascotSize * 0.12),
                bottom: Math.round(mascotSize * 0.19),
                width: Math.max(3, Math.round(4.5 * sizeScale)),
                height: Math.max(3, Math.round(4.5 * sizeScale)),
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
                right: Math.round(mascotSize * 0.14),
                bottom: Math.round(mascotSize * 0.27),
                width: Math.max(3, Math.round(4 * sizeScale)),
                height: Math.max(3, Math.round(4 * sizeScale)),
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
                right: Math.round(mascotSize * 0.22),
                top: Math.round(mascotSize * 0.18),
                width: Math.max(2.5, Math.round(3.5 * sizeScale)),
                height: Math.max(2.5, Math.round(3.5 * sizeScale)),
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
                top: Math.round(mascotSize * 0.18),
                right: Math.round(mascotSize * 0.18),
                fontSize: `${Math.max(0.55, 0.66 * sizeScale).toFixed(2)}rem`,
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
                top: Math.round(mascotSize * 0.1),
                right: Math.round(mascotSize * 0.11),
                fontSize: `${Math.max(0.64, 0.78 * sizeScale).toFixed(2)}rem`,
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
                top: Math.round(mascotSize * 0.03),
                right: Math.round(mascotSize * 0.05),
                fontSize: `${Math.max(0.72, 0.9 * sizeScale).toFixed(2)}rem`,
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
