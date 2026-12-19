import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Box } from '@mui/material';
import StockPlanner from '../pages/StockPlanner';
import SavedPlans from '../pages/SavedPlans';
import InvestmentPlan from '../pages/InvestmentPlan';
import Market from '../pages/Market';
import TradingBot from '../pages/TradingBot';
import TradingBotManual from '../pages/TradingBotManual';
import WebullRealPortfolio from '../pages/WebullRealPortfolio';
import { PATHS } from './paths';

/**
 * คอมโพเนนต์หลักในการจัดการเส้นทางหน้าจอ (Routing) ทั้งหมดของระบบ
 * เชื่อมโยง URL Path กับ Page Components ที่เกี่ยวข้อง
 * พร้อมคงสถานะ TradingBot แบบ Keep-Alive เพื่อให้บอทและท่อ MQTT ทำงานต่อเนื่องไม่หยุดแม้เปลี่ยนไปดูหน้าอื่น
 * 
 * @returns JSX Element สำหรับระบบ Routing ของ React Router
 */
export const AppRoutes: React.FC = () => {
  const location = useLocation();
  const isBotRoute = location.pathname === PATHS.BOT;

  return (
    <>
      {/* Keep-Alive: คง TradingBot ไว้ตลอดเวลาเพื่อให้บอท ท่อ MQTT และ Gist Sync ทำงานต่อเนื่องแม้สลับไปหน้าอื่น */}
      <Box sx={{ display: isBotRoute ? 'block' : 'none' }}>
        <TradingBot />
      </Box>

      <Routes>
        {/* เมื่อเข้าสู่เว็บครั้งแรกที่ Root URL (/) ให้ Redirect เข้าสู่หน้าตลาดหุ้นทันที */}
        <Route path="/" element={<Navigate to={PATHS.MARKET} replace />} />

        {/* หน้าภาพรวมตลาดหุ้นสหรัฐฯ สไตล์ Webull (Top Gainers / Losers) */}
        <Route path={PATHS.MARKET} element={<Market />} />

        {/* หน้าคำนวณและวางแผนการซื้อหุ้น */}
        <Route path={PATHS.PLANNER} element={<StockPlanner />} />

        {/* หน้าสร้างแผนการลงทุนทบต้นรายวัน */}
        <Route path={PATHS.INVESTMENT_PLAN} element={<InvestmentPlan />} />

        {/* หน้าบอทเทรด (เรนเดอร์แบบ Keep-Alive ด้านบนแล้ว) */}
        <Route path={PATHS.BOT} element={null} />

        {/* หน้าคู่มือการทำงานของบอทพร้อมเคสตัวอย่าง */}
        <Route path={PATHS.BOT_MANUAL} element={<TradingBotManual />} />

        {/* หน้าพอร์ตจริง Webull Real (Read-Only เชื่อมข้อมูลบัญชีจริงจาก Webull Thailand OpenAPI) */}
        <Route path={PATHS.WEBULL_REAL} element={<WebullRealPortfolio />} />

        {/* หน้ารายละเอียดพอร์ตและแผนการลงทุนที่บันทึกไว้ */}
        <Route path={PATHS.PORTFOLIO(':id')} element={<SavedPlans />} />

        {/* เส้นทาง Fallback สำหรับกรณีไม่พบหน้า (Redirect กลับหน้าตลาดหุ้น) */}
        <Route path="*" element={<Navigate to={PATHS.MARKET} replace />} />
      </Routes>
    </>
  );
};

export default AppRoutes;
