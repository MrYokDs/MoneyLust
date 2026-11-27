/**
 * Route: /portfolio/:id
 * Section: PortfolioGrowthPlanCard (การ์ดแสดงแผนการลงทุนทบต้นที่เชื่อมโยงกับพอร์ต พร้อมความคืบหน้าและปุ่มเปิดดูแผนเต็ม)
 */

import React from 'react';
import {
  Box,
  Typography,
  Stack,
  Button,
  Grid,
  LinearProgress,
  Chip,
} from '@mui/material';
import {
  Target,
  ArrowRight,
  Sparkles,
  Award,
  Zap,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Calendar,
  Edit2,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import GlassCard from '../../../components/GlassCard';
import { Portfolio } from '../../../types';
import { useAppDispatch } from '../../../store';
import {
  updatePortfolioGrowthPlanRecovery,
  resetPortfolioGrowthPlanRecovery,
} from '../../../store/stockPlannerSlice';
import {
  calculateDailyGrowthPlan,
  findPortfolioBenchmarkPosition,
} from '../../../utils/growthPlanMath';

interface PortfolioGrowthPlanCardProps {
  portfolio: Portfolio;
  currentPortfolioValue: number;
  exchangeRate: number;
  firstTradeDate?: string;
  onOpenPlan: () => void;
  onDeletePlan: () => void;
  onEditFirstTradeDate?: () => void;
}

/**
 * คอมโพเนนต์แสดงผลแผนการลงทุนทบต้นที่เชื่อมโยงกับพอร์ตโฟลิโอปัจจุบัน
 * ช่วยให้นักลงทุนสามารถตรวจสอบสถานะเทียบกับเป้าหมาย และกดไปดูตารางรายวันได้โดยตรง
 * 
 * @param props - คุณสมบัติของคอมโพเนนต์
 * @returns JSX Element สำหรับแสดงแผนการเติบโตในหน้าพอร์ต
 */
export const PortfolioGrowthPlanCard: React.FC<PortfolioGrowthPlanCardProps> = ({
  portfolio,
  currentPortfolioValue,
  firstTradeDate,
  onOpenPlan,
  onDeletePlan,
  onEditFirstTradeDate,
}) => {
  const growthPlan = portfolio.growthPlan;

  // กรณีพอร์ตนี้ยังไม่ได้สร้างแผนการลงทุนทบต้น
  if (!growthPlan) {
    if (portfolio.id === 'unassigned') return null;

    return (
      <GlassCard
        sx={{
          p: 2.5,
          mb: 4,
          border: '1px dashed rgba(16, 185, 129, 0.35)',
          bgcolor: (theme) =>
            theme.palette.mode === 'light'
              ? 'rgba(16, 185, 129, 0.03)'
              : 'rgba(16, 185, 129, 0.05)',
        }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={2}
        >
          <Stack direction="row" alignItems="center" spacing={1.5}>
            <Box
              sx={{
                p: 1,
                borderRadius: 2,
                bgcolor: 'rgba(16, 185, 129, 0.15)',
                color: 'primary.main',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <Target size={20} />
            </Box>
            <Box>
              <Typography variant="subtitle1" fontWeight="bold" fontFamily="Prompt">
                ยังไม่มีแผนการลงทุนทบต้นสำหรับพอร์ตนี้
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                สร้างแผนจำลองการเติบโตรายวัน กำหนดเป้าหมาย และติดตามเทียบเคียงแบบอัตโนมัติ
              </Typography>
            </Box>
          </Stack>

          <Button
            variant="contained"
            color="primary"
            size="small"
            startIcon={<Sparkles size={14} />}
            onClick={onOpenPlan}
            sx={{
              fontFamily: 'Prompt',
              borderRadius: 2,
              px: 2,
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)',
            }}
          >
            สร้างแผนการลงทุนให้พอร์ตนี้
          </Button>
        </Stack>
      </GlassCard>
    );
  }

  const dispatch = useAppDispatch();

  // บันทึกจุดต่ำสุดของพอร์ต (Drawdown / บันทึกข้อผิดพลาด) อัตโนมัติเมื่อพอร์ตขาดทุนต่ำกว่าทุน เพื่อคงประวัติช่วงฟื้นทุนไว้
  React.useEffect(() => {
    if (
      portfolio.id &&
      portfolio.id !== 'unassigned' &&
      growthPlan &&
      currentPortfolioValue > 0 &&
      currentPortfolioValue < growthPlan.initialCapital
    ) {
      const currentMin = growthPlan.recoveryStartCapital;
      if (currentMin === undefined || currentPortfolioValue < currentMin) {
        dispatch(
          updatePortfolioGrowthPlanRecovery({
            id: portfolio.id,
            currentPortfolioValue,
          })
        );
      }
    }
  }, [portfolio.id, growthPlan, currentPortfolioValue, dispatch]);

  // คำนวณตารางรายวันและ Benchmark ของแผนที่เชื่อมโยง (รองรับช่วงฟื้นทุนหากมูลค่าพอร์ตจริงต่ำกว่าทุนเริ่มต้น)
  const dailyItems = calculateDailyGrowthPlan(growthPlan, 1000, currentPortfolioValue);
  const benchmark = findPortfolioBenchmarkPosition(
    currentPortfolioValue,
    growthPlan.initialCapital,
    growthPlan.targetAmount,
    dailyItems,
    firstTradeDate,
    growthPlan.currency
  );

  const currencySymbol = growthPlan.currency === 'USD' ? '$' : '฿';
  const totalDays = dailyItems.length;

  const formatMoney = (val: number): string => {
    const isNegative = val < 0;
    const absVal = Math.abs(val);
    const formatted = `${currencySymbol}${absVal.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
    return isNegative ? `-${formatted}` : formatted;
  };

  const renderStatusBadge = (bench?: typeof benchmark): React.ReactElement | null => {
    if (!bench) return null;
    const { status } = bench;

    switch (status) {
      case 'achieved':
        return (
          <Chip
            icon={<Award size={13} />}
            label="บรรลุเป้าหมายแล้ว"
            color="success"
            size="small"
            sx={{ fontWeight: 'bold', fontFamily: 'Prompt' }}
          />
        );
      case 'ahead':
        return (
          <Chip
            icon={<Zap size={13} />}
            label="เร็วกว่าแผน"
            color="success"
            size="small"
            variant="outlined"
            sx={{ fontWeight: 'bold', fontFamily: 'Prompt' }}
          />
        );
      case 'behind':
        return (
          <Chip
            icon={<AlertTriangle size={13} />}
            label={bench.isInRecovery ? `ช่วงฟื้นทุน (+${bench.recoveryDays} วัน)` : "ช้ากว่าแผน"}
            color="warning"
            size="small"
            variant="outlined"
            sx={{ fontWeight: 'bold', fontFamily: 'Prompt' }}
          />
        );
      default:
        return (
          <Chip
            icon={<CheckCircle2 size={13} />}
            label="เดินหน้าตามแผน"
            color="primary"
            size="small"
            variant="outlined"
            sx={{ fontWeight: 'bold', fontFamily: 'Prompt' }}
          />
        );
    }
  };

  return (
    <GlassCard
      sx={{
        p: { xs: 2, sm: 2.5 },
        mb: 3.5,
        borderRadius: '16px',
        overflow: 'hidden',
        background: (theme) =>
          theme.palette.mode === 'light'
            ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.06) 0%, rgba(6, 182, 212, 0.04) 100%)'
            : 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(6, 182, 212, 0.04) 100%)',
        border: '1px solid rgba(16, 185, 129, 0.22)',
      }}
    >
      <Stack spacing={2.25}>
        {/* แถบหัวข้อและปุ่มดำเนินการ (จัดวาง 2 ฝั่งบนจอใหญ่ / 2 แถวเรียบร้อยบนแท็บเล็ตและมือถือ ไม่ล้นขอบ) */}
        <Stack
          direction={{ xs: 'column', lg: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'stretch', lg: 'center' }}
          gap={1.75}
        >
          {/* ซ้าย: ไอคอน + ชื่อแผน + Badge สถานะ + เป้าหมาย */}
          <Stack direction="row" alignItems="flex-start" spacing={1.5} sx={{ minWidth: 0, flex: 1 }}>
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #10b981 0%, #06b6d4 100%)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                mt: 0.2,
              }}
            >
              <Target size={19} />
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap gap={1} mb={0.35}>
                <Typography
                  variant="subtitle1"
                  fontWeight={700}
                  fontFamily="Prompt"
                  sx={{ fontSize: { xs: '0.98rem', sm: '1.1rem' }, lineHeight: 1.3 }}
                >
                  แผนการเติบโตของพอร์ต (Linked Growth Plan)
                </Typography>
                {renderStatusBadge(benchmark)}
              </Stack>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ display: 'block' }}>
                เป้าหมาย {formatMoney(growthPlan.targetAmount)} (+{growthPlan.dailyReturnPercent}% / วัน)
              </Typography>
            </Box>
          </Stack>

          {/* ขวา: ปุ่มจัดการแผน (รองรับ wrap ไม่ล้นขอบการ์ดและไม่เด้ง) */}
          <Stack
            direction="row"
            flexWrap="wrap"
            useFlexGap
            gap={1}
            alignItems="center"
            justifyContent={{ xs: 'flex-start', lg: 'flex-end' }}
            sx={{ flexShrink: 0 }}
          >
            {growthPlan.recoveryStartCapital !== undefined && (
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<RotateCcw size={13} />}
                onClick={() => dispatch(resetPortfolioGrowthPlanRecovery(portfolio.id))}
                sx={{
                  fontFamily: 'Prompt',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  textTransform: 'none',
                  borderRadius: '10px',
                  minHeight: 34,
                  px: 1.5,
                  whiteSpace: 'nowrap',
                  flex: { xs: '1 1 calc(50% - 4px)', sm: 'initial' },
                  borderColor: 'rgba(148, 163, 184, 0.3)',
                  opacity: 0.85,
                  boxShadow: 'none',
                  '&:hover': { opacity: 1, boxShadow: 'none', transform: 'none' },
                }}
              >
                รีเซ็ตช่วงฟื้นทุน
              </Button>
            )}

            <Button
              variant="outlined"
              color="error"
              size="small"
              startIcon={<Trash2 size={13} />}
              onClick={onDeletePlan}
              sx={{
                fontFamily: 'Prompt',
                fontSize: '0.76rem',
                fontWeight: 600,
                textTransform: 'none',
                borderRadius: '10px',
                minHeight: 34,
                px: 1.5,
                whiteSpace: 'nowrap',
                flex: { xs: '1 1 calc(50% - 4px)', sm: 'initial' },
                borderColor: 'rgba(239, 68, 68, 0.35)',
                boxShadow: 'none',
                '&:hover': { boxShadow: 'none', transform: 'none' },
              }}
            >
              ยกเลิกแผนนี้
            </Button>

            <Button
              variant="contained"
              size="small"
              endIcon={<ArrowRight size={14} />}
              onClick={onOpenPlan}
              sx={{
                fontFamily: 'Prompt',
                fontSize: '0.78rem',
                fontWeight: 600,
                textTransform: 'none',
                borderRadius: '10px',
                minHeight: 34,
                px: 1.75,
                whiteSpace: 'nowrap',
                flex: { xs: '1 1 100%', sm: 'initial' },
                backgroundColor: '#10b981',
                color: '#ffffff',
                boxShadow: 'none',
                '&:hover': { backgroundColor: '#059669', boxShadow: 'none', transform: 'none' },
              }}
            >
              ดูแผนและตารางรายวัน
            </Button>
          </Stack>
        </Stack>

        {/* สถิติตำแหน่งปัจจุบันและ Progress Bar */}
        {benchmark && (
          <Box
            sx={{
              p: 2,
              borderRadius: 2.5,
              bgcolor: (theme) =>
                theme.palette.mode === 'light' ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.25)',
              border: (theme) =>
                theme.palette.mode === 'light'
                  ? '1px solid rgba(0,0,0,0.06)'
                  : '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <Grid container spacing={2} alignItems="flex-start">
              <Grid size={{ xs: 6, sm: 3 }}>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                  ตำแหน่งปัจจุบัน
                </Typography>
                <Typography variant="h6" fontWeight="900" color={benchmark.isInRecovery ? "warning.main" : "info.main"} fontFamily="Prompt">
                  {benchmark.isInRecovery ? (
                    <>
                      <span>{benchmark.matchedDayLabel || `ฟื้นทุน Day ${benchmark.matchedRecoveryDay || 1}`}</span>{' '}
                      <span style={{ fontSize: '0.75rem', color: '#888' }}>
                        (ขยายเป็น {totalDays} วัน)
                      </span>
                    </>
                  ) : (
                    <>
                      {benchmark.matchedDayLabel || `Day ${benchmark.normalMatchedDay || benchmark.matchedDay}`}{' '}
                      {!benchmark.hasRecoveryHistory && (
                        <span style={{ fontSize: '0.8rem', color: '#888' }}>/ {totalDays} วัน</span>
                      )}
                      {benchmark.hasRecoveryHistory && (
                        <span style={{ fontSize: '0.75rem', color: '#888' }}>(รวมฟื้นทุน {totalDays} วัน)</span>
                      )}
                    </>
                  )}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{
                    display: 'block',
                    mt: 0.5,
                    fontFamily: 'Prompt',
                    fontSize: '0.72rem',
                    color: benchmark.isInRecovery ? 'warning.main' : (benchmark.daysBehind > 0 ? 'warning.main' : benchmark.daysBehind < 0 ? 'success.main' : 'text.secondary'),
                    fontWeight: benchmark.isInRecovery || benchmark.daysBehind !== 0 ? 'bold' : 'normal',
                  }}
                >
                  {benchmark.isInRecovery
                    ? `ขาดทุนต่ำกว่าทุน (ฟื้นตัวเหลืออีก ${Math.max(0, (benchmark.recoveryDays || 0) - (benchmark.matchedRecoveryDay || 1) + 1)} วัน)`
                    : (benchmark.daysBehind > 0
                    ? `ควรอยู่ Day ${benchmark.expectedDay} (ช้าไป ${benchmark.daysBehind} วัน)`
                    : benchmark.daysBehind < 0
                    ? `ควรอยู่ Day ${benchmark.expectedDay} (เร็วกว่า ${Math.abs(benchmark.daysBehind)} วัน)`
                    : `ตรงตามวันของแผน (Day ${benchmark.expectedDay})`)}
                </Typography>
              </Grid>

              <Grid size={{ xs: 6, sm: 3 }}>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                  ความคืบหน้าจริง
                </Typography>
                <Typography variant="h6" fontWeight="900" color="primary.main" fontFamily="Prompt">
                  {benchmark.progressPercent.toFixed(1)}%
                </Typography>
                <Typography
                  variant="caption"
                  sx={{
                    display: 'block',
                    mt: 0.5,
                    fontFamily: 'Prompt',
                    fontSize: '0.72rem',
                    color: benchmark.progressBehindPercent > 0 ? 'warning.main' : benchmark.progressBehindPercent < 0 ? 'success.main' : 'text.secondary',
                    fontWeight: Math.abs(benchmark.progressBehindPercent) >= 0.1 ? 'bold' : 'normal',
                  }}
                >
                  {benchmark.progressBehindPercent > 0
                    ? `ความคืบหน้าช้าไป ${benchmark.progressBehindPercent.toFixed(1)}%`
                    : benchmark.progressBehindPercent < 0
                    ? `เร็วกว่าเป้าหมาย +${Math.abs(benchmark.progressBehindPercent).toFixed(1)}%`
                    : `ตรงตามเป้าหมายของวัน`}
                </Typography>
              </Grid>

              <Grid size={{ xs: 6, sm: 3 }}>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                  ระยะเวลาที่เหลือ
                </Typography>
                <Stack direction="row" alignItems="center" spacing={0.5}>
                  <Clock size={16} color="#f59e0b" />
                  <Typography variant="h6" fontWeight="bold" fontFamily="Prompt">
                    อีก {benchmark.remainingDays} วัน
                  </Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, fontFamily: 'Prompt', fontSize: '0.72rem' }}>
                  เทรดมาแล้ว {benchmark.elapsedTradingDays} วันทำการ
                </Typography>
              </Grid>

              <Grid size={{ xs: 6, sm: 3 }}>
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                  มูลค่าเป้าหมาย
                </Typography>
                <Typography variant="h6" fontWeight="bold" color="text.primary" fontFamily="Prompt">
                  {formatMoney(growthPlan.targetAmount)}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, fontFamily: 'Prompt', fontSize: '0.72rem' }}>
                  เป้าหมายตามแผนวันนี้: {formatMoney(benchmark.expectedBalance)}
                </Typography>
              </Grid>

              {/* Progress bar เต็มความกว้าง */}
              <Grid size={{ xs: 12 }}>
                <LinearProgress
                  variant="determinate"
                  value={benchmark.progressPercent}
                  sx={{
                    height: 8,
                    borderRadius: 4,
                    bgcolor: (theme) =>
                      theme.palette.mode === 'light'
                        ? 'rgba(0,0,0,0.06)'
                        : 'rgba(255,255,255,0.08)',
                    '& .MuiLinearProgress-bar': {
                      borderRadius: 4,
                      background: 'linear-gradient(90deg, #10b981, #06b6d4)',
                    },
                  }}
                />
              </Grid>

              {/* แถบสรุปข้อความภาษาไทย */}
              {benchmark.summaryText && (
                <Grid size={{ xs: 12 }}>
                  <Box
                    sx={{
                      p: 1.2,
                      px: 1.8,
                      borderRadius: 2,
                      bgcolor:
                        benchmark.status === 'behind'
                          ? 'rgba(245, 158, 11, 0.08)'
                          : benchmark.status === 'ahead' || benchmark.status === 'achieved'
                          ? 'rgba(16, 185, 129, 0.08)'
                          : 'rgba(59, 130, 246, 0.08)',
                      border: `1px solid ${
                        benchmark.status === 'behind'
                          ? 'rgba(245, 158, 11, 0.25)'
                          : benchmark.status === 'ahead' || benchmark.status === 'achieved'
                          ? 'rgba(16, 185, 129, 0.25)'
                          : 'rgba(59, 130, 246, 0.25)'
                      }`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 1,
                    }}
                  >
                    <Stack direction="row" alignItems="center" spacing={1}>
                      {benchmark.status === 'behind' ? (
                        <AlertTriangle size={15} color="#f59e0b" />
                      ) : benchmark.status === 'achieved' ? (
                        <Award size={15} color="#10b981" />
                      ) : (
                        <Zap size={15} color="#10b981" />
                      )}
                      <Typography variant="caption" fontWeight="bold" fontFamily="Prompt">
                        สรุปสถานะ: {benchmark.summaryText}
                      </Typography>
                    </Stack>
                    <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
                      <Stack direction="row" alignItems="center" spacing={0.6}>
                        <Calendar size={13} color="#10b981" />
                        <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.72rem' }}>
                          วันเริ่มเทรดแรก:{' '}
                          <strong style={{ color: portfolio.firstTradeDate ? '#10b981' : 'inherit' }}>
                            {benchmark.firstTradeDate ? new Date(benchmark.firstTradeDate).toLocaleDateString('th-TH') : '-'}
                          </strong>{' '}
                          <span style={{ fontSize: '0.65rem', opacity: 0.85 }}>
                            {portfolio.firstTradeDate ? '(กำหนดเอง)' : '(คำนวณอัตโนมัติ)'}
                          </span>
                        </Typography>
                      </Stack>
                      {onEditFirstTradeDate && portfolio.id !== 'unassigned' && (
                        <Button
                          size="small"
                          onClick={onEditFirstTradeDate}
                          startIcon={<Edit2 size={11} />}
                          sx={{
                            py: 0.2,
                            px: 1,
                            minWidth: 0,
                            fontSize: '0.68rem',
                            fontFamily: 'Prompt',
                            borderRadius: 1.5,
                            textTransform: 'none',
                            color: 'primary.main',
                            bgcolor: 'rgba(16, 185, 129, 0.12)',
                            '&:hover': { bgcolor: 'rgba(16, 185, 129, 0.22)' },
                          }}
                        >
                          แก้ไขวัน
                        </Button>
                      )}
                    </Stack>
                  </Box>
                </Grid>
              )}
            </Grid>
          </Box>
        )}
      </Stack>
    </GlassCard>
  );
};

export default PortfolioGrowthPlanCard;
