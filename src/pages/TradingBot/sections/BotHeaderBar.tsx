/**
 * Route: /bot
 * Section: BotHeaderBar (ส่วนหัวควบคุมบอท: สถานะบอท, เลือกพอร์ตจำลอง, รีเซ็ตพอร์ต และปุ่มเปิด-ปิดบอท)
 */

import React from 'react';
import {
  Box,
  Stack,
  Typography,
  Button,
  FormControl,
  Select,
  MenuItem,
  Tooltip,
  useTheme,
} from '@mui/material';
import { BookOpen, Bot, Monitor, Power, Radio, RotateCcw, Smartphone, Wallet } from 'lucide-react';
import { PATHS } from '../../../routes/paths';
import { Portfolio } from '../../../types';

interface BotHeaderBarProps {
  /** สถานะการทำงานของบอท (ค่าเริ่มต้น false = ปิด) */
  isRunning: boolean;
  /** ฟังก์ชันสลับเปิด/ปิดบอท (หรือส่งคำสั่งระยะไกลกรณีอยู่โหมดรีโมต) */
  onToggleBot: () => void;
  /** รหัสพอร์ตที่เลือกใช้งานกับบอทจำลอง */
  selectedPortfolioId: string;
  /** รายชื่อพอร์ตที่มีในระบบทั้งหมด */
  portfolios: Portfolio[];
  /** ฟังก์ชันเปลี่ยนพอร์ตที่ผูกกับบอทจำลอง */
  onSelectPortfolio: (portfolioId: string) => void;
  /** ฟังก์ชันรีเซ็ตยอดเงินและประวัติพอร์ตจำลอง */
  onResetPaperAccount: () => void;
  /** เวลาสแกนล่าสุด */
  lastScanTime: string | null;
  /** เชื่อมต่อ GitHub Sync ข้ามเครื่องแล้วหรือไม่ */
  isRemoteSyncConnected?: boolean;
  /** true หากเครื่องนี้กำลังอยู่ในโหมดรีโมต (มีเครื่องหลักอื่นออนไลน์อยู่) */
  isRemoteMode?: boolean;
  /** ชื่อเครื่องหลักที่กำลังรันอยู่ */
  remoteRunnerLabel?: string | null;
  /** ชื่อเครื่องปัจจุบัน */
  currentDeviceLabel?: string;
  /** ฟังก์ชันย้ายสิทธิ์เครื่องหลักมารันบนเครื่องนี้ */
  onClaimRunner?: () => void;
  /** true หากเปิดอยู่บน Localhost (เครื่องหลักที่บ้านเท่านั้นที่รันบอทได้) */
  isLocalHost?: boolean;
  /** true หากเครื่องหลัก Localhost กำลังออนไลน์อยู่ (สำหรับโหมดรีโมตจากภายนอก) */
  isPrimaryRunnerOnline?: boolean;
  /** true หากท่อ Webull MQTT Streaming ระดับเสี้ยววินาทีกำลังเชื่อมต่ออยู่ */
  mqttConnected?: boolean;
}

/**
 * แถบควบคุมหลักด้านบนของหน้าบอทเทรดจำลอง
 * 
 * @param props - ข้อมูลสถานะบอท พอร์ตที่เลือก และฟังก์ชันควบคุม
 * @returns JSX Element แถบควบคุมบอท
 */
