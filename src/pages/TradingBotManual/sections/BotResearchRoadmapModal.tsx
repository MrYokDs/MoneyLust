/**
 * Route: /bot/manual
 * Section: BotResearchRoadmapModal (หน้าต่าง Popup แสดงหัวข้อและสมมติฐานที่บอทกำลังเก็บข้อมูลวิจัยเพื่อพัฒนาต่อ)
 */

import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Stack,
  Typography,
  Button,
  Chip,
  IconButton,
  Alert,
  useTheme,
} from '@mui/material';
import { FlaskConical, Wallet, ShieldQuestion, Clock, X } from 'lucide-react';
import { APP_VERSION } from '../../../utils/version';

interface BotResearchRoadmapModalProps {
  /** สถานะเปิด/ปิดหน้าต่าง Popup */
  open: boolean;
  /** ฟังก์ชันปิดหน้าต่าง Popup */
  onClose: () => void;
}

/**
 * หน้าต่าง Popup Modal แสดงรายการสมมติฐานและข้อมูลที่บอทกำลังเก็บสถิติวิจัยอยู่ในเวอร์ชันปัจจุบัน
 * 
 * @param props - สถานะเปิด/ปิดและ Callback ปิดหน้าต่าง
 * @returns JSX Element หน้าต่างแสดงรายการวิจัยของบอท
 */
