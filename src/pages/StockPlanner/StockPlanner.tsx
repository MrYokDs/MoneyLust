/**
 * Route: /planner
 * หน้าหลักสำหรับคำนวณและวางแผนกลยุทธ์การแบ่งไม้เข้าซื้อหุ้น (Stock Grid Planner)
 */

import React, { useMemo, useEffect, useState, useRef } from 'react';
import { useSnackbar } from 'notistack';
import { useNavigate } from 'react-router-dom';
import { Box, Grid, Stack } from '@mui/material';
import { PATHS } from '../../routes';
import { useAppDispatch, useAppSelector } from '../../store';
import {
  updateCurrentParams,
  savePlan,
  setActivePlanId,
  addPortfolio,
  Portfolio,
} from '../../store/stockPlannerSlice';
import {
  calculateStockTranches,
  calculatePortfolioSummary,
  convertCurrencyAmount,
} from '../../utils/stockMath';
import { fetchCompleteStockDetail, parseMarketCapToNumber } from '../../utils/stockApi';
import { fetchLiveExchangeRate, getCachedExchangeRate } from '../../utils/exchangeRate';
import { fetchWebullStockQuote } from '../../utils/webullService';
import {
  isWebullMqttConnected,
  listenWebullMqttSnapshots,
  subscribeMqttScope,
} from '../../utils/webullMqttClient';
import GridVisualizer from '../../components/GridVisualizer';
import { StockOption, StockDetail } from './types';
import StockPlannerForm from './sections/StockPlannerForm';
import TrancheDetailsTable from './sections/TrancheDetailsTable';
import EmptyPlannerAlert from './sections/EmptyPlannerAlert';