export const BotHeaderBar: React.FC<BotHeaderBarProps> = ({
  isRunning,
  onToggleBot,
  selectedPortfolioId,
  portfolios,
  onSelectPortfolio,
  onResetPaperAccount,
  lastScanTime,
  isRemoteSyncConnected = false,
  isRemoteMode = false,
  remoteRunnerLabel = null,
  currentDeviceLabel = 'Desktop',
  onClaimRunner,
  isLocalHost = true,
  isPrimaryRunnerOnline = true,
  mqttConnected = false,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.09)';

  const flatBtnSx = {
    borderRadius: '10px',
    fontFamily: 'Prompt',
    fontWeight: 600,
    fontSize: '0.82rem',
    textTransform: 'none' as const,
    whiteSpace: 'nowrap' as const,
    minHeight: 38,
    px: 1.75,
    boxShadow: 'none',
    transition: 'background-color 0.15s ease, border-color 0.15s ease',
    '&:hover': {
      boxShadow: 'none',
      transform: 'none',
    },
  };

  return (
    <Stack
      direction={{ xs: 'column', lg: 'row' }}
      justifyContent="space-between"
      alignItems={{ xs: 'stretch', lg: 'center' }}
      gap={2}
      mb={3}
    >
      {/* ซ้าย: ไอคอนบอท + ชื่อหน้า + สถานะ */}
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
        <Box
          sx={{
            width: 42,
            height: 42,
            borderRadius: '12px',
            backgroundColor: isRunning ? 'rgba(16, 185, 129, 0.16)' : 'rgba(100, 116, 139, 0.14)',
            border: `1px solid ${isRunning ? 'rgba(16, 185, 129, 0.35)' : borderColor}`,
            color: isRunning ? '#10b981' : 'text.secondary',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Bot size={22} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap gap={1}>
            <Typography
              variant="h5"
              fontWeight={700}
              fontFamily="Prompt"
              sx={{ fontSize: { xs: '1.15rem', sm: '1.35rem' }, lineHeight: 1.25 }}
            >
              บอทเทรดจำลอง (Paper Bot)
            </Typography>
            <Stack
              direction="row"
              alignItems="center"
              spacing={0.7}
              sx={{
                px: 1.1,
                py: 0.3,
                borderRadius: '999px',
                backgroundColor: isRunning ? 'rgba(16, 185, 129, 0.14)' : 'rgba(148, 163, 184, 0.12)',
                border: `1px solid ${isRunning ? 'rgba(16, 185, 129, 0.35)' : borderColor}`,
              }}
            >
              <Box
                sx={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  backgroundColor: isRunning ? '#10b981' : '#94a3b8',
                  boxShadow: isRunning ? '0 0 8px #10b981' : 'none',
                }}
              />
              <Typography
                variant="caption"
                sx={{
                  fontFamily: 'Prompt',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: isRunning ? '#10b981' : 'text.secondary',
                  lineHeight: 1,
                }}
              >
                {isRunning ? 'กำลังทำงาน (Active)' : 'ปิดอยู่ (Stopped)'}
              </Typography>
            </Stack>
            {(isRemoteSyncConnected || !isLocalHost) && (
              <Stack
                direction="row"
                alignItems="center"
                spacing={0.6}
                sx={{
                  px: 1.05,
                  py: 0.3,
                  borderRadius: '999px',
                  backgroundColor: !isLocalHost
                    ? isPrimaryRunnerOnline
                      ? 'rgba(56, 189, 248, 0.14)'
                      : 'rgba(239, 68, 68, 0.14)'
                    : isRemoteMode
                      ? 'rgba(56, 189, 248, 0.14)'
                      : 'rgba(139, 92, 246, 0.14)',
                  border: `1px solid ${
                    !isLocalHost
                      ? isPrimaryRunnerOnline
                        ? 'rgba(56, 189, 248, 0.35)'
                        : 'rgba(239, 68, 68, 0.4)'
                      : isRemoteMode
                        ? 'rgba(56, 189, 248, 0.35)'
                        : 'rgba(139, 92, 246, 0.35)'
                  }`,
                }}
              >
                {!isLocalHost || isRemoteMode ? (
                  <Smartphone size={12} color={!isLocalHost && !isPrimaryRunnerOnline ? '#f87171' : '#38bdf8'} />
                ) : (
                  <Monitor size={12} color="#a78bfa" />
                )}
                <Typography
                  variant="caption"
                  sx={{
                    fontFamily: 'Prompt',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    color: !isLocalHost
                      ? isPrimaryRunnerOnline
                        ? '#38bdf8'
                        : '#f87171'
                      : isRemoteMode
                        ? '#38bdf8'
                        : '#a78bfa',
                    lineHeight: 1,
                  }}
                >
                  {!isLocalHost
                    ? isPrimaryRunnerOnline
                      ? `โหมดรีโมต (${remoteRunnerLabel || 'Localhost'} ออนไลน์)`
                      : 'เครื่องหลัก (Localhost) ออฟไลน์'
                    : isRemoteMode
                      ? `โหมดรีโมต (คุม ${remoteRunnerLabel || 'เครื่องหลัก'})`
                      : `เครื่องหลัก Localhost (${currentDeviceLabel})`}
                </Typography>
              </Stack>
            )}
            {isLocalHost && isRunning && mqttConnected && (
              <Tooltip title="กำลังรับราคาสดระดับเสี้ยววินาทีผ่าน Webull TH MQTT Streaming (ไม่เปลือง REST Rate Limit)" arrow>
                <Stack
                  direction="row"
                  alignItems="center"
                  spacing={0.5}
                  sx={{
                    px: 1.0,
                    py: 0.3,
                    borderRadius: '999px',
                    backgroundColor: 'rgba(16, 185, 129, 0.14)',
                    border: '1px solid rgba(16, 185, 129, 0.38)',
                  }}
                >
                  <Radio size={12} color="#10b981" />
                  <Typography
                    variant="caption"
                    sx={{
                      fontFamily: 'Prompt',
                      fontSize: '0.69rem',
                      fontWeight: 700,
                      color: '#10b981',
                      lineHeight: 1,
                    }}
                  >
                    MQTT สด (เสี้ยววินาที)
                  </Typography>
                </Stack>
              </Tooltip>
            )}
          </Stack>
          <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ display: 'block', mt: 0.25 }}>
            จำลองการเทรดทั้งตลาดอิงราคาจริงจาก Webull OpenAPI
            {lastScanTime ? ` · สแกนล่าสุด ${lastScanTime}` : ' · ค่าเริ่มต้นปิดอยู่ กดเปิดเพื่อเริ่มทำงาน'}
          </Typography>
        </Box>
      </Stack>

      {/* ขวา: เลือกพอร์ต + รีเซ็ต + ปุ่มเปิด/ปิดบอท */}
      <Stack
        direction="row"
        flexWrap="wrap"
        useFlexGap
        gap={1}
        alignItems="center"
        justifyContent={{ xs: 'flex-start', lg: 'flex-end' }}
      >
        {/* เลือกพอร์ตสำหรับจำลอง */}
        <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 210 } }}>
          <Select
            value={selectedPortfolioId}
            onChange={(e) => onSelectPortfolio(e.target.value)}
            disabled={isRunning}
            startAdornment={<Wallet size={15} style={{ marginRight: 8, opacity: 0.7, flexShrink: 0 }} />}
            sx={{
              borderRadius: '10px',
              fontFamily: 'Prompt',
              fontSize: '0.82rem',
              height: 38,
              backgroundColor: isLight ? '#ffffff' : 'rgba(255, 255, 255, 0.03)',
            }}
          >
            <MenuItem value="paper-default" sx={{ fontFamily: 'Prompt', fontSize: '0.84rem' }}>
              พอร์ตจำลองมาตรฐาน ($2,000)
            </MenuItem>
            {portfolios
              .filter((p) => p.id !== 'unassigned')
              .map((p) => (
                <MenuItem key={p.id} value={p.id} sx={{ fontFamily: 'Prompt', fontSize: '0.84rem' }}>
                  อ้างอิงพอร์ต: {p.name}
                </MenuItem>
              ))}
          </Select>
        </FormControl>

        {/* ปุ่มสลับมารันบนเครื่องนี้ (แสดงเฉพาะบน Localhost เท่านั้นตามกฎเครื่องหลัก) */}
        {isLocalHost && isRemoteSyncConnected && isRemoteMode && onClaimRunner && (
          <Button
            variant="outlined"
            color="info"
            size="small"
            startIcon={<Monitor size={14} />}
            onClick={onClaimRunner}
            sx={{
              ...flatBtnSx,
              px: 1.4,
            }}
          >
            สลับมารันเครื่องนี้
          </Button>
        )}

        {/* ปุ่มเปิดคู่มือการทำงานของบอทในแท็บใหม่ */}
        <Tooltip title="เปิดคู่มือการทำงานและเคสตัวอย่างของบอท (แท็บใหม่)" arrow>
          <Button
            component="a"
            href={PATHS.BOT_MANUAL}
            target="_blank"
            rel="noopener noreferrer"
            variant="outlined"
            color="info"
            size="small"
            startIcon={<BookOpen size={15} />}
            sx={{
              ...flatBtnSx,
              px: 1.4,
            }}
          >
            คู่มือบอท
          </Button>
        </Tooltip>

        {/* ปุ่มรีเซ็ตพอร์ตจำลอง */}
        <Button
          variant="outlined"
          color="inherit"
          size="small"
          startIcon={<RotateCcw size={15} />}
          onClick={onResetPaperAccount}
          disabled={isRunning || isRemoteMode}
          sx={{
            ...flatBtnSx,
            flex: { xs: '1 1 calc(45% - 4px)', sm: 'initial' },
            borderColor,
            color: 'text.secondary',
            '&:hover': {
              borderColor: isLight ? 'rgba(15, 23, 42, 0.3)' : 'rgba(255, 255, 255, 0.25)',
              color: 'text.primary',
              boxShadow: 'none',
              transform: 'none',
            },
          }}
        >
          รีเซ็ตพอร์ต
        </Button>

        {/* ปุ่มเปิด / ปิดบอท (Primary Control / Remote Control) */}
        <Tooltip
          title={
            !isLocalHost && !isPrimaryRunnerOnline
              ? 'เครื่องหลัก (Localhost) ปิดอยู่ — ไม่สามารถสั่งเปิดบอทจากภายนอกได้จนกว่าเครื่องหลักจะกลับมาเปิด'
              : ''
          }
          arrow
        >
          <span>
            <Button
              variant="contained"
              size="small"
              startIcon={<Power size={16} />}
              onClick={onToggleBot}
              disabled={!isLocalHost && !isPrimaryRunnerOnline}
              sx={{
                ...flatBtnSx,
                flex: { xs: '1 1 calc(55% - 4px)', sm: 'initial' },
                minWidth: 155,
                backgroundColor: isRunning ? '#ef4444' : '#10b981',
                color: '#ffffff',
                '&:hover': {
                  backgroundColor: isRunning ? '#dc2626' : '#059669',
                  boxShadow: 'none',
                  transform: 'none',
                },
              }}
            >
              {!isLocalHost
                ? !isPrimaryRunnerOnline
                  ? 'เครื่องหลักดับอยู่'
                  : isRunning
                    ? 'สั่งหยุดบอท (รีโมต)'
                    : 'สั่งเปิดบอท (รีโมต)'
                : isRemoteMode
                  ? isRunning
                    ? 'สั่งหยุดบอท (รีโมต)'
                    : 'สั่งเปิดบอท (รีโมต)'
                  : isRunning
                    ? 'หยุดบอท (Stop)'
                    : 'เปิดบอท (Start)'}
            </Button>
          </span>
        </Tooltip>
      </Stack>
    </Stack>
  );
};

export default BotHeaderBar;

