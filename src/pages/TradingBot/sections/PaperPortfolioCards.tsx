/**
 * Route: /bot
 * Section: PaperPortfolioCards (การ์ดสรุปมูลค่าพอร์ตจำลอง เงินสด กำไร/ขาดทุน Win Rate และแถบความคืบหน้าเป้าหมาย)
 */

import React from 'react';
import {
  Grid,
  Box,
  Stack,
  Typography,
  Chip,
  IconButton,
  LinearProgress,
  Button,
  Tooltip,
  useTheme,
} from '@mui/material';
import { Wallet, DollarSign, TrendingUp, TrendingDown, Award, Edit2, Target } from 'lucide-react';
import GlassCard from '../../../components/GlassCard';
import { formatCurrency } from '../../../utils/stockMath';
import { PaperAccountState } from '../types';

interface PaperPortfolioCardsProps {
  /** ข้อมูลพอร์ตจำลองปัจจุบัน */
  account: PaperAccountState;
  /** อัตราแลกเปลี่ยน THB/USD */
  exchangeRate: number;
  /** จำนวนหุ้นสูงสุดที่อนุญาตให้ถือพร้อมกัน */
  maxOpenPositions: number;
  /** สถานะกำลังทำงานของบอท */
  isRunning: boolean;
  /** ฟังก์ชันเปิดหน้าต่างแก้ไขเงินต้นและเป้าหมาย */
  onEditAccountSettings: () => void;
}

/**
 * แสดงการ์ดสรุปตัวเลขสำคัญของพอร์ตจำลอง 4 ช่อง พร้อมแถบความคืบหน้าเป้าหมายพอร์ต
 * 
 * @param props - ข้อมูลพอร์ตจำลอง อัตราแลกเปลี่ยน โควต้าหุ้น และ Callback เปิดหน้าต่างตั้งค่า
 * @returns JSX Element แถวการ์ดสรุปพอร์ตจำลองและแถบเป้าหมาย
 */
