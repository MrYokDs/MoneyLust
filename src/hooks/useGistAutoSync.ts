/**
 * Hook: useGistAutoSync.ts
 * จัดการระบบซิงค์ข้อมูล 2 ทางอัตโนมัติ (Two-Way Auto-Sync) กับ GitHub Gist:
 * 1. Auto-Pull: ดึงข้อมูลล่าสุดตอนเปิดเว็บ และเช็คอัปเดตทุกๆ 1 นาที (เฉพาะตอนแท็บเปิดแสดงอยู่)
 * 2. Auto-Push: อัปโหลดขึ้น GitHub อัตโนมัติแบบ Debounce (2 วินาที) เมื่อมีการแก้ไขแผนหรือพอร์ต
 */

import { useEffect, useRef, useCallback } from 'react';
import { useSnackbar } from 'notistack';
import { useAppDispatch, useAppSelector } from '../store';
import { reloadFromLocalStorage } from '../store/stockPlannerSlice';
import {
  GistSyncConfig,
  GIST_CONFIG_CHANGED_EVENT,
  GIST_PUSHED_EVENT,
  applyGistBackup,
  fetchGistSnapshot,
  getAutoSyncEnabled,
  getGistSyncConfig,
  getLastSyncedGistSha,
  uploadDataToGist,
} from '../utils/githubGistSync';

/** ระยะเวลาการตรวจสอบอัปเดตจาก GitHub อัตโนมัติ (1 นาที = 60,000 ms) */
const AUTO_POLL_INTERVAL_MS = 60_000;

/** ระยะเวลาหน่วง (Debounce) ก่อนยิง Auto-Push หลังแก้ไขข้อมูล (2 วินาที) */
const AUTO_PUSH_DEBOUNCE_MS = 2_000;

/**
 * Custom Hook สำหรับซิงค์ข้อมูล 2 ทางอัตโนมัติกับ GitHub Gist (Auto-Pull + Debounced Auto-Push)
 * - เคารพการตั้งค่าเปิด/ปิด Auto-Sync จากผู้ใช้ (getAutoSyncEnabled)
 * - ใช้ configRef เพื่อไม่ให้ useEffect ยิงซ้ำเมื่อพิมพ์ Token ใน Modal
 * - ใช้ lastSyncedShaRef, syncInFlightRef และ skipNextAutoPushRef เพื่อป้องกันการซิงค์ซ้อนและลูปไม่รู้จบ
 * 
 * @returns void
 */
