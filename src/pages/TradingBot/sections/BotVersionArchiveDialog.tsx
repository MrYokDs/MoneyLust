/**
 * Route: /bot
 * Section: BotVersionArchiveDialog (หน้าต่างบันทึกประวัติการเทรดรายเวอร์ชันกฎบอทลง GitHub Gist และตารางเปรียบเทียบย้อนหลัง)
 */

import React, { useEffect, useState } from 'react';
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Alert,
  CircularProgress,
  IconButton,
  useTheme,
} from '@mui/material';
import { GitCommitHorizontal, Download, RefreshCw, X, Save, Trash2 } from 'lucide-react';
import dayjs from 'dayjs';
import { useSnackbar } from 'notistack';
import {
  BotVersionSnapshot,
  buildBotVersionSnapshot,
  deleteBotVersionSnapshotFromGit,
  fetchBotVersionHistory,
  saveBotVersionSnapshotToGit,
} from '../../../utils/botRemoteSync';
import { formatCurrency } from '../../../utils/stockMath';
import { APP_VERSION } from '../../../utils/version';
import { BotConfig, PaperAccountState } from '../types';

interface BotVersionArchiveDialogProps {
  /** สถานะเปิด/ปิดหน้าต่าง */
  open: boolean;
  /** ฟังก์ชันปิดหน้าต่าง */
  onClose: () => void;
  /** สถานะพอร์ตจำลองปัจจุบัน */
  account: PaperAccountState;
  /** ค่าตั้งค่ากฎบอทปัจจุบัน */
  config: BotConfig;
  /** สถานะการเชื่อมต่อ GitHub Gist Sync */
  isRemoteSyncConnected: boolean;
  /** ชื่ออุปกรณ์ปัจจุบัน */
  deviceLabel: string;
  /** Callback แจ้งบันทึก Log เมื่ออัปโหลดลง Git สำเร็จ */
  onSavedLog?: (message: string) => void;
}

/**
 * หน้าต่างบันทึกประวัติการเทรดของกฎบอทแต่ละเวอร์ชันลง GitHub Gist (moneylust_bot_version_history.json)
 * พร้อมตารางเปรียบเทียบผลลัพธ์ข้ามเวอร์ชันและปุ่ม Export CSV ย้อนหลัง
 * 
 * @param props - ข้อมูลพอร์ต, ค่าตั้งค่ากฎ, สถานะ Gist และ Callback
 * @returns JSX Element หน้าต่างบันทึกและเปรียบเทียบเวอร์ชันกฎบอท
 */
