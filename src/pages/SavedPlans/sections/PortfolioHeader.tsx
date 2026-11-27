/**
 * Route: /portfolio/:id
 * Section: PortfolioHeader (ส่วนหัวพอร์ตโฟลิโอ ปุ่มจัดการแผน และปุ่มสลับมุมมอง Grid/Table แบบ Minimal & Responsive)
 */

import React from 'react';
import {
  Stack,
  Box,
  Typography,
  Button,
  ToggleButtonGroup,
  ToggleButton,
  Chip,
  useTheme,
} from '@mui/material';
import { FolderHeart, TrendingUp, Trash2, FolderX, LayoutGrid, List } from 'lucide-react';

interface PortfolioHeaderProps {
  portfolioName: string;
  plansCount: number;
  portfolioId: string;
  hasTimelineItems: boolean;
  viewMode: 'grid' | 'table';
  onViewModeChange: (mode: 'grid' | 'table') => void;
  onAddNewPlan: () => void;
  onDeletePortfolio: () => void;
  onClearAll: () => void;
}

/**
 * คอมโพเนนต์ส่วนหัวของหน้ารายละเอียดพอร์ตโฟลิโอ
 * แสดงชื่อพอร์ต จำนวนแผน ปุ่มดำเนินการ และตัวสลับมุมมอง Grid/ตาราง โดยไม่ล้นขอบหรือเด้งในทุกขนาดหน้าจอ
 * 
 * @param props - ข้อมูลพอร์ตและฟังก์ชัน Callback สำหรับการจัดการ
 * @returns JSX Element ส่วนหัวของหน้าพอร์ตโฟลิโอ
 */
