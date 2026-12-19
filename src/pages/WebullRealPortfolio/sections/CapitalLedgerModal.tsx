/** Route: /webull-real */
/**
 * Section: CapitalLedgerModal.tsx
 * หน้าต่างบันทึกประวัติการฝากเงินเข้า (DEPOSIT) และถอนเงินออก (WITHDRAW) รองรับทั้ง THB (฿) และ USD ($)
 * เพื่อคำนวณเงินต้นสุทธิ (ฝากรวม - ถอนรวม) และกำไร/ขาดทุนจริงตั้งแต่เริ่ม
 * (เนื่องจาก Webull Retail OpenAPI ไม่มี Endpoint ประวัติโอนเงินธนาคาร)
 */

import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Stack,
  Typography,
  Button,
  TextField,
  ToggleButtonGroup,
  ToggleButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Chip,
  Alert,
  useTheme,
} from '@mui/material';
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2, Wallet, X } from 'lucide-react';
import dayjs from 'dayjs';
import { formatCurrency } from '../../../utils/stockMath';
import { CapitalTransferEntry } from '../types';

interface CapitalLedgerModalProps {
  /** สถานะเปิด/ปิดหน้าต่าง */
  open: boolean;
  /** ฟังก์ชันปิดหน้าต่าง */
  onClose: () => void;
  /** รายการประวัติฝาก/ถอนเงินต้นปัจจุบัน */
  entries: CapitalTransferEntry[];
  /** ฟังก์ชันอัปเดตรายการฝาก/ถอนเงินต้น */
  onChangeEntries: (nextEntries: CapitalTransferEntry[]) => void;
  /** หน่วยเงินแสดงผลปัจจุบันของหน้า Webull Real */
  displayCurrency: 'THB' | 'USD';
  /** อัตราแลกเปลี่ยนอ้างอิง (THB ต่อ 1 USD) */
  fxRate: number;
}

/**
 * แปลงยอดเงินต้นรายการหนึ่งไปยังสกุลเงินเป้าหมาย
 *
 * @param entry - รายการฝาก/ถอนเงินต้น
 * @param targetCurrency - สกุลเงินที่ต้องการแปลงไป ('THB' | 'USD')
 * @param fxRate - อัตราแลกเปลี่ยน (THB ต่อ 1 USD)
 * @returns number มูลค่าที่แปลงแล้ว
 */
export const convertCapitalEntryAmount = (
  entry: CapitalTransferEntry,
  targetCurrency: 'THB' | 'USD',
  fxRate: number
): number => {
  const safeFx = fxRate > 0 ? fxRate : 34.5;
  const entryCurrency: 'THB' | 'USD' = entry.currency || 'USD';
  const entryAmount = entry.amount !== undefined ? entry.amount : entry.amountUsd;
  if (entryCurrency === targetCurrency) return entryAmount;
  return entryCurrency === 'USD' ? entryAmount * safeFx : entryAmount / safeFx;
};

/**
 * หน้าต่างจัดการประวัติฝาก/ถอนเงินต้นของพอร์ต Webull Real (จัดเก็บใน LocalStorage)
 *
 * @param props - สถานะเปิดปิด, รายการฝากถอน, หน่วยเงิน, อัตราแลกเปลี่ยน และ Callback อัปเดต
 * @returns JSX Element หน้าต่างบันทึกเงินต้นฝาก-ถอน
 */