export const StockPlanner: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();

  const currentParams = useAppSelector((state) => state.stockPlanner.currentParams);
  const activePlanId = useAppSelector((state) => state.stockPlanner.activePlanId);
  const portfolios = useAppSelector((state) => state.stockPlanner.portfolios);
  const savedPlans = useAppSelector((state) => state.stockPlanner.savedPlans);

  const [options, setOptions] = useState<StockOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [portfolioInputValue, setPortfolioInputValue] = useState('');
  const [stockDetail, setStockDetail] = useState<StockDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Sync local Autocomplete input with Redux stockSymbol
  useEffect(() => {
    if (currentParams.stockSymbol !== inputValue) {
      setInputValue(currentParams.stockSymbol || '');
    }
  }, [currentParams.stockSymbol]);

  // Sync portfolio input value
  useEffect(() => {
    if (currentParams.portfolioId) {
      const p = portfolios.find((port) => port.id === currentParams.portfolioId);
      setPortfolioInputValue(p && p.id !== 'unassigned' ? p.name : '');
    }
  }, [currentParams.portfolioId, portfolios]);

  // ตรวจสอบว่ากำลังดูหรือแก้ไขแผนการลงทุนที่เคยบันทึกไว้หรือไม่ (เพื่อป้องกันการดึงราคาใหม่มาทับราคาเดิมที่บันทึกไว้)
  const isEditingSavedPlan = useMemo(() => {
    return Boolean(
      activePlanId &&
      savedPlans.some(
        (p) =>
          p.id === activePlanId &&
          p.stockSymbol.toUpperCase() === (currentParams.stockSymbol || '').toUpperCase()
      )
    );
  }, [activePlanId, savedPlans, currentParams.stockSymbol]);

  // ติดตามสัญลักษณ์หุ้นล่าสุดเพื่อกำหนดราคาเริ่มต้นเป็นราคาปิดวันก่อนหน้าเฉพาะเมื่อผู้ใช้เลือกดูหุ้นตัวใหม่
  // เริ่มต้นด้วย currentParams.stockSymbol เพื่อไม่ให้ถือว่าหุ้นเดิมที่โหลดมาตอนเปิดหน้านี้เป็นหุ้นใหม่
  const lastStockSymbolRef = useRef<string>(currentParams.stockSymbol || '');

  // เมื่อมีการเปลี่ยนหรือโหลด activePlanId เข้ามา ให้ sync lastStockSymbolRef ทันทีเพื่อป้องกันการ overwrite ราคา
  useEffect(() => {
    if (activePlanId) {
      lastStockSymbolRef.current = currentParams.stockSymbol || '';
    }
  }, [activePlanId, currentParams.stockSymbol]);

  // Fetch full company name and live market cap from Webull / Nasdaq summary API via local Vite proxy
  useEffect(() => {
    if (!currentParams.stockSymbol || currentParams.stockSymbol.trim().length === 0) {
      setStockDetail(null);
      lastStockSymbolRef.current = '';
      return;
    }

    const isNewStock = lastStockSymbolRef.current !== currentParams.stockSymbol;
    lastStockSymbolRef.current = currentParams.stockSymbol;

    const fetchDetail = async () => {
      setLoadingDetail(true);
      try {
        const detail = await fetchCompleteStockDetail(currentParams.stockSymbol);
        setStockDetail(detail);

        // กำหนดค่าเริ่มต้นของช่องราคาปัจจุบันเป็นราคาปิดวันก่อนหน้าของหุ้นตัวนั้นๆ อัตโนมัติเมื่อเลือกดูหุ้นใหม่
        // เงื่อนไข: ต้องไม่ใช่การดู/แก้ไขแผนที่เคยบันทึกไว้ (isEditingSavedPlan) และต้องเป็นการเลือกหุ้นตัวใหม่จริง (isNewStock)
        if (detail && isNewStock && !isEditingSavedPlan) {
          const defaultClosePrice = detail.realTimeQuote?.preClose
            ? detail.realTimeQuote.preClose.toString()
            : detail.previousClose.replace(/[^0-9.]/g, '');

          if (defaultClosePrice && parseFloat(defaultClosePrice) > 0) {
            dispatch(updateCurrentParams({ currentPrice: defaultClosePrice }));
          }
        }
      } catch (error) {
        console.error('Error fetching stock detail:', error);
        setStockDetail(null);
      } finally {
        setLoadingDetail(false);
      }
    };

    const timeoutId = setTimeout(fetchDetail, 400);
    return () => clearTimeout(timeoutId);
  }, [currentParams.stockSymbol, isEditingSavedPlan]);

  // รับราคาสดระดับเสี้ยววินาทีผ่านท่อ Webull TH MQTT (เฉพาะ Localhost) สำหรับหุ้นรายตัวที่เปิดดูในหน้า /planner
  useEffect(() => {
    const cleanSym = (currentParams.stockSymbol || '').trim().toUpperCase();
    if (!cleanSym) {
      void subscribeMqttScope('planner', []);
      return;
    }

    void subscribeMqttScope('planner', [cleanSym]);
    const unsubscribe = listenWebullMqttSnapshots((tick) => {
      if (tick.symbol !== cleanSym) return;
      setStockDetail((prev) => {
        if (!prev) return prev;
        const prevQuote = prev.realTimeQuote;
        const preClose = tick.preClose > 0 ? tick.preClose : prevQuote?.preClose || 0;
        const nextChange = preClose > 0 ? Number((tick.price - preClose).toFixed(4)) : prevQuote?.change || 0;
        return {
          ...prev,
          realTimeQuote: {
            ...(prevQuote || {
              symbol: cleanSym,
              preClose,
              tradeStatus: 'REG',
              sessionLabel: 'Real-Time MQTT',
              marketCap: prev.marketCap || '-',
              rawMarketCap: prev.rawMarketCap || 0,
              peRatio: prev.peRatio || '-',
              pbRatio: prev.pbRatio || '-',
              fiftyTwoWeekRange: prev.fiftyTwoWeekRange || '-',
              yield: prev.yield || '0.00%',
              open: tick.price,
              high: tick.high || tick.price,
              low: tick.low || tick.price,
              source: 'Webull MQTT',
            }),
            currentPrice: tick.price,
            preClose,
            change: nextChange,
            changePercent: tick.changePercent || prevQuote?.changePercent || 0,
            volume: tick.volume > 0 ? tick.volume : prevQuote?.volume || 0,
            high: tick.high > 0 ? tick.high : Math.max(prevQuote?.high || 0, tick.price),
            low: tick.low > 0 ? tick.low : prevQuote?.low ? Math.min(prevQuote.low, tick.price) : tick.price,
            lastUpdated: new Date(tick.timestampMs || Date.now()).toLocaleTimeString('th-TH'),
            source: 'Webull MQTT (Real-Time)',
          },
        };
      });
    });

    return () => {
      unsubscribe();
      void subscribeMqttScope('planner', []);
    };
  }, [currentParams.stockSymbol]);

  // ดึงข้อมูลราคา Real-Time Snapshot จาก Webull OpenAPI ทุกๆ 2.5 วินาที (ข้ามอัตโนมัติเมื่อ MQTT ออนไลน์บน Localhost)
  useEffect(() => {
    if (!currentParams.stockSymbol || currentParams.stockSymbol.trim().length === 0) return;

    let isPolling = false;
    const interval = setInterval(async () => {
      if (isPolling || isWebullMqttConnected()) return;
      isPolling = true;
      try {
        const res = await fetchWebullStockQuote(currentParams.stockSymbol);
        if (res.success && res.data) {
          const q = res.data;
          setStockDetail((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              realTimeQuote: q,
              previousClose: `$${q.preClose}`,
              marketCap: q.marketCap !== '-' ? q.marketCap : prev.marketCap,
              rawMarketCap: q.rawMarketCap > 0 ? q.rawMarketCap : prev.rawMarketCap,
              peRatio: q.peRatio !== '-' ? q.peRatio : prev.peRatio,
              pbRatio: q.pbRatio !== '-' ? q.pbRatio : prev.pbRatio,
              fiftyTwoWeekRange: q.fiftyTwoWeekRange !== '-' ? q.fiftyTwoWeekRange : prev.fiftyTwoWeekRange,
              yield: q.yield !== '0.00%' ? q.yield : prev.yield,
            };
          });
        }
      } catch {
        // เงียบไว้เมื่อเกิดข้อผิดพลาดในการ poll พื้นหลัง
      } finally {
        isPolling = false;
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [currentParams.stockSymbol]);

  // Dynamic search from Yahoo Finance via local Vite dev proxy
  useEffect(() => {
    let active = true;

    if (inputValue.trim().length < 2) {
      setOptions([]);
      return undefined;
    }

    setLoading(true);

    const delayDebounceFn = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/stock-search?q=${encodeURIComponent(inputValue)}&quotesCount=8&newsCount=0`
        );
        if (!response.ok) {
          throw new Error(`HTTP error ${response.status}`);
        }
        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
          throw new Error(`Expected JSON but got ${contentType}`);
        }
        const data = await response.json();

        if (active) {
          if (data && data.quotes) {
            const formattedOptions: StockOption[] = data.quotes
              .filter((q: any) => q.symbol)
              .map((q: any) => ({
                symbol: q.symbol,
                name: q.longname || q.shortname || '',
                exchange: q.exchDisp || q.exchange || '',
                type: q.typeDisp || q.quoteType || '',
              }));
            setOptions(formattedOptions);
          } else {
            setOptions([]);
          }
        }
      } catch (error) {
        console.error('Error fetching stock suggestions:', error);
        if (active) {
          setOptions([]);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(delayDebounceFn);
    };
  }, [inputValue]);

  /**
   * ซิงก์ค่าการเปลี่ยนแปลงในฟิลด์อินพุตเข้าสู่ Redux Store
   * 
   * @param field - ชื่อฟิลด์พารามิเตอร์ที่ต้องการแก้ไข
   * @param value - ค่าใหม่ของฟิลด์นั้น
   * @returns void
   */
  const handleChange = (field: keyof typeof currentParams | string, value: any): void => {
    dispatch(updateCurrentParams({ [field]: value }));
  };

  const stockSymbol = currentParams.stockSymbol;
  const currentPrice = parseFloat(currentParams.currentPrice) || 0;
  const totalBudget = parseFloat(currentParams.totalBudget) || 0;
  const tranchesCount = parseInt(currentParams.tranchesCount) || 1;
  const dropPercentage = parseFloat(currentParams.dropPercentage) || 0;
  const dropMode = currentParams.dropMode;
  const roundingMode = currentParams.roundingMode;
  const currency = currentParams.currency;
  const portfolioId = currentParams.portfolioId;
  const exchangeRate = parseFloat(currentParams.exchangeRate) || getCachedExchangeRate();

  const maxPossibleTranches = useMemo(() => {
    if (totalBudget <= 0 || currentPrice <= 0) return 99;
    if (roundingMode === 'fractional') return 99;

    const firstPrice =
      currentParams.currentPriceIsFirstTranche !== false
        ? currentPrice
        : currentPrice * (1 - dropPercentage / 100);

    const feeRate = (parseFloat(currentParams.feePercent) || 0) / 100;
    const costPerShare = firstPrice * (1 + feeRate);

    const minCostPerTranche = roundingMode === 'boardlot' ? costPerShare * 100 : costPerShare;

    const max = Math.floor(totalBudget / minCostPerTranche);
    return max > 0 ? max : 0;
  }, [
    totalBudget,
    currentPrice,
    dropPercentage,
    roundingMode,
    currentParams.feePercent,
    currentParams.currentPriceIsFirstTranche,
  ]);

  // Auto-clamp tranches count when maxPossibleTranches drops below the current value
  useEffect(() => {
    if (roundingMode === 'integer' || roundingMode === 'boardlot') {
      const current = parseInt(currentParams.tranchesCount) || 1;
      const maxAllowed = maxPossibleTranches > 0 ? maxPossibleTranches : 1;

      if (current > maxAllowed) {
        dispatch(updateCurrentParams({ tranchesCount: maxAllowed.toString() }));
      }
    }
  }, [maxPossibleTranches, roundingMode, currentParams.tranchesCount, dispatch]);

  // Poll real-time USD/THB exchange rate every 15 seconds if currency is USD
  useEffect(() => {
    if (currency !== 'USD') return;

    let isMounted = true;
    const fetchRate = async () => {
      const liveRate = await fetchLiveExchangeRate();
      if (liveRate && isMounted) {
        dispatch(updateCurrentParams({ exchangeRate: liveRate.toFixed(2) }));
      }
    };

    fetchRate();
    const interval = setInterval(fetchRate, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [currency, dispatch]);

  // Memoized Calculation Results
  const calcResult = useMemo(() => {
    if (currentPrice <= 0 || totalBudget <= 0 || tranchesCount <= 0) {
      return null;
    }
    const targetProfit = parseFloat(currentParams.targetProfitPercent) || 0;
    const fee = parseFloat(currentParams.feePercent) || 0;
    const actualSell = parseFloat(currentParams.actualSellPrice) || 0;
    const actualTranches = parseInt(currentParams.actualTranchesCount) || tranchesCount;
    const feeMode = currentParams.feeMode || 'percent';
    const feePerShare = parseFloat(currentParams.feePerShare) || 0.005;
    const minFeePerTranche = parseFloat(currentParams.minFeePerTranche) || 0;

    return calculateStockTranches(
      stockSymbol,
      currentPrice,
      totalBudget,
      tranchesCount,
      dropPercentage,
      dropMode,
      roundingMode,
      currency,
      exchangeRate,
      targetProfit,
      fee,
      actualSell,
      actualTranches,
      currentParams.currentPriceIsFirstTranche !== false,
      portfolioId,
      feeMode,
      feePerShare,
      minFeePerTranche
    );
  }, [
    stockSymbol,
    currentPrice,
    totalBudget,
    tranchesCount,
    dropPercentage,
    dropMode,
    roundingMode,
    currency,
    exchangeRate,
    currentParams.targetProfitPercent,
    currentParams.feePercent,
    currentParams.feeMode,
    currentParams.feePerShare,
    currentParams.minFeePerTranche,
    currentParams.actualSellPrice,
    currentParams.actualTranchesCount,
    currentParams.currentPriceIsFirstTranche,
    portfolioId,
  ]);

  // Check available limit if assigned to an existing portfolio
  const maxAvailableUSD = useMemo(() => {
    if (!portfolioId || portfolioId === 'unassigned') return null;

    const isNewPortfolio =
      portfolioInputValue &&
      portfolioInputValue.trim() !== '' &&
      !portfolios.find((p) => p.id === portfolioId);
    if (isNewPortfolio) return null;

    const portfolio = portfolios.find((p) => p.id === portfolioId);
    if (!portfolio) return null;

    const summary = calculatePortfolioSummary(portfolio, savedPlans, exchangeRate);

    let currentPlanSpentUSD = 0;
    if (activePlanId) {
      const existingPlan = savedPlans.find((p) => p.id === activePlanId);
      if (existingPlan) {
        const spent =
          existingPlan.actualSpent ?? existingPlan.totalActualSpent ?? existingPlan.totalBudget;
        currentPlanSpentUSD =
          (existingPlan.currency || 'THB') === 'THB' ? spent / exchangeRate : spent;
      }
    }

    return summary.availableCash + currentPlanSpentUSD;
  }, [portfolioId, portfolioInputValue, portfolios, savedPlans, exchangeRate, activePlanId]);

  // คำนวณ 1% ของ Market Cap หุ้นที่เลือก
  const stockMarketCapUSD = useMemo(() => {
    if (!stockDetail) return null;
    return stockDetail.rawMarketCap ?? parseMarketCapToNumber(stockDetail.marketCap);
  }, [stockDetail]);

  const onePercentMarketCap = useMemo(() => {
    if (!stockMarketCapUSD || stockMarketCapUSD <= 0) return null;
    const onePercentUSD = stockMarketCapUSD * 0.01;
    return currency === 'THB' ? onePercentUSD * exchangeRate : onePercentUSD;
  }, [stockMarketCapUSD, currency, exchangeRate]);

  const isMarketCapLimitActive = currentParams.limitBudgetToOnePercentMarketCap !== false;

  const { effectiveMaxBudget, budgetLimitReason, portfolioCashLimit } = useMemo(() => {
    const portfolioCash =
      maxAvailableUSD !== null
        ? (currency === 'THB' ? maxAvailableUSD * exchangeRate : maxAvailableUSD)
        : null;

    if (isMarketCapLimitActive && onePercentMarketCap !== null) {
      if (portfolioCash !== null) {
        if (onePercentMarketCap < portfolioCash) {
          return {
            effectiveMaxBudget: onePercentMarketCap,
            budgetLimitReason: 'market_cap' as const,
            portfolioCashLimit: portfolioCash,
          };
        }
        return {
          effectiveMaxBudget: portfolioCash,
          budgetLimitReason: 'portfolio' as const,
          portfolioCashLimit: portfolioCash,
        };
      }
      return {
        effectiveMaxBudget: onePercentMarketCap,
        budgetLimitReason: 'market_cap' as const,
        portfolioCashLimit: null,
      };
    }

    return {
      effectiveMaxBudget: portfolioCash,
      budgetLimitReason: portfolioCash !== null ? ('portfolio' as const) : null,
      portfolioCashLimit: portfolioCash,
    };
  }, [maxAvailableUSD, currency, exchangeRate, isMarketCapLimitActive, onePercentMarketCap]);

  const maxAvailableBudgetClamped = useMemo(() => {
    if (effectiveMaxBudget === null) return null;
    return Math.floor(effectiveMaxBudget * 100) / 100;
  }, [effectiveMaxBudget]);

  const isAtMaxLimit =
    maxAvailableBudgetClamped !== null && totalBudget >= maxAvailableBudgetClamped;

  // ปรับงบประมาณลงอัตโนมัติหากเกินขีดจำกัด 1% Market Cap ที่กำหนด
  useEffect(() => {
    if (
      isMarketCapLimitActive &&
      onePercentMarketCap !== null &&
      totalBudget > 0 &&
      maxAvailableBudgetClamped !== null &&
      totalBudget > maxAvailableBudgetClamped
    ) {
      handleChange('totalBudget', maxAvailableBudgetClamped.toString());
      enqueueSnackbar(
        `ปรับลดงบลงทุนเป็น ${maxAvailableBudgetClamped.toLocaleString()} ${currency} (ไม่เกิน 1% ของ Market Cap หุ้น ${stockSymbol})`,
        { variant: 'info' }
      );
    }
  }, [isMarketCapLimitActive, onePercentMarketCap, maxAvailableBudgetClamped, totalBudget, currency, stockSymbol, enqueueSnackbar]);

  /**
   * จัดการการเลือกหรือสร้างพอร์ตการลงทุนใหม่ และอัปเดตงบประมาณตามเงินสดคงเหลือของพอร์ต
   * 
   * @param selected - ออบเจกต์พอร์ตโฟลิโอที่เลือก หรือ null หากพิมพ์สร้างใหม่
   * @param textValue - ข้อความชื่อพอร์ตในกรณีที่พิมพ์สร้างใหม่
   * @returns void
   */
  const handleSelectPortfolio = (selected: Portfolio | null, textValue?: string): void => {
    if (selected) {
      handleChange('portfolioId', selected.id);
      setPortfolioInputValue(selected.name);

      if (selected.id !== 'unassigned') {
        const rate = parseFloat(currentParams.exchangeRate) || 36.5;
        const summary = calculatePortfolioSummary(
          selected,
          savedPlans,
          rate
        );
        if (summary.availableCash > 0) {
          const cashInCurrentCurrency =
            currency === 'THB' ? summary.availableCash * rate : summary.availableCash;
          let targetBudget = cashInCurrentCurrency;
          if (isMarketCapLimitActive && onePercentMarketCap !== null) {
            targetBudget = Math.min(cashInCurrentCurrency, onePercentMarketCap);
          }
          handleChange('totalBudget', (Math.floor(targetBudget * 100) / 100).toString());
        }
      }
    } else if (textValue !== undefined) {
      setPortfolioInputValue(textValue);
    } else {
      handleChange('portfolioId', 'unassigned');
      setPortfolioInputValue('');
    }
  };

  /**
   * ตรวจสอบความถูกต้องของข้อมูล บันทึกหรืออัปเดตแผนการลงทุนลงในระบบ พร้อมนำทางไปยังหน้ารายละเอียดพอร์ต
   * 
   * @returns void
   */
  const handleSave = (): void => {
    if (!calcResult) {
      enqueueSnackbar('กรุณากรอกข้อมูลให้ครบถ้วนก่อนบันทึก', { variant: 'error' });
      return;
    }

    if (maxAvailableBudgetClamped !== null && totalBudget > maxAvailableBudgetClamped + 0.01) {
      enqueueSnackbar('งบลงทุนต้องไม่เกินเงินที่สามารถลงทุนได้ของพอร์ต', { variant: 'error' });
      return;
    }

    let currentPortfolioId = portfolioId;
    if (portfolioInputValue && portfolioInputValue.trim() !== '') {
      const existing = portfolios.find(
        (p) => p.name.toLowerCase() === portfolioInputValue.trim().toLowerCase()
      );
      if (!existing) {
        const newId = crypto.randomUUID
          ? crypto.randomUUID()
          : Math.random().toString(36).substring(2, 9);
        dispatch(addPortfolio({ id: newId, name: portfolioInputValue.trim(), createdAt: new Date().toISOString() }));
        currentPortfolioId = newId;
        handleChange('portfolioId', newId);
        enqueueSnackbar(`สร้างพอร์ตใหม่ "${portfolioInputValue.trim()}" เรียบร้อย!`, { variant: 'success' });
      } else {
        currentPortfolioId = existing.id;
        handleChange('portfolioId', existing.id);
      }
    }

    const finalCalcResult = { ...calcResult, portfolioId: currentPortfolioId };

    let soldAt: string | undefined = undefined;
    if (finalCalcResult.actualSellPrice && finalCalcResult.actualSellPrice > 0) {
      if (activePlanId) {
        const existingPlan = savedPlans.find((p) => p.id === activePlanId);
        soldAt = existingPlan?.soldAt || new Date().toISOString();
      } else {
        soldAt = new Date().toISOString();
      }
    }

    const planToSave = activePlanId
      ? { ...finalCalcResult, id: activePlanId, soldAt }
      : { ...finalCalcResult, soldAt };
    dispatch(savePlan(planToSave));

    if (activePlanId) {
      enqueueSnackbar(`อัปเดตแผนการถัวหุ้น ${calcResult.stockSymbol} สำเร็จ!`, {
        variant: 'success',
        autoHideDuration: 3000,
      });
    } else {
      dispatch(setActivePlanId(planToSave.id));
      enqueueSnackbar(`บันทึกแผนการถัวหุ้น ${calcResult.stockSymbol} สำเร็จ!`, {
        variant: 'success',
        autoHideDuration: 3000,
      });
    }

    dispatch(setActivePlanId(null));
    setTimeout(() => {
      navigate(PATHS.PORTFOLIO(currentPortfolioId));
    }, 800);
  };

  /**
   * รีเซ็ตพารามิเตอร์การวางแผนทั้งหมดกลับเป็นค่าเริ่มต้น พร้อมแสดงการแจ้งเตือน
   * 
   * @returns void
   */
  const handleReset = (): void => {
    dispatch(setActivePlanId(null));
    lastStockSymbolRef.current = '';
    dispatch(
      updateCurrentParams({
        stockSymbol: '', currentPrice: '', totalBudget: '1000', tranchesCount: '2',
        dropPercentage: '15', dropMode: 'progressive', roundingMode: 'fractional',
        currency: 'USD', targetProfitPercent: '16', feePercent: '0.10', feeMode: 'percent',
        feePerShare: '0.005', minFeePerTranche: '0', actualSellPrice: '',
        actualTranchesCount: '', currentPriceIsFirstTranche: false, portfolioId: 'unassigned',
      })
    );
    enqueueSnackbar('รีเซ็ตข้อมูลเริ่มต้นเรียบร้อย', { variant: 'info' });
  };

  /**
   * แปลงค่าตัวเลขที่กรอกไว้ตามอัตราแลกเปลี่ยน พร้อมสลับสกุลเงินอัตโนมัติ
   * 
   * @returns void
   */
  const handleConvertCurrencyValues = (): void => {
    const targetCurrency = currency === 'THB' ? 'USD' : 'THB';
    const rate = parseFloat(currentParams.exchangeRate) || 36.5;
    const currentPriceNum = parseFloat(currentParams.currentPrice) || 0;
    const totalBudgetNum = parseFloat(currentParams.totalBudget) || 0;
    const actualSellPriceNum = parseFloat(currentParams.actualSellPrice) || 0;

    const updates: any = { currency: targetCurrency };
    if (currentPriceNum > 0) updates.currentPrice = convertCurrencyAmount(currentPriceNum, currency, targetCurrency, rate).toString();
    if (totalBudgetNum > 0) updates.totalBudget = convertCurrencyAmount(totalBudgetNum, currency, targetCurrency, rate).toString();
    if (actualSellPriceNum > 0) updates.actualSellPrice = convertCurrencyAmount(actualSellPriceNum, currency, targetCurrency, rate).toString();

    dispatch(updateCurrentParams(updates));
    enqueueSnackbar(`แปลงค่าตัวเลขเป็น ${targetCurrency} เรียบร้อย (เรต ${rate.toFixed(2)})`, { variant: 'success' });
  };

  return (
    <Box sx={{ flexGrow: 1, py: 1 }}>
      <Grid container spacing={3}>
        {/* 1. Form Inputs Section */}
        <Grid size={{ xs: 12, lg: 5 }}>
          <StockPlannerForm
            activePlanId={activePlanId}
            stockSymbol={stockSymbol}
            portfolios={portfolios}
            portfolioId={portfolioId}
            portfolioInputValue={portfolioInputValue}
            setPortfolioInputValue={setPortfolioInputValue}
            onSelectPortfolio={handleSelectPortfolio}
            currency={currency}
            exchangeRate={currentParams.exchangeRate}
            onCurrencyChange={(c) => handleChange('currency', c)}
            onExchangeRateChange={(r) => handleChange('exchangeRate', r)}
            onConvertCurrencyValues={handleConvertCurrencyValues}
            stockInputValue={inputValue} setStockInputValue={setInputValue}
            stockOptions={options} loadingStockOptions={loading}
            stockDetail={stockDetail} loadingStockDetail={loadingDetail}
            onSelectStock={(sym) => handleChange('stockSymbol', sym)}
            onApplyPrice={(price) => {
              handleChange('currentPrice', price);
              enqueueSnackbar(`นำราคา $${price} ไปใส่ในช่องราคาปัจจุบันเรียบร้อย!`, { variant: 'success' });
            }}
            currentPrice={currentParams.currentPrice}
            currentPriceIsFirstTranche={currentParams.currentPriceIsFirstTranche !== false}
            totalBudget={currentParams.totalBudget}
            maxAvailableBudgetClamped={maxAvailableBudgetClamped}
            maxAvailableBudget={effectiveMaxBudget}
            isAtMaxLimit={isAtMaxLimit}
            onePercentMarketCap={onePercentMarketCap}
            stockMarketCapUSD={stockMarketCapUSD}
            budgetLimitReason={budgetLimitReason}
            portfolioCashLimit={portfolioCashLimit}
            limitBudgetToOnePercentMarketCap={isMarketCapLimitActive}
            dropPercentage={currentParams.dropPercentage}
            tranchesCount={currentParams.tranchesCount}
            maxPossibleTranches={maxPossibleTranches}
            dropMode={dropMode} roundingMode={roundingMode}
            targetProfitPercent={currentParams.targetProfitPercent}
            feePercent={currentParams.feePercent} feeMode={currentParams.feeMode || 'percent'}
            feePerShare={currentParams.feePerShare || '0.005'} minFeePerTranche={currentParams.minFeePerTranche || '0'}
            actualSellPrice={currentParams.actualSellPrice} actualTranchesCount={currentParams.actualTranchesCount}
            calcResult={calcResult}
            onParamChange={handleChange} onReset={handleReset} onSave={handleSave}
            onCancelActivePlan={() => dispatch(setActivePlanId(null))}
          />
        </Grid>

        {/* 2. Visualizations and Tables Section */}
        <Grid size={{ xs: 12, lg: 7 }}>
          {calcResult ? (
            <Stack spacing={4}>
              <GridVisualizer result={calcResult} />
              <TrancheDetailsTable
                calcResult={calcResult}
                currency={currency}
                exchangeRate={exchangeRate}
                roundingMode={roundingMode}
              />
            </Stack>
          ) : (
            <EmptyPlannerAlert />
          )}
        </Grid>
      </Grid>
    </Box>
  );
};

export default StockPlanner;