export const BotVersionArchiveDialog: React.FC<BotVersionArchiveDialogProps> = ({
  open,
  onClose,
  account,
  config,
  isRemoteSyncConnected,
  deviceLabel,
  onSavedLog,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';
  const { enqueueSnackbar } = useSnackbar();

  const [snapshots, setSnapshots] = useState<BotVersionSnapshot[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [note, setNote] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  /**
   * โหลดรายการประวัติรายเวอร์ชันทั้งหมดจาก GitHub Gist
   */
  const loadSnapshots = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchBotVersionHistory();
    setSnapshots(res.snapshots);
    if (!res.success && res.message) {
      setErrorMsg(res.message);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (open) {
      setConfirmDeleteId(null);
      void loadSnapshots();
    }
  }, [open]);

  /**
   * ลบรายการ Snapshot ประวัติการเทรดเก่าออกจาก GitHub Gist และอัปเดตตารางทันที
   *
   * @param snap - ข้อมูล Snapshot ที่ต้องการลบ
   */
  const handleDeleteSnapshot = async (snap: BotVersionSnapshot) => {
    if (!isRemoteSyncConnected) {
      enqueueSnackbar('กรุณาเชื่อมต่อ GitHub Gist Sync ก่อนลบประวัติบน Git', { variant: 'warning' });
      return;
    }

    setDeletingId(snap.id);
    setErrorMsg(null);
    const res = await deleteBotVersionSnapshotFromGit(snap.id);
    setDeletingId(null);
    setConfirmDeleteId(null);

    if (res.success) {
      setSnapshots(res.snapshots);
      const msg = `ลบประวัติรอบ ${snap.botVersion} (${snap.savedAt}) ออกจาก Git สำเร็จ`;
      enqueueSnackbar(msg, { variant: 'info' });
      onSavedLog?.(msg);
    } else {
      setErrorMsg(res.message || 'ไม่สามารถลบประวัติบน Git ได้');
      enqueueSnackbar(res.message || 'ไม่สามารถลบประวัติบน Git ได้', { variant: 'error' });
    }
  };

  /**
   * สร้าง Snapshot ของพอร์ตจำลองและกฎบอทปัจจุบันแล้วบันทึกลง GitHub Gist
   */
  const handleSaveCurrentVersion = async () => {
    if (!isRemoteSyncConnected) {
      enqueueSnackbar('กรุณาเชื่อมต่อ GitHub Gist Sync ก่อนบันทึกประวัติลง Git', { variant: 'warning' });
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    const snapshot = buildBotVersionSnapshot(account, config, deviceLabel, note);
    const { netPL } = snapshot.summary;
    const versionLabel = snapshot.botVersion;

    const res = await saveBotVersionSnapshotToGit(snapshot);
    setSaving(false);

    if (res.success) {
      setSnapshots(res.snapshots);
      setNote('');
      const msg = `บันทึกประวัติกฎ ${versionLabel} ลง Git สำเร็จ (${snapshot.summary.totalTrades} รายการ | P/L ${netPL >= 0 ? '+' : ''}$${netPL.toFixed(2)})`;
      enqueueSnackbar(msg, { variant: 'success' });
      onSavedLog?.(msg);
    } else {
      setErrorMsg(res.message || 'ไม่สามารถบันทึกประวัติลง Git ได้');
      enqueueSnackbar(res.message || 'ไม่สามารถบันทึกประวัติลง Git ได้', { variant: 'error' });
    }
  };

  /**
   * ส่งออกประวัติเทรดของ Snapshot เวอร์ชันที่เลือกเป็นไฟล์ CSV
   * 
   * @param snap - ข้อมูล Snapshot ของเวอร์ชันที่ต้องการส่งออก
   */
  const handleExportSnapshotCsv = (snap: BotVersionSnapshot) => {
    const headers = [
      'เวอร์ชันกฎบอท',
      'เวลาทำรายการ',
      'ฝั่ง',
      'หุ้น',
      'ไม้ที่',
      '% เข้าซื้อไม้แรก',
      'จำนวนหุ้น',
      'ราคา (USD)',
      'มูลค่ารวม (USD)',
      'ค่าธรรมเนียม (USD)',
      'กำไร/ขาดทุน (USD)',
      'กำไร/ขาดทุน (%)',
      'ช่วงเวลาตลาดตอนเข้าซื้อ',
      'ที่มาการเข้าซื้อ',
      'กฎที่ขาด (โหมดบังคับซื้อ)',
      'เหตุผล',
    ];
    const rows = snap.trades.map((t) => [
      t.botVersion || snap.botVersion,
      t.executedAt,
      t.side,
      t.symbol,
      t.trancheLabel || '',
      t.entryChangePercent !== undefined ? `${t.entryChangePercent.toFixed(1)}%` : '',
      t.shares,
      t.price.toFixed(4),
      (t.totalAmount ?? t.shares * t.price).toFixed(2),
      t.fee.toFixed(4),
      t.realizedPL !== undefined ? t.realizedPL.toFixed(2) : '',
      t.realizedPLPercent !== undefined ? `${t.realizedPLPercent.toFixed(2)}%` : '',
      `"${(t.marketSessionLabel || '').replace(/"/g, '""')}"`,
      `"${(t.entrySourceLabel || '').replace(/"/g, '""')}"`,
      `"${(t.missedRules || '').replace(/"/g, '""')}"`,
      `"${(t.reason || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `moneylust_bot_${snap.botVersion}_${dayjs(snap.savedAtMs).format('YYYYMMDD_HHmm')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: '16px',
          backgroundImage: 'none',
          border: `1px solid ${borderColor}`,
        },
      }}
    >
      <DialogTitle sx={{ pb: 1.25 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <GitCommitHorizontal size={20} color="#10b981" />
            <Box>
              <Typography variant="subtitle1" fontWeight={700} fontFamily="Prompt">
                บันทึกและเปรียบเทียบประวัติรายเวอร์ชันกฎบอท (Git Archive)
              </Typography>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                จัดเก็บลงไฟล์ moneylust_bot_version_history.json บน GitHub Gist (สูงสุด 50 รอบ · บันทึกอัตโนมัติทุกวันตอนตลาดปิด)
              </Typography>
            </Box>
          </Stack>
          <Stack direction="row" spacing={0.5} alignItems="center">
            <IconButton size="small" onClick={() => void loadSnapshots()} disabled={loading}>
              <RefreshCw size={15} />
            </IconButton>
            <IconButton size="small" onClick={onClose}>
              <X size={16} />
            </IconButton>
          </Stack>
        </Stack>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor }}>
        {!isRemoteSyncConnected && (
          <Alert severity="warning" sx={{ mb: 2, borderRadius: '10px', fontFamily: 'Prompt', fontSize: '0.8rem' }}>
            ยังไม่ได้เชื่อมต่อ GitHub Gist Sync — กรุณาตั้งค่า Token &amp; Gist ID ที่ปุ่มฐานข้อมูลมุมขวาบนก่อนบันทึกประวัติลง Git
          </Alert>
        )}

        {errorMsg && isRemoteSyncConnected && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: '10px', fontFamily: 'Prompt', fontSize: '0.8rem' }}>
            {errorMsg}
          </Alert>
        )}

        {/* แถบบันทึกประวัติรอบปัจจุบัน */}
        <Box
          sx={{
            p: 1.75,
            mb: 2,
            borderRadius: '12px',
            border: `1px solid ${borderColor}`,
            backgroundColor: subtleBg,
          }}
        >
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} alignItems={{ xs: 'stretch', sm: 'center' }}>
            <TextField
              fullWidth
              size="small"
              label={`โน้ตสำหรับรอบกฎ v${APP_VERSION} (ไม่บังคับ)`}
              placeholder="เช่น เทสคืน 18 ธ.ค. (TP 10% ลดครึ่งหลัง 15น. / ย่อ 15%)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={saving || !isRemoteSyncConnected}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px', fontFamily: 'Prompt', fontSize: '0.82rem' } }}
            />
            <Button
              variant="contained"
              color="success"
              startIcon={saving ? <CircularProgress size={14} color="inherit" /> : <Save size={15} />}
              onClick={() => void handleSaveCurrentVersion()}
              disabled={saving || !isRemoteSyncConnected}
              sx={{
                fontFamily: 'Prompt',
                fontWeight: 700,
                fontSize: '0.8rem',
                textTransform: 'none',
                borderRadius: '10px',
                px: 2.25,
                whiteSpace: 'nowrap',
              }}
            >
              {saving ? 'กำลังบันทึก...' : `บันทึกรอบ v${APP_VERSION} ลง Git`}
            </Button>
          </Stack>
          <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ display: 'block', mt: 0.75, fontSize: '0.7rem' }}>
            ข้อมูลที่จะบันทึก: เงินต้น {formatCurrency(account.initialCash, 'USD', false)} · ประวัติเทรด {account.trades.length} รายการ · กฎ TP {config.takeProfitPercent}% (ลดครึ่งหลัง {config.tpHalfAfterMinutes ?? 15} น.) / SL {config.stopLossPercent}% / ย่อ {config.minPullbackFromHighPercent}% / ถือสูงสุด {config.maxOpenPositions} ตัว
          </Typography>
        </Box>

        {/* ตารางเปรียบเทียบประวัติรายเวอร์ชัน */}
        {loading ? (
          <Stack alignItems="center" py={5} spacing={1}>
            <CircularProgress size={26} />
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
              กำลังโหลดประวัติรายเวอร์ชันจาก GitHub Gist...
            </Typography>
          </Stack>
        ) : snapshots.length === 0 ? (
          <Box sx={{ py: 5, textAlign: 'center', borderRadius: '12px', border: `1px dashed ${borderColor}` }}>
            <Typography variant="body2" fontWeight={600} fontFamily="Prompt">
              ยังไม่มีประวัติที่บันทึกไว้บน Git
            </Typography>
            <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
              กดปุ่มด้านบนเพื่อบันทึกผลทดสอบของกฎแต่ละเวอร์ชันเก็บไว้เปรียบเทียบในอนาคต
            </Typography>
          </Box>
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>เวอร์ชัน / เวลา</TableCell>
                  <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>พอร์ต / กำไรสุทธิ</TableCell>
                  <TableCell align="right" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>Win Rate / ค่าธรรมเนียม</TableCell>
                  <TableCell sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>สรุปกฎที่ใช้</TableCell>
                  <TableCell align="center" sx={{ fontFamily: 'Prompt', fontWeight: 700, fontSize: '0.74rem' }}>จัดการ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {snapshots.map((snap) => {
                  const isProfit = snap.summary.netPL >= 0;
                  const isConfirmingDelete = confirmDeleteId === snap.id;
                  const isDeletingThis = deletingId === snap.id;
                  return (
                    <TableRow key={snap.id}>
                      <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Chip
                            size="small"
                            label={snap.botVersion}
                            color="primary"
                            variant="outlined"
                            sx={{ height: 20, fontSize: '0.68rem', fontFamily: 'monospace', fontWeight: 700 }}
                          />
                          <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                            {snap.savedAt}
                          </Typography>
                        </Stack>
                        {snap.note && (
                          <Typography variant="caption" fontFamily="Prompt" sx={{ display: 'block', mt: 0.35, color: 'text.primary' }}>
                            {snap.note}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
                        <Box fontWeight={700}>
                          {formatCurrency(snap.summary.totalEquity, 'USD', false)}{' '}
                          <Typography component="span" variant="caption" color="text.secondary">
                            (ทุน {formatCurrency(snap.summary.initialCash, 'USD', false)})
                          </Typography>
                        </Box>
                        <Box fontWeight={700} sx={{ color: isProfit ? 'success.main' : 'error.main' }}>
                          {isProfit ? '+' : ''}
                          {formatCurrency(snap.summary.netPL, 'USD', false)} ({isProfit ? '+' : ''}
                          {snap.summary.netPLPercent.toFixed(2)}%)
                        </Box>
                      </TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'Prompt', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
                        <Box fontWeight={600}>
                          {snap.summary.winRatePercent.toFixed(1)}% ({snap.summary.winTrades}W / {snap.summary.lossTrades}L)
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.67rem' }}>
                          {snap.summary.totalTrades} ออเดอร์ · ค่าธรรมเนียม ${snap.summary.totalFees.toFixed(2)}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'Prompt', fontSize: '0.7rem', color: 'text.secondary', minWidth: 210 }}>
                        TP {snap.config.takeProfitPercent}% (½ หลัง {snap.config.tpHalfAfterMinutes ?? 15}น.) · SL {snap.config.stopLossPercent}% · ย่อ {snap.config.minPullbackFromHighPercent}% · ถือ {snap.config.maxOpenPositions} ตัว · สแกน {snap.config.scanIntervalSeconds}วิ
                      </TableCell>
                      <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                        {isConfirmingDelete ? (
                          <Stack direction="row" spacing={0.5} justifyContent="center" alignItems="center">
                            <Button
                              size="small"
                              variant="contained"
                              color="error"
                              disabled={isDeletingThis}
                              onClick={() => void handleDeleteSnapshot(snap)}
                              sx={{
                                minWidth: 'auto',
                                px: 1,
                                py: 0.25,
                                fontSize: '0.68rem',
                                fontFamily: 'Prompt',
                                fontWeight: 700,
                                textTransform: 'none',
                                borderRadius: '6px',
                              }}
                            >
                              {isDeletingThis ? <CircularProgress size={12} color="inherit" /> : 'ยืนยันลบ'}
                            </Button>
                            <IconButton
                              size="small"
                              disabled={isDeletingThis}
                              onClick={() => setConfirmDeleteId(null)}
                              title="ยกเลิก"
                            >
                              <X size={13} />
                            </IconButton>
                          </Stack>
                        ) : (
                          <Stack direction="row" spacing={0.25} justifyContent="center" alignItems="center">
                            <IconButton
                              size="small"
                              color="success"
                              onClick={() => handleExportSnapshotCsv(snap)}
                              disabled={snap.trades.length === 0 || Boolean(deletingId)}
                              title="ดาวน์โหลด CSV ของรอบนี้"
                            >
                              <Download size={15} />
                            </IconButton>
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setConfirmDeleteId(snap.id)}
                              disabled={!isRemoteSyncConnected || Boolean(deletingId)}
                              title="ลบรายการบันทึกนี้"
                              sx={{ opacity: 0.75, '&:hover': { opacity: 1 } }}
                            >
                              <Trash2 size={15} />
                            </IconButton>
                          </Stack>
                        )}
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
        <Button onClick={onClose} color="inherit" sx={{ fontFamily: 'Prompt', textTransform: 'none', borderRadius: '8px' }}>
          ปิด
        </Button>
      </DialogActions>
    </Dialog>
  );
};

