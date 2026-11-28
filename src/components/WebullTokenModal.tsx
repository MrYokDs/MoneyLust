/**
 * Component: src/components/WebullTokenModal.tsx
 * หน้าต่าง Modal จัดการ Webull Access Token สไตล์ Minimal รองรับมือถือ ไม่ล้นและไม่เด้ง:
 * ตรวจสอบสถานะ, ต่ออายุ (Refresh), และขอ Token ใหม่พร้อมอัปเดตไฟล์อัตโนมัติ
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  Stack,
  CircularProgress,
  Alert,
  IconButton,
  Tooltip,
  Divider,
  useTheme,
} from '@mui/material';
import {
  KeyRound,
  RefreshCw,
  Copy,
  Check,
  Smartphone,
  ShieldCheck,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  fetchWebullTokenStatus,
  refreshWebullToken,
  createWebullToken,
  verifyWebullToken,
  WebullTokenInfo,
} from '../utils/webullTokenService';

interface WebullTokenModalProps {
  open: boolean;
  onClose: () => void;
  onTokenUpdated?: (newToken: string) => void;
}

/**
 * คอมโพเนนต์หน้าต่างจัดการและต่ออายุ Webull Access Token
 * ออกแบบสไตล์ Minimal คงที่ รองรับหน้าจอมือถือโดยไม่ตัดบรรทัดปุ่มหรือล้นขอบ
 * 
 * @param props - พารามิเตอร์ open, onClose, onTokenUpdated
 * @returns JSX Element สำหรับ Dialog
 */
