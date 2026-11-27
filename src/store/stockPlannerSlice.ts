import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  CalculationResult,
  Portfolio,
  CapitalAdjustment,
  DropMode,
  RoundingMode,
  CurrencyMode,
  FeeMode,
  GrowthPlanConfig,
} from '../types';
import { getCachedExchangeRate, saveCachedExchangeRate } from '../utils/exchangeRate';

export type { Portfolio, CapitalAdjustment };

export interface StockPlannerState {
  savedPlans: CalculationResult[];
  portfolios: Portfolio[];
  activePlanId: string | null;
  currentParams: {
    stockSymbol: string;
    currentPrice: string;
    totalBudget: string;
    tranchesCount: string;
    dropPercentage: string;
    dropMode: DropMode;
    roundingMode: RoundingMode;
    currency: CurrencyMode;
    exchangeRate: string;
    targetProfitPercent: string;
    feePercent: string;
    feeMode: FeeMode;
    feePerShare: string;
    minFeePerTranche: string;
    actualSellPrice: string;
    actualTranchesCount: string;
    currentPriceIsFirstTranche?: boolean;
    limitBudgetToOnePercentMarketCap?: boolean;
    portfolioId: string;
  };
}

const LOCAL_STORAGE_KEY = 'wealthflow_saved_plans';

/**
 * โหลดรายการแผนการลงทุนที่บันทึกไว้จาก LocalStorage ของเบราว์เซอร์
 * 
 * @returns รายการแผนการลงทุน (CalculationResult[]) หากไม่พบจะคืนค่า Array ว่าง []
 */
const loadPlansFromLocalStorage = (): CalculationResult[] => {
  try {
    const data = localStorage.getItem(LOCAL_STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.error('Failed to load plans from localStorage', e);
    return [];
  }
};

/**
 * บันทึกรายการแผนการลงทุนลงใน LocalStorage ของเบราว์เซอร์
 * 
 * @param plans - รายการแผนการลงทุนที่ต้องการจัดเก็บ
 * @returns void
 */
const savePlansToLocalStorage = (plans: CalculationResult[]): void => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(plans));
  } catch (e) {
    console.error('Failed to save plans to localStorage', e);
  }
};

const LOCAL_PORTFOLIOS_KEY = 'wealthflow_portfolios';

/**
 * โหลดข้อมูลพอร์ตโฟลิโอทั้งหมดจาก LocalStorage ของเบราว์เซอร์
 * 
 * @returns รายการพอร์ตโฟลิโอ (Portfolio[]) หากไม่พบจะสร้างพอร์ตเริ่มต้น 'unassigned'
 */
const loadPortfoliosFromLocalStorage = (): Portfolio[] => {
  try {
    const data = localStorage.getItem(LOCAL_PORTFOLIOS_KEY);
    const parsed = data ? JSON.parse(data) : [];
    if (parsed.length === 0) {
      return [{ id: 'unassigned', name: 'ยังไม่ได้จัดพอร์ต', createdAt: new Date().toISOString() }];
    }
    // แปลงชื่อเก่าถ้ามี เพื่อให้อัปเดตเป็น 'ยังไม่ได้จัดพอร์ต' เสมอ
    return parsed.map((p: Portfolio) =>
      p.id === 'unassigned' && (p.name === 'ยังไม่ได้จัดพอร์ตการลงทุน' || !p.name)
        ? { ...p, name: 'ยังไม่ได้จัดพอร์ต' }
        : p
    );
  } catch (e) {
    return [{ id: 'unassigned', name: 'ยังไม่ได้จัดพอร์ต', createdAt: new Date().toISOString() }];
  }
};

/**
 * บันทึกรายการพอร์ตโฟลิโอทั้งหมดลงใน LocalStorage ของเบราว์เซอร์
 * 
 * @param portfolios - รายการพอร์ตโฟลิโอที่ต้องการจัดเก็บ
 * @returns void
 */
const savePortfoliosToLocalStorage = (portfolios: Portfolio[]): void => {
  try {
    localStorage.setItem(LOCAL_PORTFOLIOS_KEY, JSON.stringify(portfolios));
  } catch (e) {
    console.error('Failed to save portfolios to localStorage', e);
  }
};

