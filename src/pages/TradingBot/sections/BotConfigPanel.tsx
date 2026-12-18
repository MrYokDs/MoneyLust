/**
 * Route: /bot
 * Section: BotConfigPanel (แผงตั้งค่ากลยุทธ์บอท: Top 10 Gainers, เวลาตามโน้ต, กำไรต่อไม้ + Auto SL, เพดาน 1% Market Cap, แบ่งไม้ Dynamic)
 */

import React, { useMemo } from 'react';
import {
  Box,
  Grid,
  Stack,
  Typography,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Switch,
  FormControlLabel,
  Divider,
  Button,
  Chip,
  Tooltip,
  useTheme,
} from '@mui/material';
import { SlidersHorizontal, Zap, Layers, ShieldCheck, RotateCcw, Clock } from 'lucide-react';
import GlassCard from '../../../components/GlassCard';
import { calculateStopLossLevels } from '../../../utils/stockMath';
import { getUsMarketSeasonInfo, getUsMarket23hSessionStatus } from '../../../utils/usMarketTime';
import { BotConfig, BotScanPeriod, BotStrategyMode } from '../types';

interface BotConfigPanelProps {
  /** ค่าตั้งค่าบอทปัจจุบัน */
  config: BotConfig;
  /** มูลค่าพอร์ตจำลองรวมปัจจุบัน (USD) ใช้คำนวณงบต่อตัวอัตโนมัติ */
  totalEquity: number;
  /** ฟังก์ชันอัปเดตค่าตั้งค่าบางฟิลด์ */
  onChangeConfig: <K extends keyof BotConfig>(key: K, value: BotConfig[K]) => void;
  /** ฟังก์ชันรีเซ็ตค่าตั้งค่าเป็นค่าเริ่มต้น */
  onResetConfig: () => void;
  /** สถานะกำลังทำงาน (ล็อกการแก้ค่าระหว่างรันเพื่อความปลอดภัย) */
  isRunning: boolean;
}

/**
 * แผงตั้งค่าเงื่อนไขและกลยุทธ์ของบอทเทรดจำลอง
 * 
 * @param props - ค่าตั้งค่า มูลค่าพอร์ต ฟังก์ชันเปลี่ยนแปลง และสถานะบอท
 * @returns JSX Element แผงตั้งค่ากลยุทธ์บอท
 */
