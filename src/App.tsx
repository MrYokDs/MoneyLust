import React, { useState, useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { SnackbarProvider } from 'notistack';
import { getTheme } from './theme';
import Layout from './components/Layout';
import MascotAwareSnackbar from './components/MascotAwareSnackbar';
import AppRoutes from './routes';
import { useAppDispatch } from './store';
import { updateCurrentParams } from './store/stockPlannerSlice';
import { fetchLiveExchangeRate } from './utils/exchangeRate';
import { useGistAutoSync } from './hooks/useGistAutoSync';

interface AppContentProps {
  /** สถานะธีมมืดปัจจุบัน */
  darkMode: boolean;
  /** ฟังก์ชันสลับธีมมืด/สว่าง */
  setDarkMode: (val: boolean) => void;
}

/**
 * เนื้อหาหลักภายใน ThemeProvider และ SnackbarProvider
 * แยกออกมาเพื่อให้ useGistAutoSync สามารถเรียกใช้ useSnackbar ได้ภายใต้ provider
 *
 * @param props - สถานะและฟังก์ชันสลับธีม darkMode / setDarkMode
 * @returns JSX Element โครงสร้าง Routing และ Layout หลักของแอป
 */
const AppContent: React.FC<AppContentProps> = ({ darkMode, setDarkMode }) => {
  const dispatch = useAppDispatch();

  // ซิงค์ข้อมูลล่าสุดจาก GitHub Cloud อัตโนมัติตอนเปิดเว็บ และเช็คอัปเดตทุกๆ 1 นาทีเมื่อเปิดแท็บอยู่
  useGistAutoSync();

  // ดึงอัตราแลกเปลี่ยน USD/THB แบบเรียลไทม์ระดับ Global ทันทีที่เปิดแอป และคอยอัปเดตทุก 60 วินาที
  useEffect(() => {
    let isMounted = true;
    const updateRate = async () => {
      const rate = await fetchLiveExchangeRate();
      if (rate && isMounted) {
        dispatch(updateCurrentParams({ exchangeRate: rate.toFixed(2) }));
      }
    };

    updateRate();
    const interval = setInterval(updateRate, 60000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [dispatch]);

  return (
    <BrowserRouter>
      <Layout darkMode={darkMode} setDarkMode={setDarkMode}>
        <AppRoutes />
      </Layout>
    </BrowserRouter>
  );
};

/**
 * คอมโพเนนต์หลักของแอปพลิเคชัน (Root Application Component)
 * ทำหน้าที่กำหนด Theme Provider, Dark/Light Mode, SnackbarProvider (เชื่อมกับน้อง LustBot)
 * และโครงสร้าง Routing ส่วนกลาง
 *
 * @returns JSX Element โครงสร้างหลักของแอปพลิเคชัน
 */
export const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('wealthflow_theme');
    return saved ? saved === 'dark' : true; // ค่าเริ่มต้นคือ Dark Mode
  });

  useEffect(() => {
    localStorage.setItem('wealthflow_theme', darkMode ? 'dark' : 'light');
    if (darkMode) {
      document.body.style.backgroundColor = '#0b0f19';
      document.body.style.color = '#f3f4f6';
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.body.style.backgroundColor = '#f8fafc';
      document.body.style.color = '#0f172a';
      document.documentElement.setAttribute('data-theme', 'light');
    }
  }, [darkMode]);

  const theme = getTheme(darkMode ? 'dark' : 'light');

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <SnackbarProvider
        maxSnack={3}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        style={{ fontFamily: 'Prompt, sans-serif' }}
        Components={{
          default: MascotAwareSnackbar,
          info: MascotAwareSnackbar,
          success: MascotAwareSnackbar,
          warning: MascotAwareSnackbar,
          error: MascotAwareSnackbar,
        }}
      >
        <AppContent darkMode={darkMode} setDarkMode={setDarkMode} />
      </SnackbarProvider>
    </ThemeProvider>
  );
};

export default App;