export const PaperPortfolioCards: React.FC<PaperPortfolioCardsProps> = ({
  account,
  exchangeRate,
  maxOpenPositions,
  isRunning,
  onEditAccountSettings,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';

  const positionsMarketValue = account.positions.reduce(
    (sum, pos) => sum + pos.shares * pos.currentPrice,
    0
  );
  const totalEquity = account.availableCash + positionsMarketValue;
  const totalPL = totalEquity - account.initialCash;
  const totalPLPercent = account.initialCash > 0 ? (totalPL / account.initialCash) * 100 : 0;
  const isProfit = totalPL >= 0;

  const closedTrades = account.trades.filter((t) => t.side === 'SELL');
  const winTrades = closedTrades.filter((t) => (t.realizedPL ?? 0) > 0).length;
  const winRate = closedTrades.length > 0 ? (winTrades / closedTrades.length) * 100 : 0;

  // คำนวณความคืบหน้าสู่เป้าหมายพอร์ตจำลอง
  const targetEquity = account.targetEquity || Math.max(account.initialCash * 2, 5000);
  const remainingToGoal = Math.max(0, targetEquity - totalEquity);
  const progressRaw =
    targetEquity > account.initialCash
      ? ((totalEquity - account.initialCash) / (targetEquity - account.initialCash)) * 100
      : totalEquity >= targetEquity
      ? 100
      : 0;
  const progressClamped = Math.max(0, Math.min(100, progressRaw));
  const isGoalReached = totalEquity >= targetEquity && targetEquity > 0;

  return (
    <Box mb={3}>
      <Grid container spacing={2} mb={2}>
        {/* 1. มูลค่าพอร์ตจำลองรวม */}
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <GlassCard sx={{ p: 2.25, height: '100%', borderRadius: '14px' }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" fontSize="0.78rem">
                มูลค่าพอร์ตจำลองรวม
              </Typography>
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <Tooltip title={isRunning ? 'หยุดบอทก่อนเพื่อแก้ไขเงินต้น/เป้าหมาย' : 'แก้ไขเงินต้นและเป้าหมาย'}>
                  <span>
                    <IconButton
                      size="small"
                      disabled={isRunning}
                      onClick={onEditAccountSettings}
                      sx={{ p: 0.4, opacity: 0.7, '&:hover': { opacity: 1, color: '#10b981' } }}
                    >
                      <Edit2 size={14} />
                    </IconButton>
                  </span>
                </Tooltip>
                <Wallet size={16} color="#10b981" />
              </Stack>
            </Stack>
            <Typography variant="h5" fontWeight={700} fontFamily="Prompt">
              {formatCurrency(totalEquity, 'USD', false)}
            </Typography>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ opacity: 0.78 }}>
              ต้นทุน {formatCurrency(account.initialCash, 'USD', false)} (≈ {formatCurrency(totalEquity * exchangeRate, 'THB', false)})
            </Typography>
          </GlassCard>
        </Grid>

        {/* 2. เงินสดพร้อมเทรด */}
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <GlassCard sx={{ p: 2.25, height: '100%', borderRadius: '14px' }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" fontSize="0.78rem">
                เงินสดพร้อมเทรด (Cash)
              </Typography>
              <DollarSign size={16} color="#38bdf8" />
            </Stack>
            <Typography variant="h5" fontWeight={700} fontFamily="Prompt" color="info.main">
              {formatCurrency(account.availableCash, 'USD', false)}
            </Typography>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ opacity: 0.78 }}>
              มูลค่าหุ้นที่ถืออยู่ {formatCurrency(positionsMarketValue, 'USD', false)}
            </Typography>
          </GlassCard>
        </Grid>

        {/* 3. กำไร / ขาดทุนสุทธิ */}
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <GlassCard sx={{ p: 2.25, height: '100%', borderRadius: '14px' }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" fontSize="0.78rem">
                กำไร / ขาดทุนสุทธิ (Net P/L)
              </Typography>
              <Chip
                size="small"
                icon={isProfit ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                label={`${isProfit ? '+' : ''}${totalPLPercent.toFixed(2)}%`}
                color={isProfit ? 'success' : 'error'}
                sx={{ height: 22, fontSize: '0.72rem', fontWeight: 700, fontFamily: 'Prompt' }}
              />
            </Stack>
            <Typography
              variant="h5"
              fontWeight={700}
              fontFamily="Prompt"
              color={isProfit ? 'success.main' : 'error.main'}
            >
              {isProfit ? '+' : ''}
              {formatCurrency(totalPL, 'USD', false)}
            </Typography>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ opacity: 0.78 }}>
              ≈ {isProfit ? '+' : ''}
              {formatCurrency(totalPL * exchangeRate, 'THB', false)}
            </Typography>
          </GlassCard>
        </Grid>

        {/* 4. สถิติบอท & หุ้นที่ถือ */}
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <GlassCard sx={{ p: 2.25, height: '100%', borderRadius: '14px' }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" fontSize="0.78rem">
                Win Rate &amp; โควต้าหุ้น
              </Typography>
              <Award size={16} color="#f59e0b" />
            </Stack>
            <Stack direction="row" alignItems="baseline" spacing={1}>
              <Typography variant="h5" fontWeight={700} fontFamily="Prompt">
                {winRate.toFixed(0)}%
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                ({winTrades}/{closedTrades.length} ไม้ปิด)
              </Typography>
            </Stack>
            <Box mt={0.25}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ opacity: 0.78 }}>
                ถือครองอยู่ {account.positions.length} / {maxOpenPositions} ตัว
              </Typography>
            </Box>
          </GlassCard>
        </Grid>
      </Grid>

      {/* แถบเป้าหมายพอร์ตจำลอง (Goal Progress Bar) */}
      <GlassCard
        sx={{
          px: { xs: 2, sm: 2.5 },
          py: 1.75,
          borderRadius: '14px',
          border: `1px solid ${isGoalReached ? 'rgba(16, 185, 129, 0.4)' : borderColor}`,
        }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          alignItems={{ xs: 'stretch', sm: 'center' }}
          justifyContent="space-between"
          gap={1.25}
          mb={1.25}
        >
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Target size={17} color="#10b981" />
            <Typography variant="body2" fontWeight={700} fontFamily="Prompt" sx={{ fontSize: '0.86rem' }}>
              เป้าหมายพอร์ตจำลอง: {formatCurrency(targetEquity, 'USD', false)}
            </Typography>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
              (≈ {formatCurrency(targetEquity * exchangeRate, 'THB', false)})
            </Typography>
            <Chip
              size="small"
              label={isGoalReached ? 'บรรลุเป้าหมายแล้ว!' : `ความคืบหน้า ${progressClamped.toFixed(1)}%`}
              color={isGoalReached ? 'success' : 'default'}
              sx={{
                height: 22,
                fontFamily: 'Prompt',
                fontSize: '0.72rem',
                fontWeight: 700,
                borderRadius: '8px',
              }}
            />
          </Stack>

          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1.5}>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.76rem' }}>
              {isGoalReached
                ? `เกินเป้า +${formatCurrency(totalEquity - targetEquity, 'USD', false)}`
                : `เหลืออีก ${formatCurrency(remainingToGoal, 'USD', false)}`}
            </Typography>
            <Button
              size="small"
              variant="outlined"
              disabled={isRunning}
              startIcon={<Edit2 size={13} />}
              onClick={onEditAccountSettings}
              sx={{
                borderRadius: '8px',
                fontFamily: 'Prompt',
                fontSize: '0.74rem',
                fontWeight: 600,
                textTransform: 'none',
                whiteSpace: 'nowrap',
                py: 0.35,
                px: 1.25,
                borderColor,
                color: 'text.primary',
                boxShadow: 'none',
                '&:hover': { borderColor: '#10b981', color: '#10b981', boxShadow: 'none', transform: 'none' },
              }}
            >
              ตั้งเงินต้น / เป้าหมาย
            </Button>
          </Stack>
        </Stack>

        <LinearProgress
          variant="determinate"
          value={progressClamped}
          sx={{
            height: 7,
            borderRadius: '999px',
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)',
            '& .MuiLinearProgress-bar': {
              borderRadius: '999px',
              background: 'linear-gradient(90deg, #10b981 0%, #34d399 100%)',
            },
          }}
        />
      </GlassCard>
    </Box>
  );
};

export default PaperPortfolioCards;
