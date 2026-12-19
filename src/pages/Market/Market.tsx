/** Route: /market */
/**
 * Page Component: Market.tsx
 * หน้าหลักภาพรวมตลาดหุ้นสหรัฐฯ (US Stock Market Screener)
 * แสดงการจัดอันดับหุ้น Top Gainers / Top Losers ตามช่วงเวลา Pre-Market, After-Hours, 1-Day สไตล์ Webull
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Box, Container } from '@mui/material';
import dayjs from 'dayjs';
import { MarketHeader } from './sections/MarketHeader';
import { MarketTable } from './sections/MarketTable';
import {
  MarketDirection,
  MarketPeriod,
  ScreenerStockItem,
  getDefaultMarketPeriodByTime,
} from './types';
import { fetchWebullScreener } from '../../utils/webullService';
import {
  isWebullMqttConnected,
  listenWebullMqttSnapshots,
  subscribeMqttScope,
} from '../../utils/webullMqttClient';

/**
 * คอมโพเนนต์หน้าภาพรวมตลาดหุ้น (US Stock Market Overview)
 * 
 * @returns JSX Element สำหรับหน้าจอภาพรวมตลาดหุ้น
 */
export const Market: React.FC = () => {
  const [direction, setDirection] = useState<MarketDirection>('gainers');
  // ตั้งค่าช่วงเวลาเริ่มต้นอัตโนมัติตามเวลาเปิดทำการจริงของตลาดหุ้นสหรัฐฯ (Pre-Market, After-Hours, หรือ 1-Day)
  const [period, setPeriod] = useState<MarketPeriod>(() => getDefaultMarketPeriodByTime());
  const [items, setItems] = useState<ScreenerStockItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [source, setSource] = useState<string>('Webull');
  const [isMqttLive, setIsMqttLive] = useState<boolean>(false);

  // ตัวนับลำดับ Request เพื่อป้องกันข้อมูลจากคำขอเก่ามาทับคำขอล่าสุดเมื่อผู้ใช้สลับหมวดเร็วๆ
  const reqSequenceRef = useRef<number>(0);
  const isFetchingRef = useRef<boolean>(false);

  /**
   * สลับทิศทาง Top Gainers / Top Losers
   * เคลียร์ข้อมูลเดิมทันที และเปิดสถานะ Loading เพื่อแสดง Skeleton Animation ทันที
   * 
   * @param newDir - ทิศทางการจัดอันดับใหม่
   */
  const handleDirectionChange = (newDir: MarketDirection): void => {
    if (newDir === direction) return;
    setItems([]);
    setIsLoading(true);
    setDirection(newDir);
  };

  /**
   * สลับช่วงเวลา (Pre-Market, After-Hours, 1-Day ฯลฯ)
   * เคลียร์ข้อมูลเดิมทันที และเปิดสถานะ Loading เพื่อแสดง Skeleton Animation ทันที
   * 
   * @param newPeriod - ช่วงเวลาใหม่
   */
  const handlePeriodChange = (newPeriod: MarketPeriod): void => {
    if (newPeriod === period) return;
    setItems([]);
    setIsLoading(true);
    setPeriod(newPeriod);
  };

  /**
   * ดึงข้อมูลการจัดอันดับหุ้นจาก Webull Open API ตามทิศทางและช่วงเวลาที่เลือก
   * 
   * @param isSilent - หากเป็น true จะไม่แสดง Skeleton Loading (ใช้สำหรับ Auto-refresh เบื้องหลัง)
   */
  const loadMarketData = useCallback(async (isSilent = false) => {
    if (isSilent && isFetchingRef.current) return;

    const currentReqId = ++reqSequenceRef.current;
    isFetchingRef.current = true;
    if (!isSilent) setIsLoading(true);

    try {
      const result = await fetchWebullScreener(direction, period);
      // หากมีการเปลี่ยนหมวดหมู่ใหม่ระหว่างรอ ให้ตัดผลลัพธ์ของคำขอนี้ทิ้งไป
      if (currentReqId !== reqSequenceRef.current) return;

      if (result.success && Array.isArray(result.data) && result.data.length > 0) {
        setItems(result.data);
        setSource(result.source);
        setErrorMessage(null);
        setLastUpdated(dayjs().format('HH:mm:ss'));
      } else {
        setItems([]);
        setErrorMessage(result.message || 'ไม่สามารถเชื่อมต่อ Webull API เพื่อดึงข้อมูลได้ในขณะนี้');
      }
    } catch (error: any) {
      if (currentReqId !== reqSequenceRef.current) return;
      console.error('Failed to load market data:', error);
      setItems([]);
      setErrorMessage(error.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อเครือข่าย');
    } finally {
      if (currentReqId === reqSequenceRef.current) {
        isFetchingRef.current = false;
        if (!isSilent) setIsLoading(false);
      }
    }
  }, [direction, period]);

  // โหลดข้อมูลเมื่อเปิดหน้าจอหรือเปลี่ยนแท็บ/ช่วงเวลา
  useEffect(() => {
    loadMarketData();
  }, [loadMarketData]);

  // Auto-refresh ดึงรายชื่อ Screener จาก Webull API (8 วิเมื่อ MQTT ออนไลน์บน Localhost เพื่อลด REST / 2 วิกรณีไม่มี MQTT)
  useEffect(() => {
    const refreshMs = isMqttLive ? 8000 : 2000;
    const fetchInterval = setInterval(() => {
      loadMarketData(true);
    }, refreshMs);

    return () => clearInterval(fetchInterval);
  }, [loadMarketData, isMqttLive]);

  // เชื่อมท่อ Webull TH MQTT ระดับเสี้ยววินาที (เฉพาะ Localhost) อัปเดตราคาจริงบนตาราง /market ทันที
  useEffect(() => {
    const unsubscribe = listenWebullMqttSnapshots(
      (tick) => {
        setItems((prevItems) => {
          if (!prevItems || prevItems.length === 0) return prevItems;
          let changed = false;
          const next = prevItems.map((item) => {
            if (item.symbol !== tick.symbol) return item;
            changed = true;
            const nextChange =
              tick.preClose > 0
                ? Number((tick.price - tick.preClose).toFixed(tick.price > 10 ? 2 : 4))
                : item.change;
            const nextSparkline = [...item.sparkline];
            if (nextSparkline.length > 0) {
              nextSparkline[nextSparkline.length - 1] = tick.price;
            }
            return {
              ...item,
              price: tick.price,
              change: nextChange,
              changePercent: tick.changePercent || item.changePercent,
              volume: tick.volume > 0 ? Math.max(item.volume, tick.volume) : item.volume,
              sparkline: nextSparkline,
            };
          });
          return changed ? next : prevItems;
        });
        setLastUpdated(dayjs().format('HH:mm:ss'));
      },
      (connected) => {
        setIsMqttLive(connected);
        if (connected) {
          setSource('Webull MQTT (Real-Time)');
        }
      }
    );

    return () => {
      unsubscribe();
      void subscribeMqttScope('market', []);
    };
  }, []);

  // ซิงก์รายชื่อหุ้นที่แสดงในตาราง /market เข้า Scope 'market' ของท่อ MQTT (ไม่กระทบ Scope 'bot')
  const visibleSymbolsKey = items
    .slice(0, 25)
    .map((i) => i.symbol)
    .sort()
    .join(',');
  useEffect(() => {
    if (!visibleSymbolsKey) return;
    void subscribeMqttScope('market', visibleSymbolsKey.split(','));
  }, [visibleSymbolsKey]);

  // ระบบ Live Ticking จำลอง (ทำงานเฉพาะกรณีไม่ได้เชื่อม MQTT สด เช่น เปิดผ่าน Vercel)
  useEffect(() => {
    if (isMqttLive || isWebullMqttConnected()) return;
    const tickInterval = setInterval(() => {
      setItems((prevItems) => {
        if (!prevItems || prevItems.length === 0) return prevItems;

        // สุ่มเลือก 2-4 ตัวเพื่อเปลี่ยนราคาและเคาะ Volume
        const numToChange = Math.floor(Math.random() * 3) + 2;
        const targetIndices = new Set<number>();
        while (targetIndices.size < Math.min(numToChange, prevItems.length)) {
          targetIndices.add(Math.floor(Math.random() * prevItems.length));
        }

        return prevItems.map((item, idx) => {
          if (!targetIndices.has(idx)) return item;

          // คำนวณการขยับของราคาแบบไมโครทิค (+/- 0.1% ถึง 0.3%)
          const percentDelta = (Math.random() * 0.4 - 0.18);
          const rawPriceDelta = (item.price * percentDelta) / 100;
          const priceDelta = item.price > 10 ? Number(rawPriceDelta.toFixed(2)) : Number(rawPriceDelta.toFixed(4));
          const newPrice = Math.max(0.01, Number((item.price + priceDelta).toFixed(item.price > 10 ? 2 : 4)));
          const newChangePercent = Number((item.changePercent + percentDelta).toFixed(2));
          const newChange = Number((item.change + priceDelta).toFixed(2));
          const newVolume = item.volume + Math.floor(Math.random() * 1200) + 100;

          // อัปเดตกราฟ Sparkline จุดท้ายสุด
          const newSparkline = [...item.sparkline];
          if (newSparkline.length > 0) {
            newSparkline[newSparkline.length - 1] = newPrice;
          }

          return {
            ...item,
            price: newPrice,
            change: newChange,
            changePercent: newChangePercent,
            volume: newVolume,
            sparkline: newSparkline,
          };
        });
      });

      setLastUpdated(dayjs().format('HH:mm:ss'));
    }, 1000);

    return () => clearInterval(tickInterval);
  }, [isMqttLive]);

  return (
    <Box sx={{ py: 3, px: { xs: 1.5, sm: 3 }, minHeight: '100vh' }}>
      <Container maxWidth="xl" disableGutters>
        {/* Market Header (Tabs, Period Dropdown, Actions) */}
        <MarketHeader
          direction={direction}
          onDirectionChange={handleDirectionChange}
          period={period}
          onPeriodChange={handlePeriodChange}
          isLoading={isLoading}
          onRefresh={() => loadMarketData()}
          lastUpdated={lastUpdated}
          source={source}
        />

        {/* Market Data Table */}
        <MarketTable
          items={items}
          isLoading={isLoading}
          period={period}
          errorMessage={errorMessage}
          onRetry={() => loadMarketData()}
        />
      </Container>
    </Box>
  );
};

export default Market;