export const CapitalLedgerModal: React.FC<CapitalLedgerModalProps> = ({
  open,
  onClose,
  entries,
  onChangeEntries,
  displayCurrency,
  fxRate,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.09)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const [entryType, setEntryType] = useState<'DEPOSIT' | 'WITHDRAW'>('DEPOSIT');
  const [entryCurrency, setEntryCurrency] = useState<'THB' | 'USD'>('THB');
  const [amountInput, setAmountInput] = useState<string>('');
  const [dateInput, setDateInput] = useState<string>(dayjs().format('YYYY-MM-DD'));
  const [noteInput, setNoteInput] = useState<string>('');

  const safeFx = fxRate > 0 ? fxRate : 34.5;

  const totalDeposit = entries
    .filter((e) => e.type === 'DEPOSIT')
    .reduce((sum, e) => sum + convertCapitalEntryAmount(e, displayCurrency, safeFx), 0);
  const totalWithdraw = entries
    .filter((e) => e.type === 'WITHDRAW')
    .reduce((sum, e) => sum + convertCapitalEntryAmount(e, displayCurrency, safeFx), 0);
  const netPrincipal = totalDeposit - totalWithdraw;

  /**
   * เพิ่มรายการฝากหรือถอนเงินต้นรายการใหม่
   */
  const handleAddEntry = (): void => {
    const parsed = parseFloat(amountInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    const cleanAmount = Number(parsed.toFixed(2));
    const newItem: CapitalTransferEntry = {
      id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: entryType,
      amount: cleanAmount,
      currency: entryCurrency,
      amountUsd: entryCurrency === 'USD' ? cleanAmount : Number((cleanAmount / safeFx).toFixed(2)),
      note: noteInput.trim() || (entryType === 'DEPOSIT' ? 'ฝากเงินเข้า Webull' : 'ถอนเงินออกจาก Webull'),
      date: dateInput || dayjs().format('YYYY-MM-DD'),
    };
    onChangeEntries([newItem, ...entries]);
    setAmountInput('');
    setNoteInput('');
  };

  /**
   * ลบรายการฝาก/ถอนเงินต้นที่เลือก
   *
   * @param id - รหัสรายการที่ต้องการลบ
   */
  const handleDeleteEntry = (id: string): void => {
    onChangeEntries(entries.filter((e) => e.id !== id));
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: '18px',
          backgroundImage: 'none',
          border: `1px solid ${borderColor}`,
        },
      }}
    >
      <DialogTitle sx={{ pb: 1.25 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Wallet size={20} color="#10b981" />
            <Box>
              <Typography variant="subtitle1" fontWeight={700} fontFamily="Prompt">
                บันทึกฝาก/ถอนเงินต้น (Webull Real)
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                ใช้คำนวณกำไร/ขาดทุนสุทธิจริงตั้งแต่เริ่ม (Net Equity − เงินต้นสุทธิ)
              </Typography>
            </Box>
          </Stack>
          <IconButton size="small" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </Stack>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor }}>
        <Alert severity="info" sx={{ mb: 2, borderRadius: '10px', fontFamily: 'Prompt', fontSize: '0.76rem' }}>
          Webull Retail OpenAPI ไม่มี Endpoint ดึงประวัติโอนเงินธนาคารโดยตรง จึงบันทึกรายการฝาก/ถอนที่นี่เพื่อให้ระบบคำนวณเงินต้นสุทธิและกำไร/ขาดทุนรวมได้แม่นยำ (รองรับทั้ง THB และ USD)
        </Alert>

        {/* สรุปยอดฝาก / ถอน / เงินต้นสุทธิ */}
        <Stack direction="row" spacing={1.25} mb={2}>
          <Box sx={{ flex: 1, p: 1.25, borderRadius: '12px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg }}>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
              ฝากรวม ({displayCurrency})
            </Typography>
            <Typography variant="body2" fontWeight={700} color="success.main" fontFamily="Prompt">
              +{formatCurrency(totalDeposit, displayCurrency, false)}
            </Typography>
          </Box>
          <Box sx={{ flex: 1, p: 1.25, borderRadius: '12px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg }}>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
              ถอนรวม ({displayCurrency})
            </Typography>
            <Typography variant="body2" fontWeight={700} color="error.main" fontFamily="Prompt">
              -{formatCurrency(totalWithdraw, displayCurrency, false)}
            </Typography>
          </Box>
          <Box sx={{ flex: 1, p: 1.25, borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.35)', backgroundColor: 'rgba(16, 185, 129, 0.08)' }}>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
              เงินต้นสุทธิ ({displayCurrency})
            </Typography>
            <Typography variant="body2" fontWeight={700} color="#10b981" fontFamily="Prompt">
              {formatCurrency(netPrincipal, displayCurrency, false)}
            </Typography>
          </Box>
        </Stack>

        {/* ฟอร์มเพิ่มรายการฝาก/ถอน */}
        <Box sx={{ p: 1.5, mb: 2, borderRadius: '12px', border: `1px solid ${borderColor}`, backgroundColor: subtleBg }}>
          <Stack spacing={1.25}>
            <Stack direction="row" spacing={1}>
              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                value={entryType}
                onChange={(_, next) => {
                  if (next) setEntryType(next);
                }}
              >
                <ToggleButton
                  value="DEPOSIT"
                  color="success"
                  sx={{ fontFamily: 'Prompt', fontWeight: 600, fontSize: '0.78rem', textTransform: 'none' }}
                >
                  <ArrowDownLeft size={14} style={{ marginRight: 4 }} /> ฝากเข้า
                </ToggleButton>
                <ToggleButton
                  value="WITHDRAW"
                  color="error"
                  sx={{ fontFamily: 'Prompt', fontWeight: 600, fontSize: '0.78rem', textTransform: 'none' }}
                >
                  <ArrowUpRight size={14} style={{ marginRight: 4 }} /> ถอนออก
                </ToggleButton>
              </ToggleButtonGroup>

              <ToggleButtonGroup
                exclusive
                size="small"
                value={entryCurrency}
                onChange={(_, next) => {
                  if (next) setEntryCurrency(next);
                }}
                sx={{ flexShrink: 0 }}
              >
                <ToggleButton value="THB" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem', px: 1.5 }}>
                  THB
                </ToggleButton>
                <ToggleButton value="USD" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem', px: 1.5 }}>
                  USD
                </ToggleButton>
              </ToggleButtonGroup>
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField
                size="small"
                type="number"
                label={`จำนวนเงิน (${entryCurrency})`}
                placeholder={entryCurrency === 'THB' ? 'เช่น 500' : 'เช่น 15'}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                inputProps={{ min: 0, step: '0.01' }}
                sx={{ flex: 1, '& .MuiOutlinedInput-root': { borderRadius: '10px', fontFamily: 'Prompt' } }}
              />
              <TextField
                size="small"
                type="date"
                label="วันที่"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ flex: 1, '& .MuiOutlinedInput-root': { borderRadius: '10px', fontFamily: 'Prompt' } }}
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField
                size="small"
                fullWidth
                label="หมายเหตุ (ไม่บังคับ)"
                placeholder="เช่น โอนเพิ่มรอบเดือน ธ.ค."
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px', fontFamily: 'Prompt' } }}
              />
              <Button
                variant="contained"
                color={entryType === 'DEPOSIT' ? 'success' : 'error'}
                startIcon={<Plus size={15} />}
                onClick={handleAddEntry}
                disabled={!amountInput || parseFloat(amountInput) <= 0}
                sx={{
                  fontFamily: 'Prompt',
                  fontWeight: 700,
                  textTransform: 'none',
                  borderRadius: '10px',
                  whiteSpace: 'nowrap',
                  px: 2,
                }}
              >
                เพิ่มรายการ
              </Button>
            </Stack>
          </Stack>
        </Box>

        {/* ตารางประวัติฝาก/ถอน */}
        {entries.length === 0 ? (
          <Box sx={{ py: 3, textAlign: 'center', borderRadius: '12px', border: `1px dashed ${borderColor}` }}>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
              ยังไม่มีรายการฝาก/ถอน — เพิ่มรายการด้านบนเพื่อเริ่มคำนวณกำไร/ขาดทุนจริงตั้งแต่เริ่ม
            </Typography>
          </Box>
        ) : (
          <TableContainer sx={{ maxHeight: 240, borderRadius: '12px', border: `1px solid ${borderColor}` }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.73rem' }}>วันที่ / ประเภท</TableCell>
                  <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.73rem' }}>หมายเหตุ</TableCell>
                  <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.73rem' }}>จำนวน</TableCell>
                  <TableCell align="center" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.73rem' }}>ลบ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {entries.map((entry) => {
                  const isDep = entry.type === 'DEPOSIT';
                  const eCur: 'THB' | 'USD' = entry.currency || 'USD';
                  const eAmt = entry.amount !== undefined ? entry.amount : entry.amountUsd;
                  return (
                    <TableRow key={entry.id}>
                      <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                        <Stack direction="row" spacing={0.6} alignItems="center">
                          <Chip
                            size="small"
                            label={isDep ? 'ฝาก' : 'ถอน'}
                            color={isDep ? 'success' : 'error'}
                            variant="outlined"
                            sx={{ height: 19, fontSize: '0.65rem', fontWeight: 700, fontFamily: 'Prompt' }}
                          />
                          <span>{entry.date}</span>
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.72rem', color: 'text.secondary' }}>
                        {entry.note}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          fontFamily: 'Prompt',
                          fontWeight: 700,
                          fontSize: '0.74rem',
                          color: isDep ? 'success.main' : 'error.main',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {isDep ? '+' : '-'}
                        {formatCurrency(eAmt, eCur, false)}
                      </TableCell>
                      <TableCell align="center">
                        <IconButton size="small" color="error" onClick={() => handleDeleteEntry(entry.id)}>
                          <Trash2 size={14} />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.25 }}>
        <Button onClick={onClose} variant="contained" color="success" sx={{ fontFamily: 'Prompt', textTransform: 'none', borderRadius: '10px', fontWeight: 600 }}>
          เรียบร้อย
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CapitalLedgerModal;
