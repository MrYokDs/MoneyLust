/**
 * Route: /bot
 * Section: BotConfigPanel (แผงตั้งค่ากลยุทธ์บอทแบบปรับแต่งได้ทั้งหมด: Momentum / Grid / Hybrid, งบ, TP/SL, Slippage)
 */

import React from 'react';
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
  useTheme,
} from '@mui/material';
import { SlidersHorizontal, Zap, Layers, ShieldCheck, RotateCcw } from 'lucide-react';
import GlassCard from '../../../components/GlassCard';
import { BotConfig, BotScanPeriod, BotStrategyMode, DEFAULT_BOT_CONFIG } from '../types';

interface BotConfigPanelProps {
  /** ค่าตั้งค่าบอทปัจจุบัน */
  config: BotConfig;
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
 * @param props - ค่าตั้งค่า ฟังก์ชันเปลี่ยนแปลง และสถานะบอท
 * @returns JSX Element แผงตั้งค่ากลยุทธ์บอท
 */
export const BotConfigPanel: React.FC<BotConfigPanelProps> = ({
  config,
  onChangeConfig,
  onResetConfig,
  isRunning,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const showGridParams = config.strategyMode === 'grid' || config.strategyMode === 'hybrid';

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

  const strategyOptions: { value: BotStrategyMode; label: string; desc: string }[] = [
    { value: 'momentum', label: 'โมเมนตัม (Momentum)', desc: 'เข้าตามหุ้นวิ่งแรง Volume สูง' },
    { value: 'grid', label: 'แบ่งไม้ถัว (Grid)', desc: 'ทยอยซื้อเมื่อราคาย่อเป็นโซน' },
    { value: 'hybrid', label: 'ผสมผสาน (Hybrid)', desc: 'สแกนหุ้นวิ่ง + แบ่งไม้คุมเสี่ยง' },
  ];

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

      <Stack spacing={2.5}>
        {/* 1. เลือกโหมดกลยุทธ์ */}
        <Box>
          <Typography variant="caption" fontWeight={700} color="text.secondary" fontFamily="Prompt" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
            <Zap size={14} color="#10b981" /> 1. โหมดกลยุทธ์หลัก (Strategy Mode)
          </Typography>
          <Grid container spacing={1}>
            {strategyOptions.map((opt) => {
              const selected = config.strategyMode === opt.value;
              return (
                <Grid key={opt.value} size={{ xs: 12, sm: 4 }}>
                  <Box
                    onClick={() => !isRunning && onChangeConfig('strategyMode', opt.value)}
                    sx={{
                      p: 1.25,
                      borderRadius: '10px',
                      border: `1px solid ${selected ? '#10b981' : borderColor}`,
                      backgroundColor: selected ? 'rgba(16, 185, 129, 0.1)' : subtleBg,
                      cursor: isRunning ? 'not-allowed' : 'pointer',
                      opacity: isRunning && !selected ? 0.55 : 1,
                      transition: 'border-color 0.15s ease, background-color 0.15s ease',
                    }}
                  >
                    <Typography
                      variant="body2"
                      fontWeight={700}
                      fontFamily="Prompt"
                      sx={{ fontSize: '0.8rem', color: selected ? '#10b981' : 'text.primary' }}
                    >
                      {opt.label}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.7rem', display: 'block' }}>
                      {opt.desc}
                    </Typography>
                  </Box>
                </Grid>
              );
            })}
          </Grid>
        </Box>

        <Divider sx={{ borderColor }} />

        {/* 2. เงื่อนไขสแกนและเข้าซื้อ */}
        <Box>
          <Typography variant="caption" fontWeight={700} color="text.secondary" fontFamily="Prompt" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.5 }}>
            <Layers size={14} color="#38bdf8" /> 2. เงื่อนไขคัดกรองและเข้าซื้อ (Entry &amp; Scanner)
          </Typography>
          <Grid container spacing={1.5}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <FormControl fullWidth size="small" disabled={isRunning}>
                <InputLabel sx={{ fontFamily: 'Prompt', fontSize: '0.82rem' }}>ช่วงตลาดที่สแกน</InputLabel>
                <Select
                  label="ช่วงตลาดที่สแกน"
                  value={config.scanPeriod}
                  onChange={(e) => onChangeConfig('scanPeriod', e.target.value as BotScanPeriod)}
                  sx={{ borderRadius: '10px', fontFamily: 'Prompt', fontSize: '0.84rem' }}
                >
                  <MenuItem value="preMarket" sx={{ fontFamily: 'Prompt' }}>Pre-Market (ก่อนตลาดเปิด)</MenuItem>
                  <MenuItem value="1d" sx={{ fontFamily: 'Prompt' }}>1-Day (ตลาดปกติ)</MenuItem>
                  <MenuItem value="afterHours" sx={{ fontFamily: 'Prompt' }}>After-Hours (หลังตลาดปิด)</MenuItem>
                  <MenuItem value="5m" sx={{ fontFamily: 'Prompt' }}>5 Minutes (หุ้นพุ่งระยะสั้น)</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="ราคาต่ำสุด ($)"
                disabled={isRunning}
                value={config.minPrice}
                onChange={(e) => onChangeConfig('minPrice', parsePositiveNumber(e.target.value, DEFAULT_BOT_CONFIG.minPrice))}
                inputProps={{ step: 0.1, min: 0.01 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="ราคาสูงสุด ($)"
                disabled={isRunning}
                value={config.maxPrice}
                onChange={(e) => onChangeConfig('maxPrice', parsePositiveNumber(e.target.value, DEFAULT_BOT_CONFIG.maxPrice))}
                inputProps={{ step: 1, min: 0.1 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 6 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="% บวกขั้นต่ำ (%)"
                disabled={isRunning}
                value={config.minChangePercent}
                onChange={(e) => onChangeConfig('minChangePercent', parsePositiveNumber(e.target.value, 0))}
                inputProps={{ step: 1, min: 0 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 6 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Volume ขั้นต่ำ (หุ้น)"
                disabled={isRunning}
                value={config.minVolume}
                onChange={(e) => onChangeConfig('minVolume', parsePositiveNumber(e.target.value, 0))}
                inputProps={{ step: 50000, min: 0 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            {showGridParams && (
              <>
                <Grid size={{ xs: 6, sm: 6 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="จำนวนไม้แบ่งซื้อ (Grid)"
                    disabled={isRunning}
                    value={config.gridTranches}
                    onChange={(e) => onChangeConfig('gridTranches', Math.max(1, Math.round(parsePositiveNumber(e.target.value, 1))))}
                    inputProps={{ step: 1, min: 1, max: 10 }}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
                  />
                </Grid>
                <Grid size={{ xs: 6, sm: 6 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="ย่อตัวต่อไม้ (%)"
                    disabled={isRunning}
                    value={config.gridDropPercent}
                    onChange={(e) => onChangeConfig('gridDropPercent', parsePositiveNumber(e.target.value, 3))}
                    inputProps={{ step: 0.5, min: 0.5 }}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
                  />
                </Grid>
              </>
            )}
          </Grid>
        </Box>

        <Divider sx={{ borderColor }} />

        {/* 3. งบประมาณ TP / SL และความสมจริง */}
        <Box>
          <Typography variant="caption" fontWeight={700} color="text.secondary" fontFamily="Prompt" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.5 }}>
            <ShieldCheck size={14} color="#f59e0b" /> 3. งบประมาณ, TP/SL และโหมดจำลอง Slippage
          </Typography>
          <Grid container spacing={1.5}>
            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="งบต่อตัว ($)"
                disabled={isRunning}
                value={config.budgetPerStock}
                onChange={(e) => onChangeConfig('budgetPerStock', parsePositiveNumber(e.target.value, 100))}
                inputProps={{ step: 50, min: 10 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 3 }}>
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

            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Take Profit (%)"
                disabled={isRunning}
                value={config.takeProfitPercent}
                onChange={(e) => onChangeConfig('takeProfitPercent', parsePositiveNumber(e.target.value, 10))}
                inputProps={{ step: 1, min: 0.5 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Stop Loss (%)"
                disabled={isRunning}
                value={config.stopLossPercent}
                onChange={(e) => onChangeConfig('stopLossPercent', parsePositiveNumber(e.target.value, 5))}
                inputProps={{ step: 0.5, min: 0.5 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Trailing Stop (%)"
                disabled={isRunning || !config.useTrailingStop}
                value={config.trailingStopPercent}
                onChange={(e) => onChangeConfig('trailingStopPercent', parsePositiveNumber(e.target.value, 2))}
                inputProps={{ step: 0.5, min: 0.5 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Slippage จำลอง (%)"
                disabled={isRunning || !config.simulateSlippage}
                value={config.slippagePercent}
                onChange={(e) => onChangeConfig('slippagePercent', parsePositiveNumber(e.target.value, 0.2))}
                inputProps={{ step: 0.1, min: 0 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="ค่าธรรมเนียม (%)"
                disabled={isRunning}
                value={config.feePercent}
                onChange={(e) => onChangeConfig('feePercent', parsePositiveNumber(e.target.value, 0.1))}
                inputProps={{ step: 0.05, min: 0 }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
              />
            </Grid>
          </Grid>

          {/* Switches คุมโหมดจำลอง */}
          <Stack direction={{ xs: 'column', sm: 'row' }} flexWrap="wrap" useFlexGap gap={1.5} mt={1.5}>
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
              label={<Typography variant="caption" fontFamily="Prompt">เปิด Trailing Stop</Typography>}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  color="success"
                  disabled={isRunning}
                  checked={config.simulateSlippage}
                  onChange={(e) => onChangeConfig('simulateSlippage', e.target.checked)}
                />
              }
              label={<Typography variant="caption" fontFamily="Prompt">จำลอง Slippage</Typography>}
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
            />
          </Stack>
        </Box>
      </Stack>
    </GlassCard>
  );
};

export default BotConfigPanel;

