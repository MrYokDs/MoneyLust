/**
 * Component: DataBackupModal
 * หน้าต่างจัดการสำรองข้อมูล (Export), กู้คืนข้อมูล (Import) และซิงค์ข้อมูลผ่าน GitHub Gist (Cloud Sync)
 * ออกแบบสไตล์ Minimal คงที่ (ไม่เด้งเมื่อสลับแท็บ) รองรับมือถือ และมีตัวเลือกเปิด/ปิด Auto-Sync
 */

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  Tooltip,
  Typography,
  Stack,
  Box,
  Alert,
  Divider,
  TextField,
  Checkbox,
  CircularProgress,
  useTheme,
} from '@mui/material';
import {
  Database,
  Download,
  Upload,
  Copy,
  Check,
  FileJson,
  X,
  RefreshCw,
  Cloud,
  CloudUpload,
  CloudDownload,
  Key,
  ExternalLink,
  LogOut,
} from 'lucide-react';
import { useAppDispatch } from '../store';
import { reloadFromLocalStorage } from '../store/stockPlannerSlice';
import {
  downloadBackupJson,
  copyBackupToClipboard,
  importBackupFromJson,
  getExportPayload,
} from '../utils/dataBackup';
import {
  getGistSyncStatus,
  initializeOrLinkGist,
  uploadDataToGist,
  downloadDataFromGist,
  disconnectGist,
  setAutoSyncEnabled,
  GistSyncStatus,
} from '../utils/githubGistSync';

/**
 * คอมโพเนนต์หน้าต่างสำรอง กู้คืน และซิงค์ข้อมูลคลาวด์ (Data Backup & GitHub Gist Sync Modal)
 * 
 * @returns JSX Element สำหรับปุ่มเปิดและ Dialog จัดการข้อมูล
 */