export const useGistAutoSync = (): void => {
  const dispatch = useAppDispatch();
  const { enqueueSnackbar } = useSnackbar();

  const savedPlans = useAppSelector((state) => state.stockPlanner.savedPlans);
  const portfolios = useAppSelector((state) => state.stockPlanner.portfolios);

  const configRef = useRef<GistSyncConfig>(getGistSyncConfig());
  const autoSyncEnabledRef = useRef<boolean>(getAutoSyncEnabled());
  const lastSyncedShaRef = useRef<string | null>(getLastSyncedGistSha());
  const syncInFlightRef = useRef<boolean>(false);
  const pendingPushRef = useRef<boolean>(false);
  const isFirstRenderRef = useRef<boolean>(true);
  const skipNextAutoPushRef = useRef<boolean>(false);
  const autoPushTimerRef = useRef<number | null>(null);

  /**
   * ดำเนินการอัปโหลดข้อมูลขึ้น GitHub อัตโนมัติ (Auto-Push) พร้อมคิวป้องกันการชนกับ Auto-Pull
   * 
   * @returns Promise<void>
   */
  const executeAutoPush = useCallback(async (): Promise<void> => {
    if (!autoSyncEnabledRef.current) return;
    const { token, gistId } = configRef.current;
    if (!token || !gistId) return;

    // หากมีการซิงค์อื่นกำลังทำงานอยู่ ให้เข้าคิวรอส่งต่อทันทีหลังเสร็จ
    if (syncInFlightRef.current) {
      pendingPushRef.current = true;
      return;
    }

    syncInFlightRef.current = true;
    try {
      const res = await uploadDataToGist();
      if (res.success) {
        if (res.sha) {
          lastSyncedShaRef.current = res.sha;
        }
        enqueueSnackbar('บันทึกข้อมูลขึ้น GitHub Cloud อัตโนมัติแล้ว', {
          variant: 'success',
          autoHideDuration: 2000,
        });
      } else {
        enqueueSnackbar(`ซิงค์ขึ้น Cloud อัตโนมัติไม่สำเร็จ: ${res.message}`, {
          variant: 'warning',
          autoHideDuration: 3500,
        });
      }
    } catch {
      enqueueSnackbar('ซิงค์ขึ้น Cloud อัตโนมัติไม่สำเร็จ โปรดตรวจสอบอินเทอร์เน็ต', {
        variant: 'warning',
        autoHideDuration: 3500,
      });
    } finally {
      syncInFlightRef.current = false;
      if (pendingPushRef.current) {
        pendingPushRef.current = false;
        void executeAutoPush();
      }
    }
  }, [enqueueSnackbar]);

  // Effect 1: Auto-Pull ตอนเปิดเว็บ + เช็คอัปเดตทุกๆ 1 นาที + ดักฟัง Event การตั้งค่า/Push
  useEffect(() => {
    /**
     * ดึงข้อมูลล่าสุดจาก GitHub และอัปเดต LocalStorage + Redux Store
     * เฉพาะเมื่อเปิด Auto-Sync ไว้, ไฟล์บน GitHub มีอยู่จริง (sha !== null) และค่า sha เปลี่ยนไปจากเดิมเท่านั้น
     * 
     * @param isBackgroundPoll - true หากเป็นการเช็คอัตโนมัติรอบ 1 นาที, false หากเป็นการดึงตอนเปิดเว็บ
     * @returns Promise<void>
     */
    const pullIfUpdated = async (isBackgroundPoll: boolean): Promise<void> => {
      if (!autoSyncEnabledRef.current) return;
      const { token, gistId } = configRef.current;
      if (!token || !gistId) return;
      if (syncInFlightRef.current) return;

      syncInFlightRef.current = true;
      try {
        const snapshot = await fetchGistSnapshot({ token, gistId });

        // อัปเดตเฉพาะเมื่อไฟล์มีอยู่จริงบน GitHub (sha !== null) และค่า sha เปลี่ยนไปจากเดิม
        if (
          snapshot.success &&
          snapshot.exists &&
          snapshot.sha !== null &&
          snapshot.rawContent !== null &&
          snapshot.sha !== lastSyncedShaRef.current
        ) {
          const applied = applyGistBackup(snapshot.rawContent, snapshot.sha);
          if (applied.success) {
            lastSyncedShaRef.current = snapshot.sha;
            // ป้องกันการยิง Auto-Push ซ้ำกลับขึ้นไปจากการโหลดข้อมูลที่เพิ่ง Pull ลงมา
            skipNextAutoPushRef.current = true;
            dispatch(reloadFromLocalStorage());

            if (isBackgroundPoll) {
              enqueueSnackbar('อัปเดตข้อมูลล่าสุดจากเครื่องอื่นแล้ว', {
                variant: 'info',
                autoHideDuration: 3000,
              });
            } else {
              enqueueSnackbar('ซิงค์ข้อมูลล่าสุดจาก GitHub Cloud แล้ว', {
                variant: 'success',
                autoHideDuration: 2500,
              });
            }
          }
        }
      } catch {
        // ทำงานแบบเงียบๆ ไม่รบกวนผู้ใช้หากอินเทอร์เน็ตขัดข้องชั่วคราว
      } finally {
        syncInFlightRef.current = false;
        if (pendingPushRef.current) {
          pendingPushRef.current = false;
          void executeAutoPush();
        }
      }
    };

    // 1. ดึงข้อมูลล่าสุดทันทีเมื่อเปิดหน้าเว็บ (หากตั้งค่า Token + Gist ID ครบและเปิด Auto-Sync อยู่)
    configRef.current = getGistSyncConfig();
    autoSyncEnabledRef.current = getAutoSyncEnabled();
    lastSyncedShaRef.current = getLastSyncedGistSha();
    void pullIfUpdated(false);

    // 2. ตั้งเวลาเช็คอัปเดตทุกๆ 1 นาที เฉพาะตอนที่แท็บเปิดแสดงอยู่ (visible) และเปิด Auto-Sync อยู่
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && autoSyncEnabledRef.current) {
        void pullIfUpdated(true);
      }
    }, AUTO_POLL_INTERVAL_MS);

    // 3. รับสัญญาณเมื่อมีการ Push หรือ Pull จาก Modal เพื่ออัปเดต lastSyncedShaRef ทันที
    const handleGistPushed = (event: Event) => {
      const customEvent = event as CustomEvent<{ sha?: string | null; source?: 'push' | 'pull' }>;
      if (customEvent.detail?.sha) {
        lastSyncedShaRef.current = customEvent.detail.sha;
      }
      if (customEvent.detail?.source === 'pull') {
        skipNextAutoPushRef.current = true;
      }
    };

    // 4. รับสัญญาณเมื่อเชื่อมต่อ, ยกเลิกการเชื่อมต่อ หรือสลับ Auto-Sync ใน Modal
    const handleConfigChanged = (event: Event) => {
      const customEvent = event as CustomEvent<{ sha?: string | null }>;
      const prevAutoSync = autoSyncEnabledRef.current;
      configRef.current = getGistSyncConfig();
      autoSyncEnabledRef.current = getAutoSyncEnabled();

      if (customEvent.detail && 'sha' in customEvent.detail) {
        lastSyncedShaRef.current = customEvent.detail.sha ?? null;
      } else {
        lastSyncedShaRef.current = getLastSyncedGistSha();
      }

      if (!autoSyncEnabledRef.current && autoPushTimerRef.current !== null) {
        window.clearTimeout(autoPushTimerRef.current);
        autoPushTimerRef.current = null;
      }

      // หากเพิ่งเชื่อมต่อใหม่หรือเพิ่งเปิด Auto-Sync ให้ดึงข้อมูลล่าสุดทันที
      if (
        autoSyncEnabledRef.current &&
        configRef.current.token &&
        configRef.current.gistId &&
        (lastSyncedShaRef.current === null || !prevAutoSync)
      ) {
        void pullIfUpdated(false);
      }
    };

    window.addEventListener(GIST_PUSHED_EVENT, handleGistPushed);
    window.addEventListener(GIST_CONFIG_CHANGED_EVENT, handleConfigChanged);

    return () => {
      window.clearInterval(intervalId);
      if (autoPushTimerRef.current !== null) {
        window.clearTimeout(autoPushTimerRef.current);
      }
      window.removeEventListener(GIST_PUSHED_EVENT, handleGistPushed);
      window.removeEventListener(GIST_CONFIG_CHANGED_EVENT, handleConfigChanged);
    };
  }, [dispatch, enqueueSnackbar, executeAutoPush]);

  // Effect 2: Auto-Push แบบ Debounce (2 วินาที) ทุกครั้งที่ข้อมูลแผนหรือพอร์ตเปลี่ยนแปลง
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }

    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }

    if (!autoSyncEnabledRef.current) return;
    const { token, gistId } = configRef.current;
    if (!token || !gistId) return;

    if (autoPushTimerRef.current !== null) {
      window.clearTimeout(autoPushTimerRef.current);
    }

    autoPushTimerRef.current = window.setTimeout(() => {
      autoPushTimerRef.current = null;
      void executeAutoPush();
    }, AUTO_PUSH_DEBOUNCE_MS);
  }, [savedPlans, portfolios, executeAutoPush]);
};

export default useGistAutoSync;
