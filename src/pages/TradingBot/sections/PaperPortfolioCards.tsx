/**
 * Route: /bot
 * Section: PaperPortfolioCards (การ์ดสรุปมูลค่าพอร์ตจำลอง เงินสด กำไร/ขาดทุน และสถิติ Win Rate)
 */

import React from 'react';
import { Grid, Box, Stack, Typography, Chip } from '@mui/material';
import { Wallet, DollarSign, TrendingUp, TrendingDown, Award } from 'lucide-react';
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
}

/**
 * แสดงการ์ดสรุปตัวเลขสำคัญของพอร์ตจำลอง 4 ช่อง
 * 
 * @param props - ข้อมูลพอร์ตจำลอง อัตราแลกเปลี่ยน และโควต้าหุ้นสูงสุด
 * @returns JSX Element แถวการ์ดสรุปพอร์ตจำลอง
 */
export const PaperPortfolioCards: React.FC<PaperPortfolioCardsProps> = ({
  account,
  exchangeRate,
  maxOpenPositions,
}) => {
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

  return (
    <Grid container spacing={2} mb={3}>
      {/* 1. มูลค่าพอร์ตจำลองรวม */}
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <GlassCard sx={{ p: 2.25, height: '100%', borderRadius: '14px' }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt" fontSize="0.78rem">
              มูลค่าพอร์ตจำลองรวม
            </Typography>
            <Wallet size={16} color="#10b981" />
          </Stack>
          <Typography variant="h5" fontWeight={700} fontFamily="Prompt">
            {formatCurrency(totalEquity, 'USD', false)}
          </Typography>
          <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ opacity: 0.78 }}>
            ≈ {formatCurrency(totalEquity * exchangeRate, 'THB', false)} (ต้นทุน {formatCurrency(account.initialCash, 'USD', false)})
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
  );
};

export default PaperPortfolioCards;