export const BotConfigPanel: React.FC<BotConfigPanelProps> = ({
  config,
  totalEquity,
  onChangeConfig,
  onResetConfig,
  isRunning,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const seasonInfo = useMemo(() => getUsMarketSeasonInfo(), []);
  const liveSessionStatus = getUsMarket23hSessionStatus();
  const shortSessionLabelMap: Record<typeof liveSessionStatus.session, string> = {
    PRE_MARKET: 'Pre-Market',
    REGULAR: 'ตลาดปกติ (1D)',
    AFTER_HOURS: 'After-Hours',
    OVERNIGHT: 'พักช่วง Overnight',
    DAILY_PAUSE: 'พักระบบตลาด',
    WEEKEND: 'ตลาดปิด (ส.–อา.)',
    HOLIDAY: 'วันหยุดตลาด',
  };
  const shortSessionLabel = shortSessionLabelMap[liveSessionStatus.session];
  const autoStopLoss = useMemo(
    () => calculateStopLossLevels(config.takeProfitPercent, 100),
    [config.takeProfitPercent]
  );

  /**
   * แปลงค่าจากช่องกรอกตัวเลขอย่างปลอดภัย
   * 
   * @param raw - สตริงจาก TextField
   * @param fallback - ค่าสำรองหากแปลงไม่ได้
   * @returns ตัวเลขที่ไม่ติดลบ
   */
  const parsePositiveNumber = (raw: string, fallback: number): number => {
    const n = parseFloat(raw);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };

  const strategyOptions: { value: BotStrategyMode; label: string; desc: string; comingSoon?: boolean }[] = [
    { value: 'momentum', label: 'โมเมนตัม', desc: 'เข้าตามหุ้นพุ่ง Volume สูง', comingSoon: true },
    { value: 'grid', label: 'แบ่งไม้ถัว', desc: 'ทยอยซื้อเมื่อราคาย่อเป็นโซน', comingSoon: true },
    { value: 'hybrid', label: 'ผสมผสาน', desc: 'Top 10 + แบ่งไม้ Dynamic' },
  ];

  const noteWindowsSummary = seasonInfo.windows.map((w) => w.timeRange).join(' / ');

  return (
    <GlassCard sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '16px', height: '100%' }}>
      {/* Header */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={2} gap={1}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <SlidersHorizontal size={18} color="#10b981" />
          <Typography variant="subtitle1" fontWeight={700} fontFamily="Prompt">
            ตั้งค่ากลยุทธ์และเงื่อนไขบอท
          </Typography>
        </Stack>
        <Button
          size="small"
          color="inherit"
          startIcon={<RotateCcw size={13} />}
          onClick={onResetConfig}
          disabled={isRunning}
          sx={{
            fontFamily: 'Prompt',
            fontSize: '0.75rem',
            textTransform: 'none',
            borderRadius: '8px',
            opacity: 0.75,
            '&:hover': { opacity: 1, transform: 'none' },
          }}
        >
          ค่าเริ่มต้น
        </Button>
      </Stack>

      <Stack spacing={2.25}>
        {/* 1. โหมดกลยุทธ์หลัก */}
        <Box>
          <Typography variant="caption" fontWeight={700} color="text.secondary" fontFamily="Prompt" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
            <Zap size={14} color="#10b981" /> 1. โหมดกลยุทธ์หลัก (Strategy Mode)
          </Typography>
          <Grid container spacing={1}>
            {strategyOptions.map((opt) => {
              const isDisabled = Boolean(opt.comingSoon);
              const selected = !isDisabled && config.strategyMode === opt.value;
              return (
                <Grid key={opt.value} size={{ xs: 12, sm: 4 }}>
                  <Box
                    onClick={() => !isRunning && !isDisabled && onChangeConfig('strategyMode', opt.value)}
                    aria-disabled={isDisabled || isRunning}
                    sx={{
                      p: 1.15,
                      borderRadius: '10px',
                      border: `1px solid ${selected ? '#10b981' : borderColor}`,
                      backgroundColor: selected ? 'rgba(16, 185, 129, 0.1)' : subtleBg,
                      cursor: isDisabled || isRunning ? 'not-allowed' : 'pointer',
                      opacity: isDisabled ? 0.5 : isRunning && !selected ? 0.55 : 1,
                      userSelect: 'none',
                    }}
                  >
                    <Stack direction="row" alignItems="center" justifyContent="space-between" gap={0.5}>
                      <Typography
                        variant="body2"
                        fontWeight={700}
                        fontFamily="Prompt"
                        sx={{ fontSize: '0.8rem', color: selected ? '#10b981' : 'text.primary' }}
                      >
                        {opt.label}
                      </Typography>
                      {isDisabled && (
                        <Chip
                          label="กำลังพัฒนา"
                          size="small"
                          sx={{
                            height: 18,
                            fontSize: '0.62rem',
                            fontFamily: 'Prompt',
                            fontWeight: 600,
                            bgcolor: isLight ? 'rgba(100, 116, 139, 0.14)' : 'rgba(148, 163, 184, 0.14)',
                            color: 'text.secondary',
                            '& .MuiChip-label': { px: 0.75 },
                          }}
                        />
                      )}
                    </Stack>
                    <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.69rem', display: 'block', mt: 0.25 }}>
                      {opt.desc}
                    </Typography>
                  </Box>
                </Grid>
              );
            })}
          </Grid>
        </Box>

        <Divider sx={{ borderColor }} />

        {/* 2. คัดกรอง Top 10 Gainers & ช่วงเวลาเข้าซื้อตามโน้ต */}
        <Box>
          <Typography variant="caption" fontWeight={700} color="text.secondary" fontFamily="Prompt" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.25 }}>
            <Layers size={14} color="#38bdf8" /> 2. คัดกรองหุ้น Top Gainers &amp; การแบ่งไม้
          </Typography>

          <Grid container spacing={1.5}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <FormControl fullWidth size="small" disabled={isRunning}>
                <InputLabel sx={{ fontFamily: 'Prompt', fontSize: '0.82rem' }}>ช่วงตลาดที่สแกน</InputLabel>
                <Select
                  label="ช่วงตลาดที่สแกน"
                  value={config.scanPeriod === '5m' ? '5m' : 'auto'}
                  onChange={(e) => onChangeConfig('scanPeriod', e.target.value as BotScanPeriod)}
                  sx={{ borderRadius: '10px', fontFamily: 'Prompt', fontSize: '0.84rem' }}
                >
                  <MenuItem value="auto" sx={{ fontFamily: 'Prompt' }}>อัตโนมัติ</MenuItem>
                  <MenuItem value="5m" sx={{ fontFamily: 'Prompt' }}>5 Minutes</MenuItem>
                </Select>
              </FormControl>
              {config.scanPeriod !== '5m' && (
                <Tooltip title={liveSessionStatus.labelThai} arrow placement="bottom-start">
                  <Stack
                    direction="row"
                    alignItems="center"
                    spacing={0.6}
                    sx={{ mt: 0.5, px: 0.5, width: 'fit-content', cursor: 'default' }}
                  >
                    <Box
                      sx={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        flexShrink: 0,
                        bgcolor: liveSessionStatus.isTradingActive ? '#10b981' : '#f59e0b',
                      }}
                    />
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      fontFamily="Prompt"
                      noWrap
                      sx={{ fontSize: '0.68rem', lineHeight: 1.2 }}
                    >
                      {shortSessionLabel}
                    </Typography>
                  </Stack>
                </Tooltip>
              )}
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <FormControl fullWidth size="small" disabled={isRunning}>
                <InputLabel sx={{ fontFamily: 'Prompt', fontSize: '0.82rem' }}>รอบเช็กตลาด</InputLabel>
                <Select
                  label="รอบเช็กตลาด"
                  value={config.scanIntervalSeconds || 2}
                  onChange={(e) => onChangeConfig('scanIntervalSeconds', Number(e.target.value))}
                  sx={{ borderRadius: '10px', fontFamily: 'Prompt', fontSize: '0.84rem' }}
                >
                  <MenuItem value={2} sx={{ fontFamily: 'Prompt' }}>ทุก 2 วินาที (ไวสุด)</MenuItem>
                  <MenuItem value={5} sx={{ fontFamily: 'Prompt' }}>ทุก 5 วินาที (แนะนำ)</MenuItem>
                  <MenuItem value={10} sx={{ fontFamily: 'Prompt' }}>ทุก 10 วินาที</MenuItem>
                  <MenuItem value={15} sx={{ fontFamily: 'Prompt' }}>ทุก 15 วินาที</MenuItem>
                  <MenuItem value={30} sx={{ fontFamily: 'Prompt' }}>ทุก 30 วินาที</MenuItem>
                  <MenuItem value={60} sx={{ fontFamily: 'Prompt' }}>ทุก 1 นาที</MenuItem>
                  <MenuItem value={300} sx={{ fontFamily: 'Prompt' }}>ทุก 5 นาที</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="โฟกัส Top (ตัว)"
                disabled={isRunning}
                value={config.topRankLimit}
                onChange={(e) => onChangeConfig('topRankLimit', Math.max(1, Math.min(50, Math.round(parsePositiveNumber(e.target.value, 10)))))}
                inputProps={{ step: 1, min: 1, max: 50 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="% บวกขั้นต่ำ"
                disabled={isRunning}
                value={config.minChangePercent}
                onChange={(e) => onChangeConfig('minChangePercent', parsePositiveNumber(e.target.value, 0))}
                inputProps={{ step: 1, min: 0 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Volume ขั้นต่ำ (เริ่มต้น 10k)"
                disabled={isRunning}
                value={config.minVolume}
                onChange={(e) => onChangeConfig('minVolume', parsePositiveNumber(e.target.value, 10_000))}
                inputProps={{ step: 100000, min: 0 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="ห้ามซื้อ Penny วันก่อน < ($)"
                disabled={isRunning}
                value={config.pennyPrevCloseThreshold}
                onChange={(e) => onChangeConfig('pennyPrevCloseThreshold', parsePositiveNumber(e.target.value, 0.5))}
                inputProps={{ step: 0.1, min: 0 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="ห้ามซื้อหุ้นที่พุ่งเกิน (%)"
                disabled={isRunning}
                value={config.pennyMaxSpikePercent}
                onChange={(e) => onChangeConfig('pennyMaxSpikePercent', parsePositiveNumber(e.target.value, 150))}
                inputProps={{ step: 10, min: 10 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>
          </Grid>

          {/* กฎตลาดจริงของ Webull (ซื้อครบ 100 หุ้นเมื่อ < $1 และเช็กงบจริงก่อนซื้อ) */}
          <Box
            sx={{
              mt: 1.5,
              px: 1.25,
              py: 1,
              borderRadius: '10px',
              backgroundColor: 'rgba(56, 189, 248, 0.07)',
              border: '1px solid rgba(56, 189, 248, 0.22)',
            }}
          >
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="info"
                  disabled={isRunning}
                  checked={config.enforceSubDollarLot100}
                  onChange={(e) => onChangeConfig('enforceSubDollarLot100', e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" fontWeight={700} fontFamily="Prompt">
                  กฎ Webull: หุ้น &lt; $1.00 ซื้อครบทีละ 100 หุ้น (เช็กเงินพอรวมค่าธรรมเนียม ถ้าไม่พอข้ามไปตัวอื่น)
                </Typography>
              }
              sx={{ m: 0 }}
            />
          </Box>

          {/* กล่องกฎแบ่งไม้แบบ Dynamic */}
          <Box
            sx={{
              mt: 1.5,
              p: 1.25,
              borderRadius: '10px',
              backgroundColor: subtleBg,
              border: `1px solid ${borderColor}`,
            }}
          >
            <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={0.5}>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    color="success"
                    disabled={isRunning}
                    checked={config.autoDynamicTranches}
                    onChange={(e) => onChangeConfig('autoDynamicTranches', e.target.checked)}
                  />
                }
                label={
                  <Typography variant="caption" fontWeight={700} fontFamily="Prompt">
                    แบ่งไม้อัตโนมัติตาม % เปลี่ยนแปลงจากวันก่อนหน้า
                  </Typography>
                }
                sx={{ m: 0 }}
              />
            </Stack>

            {config.autoDynamicTranches ? (
              <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.6} mt={0.75}>
                <Chip size="small" label="< 60%: 1 ไม้ (ไม่แบ่ง)" sx={{ height: 21, fontSize: '0.68rem', fontFamily: 'Prompt' }} />
                <Chip size="small" label="60%: 2 ไม้ (60→30%)" color="info" variant="outlined" sx={{ height: 21, fontSize: '0.68rem', fontFamily: 'Prompt' }} />
                <Chip size="small" label="90%: 3 ไม้ (90→60→30%)" color="warning" variant="outlined" sx={{ height: 21, fontSize: '0.68rem', fontFamily: 'Prompt' }} />
                <Chip size="small" label="120%: 4 ไม้ (120→90→60→30%)" color="warning" variant="outlined" sx={{ height: 21, fontSize: '0.68rem', fontFamily: 'Prompt' }} />
                <Chip size="small" label="150%: 5 ไม้ (150→120→90→60→30%)" color="error" variant="outlined" sx={{ height: 21, fontSize: '0.68rem', fontFamily: 'Prompt' }} />
              </Stack>
            ) : (
              <Box mt={1}>
                <TextField
                  size="small"
                  type="number"
                  label="จำนวนไม้กำหนดเอง"
                  disabled={isRunning}
                  value={config.gridTranches}
                  onChange={(e) => onChangeConfig('gridTranches', Math.max(1, Math.round(parsePositiveNumber(e.target.value, 1))))}
                  inputProps={{ step: 1, min: 1, max: 10 }}
                  sx={{ width: 160, '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
                />
              </Box>
            )}

            <Box mt={1.25}>
              <TextField
                size="small"
                type="number"
                label="ระยะย่อตัวต่อไม้ก่อนซื้อถัว (%)"
                disabled={isRunning}
                value={config.gridDropPercent}
                onChange={(e) => onChangeConfig('gridDropPercent', parsePositiveNumber(e.target.value, 4))}
                inputProps={{ step: 0.5, min: 0.5 }}
                fullWidth
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Box>
          </Box>

          {/* กล่องวิเคราะห์กราฟ 1m ย้อนหลัง: ห้ามซื้อยอดดอย 30 นาที + ซื้อเฉพาะช่วงย่อตัว */}
          <Box
            sx={{
              mt: 1.25,
              p: 1.25,
              borderRadius: '10px',
              backgroundColor: 'rgba(16, 185, 129, 0.06)',
              border: '1px solid rgba(16, 185, 129, 0.22)',
            }}
          >
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="success"
                  disabled={isRunning}
                  checked={config.enablePullbackGuard}
                  onChange={(e) => onChangeConfig('enablePullbackGuard', e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" fontWeight={700} fontFamily="Prompt">
                  วิเคราะห์กราฟ 1m ย้อนหลัง (AF/PM/ตลาดเปิด): ห้ามซื้อยอดดอย &amp; ซื้อเฉพาะช่วงย่อ
                </Typography>
              }
              sx={{ m: 0 }}
            />
            {config.enablePullbackGuard && (
              <Grid container spacing={1.25} mt={0.5}>
                <Grid size={{ xs: 6 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="ห้ามซื้อยอดดอยรอบ (นาที)"
                    disabled={isRunning}
                    value={config.peakAvoidWindowMinutes}
                    onChange={(e) =>
                      onChangeConfig('peakAvoidWindowMinutes', Math.max(5, Math.round(parsePositiveNumber(e.target.value, 30))))
                    }
                    inputProps={{ step: 5, min: 5, max: 240 }}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
                  />
                </Grid>
                <Grid size={{ xs: 6 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="ต้องย่อจากยอดอย่างน้อย (%)"
                    disabled={isRunning}
                    value={config.minPullbackFromHighPercent}
                    onChange={(e) =>
                      onChangeConfig('minPullbackFromHighPercent', parsePositiveNumber(e.target.value, 10))
                    }
                    inputProps={{ step: 1, min: 1, max: 80 }}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
                  />
                </Grid>
              </Grid>
            )}
          </Box>

          {/* กล่องเงื่อนไขพิเศษ: หุ้นเพิ่งพุ่งไม่เกิน 25% & ขายทำกำไรตัวค้างเพื่อสลับเข้าหุ้นข่าวดี */}
          <Box
            sx={{
              mt: 1.25,
              p: 1.25,
              borderRadius: '10px',
              backgroundColor: 'rgba(139, 92, 246, 0.07)',
              border: '1px solid rgba(139, 92, 246, 0.25)',
            }}
          >
            <Stack spacing={0.5}>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    color="secondary"
                    disabled={isRunning}
                    checked={config.enableFreshNewsBreakout}
                    onChange={(e) => onChangeConfig('enableFreshNewsBreakout', e.target.checked)}
                  />
                }
                label={
                  <Typography variant="caption" fontWeight={700} fontFamily="Prompt">
                    เงื่อนไขพิเศษ: หุ้นตลอด AF+PM+ตลาดเปิดขึ้นไม่เกิน {config.freshBreakoutMaxPercent}% ซื้อทันที (หุ้นเพิ่งพุ่ง)
                  </Typography>
                }
                sx={{ m: 0 }}
              />
              {config.enableFreshNewsBreakout && (
                <>
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        color="secondary"
                        disabled={isRunning}
                        checked={config.enableProfitRotationOnNews}
                        onChange={(e) => onChangeConfig('enableProfitRotationOnNews', e.target.checked)}
                      />
                    }
                    label={
                      <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                        หากเช็กพบข่าวดี: ขายทำกำไรตัวอื่นที่ค้างนานมาเข้าตัวนี้แทนได้
                      </Typography>
                    }
                    sx={{ m: 0 }}
                  />
                  <Grid container spacing={1.25} pt={0.5}>
                    <Grid size={{ xs: 4 }}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="เพดานเพิ่งขึ้น (%)"
                        disabled={isRunning}
                        value={config.freshBreakoutMaxPercent}
                        onChange={(e) =>
                          onChangeConfig('freshBreakoutMaxPercent', parsePositiveNumber(e.target.value, 25))
                        }
                        inputProps={{ step: 5, min: 5, max: 60 }}
                        sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
                      />
                    </Grid>
                    <Grid size={{ xs: 4 }}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="ค้างนาน (นาที)"
                        disabled={isRunning || !config.enableProfitRotationOnNews}
                        value={config.rotationStaleMinutes}
                        onChange={(e) =>
                          onChangeConfig('rotationStaleMinutes', Math.max(1, Math.round(parsePositiveNumber(e.target.value, 20))))
                        }
                        inputProps={{ step: 5, min: 1 }}
                        sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
                      />
                    </Grid>
                    <Grid size={{ xs: 4 }}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="กำไรขั้นต่ำ (%)"
                        disabled={isRunning || !config.enableProfitRotationOnNews}
                        value={config.rotationMinProfitPercent}
                        onChange={(e) =>
                          onChangeConfig('rotationMinProfitPercent', parsePositiveNumber(e.target.value, 3))
                        }
                        inputProps={{ step: 1, min: 0.5 }}
                        sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
                      />
                    </Grid>
                  </Grid>
                </>
              )}
            </Stack>
          </Box>

          {/* กล่องอิงเวลาเข้าซื้อตามโน้ตเตือนสติ */}
          <Box
            sx={{
              mt: 1.25,
              p: 1.25,
              borderRadius: '10px',
              backgroundColor: subtleBg,
              border: `1px solid ${borderColor}`,
            }}
          >
            <Stack spacing={0.5}>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    color="success"
                    disabled={isRunning}
                    checked={config.useTradingNoteWindow}
                    onChange={(e) => onChangeConfig('useTradingNoteWindow', e.target.checked)}
                  />
                }
                label={
                  <Typography variant="caption" fontWeight={700} fontFamily="Prompt" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                    <Clock size={13} color="#10b981" /> เข้าซื้อตามเวลาโน้ตเตือนสติ ({seasonInfo.tzName}: {noteWindowsSummary} น.)
                  </Typography>
                }
                sx={{ m: 0 }}
              />
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    color="success"
                    disabled={isRunning}
                    checked={config.holdUntilEndOfDay}
                    onChange={(e) => onChangeConfig('holdUntilEndOfDay', e.target.checked)}
                  />
                }
                label={
                  <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                    ถือรอข้าม After-Hours ➔ Pre-Market ➔ ตลาดเปิดได้จนจบวัน
                  </Typography>
                }
                sx={{ m: 0 }}
              />
            </Stack>
          </Box>
        </Box>

        <Divider sx={{ borderColor }} />

        {/* 3. กำไรต่อไม้ที่คาดหวัง + Auto Stop Loss + เพดาน 1% Market Cap + Limit Order */}
        <Box>
          <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={0.75} mb={1.25}>
            <Typography variant="caption" fontWeight={700} color="text.secondary" fontFamily="Prompt" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <ShieldCheck size={14} color="#f59e0b" /> 3. กำไรต่อไม้, Auto Stop Loss &amp; คำสั่ง Limit Order
            </Typography>
            <Chip
              size="small"
              color="success"
              variant="outlined"
              label="Limit Order Only (ล็อกราคาเป๊ะ)"
              sx={{ height: 21, fontSize: '0.67rem', fontWeight: 700, fontFamily: 'Prompt' }}
            />
          </Stack>

          <Grid container spacing={1.5}>
            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="กำไรต่อไม้ที่คาดหวัง (%)"
                disabled={isRunning}
                value={config.takeProfitPercent}
                onChange={(e) => onChangeConfig('takeProfitPercent', Math.max(0.5, parsePositiveNumber(e.target.value, 5)))}
                inputProps={{ step: 0.5, min: 0.5 }}
                helperText={`เริ่มต้น 5% (เกิน ${config.tpHalfAfterMinutes ?? 15} น. ลดเหลือ ${(config.takeProfitPercent / 2).toFixed(1)}%)`}
                FormHelperTextProps={{ sx: { fontFamily: 'Prompt', fontSize: '0.67rem', mx: 0.25 } }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                label="งบต่อตัว (หารอัตโนมัติ)"
                value={`$${(totalEquity / Math.max(1, config.maxOpenPositions)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                InputProps={{ readOnly: true }}
                helperText={`พอร์ต ÷ ${config.maxOpenPositions} ตัวเท่ากัน`}
                FormHelperTextProps={{ sx: { fontFamily: 'Prompt', fontSize: '0.67rem', mx: 0.25 } }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: '10px',
                    backgroundColor: subtleBg,
                    fontWeight: 700,
                  },
                }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="ไม่เกิน % Market Cap"
                disabled={isRunning}
                value={config.maxMarketCapPercent}
                onChange={(e) => onChangeConfig('maxMarketCapPercent', parsePositiveNumber(e.target.value, 1))}
                inputProps={{ step: 0.1, min: 0.1, max: 10 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="ถือสูงสุด (ตัว)"
                disabled={isRunning}
                value={config.maxOpenPositions}
                onChange={(e) => onChangeConfig('maxOpenPositions', Math.max(1, Math.round(parsePositiveNumber(e.target.value, 1))))}
                inputProps={{ step: 1, min: 1, max: 20 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Trailing Limit (%)"
                disabled={isRunning || !config.useTrailingStop}
                value={config.trailingStopPercent}
                onChange={(e) => onChangeConfig('trailingStopPercent', parsePositiveNumber(e.target.value, 3))}
                inputProps={{ step: 0.5, min: 0.5 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <Tooltip
                title="คำนวณตามสูตรจริง Webull Thailand: ซื้อ (Com 0.10% + VAT 7% + CAT) / ขาย (Com 0.10% + VAT 7% + SEC + FINRA TAF + CAT)"
                arrow
                placement="top"
              >
                <TextField
                  fullWidth
                  size="small"
                  label="ค่าธรรมเนียม (อัตโนมัติ)"
                  value="Webull TH (Auto)"
                  InputProps={{ readOnly: true }}
                  helperText="Com 0.1% + VAT + SEC/TAF/CAT"
                  FormHelperTextProps={{ sx: { fontFamily: 'Prompt', fontSize: '0.65rem', mx: 0.25 } }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '10px',
                      backgroundColor: subtleBg,
                      fontWeight: 700,
                      fontFamily: 'Prompt',
                      fontSize: '0.82rem',
                    },
                  }}
                />
              </Tooltip>
            </Grid>
          </Grid>

          {/* กล่องคำนวณ Auto Stop Loss (รักษากำไรครึ่งหนึ่งของไม้ก่อนหน้า) */}
          <Box
            sx={{
              mt: 1.5,
              p: 1.25,
              borderRadius: '10px',
              backgroundColor: 'rgba(245, 158, 11, 0.07)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
            }}
          >
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="warning"
                  disabled={isRunning}
                  checked={config.autoStopLossFromProfit}
                  onChange={(e) => onChangeConfig('autoStopLossFromProfit', e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" fontWeight={700} fontFamily="Prompt">
                  คำนวณ Stop Loss อัตโนมัติ (รักษากำไร 50% ของไม้ก่อนหน้า)
                </Typography>
              }
              sx={{ m: 0 }}
            />
            {config.autoStopLossFromProfit ? (
              <Stack direction="row" flexWrap="wrap" useFlexGap gap={1} mt={0.75} alignItems="center">
                <Chip
                  size="small"
                  color="warning"
                  label={`Auto SL: -${autoStopLoss.conservativeLossPercent}% (R:R 1:${autoStopLoss.riskRewardRatio})`}
                  sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, fontFamily: 'Prompt' }}
                />
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.7rem' }}>
                  (Breakeven กันทุนเดิม: -{autoStopLoss.breakevenLossPercent}%)
                </Typography>
              </Stack>
            ) : (
              <Box mt={1}>
                <TextField
                  size="small"
                  type="number"
                  label="Stop Loss กำหนดเอง (%)"
                  disabled={isRunning}
                  value={config.stopLossPercent}
                  onChange={(e) => onChangeConfig('stopLossPercent', parsePositiveNumber(e.target.value, 5))}
                  inputProps={{ step: 0.5, min: 0.5 }}
                  sx={{ width: 180, '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
                />
              </Box>
            )}
          </Box>

          {/* Switches คุม Trailing / Liquidity */}
          <Stack direction={{ xs: 'column', sm: 'row' }} flexWrap="wrap" useFlexGap gap={1.5} mt={1.25} alignItems={{ xs: 'flex-start', sm: 'center' }}>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="success"
                  disabled={isRunning}
                  checked={config.useTrailingStop}
                  onChange={(e) => onChangeConfig('useTrailingStop', e.target.checked)}
                />
              }
              label={<Typography variant="caption" fontFamily="Prompt">Trailing Sell Limit ({config.trailingStopPercent}%)</Typography>}
              sx={{ m: 0 }}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="success"
                  disabled={isRunning}
                  checked={config.enforceLiquidityCheck}
                  onChange={(e) => onChangeConfig('enforceLiquidityCheck', e.target.checked)}
                />
              }
              label={<Typography variant="caption" fontFamily="Prompt">ตรวจสภาพคล่องก่อนจับคู่ขาย</Typography>}
              sx={{ m: 0 }}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="warning"
                  disabled={isRunning}
                  checked={Boolean(config.enablePreCloseLossCutoff)}
                  onChange={(e) => onChangeConfig('enablePreCloseLossCutoff', e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" fontFamily="Prompt">
                  ตัดขายหุ้นขาดทุนก่อนตลาดปิด {config.preCloseCutoffMinutes || 10} นาที (กัน Gap Down ข้ามคืน)
                </Typography>
              }
              sx={{ m: 0 }}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="success"
                  disabled={isRunning}
                  checked={config.enableBounceConfirmation !== false}
                  onChange={(e) => onChangeConfig('enableBounceConfirmation', e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" fontFamily="Prompt">
                  เช็กรายวินาที: รอราคาดิ่งลงต่อเนื่อง 15 วินาทีก่อนเข้าซื้อ
                </Typography>
              }
              sx={{ m: 0 }}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="warning"
                  disabled={isRunning}
                  checked={config.enableForcedFallbackBuy !== false}
                  onChange={(e) => onChangeConfig('enableForcedFallbackBuy', e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" fontFamily="Prompt">
                  บังคับซื้อตัวปลอดภัยใกล้กฎเมื่อครบ 1 นาที (โหมดสำรอง)
                </Typography>
              }
              sx={{ m: 0 }}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="info"
                  disabled={isRunning}
                  checked={config.enableBlockLateAfterHoursEntry !== false}
                  onChange={(e) => onChangeConfig('enableBlockLateAfterHoursEntry', e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" fontFamily="Prompt">
                  งดเปิดไม้ใหม่ช่วง {config.lateAfterHoursBlockMinutes || 30} นาทีสุดท้ายก่อนปิดตลาด
                </Typography>
              }
              sx={{ m: 0 }}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="warning"
                  disabled={isRunning}
                  checked={Boolean(config.enableSlCooldown)}
                  onChange={(e) => onChangeConfig('enableSlCooldown', e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" fontFamily="Prompt">
                  Cooldown ห้ามซื้อซ้ำหลังโดน SL ไม้สุดท้าย ({config.slCooldownMinutes || 15} นาที)
                </Typography>
              }
              sx={{ m: 0 }}
            />
          </Stack>
        </Box>
      </Stack>
    </GlassCard>
  );
};

export default BotConfigPanel;