export const BotResearchRoadmapModal: React.FC<BotResearchRoadmapModalProps> = ({ open, onClose }) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const borderColor = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.09)';
  const subtleBg = isLight ? 'rgba(15, 23, 42, 0.03)' : 'rgba(255, 255, 255, 0.03)';

  const researchItems = [
    {
      id: 'R1',
      icon: <Wallet size={18} color="#f59e0b" />,
      badgeColor: 'warning' as const,
      title: '1. หาจำนวน "เงินต้นขั้นต่ำ" ที่เหมาะสมสำหรับรันบอท',
      hypothesis:
        'บางครั้งบอทเจอหุ้นอันดับต้นๆ ที่ผ่านเกณฑ์พื้นฐานแล้ว แต่ไม่สามารถเข้าซื้อได้เพราะงบไม้แรกไม่พอซื้อขั้นต่ำ (โดยเฉพาะกฎ Webull หุ้น < $1.00 ที่บังคับซื้อทีละ 100 หุ้น) ทำให้ต้องข้ามไปเข้าตัวอื่นแทน',
      tracking:
        'บันทึก Log แยกชัดเจนด้วยแท็ก 💸 [เงินไม่พอซื้อ] (พร้อมงบไม้แรกที่ขาด, เงินสดคงเหลือ และมูลค่าพอร์ตปัจจุบัน) เพื่อวิเคราะห์หาขนาดพอร์ตขั้นต่ำที่ไม่เสียโอกาสหุ้นตัวเต็ง',
    },
    {
      id: 'R2',
      icon: <ShieldQuestion size={18} color="#a855f7" />,
      badgeColor: 'secondary' as const,
      title: '2. วิเคราะห์ "กฎที่ขาด" ในไม้บังคับซื้อว่ามีผลต่ออัตราแพ้–ชนะแค่ไหน',
      hypothesis:
        'ไม้ที่เข้าซื้อจากโหมดสำรองครบ 1 นาที (ไม่ตรงกฎ 100%) อาจขาดเงื่อนไขต่างกันไป เช่น ย่อรอบ 30 น. ไม่ถึง -15%, ย่อจากยอดวันไม่ถึง -15% หรือยังไม่ไหลลงต่อเนื่องครบ 15 วิ ซึ่งแต่ละข้ออาจส่งผลต่อความเสี่ยงโดน SL ไม่เท่ากัน',
      tracking:
        'ติดป้ายที่มาการเข้าซื้อ + ระบุ "กฎที่ขาด" ไว้ชัดเจนในหน้าประวัติเทรด, Activity Log และคอลัมน์ "กฎที่ขาด (โหมดบังคับซื้อ)" ในไฟล์ CSV เพื่อวัด Win Rate แยกตามกฎที่ขาด',
    },
    {
      id: 'R3',
      icon: <Clock size={18} color="#38bdf8" />,
      badgeColor: 'info' as const,
      title: '3. ผลของ "ช่วงเวลาย่อยของตลาด" ต่อโอกาสแพ้–ชนะ',
      hypothesis:
        'บางช่วงเวลา เช่น ช่วงเพิ่งเปิด Pre-Market, ช่วงตลาดปกติเพิ่งเปิด/ใกล้ปิด หรือช่วงเพิ่งเข้า After-Hours อาจเป็นจังหวะที่ตลาดเทขายทั้งกระดาน ทำให้ลากหุ้นทุกตัวดิ่งยาวพร้อมกันและมีโอกาสแพ้สูงกว่าช่วงเวลาอื่น',
      tracking:
        'บันทึกป้าย "ช่วงเวลาตลาดตอนเข้าซื้อ" (เช่น PM เปิดใหม่, 1D เปิดตลาด, 1D ใกล้ปิด, AF เปิดใหม่) ติดไปทั้งแถว BUY และ SELL รวมถึงในไฟล์ CSV เพื่อนำมาจัดกลุ่มหาช่วงเวลาที่ควรเลี่ยงหรือเน้นในอนาคต',
    },
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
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
          <Stack direction="row" alignItems="center" spacing={1.25}>
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: '10px',
                backgroundColor: 'rgba(168, 85, 247, 0.14)',
                border: '1px solid rgba(168, 85, 247, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FlaskConical size={19} color="#a855f7" />
            </Box>
            <Box>
              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography variant="subtitle1" fontWeight={700} fontFamily="Prompt">
                  สิ่งที่ LustBot กำลังเก็บข้อมูลวิจัย (Research Lab)
                </Typography>
                <Chip
                  size="small"
                  label={`v${APP_VERSION}`}
                  color="primary"
                  sx={{ height: 20, fontSize: '0.66rem', fontFamily: 'monospace', fontWeight: 700 }}
                />
              </Stack>
              <Typography variant="caption" color="text.secondary" fontFamily="Prompt">
                หัวข้อสมมติฐานที่บอทกำลังเก็บสถิติจริงจากตลาด เพื่อใช้พัฒนาและคัดเกลาเงื่อนไขในเวอร์ชันถัดไป
              </Typography>
            </Box>
          </Stack>
          <IconButton size="small" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </Stack>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor }}>
        <Stack spacing={2}>
          {researchItems.map((item) => (
            <Box
              key={item.id}
              sx={{
                p: 2,
                borderRadius: '14px',
                border: `1px solid ${borderColor}`,
                backgroundColor: subtleBg,
              }}
            >
              <Stack direction="row" alignItems="center" spacing={1} mb={1}>
                {item.icon}
                <Typography variant="subtitle2" fontWeight={700} fontFamily="Prompt">
                  {item.title}
                </Typography>
                <Chip
                  size="small"
                  color={item.badgeColor}
                  variant="outlined"
                  label="กำลังเก็บข้อมูล"
                  sx={{ height: 19, fontSize: '0.63rem', fontFamily: 'Prompt', fontWeight: 600, ml: 'auto' }}
                />
              </Stack>

              <Typography variant="caption" color="text.secondary" fontFamily="Prompt" sx={{ display: 'block', fontSize: '0.76rem', lineHeight: 1.6, mb: 0.9 }}>
                <strong>สมมติฐานที่สงสัย:</strong> {item.hypothesis}
              </Typography>

              <Box
                sx={{
                  p: 1.15,
                  borderRadius: '10px',
                  backgroundColor: isLight ? 'rgba(16, 185, 129, 0.06)' : 'rgba(16, 185, 129, 0.08)',
                  border: '1px solid rgba(16, 185, 129, 0.2)',
                }}
              >
                <Typography variant="caption" fontFamily="Prompt" sx={{ display: 'block', fontSize: '0.73rem', lineHeight: 1.55 }}>
                  <strong style={{ color: '#10b981' }}>วิธีที่บอทเก็บข้อมูลตอนนี้:</strong> {item.tracking}
                </Typography>
              </Box>
            </Box>
          ))}

          <Alert severity="info" sx={{ borderRadius: '12px', fontFamily: 'Prompt', fontSize: '0.76rem' }}>
            ข้อมูลวิจัยทั้ง 3 หัวข้อถูกบันทึกอัตโนมัติลงใน <strong>Activity Log</strong>, <strong>ตารางประวัติเทรด</strong>, <strong>ไฟล์ Export CSV</strong> และ <strong>Git Archive ตอนปิดตลาด</strong> โดยไม่รบกวนกฎการเทรดหลักครับ
          </Alert>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.25 }}>
        <Button onClick={onClose} variant="contained" color="primary" size="small" sx={{ fontFamily: 'Prompt', textTransform: 'none', borderRadius: '8px', px: 2.5 }}>
          เข้าใจแล้ว
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default BotResearchRoadmapModal;

