/**
 * Route: /bot
 * Section: PaperAccountSettingsModal (หน้าต่างตั้งค่าเงินต้นตั้งต้นและเป้าหมายของพอร์ตจำลอง)
 */

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Stack,
  Typography,
  Button,
  IconButton,
  Chip,
  Checkbox,
  FormControlLabel,
  Divider,
  useTheme,
} from '@mui/material';
import { Target, X } from 'lucide-react';
import CurrencyTextField from '../../../components/CurrencyTextField';
import { formatCurrency } from '../../../utils/stockMath';

interface PaperAccountSettingsModalProps {
  /** สถานะเปิด/ปิด Modal */
  open: boolean;
  /** ฟังก์ชันปิด Modal */
  onClose: () => void;
  /** เงินต้นตั้งต้นปัจจุบัน (USD) */
  currentInitialCash: number;
  /** เป้าหมายมูลค่าพอร์ตปัจจุบัน (USD) */
  currentTargetEquity: number;
  /** อัตราแลกเปลี่ยน THB/USD */
  exchangeRate: number;
  /** ฟังก์ชันบันทึกการตั้งค่าเงินต้นและเป้าหมายใหม่ */
  onSave: (initialCash: number, targetEquity: number, resetPositionsAndTrades: boolean) => void;
}

const QUICK_CAPITAL_PRESETS = [500, 1000, 2000, 5000, 10000];

/**
 * หน้าต่าง Modal สำหรับกำหนดเงินต้นตั้งต้นและเป้าหมายของพอร์ตจำลอง
 * 
 * @param props - ค่าปัจจุบันของพอร์ตจำลองและ Callback สำหรับบันทึก
 * @returns JSX Element สำหรับ Dialog ตั้งค่าพอร์ตจำลอง
 */