const initialState: StockPlannerState = {
  savedPlans: loadPlansFromLocalStorage(),
  portfolios: loadPortfoliosFromLocalStorage(),
  activePlanId: null,
  currentParams: {
    stockSymbol: 'NVDA',
    currentPrice: '100',
    totalBudget: '1000',
    tranchesCount: '2',
    dropPercentage: '15',
    dropMode: 'progressive',
    roundingMode: 'integer',
    currency: 'USD',
    exchangeRate: getCachedExchangeRate().toFixed(2),
    targetProfitPercent: '16',
    feePercent: '0.10', // Webull (0.10%)
    feeMode: 'percent',
    feePerShare: '0.005',
    minFeePerTranche: '0',
    actualSellPrice: '',
    actualTranchesCount: '',
    currentPriceIsFirstTranche: false,
    limitBudgetToOnePercentMarketCap: true,
    portfolioId: 'unassigned',
  },
};

export const stockPlannerSlice = createSlice({
  name: 'stockPlanner',
  initialState,
  reducers: {
    savePlan: (state, action: PayloadAction<CalculationResult>) => {
      const existingIndex = state.savedPlans.findIndex(p => p.id === action.payload.id);
      if (existingIndex > -1) {
        // Overwrite existing plan (with updated timestamp/content)
        state.savedPlans[existingIndex] = {
          ...action.payload,
          createdAt: new Date().toISOString() // update timestamp to reflect edit time
        };
      } else {
        // Save as a brand-new plan
        state.savedPlans = [action.payload, ...state.savedPlans];
        // Auto-set initial capital for portfolio if not set
        if (action.payload.portfolioId && action.payload.portfolioId !== 'unassigned') {
          const port = state.portfolios.find(p => p.id === action.payload.portfolioId);
          if (port && port.initialCapital === undefined) {
            port.initialCapital = action.payload.totalBudget;
            savePortfoliosToLocalStorage(state.portfolios);
          }
        }
      }
      savePlansToLocalStorage(state.savedPlans);
    },
    deletePlan: (state, action: PayloadAction<string>) => {
      state.savedPlans = state.savedPlans.filter(plan => plan.id !== action.payload);
      if (state.activePlanId === action.payload) {
        state.activePlanId = null;
      }
      savePlansToLocalStorage(state.savedPlans);
    },
    updateCurrentParams: (state, action: PayloadAction<Partial<StockPlannerState['currentParams']>>) => {
      state.currentParams = { ...state.currentParams, ...action.payload };
      if (action.payload.exchangeRate) {
        const parsed = parseFloat(action.payload.exchangeRate);
        if (!isNaN(parsed) && parsed > 0) {
          saveCachedExchangeRate(parsed);
        }
      }
    },
    setActivePlanId: (state, action: PayloadAction<string | null>) => {
      state.activePlanId = action.payload;
    },
    clearAllPlans: (state) => {
      state.savedPlans = [];
      state.activePlanId = null;
      savePlansToLocalStorage([]);
    },
    addPortfolio: (state, action: PayloadAction<Portfolio>) => {
      state.portfolios = [...state.portfolios, action.payload];
      savePortfoliosToLocalStorage(state.portfolios);
    },
    deletePortfolio: (state, action: PayloadAction<string>) => {
      // Cannot delete unassigned
      if (action.payload === 'unassigned') return;
      state.portfolios = state.portfolios.filter(p => p.id !== action.payload);
      // Delete all plans under this portfolio
      state.savedPlans = state.savedPlans.filter(p => p.portfolioId !== action.payload);
      if (state.currentParams.portfolioId === action.payload) {
        state.currentParams.portfolioId = 'unassigned';
      }
      savePortfoliosToLocalStorage(state.portfolios);
      savePlansToLocalStorage(state.savedPlans);
    },
    reorderPortfolios: (state, action: PayloadAction<Portfolio[]>) => {
      state.portfolios = action.payload;
      savePortfoliosToLocalStorage(state.portfolios);
    },
    updatePortfolioCapital: (state, action: PayloadAction<{ id: string; capital: number }>) => {
      const p = state.portfolios.find(p => p.id === action.payload.id);
      if (p) {
        const oldCapital = p.initialCapital || 0;
        const diff = action.payload.capital - oldCapital;
        if (diff !== 0) {
          p.initialCapital = action.payload.capital;
          
          if (!p.adjustments) p.adjustments = [];
          p.adjustments.push({
            id: Date.now().toString(),
            date: new Date().toISOString(),
            amountChange: diff
          });
          
          savePortfoliosToLocalStorage(state.portfolios);
        }
      }
    },
    clearPortfolioAdjustments: (state, action: PayloadAction<string>) => {
      const p = state.portfolios.find(p => p.id === action.payload);
      if (p) {
        p.adjustments = [];
        savePortfoliosToLocalStorage(state.portfolios);
      }
    },
    /**
     * เติมเงินสดเพิ่มเข้าพอร์ตการลงทุน พร้อมบันทึกประวัติการเติมเงินในไทม์ไลน์
     * 
     * @param state - สถานะปัจจุบันของ Slice
     * @param action - ข้อมูลรหัสพอร์ต, จำนวนเงินที่เติม (USD), วันที่ทำรายการ และหมายเหตุ
     * @returns void
     */
    depositPortfolioCapital: (
      state,
      action: PayloadAction<{ id: string; amount: number; date?: string; note?: string }>
    ) => {
      const p = state.portfolios.find(p => p.id === action.payload.id);
      if (p && action.payload.amount > 0) {
        p.initialCapital = (p.initialCapital || 0) + action.payload.amount;
        if (!p.adjustments) p.adjustments = [];
        p.adjustments.push({
          id: Date.now().toString(),
          date: action.payload.date || new Date().toISOString(),
          amountChange: action.payload.amount,
          note: action.payload.note,
        });
        savePortfoliosToLocalStorage(state.portfolios);
      }
    },
    /**
     * ถอนเงินสดออกจากพอร์ตการลงทุน พร้อมบันทึกประวัติการถอนเงินในไทม์ไลน์
     * 
     * @param state - สถานะปัจจุบันของ Slice
     * @param action - ข้อมูลรหัสพอร์ต, จำนวนเงินที่ถอน (USD), วันที่ทำรายการ และหมายเหตุ
     * @returns void
     */
    withdrawPortfolioCapital: (
      state,
      action: PayloadAction<{ id: string; amount: number; date?: string; note?: string }>
    ) => {
      const p = state.portfolios.find(p => p.id === action.payload.id);
      if (p && action.payload.amount > 0) {
        p.initialCapital = Math.max(0, (p.initialCapital || 0) - action.payload.amount);
        if (!p.adjustments) p.adjustments = [];
        p.adjustments.push({
          id: Date.now().toString(),
          date: action.payload.date || new Date().toISOString(),
          amountChange: -action.payload.amount,
          note: action.payload.note,
        });
        savePortfoliosToLocalStorage(state.portfolios);
      }
    },
    /**
     * ปรับฐานเงินต้นทุนตั้งต้นของพอร์ตโดยตรง (กรณีเคยกรอกผิด)
     * โดยตรึงมูลค่าพอร์ตปัจจุบันและเงินสดคงเหลือจริงไม่ให้เปลี่ยนแปลง
     * และไม่บันทึกเป็นรายการเติม/ถอนเงินในไทม์ไลน์
     * 
     * @param state - สถานะปัจจุบันของ Slice
     * @param action - ข้อมูลรหัสพอร์ต, จำนวนเงินต้นใหม่ และตัวเลือกล้างประวัติการปรับปรุงเงินเดิม
     * @returns void
     */
    adjustBaseCapital: (
      state,
      action: PayloadAction<{ id: string; newBaseCapital: number; clearExistingAdjustments?: boolean }>
    ) => {
      const p = state.portfolios.find(p => p.id === action.payload.id);
      if (p) {
        const oldCapital = p.initialCapital || 0;
        const diff = action.payload.newBaseCapital - oldCapital;
        p.initialCapital = action.payload.newBaseCapital;
        // ชดเชย capitalOffset เพื่อให้ effectiveCashBase คงเดิม มูลค่าพอร์ตและเงินสดคงเหลือจึงไม่เปลี่ยน
        p.capitalOffset = (p.capitalOffset || 0) - diff;

        if (action.payload.clearExistingAdjustments) {
          p.adjustments = [];
        }
        savePortfoliosToLocalStorage(state.portfolios);
      }
    },
    /**
     * ลบรายการบันทึกการปรับปรุงเงินทุน (เติม/ถอนเงิน) รายการเฉพาะออกจากพอร์ต
     * 
     * @param state - สถานะปัจจุบันของ Slice
     * @param action - ข้อมูลรหัสพอร์ต และรหัส adjustment ที่ต้องการลบ
     * @returns void
     */
    deletePortfolioAdjustment: (
      state,
      action: PayloadAction<{ portfolioId: string; adjustmentId: string }>
    ) => {
      const p = state.portfolios.find(p => p.id === action.payload.portfolioId);
      if (p && p.adjustments) {
        p.adjustments = p.adjustments.filter(a => a.id !== action.payload.adjustmentId);
        savePortfoliosToLocalStorage(state.portfolios);
      }
    },
    savePortfolioGrowthPlan: (state, action: PayloadAction<{ id: string; growthPlan: GrowthPlanConfig }>) => {
      const p = state.portfolios.find(p => p.id === action.payload.id);
      if (p) {
        p.growthPlan = action.payload.growthPlan;
        savePortfoliosToLocalStorage(state.portfolios);
      }
    },
    deletePortfolioGrowthPlan: (state, action: PayloadAction<string>) => {
      const p = state.portfolios.find(p => p.id === action.payload);
      if (p) {
        delete p.growthPlan;
        savePortfoliosToLocalStorage(state.portfolios);
      }
    },
    updatePortfolioFirstTradeDate: (
      state,
      action: PayloadAction<{ id: string; firstTradeDate?: string }>
    ) => {
      const p = state.portfolios.find((port) => port.id === action.payload.id);
      if (p) {
        p.firstTradeDate = action.payload.firstTradeDate;
        savePortfoliosToLocalStorage(state.portfolios);
      }
    },
    /**
     * อัปเดตจุดต่ำสุดของพอร์ต (recoveryStartCapital) สำหรับช่วงฟื้นทุน
     * หากมูลค่าพอร์ตปัจจุบันต่ำกว่าจุดต่ำสุดเดิม จะขยายจุดต่ำสุดลงไป
     * @param state State ของ Redux
     * @param action Payload ที่มี id พอร์ต และ currentPortfolioValue
     */
    updatePortfolioGrowthPlanRecovery: (
      state,
      action: PayloadAction<{ id: string; currentPortfolioValue: number }>
    ) => {
      const p = state.portfolios.find((port) => port.id === action.payload.id);
      if (p && p.growthPlan) {
        const { currentPortfolioValue } = action.payload;
        const initialCapital = p.growthPlan.initialCapital;
        if (currentPortfolioValue < initialCapital) {
          const currentMin = p.growthPlan.recoveryStartCapital;
          if (currentMin === undefined || currentPortfolioValue < currentMin) {
            p.growthPlan.recoveryStartCapital = currentPortfolioValue;
            savePortfoliosToLocalStorage(state.portfolios);
          }
        }
      }
    },
    /**
     * รีเซ็ตประวัติช่วงฟื้นทุนของแผนการเติบโตในพอร์ต (ล้าง recoveryStartCapital)
     * @param state State ของ Redux
     * @param action Payload คือ id ของพอร์ต
     */
    resetPortfolioGrowthPlanRecovery: (
      state,
      action: PayloadAction<string>
    ) => {
      const p = state.portfolios.find((port) => port.id === action.payload);
      if (p && p.growthPlan) {
        delete p.growthPlan.recoveryStartCapital;
        savePortfoliosToLocalStorage(state.portfolios);
      }
    },
    /**
     * โหลดข้อมูลแผนการลงทุนและพอร์ตโฟลิโอใหม่จาก LocalStorage เข้าสู่ Redux Store ทันที
     * ใช้หลังจากระบบ Auto-Pull ดึงข้อมูลล่าสุดจาก GitHub Cloud โดยไม่ต้องรีโหลดหน้าเว็บ
     * 
     * @param state - สถานะปัจจุบันของ Slice
     * @returns void
     */
    reloadFromLocalStorage: (state) => {
      state.savedPlans = loadPlansFromLocalStorage();
      state.portfolios = loadPortfoliosFromLocalStorage();
    },
  },
});

export const {
  savePlan,
  deletePlan,
  updateCurrentParams,
  setActivePlanId,
  clearAllPlans,
  addPortfolio,
  deletePortfolio,
  reorderPortfolios,
  updatePortfolioCapital,
  clearPortfolioAdjustments,
  depositPortfolioCapital,
  withdrawPortfolioCapital,
  adjustBaseCapital,
  deletePortfolioAdjustment,
  savePortfolioGrowthPlan,
  deletePortfolioGrowthPlan,
  updatePortfolioGrowthPlanRecovery,
  resetPortfolioGrowthPlanRecovery,
  updatePortfolioFirstTradeDate,
  reloadFromLocalStorage,
} = stockPlannerSlice.actions;
export default stockPlannerSlice.reducer;