export const DataBackupModal: React.FC = () => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const dispatch = useAppDispatch();

  const [open, setOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const [pasteText, setPasteText] = useState<string>('');
  const [alertInfo, setAlertInfo] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // สถานะ GitHub Gist
  const [tokenInput, setTokenInput] = useState<string>('');
  const [syncStatus, setSyncStatus] = useState<GistSyncStatus>(getGistSyncStatus());
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // คำนวณจำนวนข้อมูลที่มีอยู่ในปัจจุบัน
  const currentPayload = open ? getExportPayload() : null;
  let plansCount = 0;
  let portfoliosCount = 0;
  if (currentPayload?.data) {
    try {
      if (currentPayload.data.wealthflow_saved_plans) {
        plansCount = JSON.parse(currentPayload.data.wealthflow_saved_plans).length || 0;
      }
      if (currentPayload.data.wealthflow_portfolios) {
        portfoliosCount = JSON.parse(currentPayload.data.wealthflow_portfolios).length || 0;
      }
    } catch {
      // ignore
    }
  }

  // อัปเดตสถานะ Gist เมื่อเปิดหน้าต่าง
  useEffect(() => {
    if (open) {
      setSyncStatus(getGistSyncStatus());
    }
  }, [open]);

  /**
   * เปิดหน้าต่าง Modal จัดการข้อมูลและซิงค์คลาวด์
   * 
   * @returns void
   */
  const handleOpen = (): void => {
    setAlertInfo(null);
    setCopied(false);
    setPasteText('');
    setSyncStatus(getGistSyncStatus());
    setOpen(true);
  };

  // ดักฟังสัญญาณเปิดหน้าต่างสำรองข้อมูลจากเมนูดรอปดาวน์บนมือถือ
  useEffect(() => {
    const handleOpenModal = () => handleOpen();
    window.addEventListener('open-data-backup-modal', handleOpenModal);
    return () => window.removeEventListener('open-data-backup-modal', handleOpenModal);
  }, []);

  /**
   * ปิดหน้าต่าง Modal
   * 
   * @returns void
   */
  const handleClose = (): void => {
    setOpen(false);
  };

  /**
   * สลับแท็บระหว่าง Cloud Sync และไฟล์สำรอง (JSON)
   * 
   * @param nextTab - ดัชนีแท็บ (0 = Cloud Sync, 1 = JSON)
   * @returns void
   */
  const handleTabChange = (nextTab: number): void => {
    setActiveTab(nextTab);
    setAlertInfo(null);
  };

  /**
   * สลับสถานะเปิด/ปิด Auto-Sync ข้อมูลอัตโนมัติ
   * 
   * @param checked - true หากเปิด Auto-Sync, false หากปิด
   * @returns void
   */
  const handleToggleAutoSync = (checked: boolean): void => {
    setAutoSyncEnabled(checked);
    setSyncStatus(getGistSyncStatus());
  };

  /**
   * บันทึกการเชื่อมต่อ GitHub Personal Access Token และสร้าง/เชื่อมต่อ Gist
   * 
   * @returns Promise<void>
   */
  const handleConnectGist = async (): Promise<void> => {
    if (!tokenInput.trim()) {
      setAlertInfo({ type: 'error', message: 'กรุณากรอก GitHub Personal Access Token' });
      return;
    }
    setIsLoading(true);
    setAlertInfo(null);

    const res = await initializeOrLinkGist(tokenInput.trim());
    setIsLoading(false);

    if (res.success) {
      setTokenInput('');
      setSyncStatus(getGistSyncStatus());
      setAlertInfo({ type: 'success', message: res.message });
    } else {
      setAlertInfo({ type: 'error', message: res.message });
    }
  };

  /**
   * อัปโหลดข้อมูลแผนการลงทุนปัจจุบันขึ้นสู่ GitHub Gist
   * 
   * @returns Promise<void>
   */
  const handleUploadToGist = async (): Promise<void> => {
    setIsLoading(true);
    setAlertInfo(null);

    const res = await uploadDataToGist();
    setIsLoading(false);

    if (res.success) {
      setSyncStatus(getGistSyncStatus());
      setAlertInfo({ type: 'success', message: res.message });
    } else {
      setAlertInfo({ type: 'error', message: res.message });
    }
  };

  /**
   * ดึงข้อมูลล่าสุดจาก GitHub Gist ลงมาเขียนทับในเครื่อง และอัปเดต Redux Store ทันที
   * 
   * @returns Promise<void>
   */
  const handleDownloadFromGist = async (): Promise<void> => {
    if (
      !window.confirm(
        'ยืนยันการดึงข้อมูลจาก Cloud มาแทนที่ข้อมูลในเครื่องนี้ใช่หรือไม่?'
      )
    ) {
      return;
    }

    setIsLoading(true);
    setAlertInfo(null);

    const res = await downloadDataFromGist();
    setIsLoading(false);

    if (res.success) {
      dispatch(reloadFromLocalStorage());
      setSyncStatus(getGistSyncStatus());
      setAlertInfo({ type: 'success', message: res.message });
    } else {
      setAlertInfo({ type: 'error', message: res.message });
    }
  };

  /**
   * ยกเลิกการเชื่อมต่อกับ GitHub Gist บนเครื่องนี้
   * 
   * @returns void
   */
  const handleDisconnectGist = (): void => {
    if (
      window.confirm(
        'ต้องการยกเลิกการเชื่อมต่อ GitHub บนเครื่องนี้ใช่หรือไม่? (ข้อมูลบน GitHub จะไม่ถูกลบ)'
      )
    ) {
      disconnectGist();
      setSyncStatus(getGistSyncStatus());
      setAlertInfo({ type: 'info', message: 'ยกเลิกการเชื่อมต่อเรียบร้อยแล้ว' });
    }
  };

  /**
   * ดาวน์โหลดไฟล์สำรองข้อมูลนามสกุล .json ลงเครื่อง
   * 
   * @returns void
   */
  const handleDownload = (): void => {
    const filename = downloadBackupJson();
    setAlertInfo({ type: 'success', message: `ดาวน์โหลดไฟล์ ${filename} เรียบร้อยแล้ว` });
  };

  /**
   * คัดลอกข้อมูล JSON ทั้งหมดลงคลิปบอร์ด
   * 
   * @returns Promise<void>
   */
  const handleCopy = async (): Promise<void> => {
    const ok = await copyBackupToClipboard();
    if (ok) {
      setCopied(true);
      setAlertInfo({ type: 'success', message: 'คัดลอกข้อมูล JSON ลงคลิปบอร์ดแล้ว' });
      setTimeout(() => setCopied(false), 2500);
    } else {
      setAlertInfo({ type: 'error', message: 'ไม่สามารถคัดลอกได้ กรุณาดาวน์โหลดเป็นไฟล์แทน' });
    }
  };

  /**
   * นำเข้าข้อมูลสำรองจากไฟล์ .json ที่ผู้ใช้อัปโหลด
   * 
   * @param e - Event เมื่อเลือกไฟล์
   * @returns void
   */
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const result = importBackupFromJson(content);
        if (result.success) {
          dispatch(reloadFromLocalStorage());
          setAlertInfo({ type: 'success', message: result.message });
        } else {
          setAlertInfo({ type: 'error', message: result.message });
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  /**
   * กู้คืนข้อมูลจากข้อความ JSON ที่ผู้ใช้นำมาวาง
   * 
   * @returns void
   */
  const handleRestoreFromPaste = (): void => {
    if (!pasteText.trim()) {
      setAlertInfo({ type: 'error', message: 'กรุณาวางข้อความ JSON ก่อนกู้คืน' });
      return;
    }

    const result = importBackupFromJson(pasteText.trim());
    if (result.success) {
      dispatch(reloadFromLocalStorage());
      setPasteText('');
      setAlertInfo({ type: 'success', message: result.message });
    } else {
      setAlertInfo({ type: 'error', message: result.message });
    }
  };

  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.08)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';
  const flatBtnSx = {
    borderRadius: '10px',
    textTransform: 'none' as const,
    fontFamily: 'Prompt',
    fontWeight: 600,
    boxShadow: 'none',
    transition: 'background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease',
    '&:hover': {
      boxShadow: 'none',
      transform: 'none',
    },
  };

  return (
    <>
      <Tooltip title="สำรองและซิงค์ข้อมูล (Cloud Sync & Backup)" arrow>
        <IconButton
          onClick={handleOpen}
          color="inherit"
          sx={{
            p: 1,
            borderRadius: '10px',
            position: 'relative',
            '&:hover': {
              backgroundColor: isLight ? 'rgba(16, 185, 129, 0.1)' : 'rgba(16, 185, 129, 0.15)',
              color: '#10b981',
            },
          }}
        >
          <Database size={19} />
          {syncStatus.isConnected && (
            <Box
              sx={{
                position: 'absolute',
                top: 4,
                right: 4,
                width: 7,
                height: 7,
                borderRadius: '50%',
                backgroundColor: '#10b981',
                boxShadow: '0 0 6px #10b981',
              }}
            />
          )}
        </IconButton>
      </Tooltip>

      <Dialog
        open={open}
        onClose={handleClose}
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
            pt: 2,
            pb: 1.5,
          }}
        >
          <Stack direction="row" alignItems="center" spacing={1.2}>
            <Box
              sx={{
                width: 30,
                height: 30,
                borderRadius: '8px',
                backgroundColor: 'rgba(16, 185, 129, 0.14)',
                color: '#10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Database size={16} />
            </Box>
            <Typography
              variant="subtitle1"
              fontWeight={700}
              sx={{ fontFamily: 'Prompt', fontSize: { xs: '0.92rem', sm: '1rem' } }}
            >
              ซิงค์ข้อมูลและสำรองไฟล์
            </Typography>
          </Stack>
          <IconButton size="small" onClick={handleClose} sx={{ opacity: 0.65, '&:hover': { opacity: 1 } }}>
            <X size={18} />
          </IconButton>
        </DialogTitle>

        {/* Minimal Segmented Tabs */}
        <Box sx={{ px: { xs: 2, sm: 2.5 }, pb: 1.5 }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 0.5,
              p: 0.5,
              borderRadius: '10px',
              backgroundColor: subtleBg,
              border: `1px solid ${borderColor}`,
            }}
          >
            {[
              { idx: 0, label: 'Cloud Sync', icon: <Cloud size={15} /> },
              { idx: 1, label: 'ไฟล์สำรอง (JSON)', icon: <FileJson size={15} /> },
            ].map((tab) => {
              const selected = activeTab === tab.idx;
              return (
                <Button
                  key={tab.idx}
                  onClick={() => handleTabChange(tab.idx)}
                  startIcon={tab.icon}
                  sx={{
                    ...flatBtnSx,
                    py: 0.75,
                    px: 1,
                    minHeight: 34,
                    borderRadius: '8px',
                    fontSize: { xs: '0.78rem', sm: '0.82rem' },
                    color: selected ? (isLight ? '#0f172a' : '#f8fafc') : 'text.secondary',
                    backgroundColor: selected
                      ? isLight
                        ? '#ffffff'
                        : 'rgba(255, 255, 255, 0.09)'
                      : 'transparent',
                    '&:hover': {
                      boxShadow: 'none',
                      transform: 'none',
                      backgroundColor: selected
                        ? isLight
                          ? '#ffffff'
                          : 'rgba(255, 255, 255, 0.11)'
                        : 'rgba(255, 255, 255, 0.04)',
                    },
                  }}
                >
                  {tab.label}
                </Button>
              );
            })}
          </Box>
        </Box>

        {/* Fixed-rhythm Scrollable Content (ป้องกัน Layout เด้งเมื่อสลับแท็บ) */}
        <DialogContent
          sx={{
            px: { xs: 2, sm: 2.5 },
            pt: 0.5,
            pb: 2,
            minHeight: { xs: 310, sm: 330 },
            maxHeight: '68vh',
            overflowY: 'auto',
          }}
        >
          {/* Compact 1-line Local Data Strip */}
          <Box
            sx={{
              mb: 2,
              px: 1.5,
              py: 1,
              borderRadius: '10px',
              backgroundColor: subtleBg,
              border: `1px solid ${borderColor}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              flexWrap: 'wrap',
            }}
          >
            <Typography variant="caption" sx={{ fontFamily: 'Prompt', color: 'text.secondary', fontSize: '0.78rem' }}>
              บนเครื่อง:{' '}
              <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>
                {plansCount} แผน · {portfoliosCount} พอร์ต
              </Box>
            </Typography>
            <Stack direction="row" alignItems="center" spacing={0.7}>
              <Box
                sx={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  backgroundColor: syncStatus.isConnected ? '#10b981' : '#64748b',
                }}
              />
              <Typography
                variant="caption"
                sx={{
                  fontFamily: 'Prompt',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  color: syncStatus.isConnected ? '#10b981' : 'text.secondary',
                }}
              >
                {syncStatus.isConnected ? 'เชื่อมต่อแล้ว' : 'ยังไม่เชื่อมต่อ'}
              </Typography>
            </Stack>
          </Box>

          {alertInfo && (
            <Alert
              severity={alertInfo.type}
              onClose={() => setAlertInfo(null)}
              sx={{
                mb: 2,
                py: 0.25,
                borderRadius: '10px',
                fontSize: '0.78rem',
                fontFamily: 'Prompt',
                alignItems: 'center',
              }}
            >
              {alertInfo.message}
            </Alert>
          )}

          {/* ==================== TAB 0: Cloud Sync ==================== */}
          {activeTab === 0 && (
            <Box>
              {!syncStatus.isConnected ? (
                <Stack spacing={1.75}>
                  <Typography variant="caption" sx={{ color: 'text.secondary', lineHeight: 1.55, fontFamily: 'Prompt' }}>
                    เชื่อมต่อ GitHub Secret Gist (ส่วนตัว) เพื่อซิงค์แผนและพอร์ตข้ามอุปกรณ์ได้ฟรี โดยเก็บ Token ไว้เฉพาะในเบราว์เซอร์นี้เท่านั้น
                  </Typography>

                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.75, fontFamily: 'Prompt' }}>
                      GitHub Personal Access Token (สิทธิ์ gist)
                    </Typography>
                    <TextField
                      fullWidth
                      size="small"
                      type="password"
                      placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      InputProps={{
                        startAdornment: <Key size={15} style={{ marginRight: 8, opacity: 0.55 }} />,
                        sx: { borderRadius: '10px', fontSize: '0.84rem' },
                      }}
                    />
                  </Box>

                  <Button
                    fullWidth
                    variant="contained"
                    onClick={handleConnectGist}
                    disabled={isLoading || !tokenInput.trim()}
                    startIcon={isLoading ? <CircularProgress size={15} color="inherit" /> : <Cloud size={16} />}
                    sx={{
                      ...flatBtnSx,
                      py: 1,
                      backgroundColor: '#10b981',
                      color: '#ffffff',
                      '&:hover': { backgroundColor: '#059669', boxShadow: 'none', transform: 'none' },
                    }}
                  >
                    {isLoading ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อ Cloud Sync'}
                  </Button>
                </Stack>
              ) : (
                <Stack spacing={1.75}>
                  {/* Minimal Gist Status Box */}
                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: '12px',
                      border: `1px solid ${borderColor}`,
                      backgroundColor: subtleBg,
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.75}>
                      <Typography variant="body2" fontWeight={600} sx={{ fontFamily: 'Prompt', fontSize: '0.84rem' }}>
                        GitHub Secret Gist
                      </Typography>
                      {syncStatus.gistUrl && (
                        <Tooltip title="เปิดดูบน GitHub Gist">
                          <IconButton
                            size="small"
                            component="a"
                            href={syncStatus.gistUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            sx={{ p: 0.5, color: 'text.secondary', '&:hover': { color: '#10b981' } }}
                          >
                            <ExternalLink size={15} />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Stack>

                    <Typography
                      variant="caption"
                      sx={{
                        color: 'text.secondary',
                        display: 'block',
                        fontFamily: 'monospace',
                        fontSize: '0.73rem',
                        wordBreak: 'break-all',
                        mb: 0.5,
                      }}
                    >
                      ID: {syncStatus.gistId || '-'}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', fontFamily: 'Prompt', fontSize: '0.75rem' }}>
                      ซิงค์ล่าสุด: {syncStatus.lastSyncAt ? new Date(syncStatus.lastSyncAt).toLocaleString('th-TH') : 'ยังไม่มีการซิงค์'}
                    </Typography>
                  </Box>

                  {/* Auto-Sync Checkbox Toggle */}
                  <Box
                    onClick={() => handleToggleAutoSync(!syncStatus.autoSyncEnabled)}
                    sx={{
                      px: 1.5,
                      py: 1,
                      borderRadius: '12px',
                      border: `1px solid ${
                        syncStatus.autoSyncEnabled ? 'rgba(16, 185, 129, 0.35)' : borderColor
                      }`,
                      backgroundColor: syncStatus.autoSyncEnabled
                        ? isLight
                          ? 'rgba(16, 185, 129, 0.05)'
                          : 'rgba(16, 185, 129, 0.07)'
                        : subtleBg,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 1,
                      cursor: 'pointer',
                      userSelect: 'none',
                    }}
                  >
                    <Checkbox
                      size="small"
                      checked={syncStatus.autoSyncEnabled}
                      onChange={(e) => handleToggleAutoSync(e.target.checked)}
                      onClick={(e) => e.stopPropagation()}
                      sx={{
                        p: 0.25,
                        mt: 0.15,
                        color: 'text.secondary',
                        '&.Mui-checked': { color: '#10b981' },
                      }}
                    />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} sx={{ fontFamily: 'Prompt', fontSize: '0.82rem', lineHeight: 1.35 }}>
                        เปิด Auto-Sync ข้อมูลอัตโนมัติ
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary', fontFamily: 'Prompt', fontSize: '0.72rem', display: 'block' }}>
                        อัปโหลดอัตโนมัติเมื่อแก้ข้อมูล + ดึงอัปเดตตอนเปิดเว็บและทุก 1 นาที
                      </Typography>
                    </Box>
                  </Box>

                  {/* Action Buttons */}
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                    <Button
                      variant="contained"
                      fullWidth
                      startIcon={isLoading ? <CircularProgress size={15} color="inherit" /> : <CloudUpload size={16} />}
                      onClick={handleUploadToGist}
                      disabled={isLoading}
                      sx={{
                        ...flatBtnSx,
                        py: 1,
                        fontSize: '0.8rem',
                        backgroundColor: '#10b981',
                        color: '#ffffff',
                        '&:hover': { backgroundColor: '#059669', boxShadow: 'none', transform: 'none' },
                      }}
                    >
                      อัปโหลด (Push)
                    </Button>
                    <Button
                      variant="outlined"
                      fullWidth
                      startIcon={isLoading ? <CircularProgress size={15} color="inherit" /> : <CloudDownload size={16} />}
                      onClick={handleDownloadFromGist}
                      disabled={isLoading}
                      sx={{
                        ...flatBtnSx,
                        py: 1,
                        fontSize: '0.8rem',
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
                      ดึงข้อมูล (Pull)
                    </Button>
                  </Stack>
                </Stack>
              )}
            </Box>
          )}

          {/* ==================== TAB 1: JSON Backup ==================== */}
          {activeTab === 1 && (
            <Stack spacing={2}>
              {/* Export */}
              <Box>
                <Typography variant="caption" fontWeight={700} sx={{ fontFamily: 'Prompt', display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
                  <Download size={14} color="#10b981" /> ส่งออกข้อมูล (Export)
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <Button
                    variant="outlined"
                    fullWidth
                    startIcon={<FileJson size={15} />}
                    onClick={handleDownload}
                    sx={{ ...flatBtnSx, py: 0.85, fontSize: '0.78rem', color: 'text.primary', borderColor }}
                  >
                    ดาวน์โหลด .json
                  </Button>
                  <Button
                    variant="outlined"
                    fullWidth
                    startIcon={copied ? <Check size={15} color="#10b981" /> : <Copy size={15} />}
                    onClick={handleCopy}
                    sx={{ ...flatBtnSx, py: 0.85, fontSize: '0.78rem', color: 'text.primary', borderColor }}
                  >
                    {copied ? 'คัดลอกแล้ว' : 'คัดลอก JSON'}
                  </Button>
                </Stack>
              </Box>

              <Divider sx={{ borderColor }} />

              {/* Import */}
              <Box>
                <Typography variant="caption" fontWeight={700} sx={{ fontFamily: 'Prompt', display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
                  <Upload size={14} color="#3b82f6" /> กู้คืนข้อมูล (Import)
                </Typography>
                <Stack spacing={1.25}>
                  <Button
                    variant="contained"
                    component="label"
                    fullWidth
                    startIcon={<Upload size={15} />}
                    sx={{
                      ...flatBtnSx,
                      py: 0.9,
                      fontSize: '0.78rem',
                      backgroundColor: '#3b82f6',
                      color: '#ffffff',
                      '&:hover': { backgroundColor: '#2563eb', boxShadow: 'none', transform: 'none' },
                    }}
                  >
                    เลือกไฟล์สำรอง (.json)
                    <input type="file" accept=".json" hidden onChange={handleFileUpload} />
                  </Button>

                  <TextField
                    placeholder="หรือวางข้อความ JSON ที่นี่..."
                    multiline
                    rows={2}
                    fullWidth
                    size="small"
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    InputProps={{
                      sx: { borderRadius: '10px', fontSize: '0.74rem', fontFamily: 'monospace' },
                    }}
                  />

                  {pasteText.trim() && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="info"
                      startIcon={<RefreshCw size={14} />}
                      onClick={handleRestoreFromPaste}
                      sx={{ ...flatBtnSx, fontSize: '0.76rem' }}
                    >
                      กู้คืนจากข้อความที่วาง
                    </Button>
                  )}
                </Stack>
              </Box>
            </Stack>
          )}
        </DialogContent>

        {/* Minimal Balanced Footer */}
        <DialogActions
          sx={{
            px: { xs: 2, sm: 2.5 },
            py: 1.25,
            borderTop: `1px solid ${borderColor}`,
            justifyContent: syncStatus.isConnected && activeTab === 0 ? 'space-between' : 'flex-end',
          }}
        >
          {syncStatus.isConnected && activeTab === 0 && (
            <Button
              variant="text"
              color="error"
              size="small"
              startIcon={<LogOut size={14} />}
              onClick={handleDisconnectGist}
              sx={{ ...flatBtnSx, fontSize: '0.75rem', px: 1, opacity: 0.85 }}
            >
              ยกเลิกเชื่อมต่อ
            </Button>
          )}
          <Button
            onClick={handleClose}
            size="small"
            sx={{ ...flatBtnSx, fontSize: '0.8rem', color: 'text.secondary', px: 1.5 }}
          >
            ปิด
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default DataBackupModal;