export const PaperAccountSettingsModal: React.FC<PaperAccountSettingsModalProps> = ({
  open,
  onClose,
  currentInitialCash,
  currentTargetEquity,
  exchangeRate,
  onSave,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const [initialCashInput, setInitialCashInput] = useState<string>(currentInitialCash.toString());
  const [targetEquityInput, setTargetEquityInput] = useState<string>(currentTargetEquity.toString());
  const [resetHistory, setResetHistory] = useState<boolean>(false);

  useEffect(() => {
    if (open) {
      setInitialCashInput(currentInitialCash.toString());
      setTargetEquityInput(currentTargetEquity.toString());
      setResetHistory(false);
    }
  }, [open, currentInitialCash, currentTargetEquity]);

  const initialNum = Number(initialCashInput) || 0;
  const targetNum = Number(targetEquityInput) || 0;
  const requiredProfit = Math.max(0, targetNum - initialNum);
  const requiredProfitPct = initialNum > 0 ? (requiredProfit / initialNum) * 100 : 0;
  const isValid = initialNum > 0 && targetNum > 0;

  /**
   * ยืนยันบันทึกเงินต้นและเป้าหมายใหม่
   * 
   * @returns void
   */
  const handleConfirm = (): void => {
    if (!isValid) return;
    onSave(initialNum, targetNum, resetHistory);
    onClose();
  };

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
        <Stack direction="row" alignItems="center" spacing={1.25}>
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
            <Target size={17} />
          </Box>
          <Box>
            <Typography variant="subtitle1" fontWeight={700} sx={{ fontFamily: 'Prompt', fontSize: '0.96rem', lineHeight: 1.25 }}>
              ตั้งค่าเงินต้นและเป้าหมายพอร์ตจำลอง
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'Prompt', fontSize: '0.72rem', display: 'block' }}>
              กำหนดงบจำลองและยอดเป้าหมายที่ต้องการให้บอททำกำไร
            </Typography>
          </Box>
        </Stack>
        <IconButton size="small" onClick={onClose} sx={{ opacity: 0.65, '&:hover': { opacity: 1 } }}>
          <X size={18} />
        </IconButton>
      </DialogTitle>

      <DialogContent
        sx={{
          px: { xs: 2, sm: 2.5 },
          '&.MuiDialogContent-root': { pt: 2, pb: 2 },
        }}
      >
        <Stack spacing={2.25}>
          {/* 1. เงินต้นตั้งต้น */}
          <Box>
            <Typography variant="caption" fontWeight={700} fontFamily="Prompt" sx={{ display: 'block', mb: 0.75 }}>
              เงินต้นตั้งต้นพอร์ตจำลอง (USD) *
            </Typography>
            <CurrencyTextField
              fullWidth
              size="small"
              placeholder="2000"
              value={initialCashInput}
              onChange={(val) => setInitialCashInput(val)}
              autoFocus
              InputProps={{
                startAdornment: (
                  <Typography color="text.secondary" mr={1} fontWeight={700}>
                    $
                  </Typography>
                ),
                sx: { borderRadius: '10px' },
              }}
            />
            {initialNum > 0 && (
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ display: 'block', mt: 0.5 }}>
                ≈ {formatCurrency(initialNum * exchangeRate, 'THB', false)}
              </Typography>
            )}

            {/* Quick Presets */}
            <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.75} mt={1}>
              {QUICK_CAPITAL_PRESETS.map((amt) => (
                <Chip
                  key={amt}
                  size="small"
                  label={`$${amt.toLocaleString()}`}
                  onClick={() => setInitialCashInput(amt.toString())}
                  variant={initialNum === amt ? 'filled' : 'outlined'}
                  color={initialNum === amt ? 'success' : 'default'}
                  sx={{
                    height: 24,
                    fontSize: '0.72rem',
                    fontFamily: 'Prompt',
                    fontWeight: 600,
                    borderRadius: '8px',
                  }}
                />
              ))}
            </Stack>
          </Box>

          {/* 2. เป้าหมายมูลค่าพอร์ต */}
          <Box>
            <Typography variant="caption" fontWeight={700} fontFamily="Prompt" sx={{ display: 'block', mb: 0.75 }}>
              เป้าหมายมูลค่าพอร์ต (Target Equity USD) *
            </Typography>
            <CurrencyTextField
              fullWidth
              size="small"
              placeholder="5000"
              value={targetEquityInput}
              onChange={(val) => setTargetEquityInput(val)}
              InputProps={{
                startAdornment: (
                  <Typography color="text.secondary" mr={1} fontWeight={700}>
                    $
                  </Typography>
                ),
                sx: { borderRadius: '10px' },
              }}
            />
            {targetNum > 0 && (
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ display: 'block', mt: 0.5 }}>
                ≈ {formatCurrency(targetNum * exchangeRate, 'THB', false)}
              </Typography>
            )}
          </Box>

          {/* สรุปเป้าหมาย */}
          <Box
            sx={{
              p: 1.5,
              borderRadius: '12px',
              backgroundColor: subtleBg,
              border: `1px solid ${borderColor}`,
            }}
          >
            <Stack direction="row" justifyContent="space-between" mb={0.75}>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                กำไรที่ต้องทำให้ถึงเป้า:
              </Typography>
              <Typography variant="caption" fontWeight={700} fontFamily="Prompt" color="success.main">
                +{formatCurrency(requiredProfit, 'USD', false)} (+{requiredProfitPct.toFixed(1)}%)
              </Typography>
            </Stack>
            <Divider sx={{ my: 0.75, borderColor }} />
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={resetHistory}
                  onChange={(e) => setResetHistory(e.target.checked)}
                  sx={{ p: 0.5, '&.Mui-checked': { color: '#10b981' } }}
                />
              }
              label={
                <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ fontSize: '0.74rem' }}>
                  รีเซ็ตหุ้นที่ถือและประวัติเทรดจำลองเริ่มนับใหม่ด้วย
                </Typography>
              }
              sx={{ m: 0 }}
            />
          </Box>
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{
          px: { xs: 2, sm: 2.5 },
          py: 1.5,
          borderTop: `1px solid ${borderColor}`,
          gap: 1,
        }}
      >
        <Button
          onClick={onClose}
          color="inherit"
          size="small"
          sx={{ fontFamily: 'Prompt', borderRadius: '10px', textTransform: 'none' }}
        >
          ยกเลิก
        </Button>
        <Button
          variant="contained"
          size="small"
          disabled={!isValid}
          onClick={handleConfirm}
          sx={{
            fontFamily: 'Prompt',
            fontWeight: 600,
            borderRadius: '10px',
            textTransform: 'none',
            px: 2.5,
            backgroundColor: '#10b981',
            color: '#ffffff',
            boxShadow: 'none',
            '&:hover': { backgroundColor: '#059669', boxShadow: 'none', transform: 'none' },
          }}
        >
          บันทึกการตั้งค่า
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default PaperAccountSettingsModal;

