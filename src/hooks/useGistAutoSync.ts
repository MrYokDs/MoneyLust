/**
 * Hook: useGistAutoSync.ts
 * จัดการระบบ Auto-Pull ข้อมูลจาก GitHub Gist อัตโนมัติตอนเปิดเว็บ
 * และตั้งเวลาตรวจสอบอัปเดตทุกๆ 1 นาที (เฉพาะตอนที่แท็บเบราว์เซอร์เปิดแสดงอยู่)
 */

import { useEffect, useRef } from 'react';
import { useSnackbar } from 'notistack';
import { useAppDispatch } from '../store';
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
} from '../utils/githubGistSync';

/** ระยะเวลาการตรวจสอบอัปเดตจาก GitHub อัตโนมัติ (1 นาที = 60,000 ms) */
const AUTO_POLL_INTERVAL_MS = 60_000;

/**
 * Custom Hook สำหรับซิงค์ข้อมูลจาก GitHub Gist อัตโนมัติตอนเปิดเว็บและทุกๆ 1 นาที
 * - เคารพการตั้งค่าเปิด/ปิด Auto-Sync จากผู้ใช้ (getAutoSyncEnabled)
 * - ใช้ configRef เพื่อไม่ให้ useEffect ยิงซ้ำเมื่อพิมพ์ Token ใน Modal
 * - ใช้ lastSyncedShaRef และ syncInFlightRef เพื่อป้องกันการซิงค์ซ้อนกันและไม่เขียนทับข้อมูลโดยไม่จำเป็น
 * 
 * @returns void
 */
export const useGistAutoSync = (): void => {
  const dispatch = useAppDispatch();
  const { enqueueSnackbar } = useSnackbar();

  const configRef = useRef<GistSyncConfig>(getGistSyncConfig());
  const autoSyncEnabledRef = useRef<boolean>(getAutoSyncEnabled());
  const lastSyncedShaRef = useRef<string | null>(getLastSyncedGistSha());
  const syncInFlightRef = useRef<boolean>(false);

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

    // 3. รับสัญญาณเมื่อมีการ Push สำเร็จ เพื่ออัปเดต lastSyncedShaRef ทันที
    const handleGistPushed = (event: Event) => {
      const customEvent = event as CustomEvent<{ sha?: string | null }>;
      if (customEvent.detail?.sha) {
        lastSyncedShaRef.current = customEvent.detail.sha;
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
      window.removeEventListener(GIST_PUSHED_EVENT, handleGistPushed);
      window.removeEventListener(GIST_CONFIG_CHANGED_EVENT, handleConfigChanged);
    };
  }, [dispatch, enqueueSnackbar]);
};

export default useGistAutoSync;