export const PortfolioHeader: React.FC<PortfolioHeaderProps> = ({
  portfolioName,
  plansCount,
  portfolioId,
  hasTimelineItems,
  viewMode,
  onViewModeChange,
  onAddNewPlan,
  onDeletePortfolio,
  onClearAll,
}) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.09)';

  const flatBtnSx = {
    borderRadius: '10px',
    fontFamily: 'Prompt',
    fontWeight: 600,
    fontSize: '0.8rem',
    textTransform: 'none' as const,
    whiteSpace: 'nowrap' as const,
    minHeight: 36,
    px: 1.5,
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
      mb={{ xs: 2.5, sm: 3.5 }}
      gap={1.75}
    >
      {/* ซ้าย: ชื่อพอร์ต + จำนวนแผน (ไม่ตัดบรรทัดแยกชื่อกับตัวเลข) */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1.25}
        sx={{ minWidth: 0 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.25} sx={{ minWidth: 0 }}>
          <Box
            sx={{
              width: 36,
              height: 36,
              borderRadius: '10px',
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.22)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <FolderHeart size={20} />
          </Box>
          <Typography
            variant="h5"
            fontWeight={700}
            fontFamily="Prompt"
            noWrap
            sx={{ fontSize: { xs: '1.15rem', sm: '1.35rem' }, letterSpacing: '-0.01em' }}
          >
            {portfolioName}
          </Typography>
          <Chip
            label={`${plansCount} แผน`}
            size="small"
            sx={{
              height: 24,
              fontFamily: 'Prompt',
              fontSize: '0.73rem',
              fontWeight: 600,
              borderRadius: '8px',
              backgroundColor: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.07)',
              color: 'text.secondary',
              flexShrink: 0,
            }}
          />
        </Stack>
      </Stack>

      {/* ขวา: แถบปุ่มดำเนินการและตัวสลับมุมมอง (จัดเรียงเป็นระเบียบ ไม่ล้นจอ) */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent={{ xs: 'flex-start', lg: 'flex-end' }}
        flexWrap="wrap"
        useFlexGap
        gap={1}
        sx={{ width: { xs: '100%', lg: 'auto' } }}
      >
        {/* 1. ปุ่มสร้างแผนใหม่ (Action หลัก) */}
        <Button
          variant="contained"
          size="small"
          onClick={onAddNewPlan}
          startIcon={<TrendingUp size={15} />}
          sx={{
            ...flatBtnSx,
            flex: { xs: '1 1 100%', sm: 'initial' },
            backgroundColor: '#10b981',
            color: '#ffffff',
            '&:hover': {
              backgroundColor: '#059669',
              boxShadow: 'none',
              transform: 'none',
            },
          }}
        >
          สร้างแผนใหม่
        </Button>

        {/* 2. ปุ่มล้างแผนทั้งหมด (Minimal Outlined Amber) */}
        {hasTimelineItems && (
          <Button
            variant="outlined"
            size="small"
            onClick={onClearAll}
            startIcon={<Trash2 size={14} />}
            sx={{
              ...flatBtnSx,
              flex: { xs: '1 1 calc(50% - 4px)', sm: 'initial' },
              color: isLight ? '#b45309' : '#fbbf24',
              borderColor: isLight ? 'rgba(217, 119, 6, 0.35)' : 'rgba(251, 191, 36, 0.3)',
              backgroundColor: isLight ? 'rgba(245, 158, 11, 0.06)' : 'rgba(245, 158, 11, 0.08)',
              '&:hover': {
                borderColor: '#f59e0b',
                backgroundColor: isLight ? 'rgba(245, 158, 11, 0.14)' : 'rgba(245, 158, 11, 0.16)',
                boxShadow: 'none',
                transform: 'none',
              },
            }}
          >
            ล้างแผนทั้งหมด
          </Button>
        )}

        {/* 3. ปุ่มลบพอร์ตนี้ (Minimal Outlined Red) */}
        {portfolioId !== 'unassigned' && (
          <Button
            variant="outlined"
            size="small"
            onClick={onDeletePortfolio}
            startIcon={<FolderX size={14} />}
            sx={{
              ...flatBtnSx,
              flex: { xs: '1 1 calc(50% - 4px)', sm: 'initial' },
              color: isLight ? '#dc2626' : '#f87171',
              borderColor: isLight ? 'rgba(220, 38, 38, 0.32)' : 'rgba(248, 113, 113, 0.3)',
              backgroundColor: isLight ? 'rgba(239, 68, 68, 0.05)' : 'rgba(239, 68, 68, 0.08)',
              '&:hover': {
                borderColor: '#ef4444',
                backgroundColor: isLight ? 'rgba(239, 68, 68, 0.12)' : 'rgba(239, 68, 68, 0.16)',
                boxShadow: 'none',
                transform: 'none',
              },
            }}
          >
            ลบพอร์ตนี้
          </Button>
        )}

        {/* 4. ตัวสลับมุมมอง Grid / ตาราง */}
        {hasTimelineItems && (
          <ToggleButtonGroup
            value={viewMode}
            exclusive
            onChange={(_, val) => val && onViewModeChange(val)}
            size="small"
            sx={{
              flex: { xs: '1 1 100%', sm: 'initial' },
              height: 36,
              backgroundColor: isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)',
              borderRadius: '10px',
              p: '2px',
              border: `1px solid ${borderColor}`,
              '& .MuiToggleButtonGroup-grouped': {
                border: 0,
                borderRadius: '8px !important',
                margin: 0,
              },
              '& .MuiToggleButton-root': {
                flex: { xs: 1, sm: 'initial' },
                px: 1.5,
                py: 0.4,
                color: 'text.secondary',
                fontFamily: 'Prompt',
                fontSize: '0.78rem',
                fontWeight: 600,
                textTransform: 'none',
                whiteSpace: 'nowrap',
                '&.Mui-selected': {
                  backgroundColor: 'rgba(16, 185, 129, 0.16)',
                  color: '#10b981',
                  '&:hover': {
                    backgroundColor: 'rgba(16, 185, 129, 0.22)',
                  },
                },
              },
            }}
          >
            <ToggleButton value="grid" aria-label="grid view">
              <LayoutGrid size={14} style={{ marginRight: 5 }} />
              Grid
            </ToggleButton>
            <ToggleButton value="table" aria-label="table view">
              <List size={14} style={{ marginRight: 5 }} />
              ตาราง
            </ToggleButton>
          </ToggleButtonGroup>
        )}
      </Stack>
    </Stack>
  );
};

export default PortfolioHeader;