export const WebullTokenModal: React.FC<WebullTokenModalProps> = ({
  open,
  onClose,
  onTokenUpdated,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';

  const [tokenInfo, setTokenInfo] = useState<WebullTokenInfo | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [isPollingVerification, setIsPollingVerification] = useState<boolean>(false);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [alertMessage, setAlertMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /**
   * ดึงข้อมูลสถานะล่าสุดของ Token จาก API
   * 
   * @returns Promise<void>
   */
  const loadStatus = useCallback(async (): Promise<void> => {
    setIsLoadingStatus(true);
    const info = await fetchWebullTokenStatus();
    setTokenInfo(info);
    setIsLoadingStatus(false);
  }, []);

  // โหลดสถานะเมื่อเปิด Modal
  useEffect(() => {
    if (open) {
      void loadStatus();
      setAlertMessage(null);
      setIsPollingVerification(false);
      setPendingToken(null);
    } else if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, [open, loadStatus]);

  // ล้าง Interval เมื่อ Unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, []);

  /**
   * คัดลอก Token ลงใน Clipboard
   * 
   * @returns void
   */
  const handleCopyToken = (): void => {
    const tokenToCopy = pendingToken || tokenInfo?.token;
    if (tokenToCopy) {
      void navigator.clipboard.writeText(tokenToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  /**
   * ดำเนินการต่ออายุ Token ปัจจุบัน (Refresh)
   * 
   * @returns Promise<void>
   */
  const handleRefreshToken = async (): Promise<void> => {
    setIsRefreshing(true);
    setAlertMessage(null);
    try {
      const res = await refreshWebullToken();
      if (res.success && res.token) {
        setTokenInfo(res);
        setAlertMessage({ type: 'success', text: 'ต่ออายุ Token และบันทึกลง .env.local สำเร็จแล้ว' });
        if (onTokenUpdated) onTokenUpdated(res.token);
      } else {
        setAlertMessage({ type: 'error', text: res.message || 'ไม่สามารถต่ออายุ Token ได้ กรุณากดขอ Token ใหม่' });
      }
    } catch (err: any) {
      setAlertMessage({ type: 'error', text: err.message || 'เกิดข้อผิดพลาดในการต่ออายุ' });
    } finally {
      setIsRefreshing(false);
    }
  };

  /**
   * เริ่มต้นการขอ Token ใหม่ผ่านแอป Webull (Create Token)
   * 
   * @returns Promise<void>
   */
  const handleCreateNewToken = async (): Promise<void> => {
    setIsCreating(true);
    setAlertMessage(null);
    try {
      const res = await createWebullToken();
      if (res.success && res.token) {
        setPendingToken(res.token);
        setIsPollingVerification(true);
        setAlertMessage({
          type: 'info',
          text: 'ส่งคำขอแล้ว! กรุณาเปิดแอป Webull บนมือถือแล้วแตะ "อนุมัติ" (Authorize)',
        });

        const targetToken = res.token;
        let attempts = 0;
        const maxAttempts = 60; // 120 วินาที

        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = setInterval(async () => {
          attempts += 1;
          if (attempts > maxAttempts) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setIsPollingVerification(false);
            setAlertMessage({ type: 'error', text: 'หมดเวลารอการอนุมัติ กรุณากดขอ Token ใหม่อีกครั้ง' });
            return;
          }

          const verifyRes = await verifyWebullToken(targetToken);
          if (verifyRes.success && verifyRes.isVerified) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setIsPollingVerification(false);
            setTokenInfo(verifyRes);
            setAlertMessage({
              type: 'success',
              text: 'อนุมัติสำเร็จ! บันทึก Access Token ใหม่ลง .env.local เรียบร้อยแล้ว',
            });
            if (onTokenUpdated) onTokenUpdated(targetToken);
          }
        }, 2000);
      } else {
        setAlertMessage({ type: 'error', text: res.message || 'ไม่สามารถส่งคำขอสร้าง Token ได้' });
      }
    } catch (err: any) {
      setAlertMessage({ type: 'error', text: err.message || 'เกิดข้อผิดพลาด' });
    } finally {
      setIsCreating(false);
    }
  };

  const isNormal = Boolean(tokenInfo?.isNormal && !tokenInfo?.isExpired);
  const isExpiringSoon = isNormal && (tokenInfo?.daysRemaining ?? 15) <= 2;
  const isExpired = Boolean(tokenInfo?.isExpired || (!isNormal && tokenInfo?.status !== 'NORMAL'));

  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';
  const flatBtnSx = {
    borderRadius: '10px',
    textTransform: 'none' as const,
    fontFamily: 'Prompt',
    fontWeight: 600,
    fontSize: '0.8rem',
    whiteSpace: 'nowrap' as const,
    minHeight: 38,
    boxShadow: 'none',
    transition: 'background-color 0.15s ease, border-color 0.15s ease',
    '&:hover': {
      boxShadow: 'none',
      transform: 'none',
    },
  };

  const statusColor = isExpired ? '#ef4444' : isExpiringSoon ? '#f59e0b' : '#10b981';
  const statusLabel = isExpired ? 'หมดอายุ' : isExpiringSoon ? 'ใกล้หมดอายุ' : 'พร้อมใช้งาน';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{
        sx: {
          m: { xs: 1.5, sm: 3 },
          width: { xs: 'calc(100% - 24px)', sm: '100%' },
          maxWidth: 440,
          borderRadius: '16px',
          backgroundColor: isLight ? '#ffffff' : '#0b1120',
          backgroundImage: 'none',
          border: `1px solid ${borderColor}`,
          boxShadow: isLight ? '0 16px 40px rgba(15, 23, 42, 0.12)' : '0 20px 48px rgba(0, 0, 0, 0.55)',
          overflow: 'hidden',
        },
      }}
    >
      {/* Minimal Header */}
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: { xs: 2, sm: 2.5 },
          py: 1.75,
          borderBottom: `1px solid ${borderColor}`,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1.25} sx={{ minWidth: 0 }}>
          <Box
            sx={{
              width: 32,
              height: 32,
              borderRadius: '8px',
              backgroundColor: 'rgba(16, 185, 129, 0.14)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <KeyRound size={17} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="subtitle1"
              fontWeight={700}
              noWrap
              sx={{ fontFamily: 'Prompt', fontSize: { xs: '0.94rem', sm: '1rem' }, lineHeight: 1.25 }}
            >
              Webull Access Token
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{ display: 'block', fontFamily: 'Prompt', fontSize: '0.72rem', lineHeight: 1.25 }}
            >
              เชื่อมต่อ OpenAPI สดและต่ออายุอัตโนมัติ
            </Typography>
          </Box>
        </Stack>
        <IconButton size="small" onClick={onClose} sx={{ opacity: 0.65, flexShrink: 0, '&:hover': { opacity: 1 } }}>
          <X size={18} />
        </IconButton>
      </DialogTitle>

      {/* Scrollable Content */}
      <DialogContent
        sx={{
          px: { xs: 2, sm: 2.5 },
          '&.MuiDialogContent-root': {
            pt: 2,
            pb: 2,
          },
          maxHeight: '68vh',
          overflowY: 'auto',
        }}
      >
        {alertMessage && (
          <Alert
            severity={alertMessage.type}
            onClose={() => setAlertMessage(null)}
            sx={{
              mb: 2,
              py: 0.25,
              borderRadius: '10px',
              fontSize: '0.78rem',
              fontFamily: 'Prompt',
              alignItems: 'center',
            }}
          >
            {alertMessage.text}
          </Alert>
        )}

        {isExpired && !alertMessage && !isLoadingStatus && (
          <Alert
            severity="error"
            sx={{
              mb: 2,
              py: 0.25,
              borderRadius: '10px',
              fontSize: '0.78rem',
              fontFamily: 'Prompt',
              alignItems: 'center',
            }}
          >
            Token หมดอายุแล้ว กรุณากด <strong>ขอ Token ใหม่</strong> ด้านล่างเพื่ออนุมัติในแอป
          </Alert>
        )}

        {/* Minimal Status Card */}
        <Box
          sx={{
            p: 1.75,
            mb: 1.75,
            borderRadius: '12px',
            backgroundColor: subtleBg,
            border: `1px solid ${borderColor}`,
          }}
        >
          {/* Status Header Row */}
          <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1.5} gap={1}>
            <Typography variant="caption" fontWeight={700} sx={{ fontFamily: 'Prompt', color: 'text.secondary', fontSize: '0.78rem' }}>
              สถานะ OpenAPI
            </Typography>
            {isLoadingStatus ? (
              <CircularProgress size={16} sx={{ color: '#10b981' }} />
            ) : (
              <Stack
                direction="row"
                alignItems="center"
                spacing={0.6}
                sx={{
                  px: 1,
                  py: 0.3,
                  borderRadius: '999px',
                  backgroundColor: `${statusColor}1a`,
                  border: `1px solid ${statusColor}44`,
                }}
              >
                {isExpired ? (
                  <AlertTriangle size={13} color={statusColor} />
                ) : (
                  <ShieldCheck size={13} color={statusColor} />
                )}
                <Typography
                  variant="caption"
                  sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.72rem', color: statusColor, lineHeight: 1 }}
                >
                  {statusLabel}
                </Typography>
              </Stack>
            )}
          </Stack>

          {/* Info Rows */}
          <Stack spacing={0.9}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'Prompt', fontSize: '0.78rem' }}>
                อายุคงเหลือ
              </Typography>
              <Typography
                variant="body2"
                fontWeight={700}
                sx={{ fontFamily: 'Prompt', fontSize: '0.82rem', color: isNormal ? '#10b981' : '#ef4444' }}
              >
                {tokenInfo?.daysRemaining !== undefined
                  ? `${tokenInfo.daysRemaining} วัน (~${tokenInfo.hoursRemaining || 0} ชม.)`
                  : '-'}
              </Typography>
            </Stack>

            <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'Prompt', fontSize: '0.78rem' }}>
                หมดอายุ
              </Typography>
              <Typography variant="body2" fontWeight={500} sx={{ fontFamily: 'Prompt', fontSize: '0.8rem' }}>
                {tokenInfo?.expiresDate || '-'}
              </Typography>
            </Stack>
          </Stack>

          <Divider sx={{ my: 1.5, borderColor }} />

          {/* Token Copy Box */}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.6, fontFamily: 'Prompt', fontSize: '0.72rem' }}>
            Access Token ปัจจุบัน (.env.local)
          </Typography>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              px: 1.25,
              py: 0.9,
              borderRadius: '10px',
              backgroundColor: isLight ? '#ffffff' : 'rgba(0, 0, 0, 0.28)',
              border: `1px solid ${borderColor}`,
            }}
          >
            <Typography
              variant="caption"
              sx={{
                fontFamily: 'monospace',
                fontSize: '0.76rem',
                color: 'text.primary',
                wordBreak: 'break-all',
                lineHeight: 1.4,
              }}
            >
              {pendingToken || tokenInfo?.token || 'ยังไม่มี Token'}
            </Typography>
            <Tooltip title={copied ? 'คัดลอกแล้ว' : 'คัดลอก Token'}>
              <IconButton
                size="small"
                onClick={handleCopyToken}
                sx={{ flexShrink: 0, p: 0.6, color: copied ? '#10b981' : 'text.secondary' }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
              </IconButton>
            </Tooltip>
          </Box>
        </Box>

        {/* Polling Step-by-Step Guide */}
        {isPollingVerification && (
          <Box
            sx={{
              p: 1.75,
              mb: 1.75,
              borderRadius: '12px',
              backgroundColor: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
            }}
          >
            <Stack direction="row" alignItems="center" spacing={1.25} mb={1}>
              <CircularProgress size={18} sx={{ color: '#10b981' }} />
              <Typography variant="body2" fontWeight={700} sx={{ color: '#10b981', fontFamily: 'Prompt', fontSize: '0.84rem' }}>
                กำลังรอคุณกดอนุมัติในแอป Webull...
              </Typography>
            </Stack>
            <Stack spacing={0.6} sx={{ pl: 0.25 }}>
              <Typography variant="caption" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', color: 'text.secondary' }}>
                1. เปิดแอป <strong>Webull</strong> บนมือถือ
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', color: 'text.secondary' }}>
                2. แตะการแจ้งเตือน (Push Notification)
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: 'Prompt', fontSize: '0.76rem', color: 'text.secondary' }}>
                3. กด <strong>อนุมัติ (Authorize)</strong> ระบบจะบันทึกให้อัตโนมัติ
              </Typography>
            </Stack>
          </Box>
        )}

        {/* Concise Minimal Hint */}
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontFamily: 'Prompt', fontSize: '0.73rem', lineHeight: 1.5 }}>
          หากยังไม่หมดอายุกด <strong>ต่ออายุ (Refresh)</strong> ได้ทันทีโดยไม่ต้องเปิดแอป แต่หากหมดอายุแล้วให้กด <strong>ขอ Token ใหม่</strong>
        </Typography>
      </DialogContent>

      {/* Clean Responsive Footer (ไม่ตัดบรรทัดปุ่มบนมือถือ) */}
      <DialogActions
        sx={{
          px: { xs: 2, sm: 2.5 },
          py: 1.5,
          borderTop: `1px solid ${borderColor}`,
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 1,
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 1,
            width: '100%',
          }}
        >
          <Button
            variant="outlined"
            startIcon={isRefreshing ? <CircularProgress size={14} /> : <RefreshCw size={14} />}
            onClick={handleRefreshToken}
            disabled={isRefreshing || isCreating || isPollingVerification}
            sx={{
              ...flatBtnSx,
              px: 1.25,
              color: 'text.primary',
              borderColor,
              '&:hover': {
                borderColor: '#10b981',
                backgroundColor: 'rgba(16, 185, 129, 0.06)',
                boxShadow: 'none',
                transform: 'none',
              },
            }}
          >
            ต่ออายุ (Refresh)
          </Button>

          <Button
            variant="contained"
            startIcon={isCreating ? <CircularProgress size={14} color="inherit" /> : <Smartphone size={14} />}
            onClick={handleCreateNewToken}
            disabled={isRefreshing || isCreating || isPollingVerification}
            sx={{
              ...flatBtnSx,
              px: 1.25,
              backgroundColor: '#10b981',
              color: '#ffffff',
              '&:hover': { backgroundColor: '#059669', boxShadow: 'none', transform: 'none' },
            }}
          >
            ขอ Token ใหม่
          </Button>
        </Box>
      </DialogActions>
    </Dialog>
  );
};

export default WebullTokenModal;
