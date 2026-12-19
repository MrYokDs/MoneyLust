/**
 * Component: MascotAwareSnackbar
 * ตัวกลางเชื่อมต่อระบบแจ้งเตือน notistack กับช่องข้อความบทสนทนาของน้อง LustBot (FloatingBotMascot)
 * - หากอยู่บน Desktop และน้อง LustBot กำลังแสดงอยู่: ส่งข้อความเข้า speech bubble การ์ตูนเหนือน้องแล้วปิด snackbar เดิมทันที
 * - หากอยู่บนมือถือ หรือผู้ใช้ย่อซ่อนน้อง LustBot: แสดงการ์ดแจ้งเตือนธีม MoneyLust แทน (เว้นระยะไม่ทับแท็บแคปซูลที่ย่อไว้)
 */

import React, { useEffect, useRef } from 'react';
import { CustomContentProps, SnackbarContent, useSnackbar } from 'notistack';
import { Box, IconButton, Typography, useMediaQuery, useTheme } from '@mui/material';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export const MASCOT_SPEECH_EVENT = 'moneylust-mascot-speech';

export type MascotSpeechVariant = 'default' | 'info' | 'success' | 'warning' | 'error';

export interface MascotSpeechPayload {
  id: string;
  message: string;
  variant: MascotSpeechVariant;
  autoHideDuration: number;
}

let floatingMascotVisible = false;

/**
 * อัปเดตสถานะการแสดงผลจริงของน้อง LustBot แบบลอย เพื่อให้ MascotAwareSnackbar ตัดสินใจส่งข้อความถูกทาง
 *
 * @param visible - true เมื่อน้อง LustBot กำลัง mount และไม่ได้ถูกย่อซ่อนบน Desktop
 * @returns void
 */
export const setFloatingMascotVisible = (visible: boolean): void => {
  floatingMascotVisible = visible;
};

/**
 * ตรวจสอบว่าน้อง LustBot กำลังแสดงผลอยู่บนหน้าจอจริงหรือไม่
 *
 * @returns true หากน้อง LustBot แสดงอยู่และพร้อมรับช่องข้อความบทสนทนา
 */
export const isFloatingMascotVisible = (): boolean => floatingMascotVisible;

/**
 * คืนค่าสีกรอบและสีไอคอนตามประเภทแจ้งเตือน (variant)
 *
 * @param variant - ประเภทของข้อความแจ้งเตือน
 * @returns ข้อมูลสีเส้นขอบ สีไอคอน และไอคอนประจำประเภท
 */
export const getSpeechVariantMeta = (
  variant: MascotSpeechVariant
): { color: string; glow: string; icon: React.ReactNode } => {
  switch (variant) {
    case 'success':
      return {
        color: '#10b981',
        glow: 'rgba(16, 185, 129, 0.24)',
        icon: <CheckCircle2 size={15} />,
      };
    case 'info':
      return {
        color: '#38bdf8',
        glow: 'rgba(56, 189, 248, 0.24)',
        icon: <Info size={15} />,
      };
    case 'warning':
      return {
        color: '#f59e0b',
        glow: 'rgba(245, 158, 11, 0.26)',
        icon: <AlertTriangle size={15} />,
      };
    case 'error':
      return {
        color: '#f87171',
        glow: 'rgba(248, 113, 113, 0.28)',
        icon: <AlertCircle size={15} />,
      };
    default:
      return {
        color: '#94a3b8',
        glow: 'rgba(148, 163, 184, 0.2)',
        icon: <Info size={15} />,
      };
  }
};

/**
 * Custom Snackbar Content ที่เปลี่ยนเส้นทางแจ้งเตือนไปเป็น Speech Bubble ของน้อง LustBot เมื่อน้องแสดงอยู่
 * และแสดงการ์ดแจ้งเตือนธีม MoneyLust แทนเมื่ออยู่บนมือถือหรือตอนย่อซ่อนน้อง
 *
 * @param props - คุณสมบัติจาก notistack (CustomContentProps)
 * @param ref - ref สำหรับส่งต่อให้ระบบ Transition ของ notistack
 * @returns JSX Element แจ้งเตือนหรือ placeholder ซ่อนไว้เมื่อส่งต่อให้มาสคอตแล้ว
 */
export const MascotAwareSnackbar = React.forwardRef<HTMLDivElement, CustomContentProps>(
  ({ id, message, variant, autoHideDuration }, ref) => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const isLight = theme.palette.mode === 'light';
    const { closeSnackbar } = useSnackbar();

    const shouldUseMascotBubbleRef = useRef<boolean>(!isMobile && isFloatingMascotVisible());
    const dispatchedRef = useRef<boolean>(false);

    const safeVariant: MascotSpeechVariant = (variant ?? 'default') as MascotSpeechVariant;
    const textMessage = typeof message === 'string' ? message : String(message ?? '');

    useEffect(() => {
      if (!shouldUseMascotBubbleRef.current || dispatchedRef.current) return;
      dispatchedRef.current = true;

      const payload: MascotSpeechPayload = {
        id: String(id),
        message: textMessage,
        variant: safeVariant,
        autoHideDuration: typeof autoHideDuration === 'number' ? autoHideDuration : 3200,
      };
      window.dispatchEvent(new CustomEvent<MascotSpeechPayload>(MASCOT_SPEECH_EVENT, { detail: payload }));
      closeSnackbar(id);
    }, [id, textMessage, safeVariant, autoHideDuration, closeSnackbar]);

    if (shouldUseMascotBubbleRef.current) {
      return <div ref={ref} style={{ display: 'none' }} />;
    }

    const meta = getSpeechVariantMeta(safeVariant);

    return (
      <SnackbarContent ref={ref}>
        <Box
          sx={{
            mb: !isMobile ? 4.5 : 0,
            px: 1.5,
            py: 1,
            maxWidth: 320,
            minWidth: 200,
            borderRadius: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            backgroundColor: isLight
              ? 'rgba(255, 255, 255, 0.96)'
              : 'rgba(15, 23, 42, 0.94)',
            backdropFilter: 'blur(12px)',
            border: `1.5px solid ${meta.color}`,
            boxShadow: isLight
              ? `0 8px 24px rgba(15, 23, 42, 0.12), 0 0 0 1px ${meta.glow}`
              : `0 10px 28px rgba(0, 0, 0, 0.45), 0 0 16px ${meta.glow}`,
            color: isLight ? '#0f172a' : '#f1f5f9',
            fontFamily: 'Prompt, sans-serif',
          }}
        >
          <Box sx={{ color: meta.color, display: 'flex', alignItems: 'center', flexShrink: 0 }}>
            {meta.icon}
          </Box>
          <Typography
            variant="body2"
            sx={{
              fontFamily: 'Prompt',
              fontSize: '0.8rem',
              lineHeight: 1.4,
              flex: 1,
              wordBreak: 'break-word',
            }}
          >
            {message}
          </Typography>
          <IconButton
            size="small"
            aria-label="ปิดการแจ้งเตือน"
            onClick={() => closeSnackbar(id)}
            sx={{
              width: 20,
              height: 20,
              p: 0,
              color: 'text.secondary',
              flexShrink: 0,
              '&:hover': { color: 'text.primary' },
            }}
          >
            <X size={12} />
          </IconButton>
        </Box>
      </SnackbarContent>
    );
  }
);

MascotAwareSnackbar.displayName = 'MascotAwareSnackbar';

export default MascotAwareSnackbar;

