/**
 * Utility: githubGistSync.ts
 * จัดการระบบซิงค์ข้อมูลแผนการลงทุนกับ GitHub Gist (Private)
 * ป้องกันแคช GitHub API (cache: 'no-store' + ?_t=timestamp), รองรับ Retry เมื่อเกิด 409 Conflict
 * และคืนค่า sha ล่าสุดเพื่อใช้กับระบบ Auto-Pull อัตโนมัติ
 */

import { getExportPayload, importBackupFromJson } from './dataBackup';

export interface GistSyncStatus {
  isConnected: boolean;
  gistId: string | null;
  gistUrl: string | null;
  lastSyncAt: string | null;
  lastSyncedSha: string | null;
  autoSyncEnabled: boolean;
}

export interface GistSyncConfig {
  token: string | null;
  gistId: string | null;
}

export interface GistSnapshotResult {
  success: boolean;
  exists: boolean;
  sha: string | null;
  updatedAt: string | null;
  rawContent: string | null;
  message?: string;
}

const STORAGE_GIST_TOKEN_KEY = 'moneylust_github_token';
const STORAGE_GIST_ID_KEY = 'moneylust_gist_id';
const STORAGE_LAST_SYNC_KEY = 'moneylust_last_sync_time';
const STORAGE_LAST_SYNC_SHA_KEY = 'moneylust_last_sync_sha';
const STORAGE_AUTO_SYNC_KEY = 'moneylust_gist_auto_sync';
const GIST_FILENAME = 'moneylust_data.json';
const GIST_DESCRIPTION = 'MoneyLust Cloud Backup & Investment Plans (Auto-sync)';

/** ชื่อ Custom Event สำหรับแจ้งเตือนระบบ Auto-Sync เมื่อมีการ Push/Pull หรือเปลี่ยนการตั้งค่า */
export const GIST_PUSHED_EVENT = 'moneylust-gist-pushed';
export const GIST_CONFIG_CHANGED_EVENT = 'moneylust-gist-config-changed';

/**
 * แนบพารามิเตอร์ล้างแคช ?_t=timestamp หรือ &_t=timestamp ต่อท้าย URL สำหรับคำสั่ง GET
 * เพื่อป้องกันเบราว์เซอร์และ GitHub API คืนค่าแคชเก่า 60 วินาทีโดยไม่ติด CORS
 * 
 * @param url - URL ปลายทางของ GitHub API
 * @returns URL ที่แนบพารามิเตอร์ล้างแคชเรียบร้อยแล้ว
 */
const withCacheBuster = (url: string): string => {
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}_t=${Date.now()}`;
};

/**
 * สกัดค่า SHA เวอร์ชันล่าสุดจากผลลัพธ์ GitHub Gist API
 * 
 * @param gistData - วัตถุ JSON ที่ได้จาก GitHub Gist API
 * @returns ค่า SHA ล่าสุด (string) หรือ null หากไม่พบ
 */
const extractGistSha = (gistData: any): string | null => {
  const latestCommitSha = gistData?.history?.[0]?.version;
  if (typeof latestCommitSha === 'string' && latestCommitSha.trim()) {
    return latestCommitSha.trim();
  }
  if (typeof gistData?.updated_at === 'string' && gistData.updated_at.trim()) {
    return gistData.updated_at.trim();
  }
  return null;
};

/**
 * ส่ง Custom Event แจ้งระบบ Auto-Sync ว่ามีการ Push หรือ Pull อัปเดต SHA ล่าสุดแล้ว
 * 
 * @param sha - ค่า SHA เวอร์ชันล่าสุดบน GitHub
 * @param source - แหล่งที่มาของการอัปเดต ('push' หรือ 'pull') เพื่อป้องกันลูป Auto-Push หลังการ Pull
 * @returns void
 */
const emitGistPushedEvent = (sha: string | null, source: 'push' | 'pull' = 'push'): void => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GIST_PUSHED_EVENT, { detail: { sha, source } }));
  }
};

/**
 * ส่ง Custom Event แจ้งระบบ Auto-Sync ว่ามีการเปลี่ยนแปลงการตั้งค่าการเชื่อมต่อ GitHub
 * 
 * @param sha - ค่า SHA ล่าสุดหากมี
 * @returns void
 */
const emitGistConfigChangedEvent = (sha: string | null = null): void => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GIST_CONFIG_CHANGED_EVENT, { detail: { sha } }));
  }
};

/**
 * ดึงค่า SHA ล่าสุดที่ซิงค์สำเร็จแล้วจาก LocalStorage
 * 
 * @returns ค่า SHA ล่าสุด หรือ null หากยังไม่เคยซิงค์
 */
export const getLastSyncedGistSha = (): string | null => {
  return localStorage.getItem(STORAGE_LAST_SYNC_SHA_KEY);
};

/**
 * บันทึกค่า SHA ล่าสุดที่ซิงค์สำเร็จลงใน LocalStorage
 * 
 * @param sha - ค่า SHA ล่าสุดที่ต้องการบันทึก (หากเป็น null จะลบออก)
 * @returns void
 */
export const saveLastSyncedGistSha = (sha: string | null): void => {
  if (sha) {
    localStorage.setItem(STORAGE_LAST_SYNC_SHA_KEY, sha);
  } else {
    localStorage.removeItem(STORAGE_LAST_SYNC_SHA_KEY);
  }
};

/**
 * ดึงค่าการตั้งค่า GitHub Sync (Token และ Gist ID) ปัจจุบันจาก LocalStorage
 * 
 * @returns GistSyncConfig ข้อมูล Token และ Gist ID
 */
export const getGistSyncConfig = (): GistSyncConfig => {
  const token = localStorage.getItem(STORAGE_GIST_TOKEN_KEY)?.trim() || null;
  const gistId = localStorage.getItem(STORAGE_GIST_ID_KEY)?.trim() || null;
  return { token, gistId };
};

/**
 * ตรวจสอบว่าผู้ใช้เปิดใช้งาน Auto-Sync อัตโนมัติอยู่หรือไม่ (ค่าเริ่มต้นคือ true)
 * 
 * @returns boolean true หากเปิดใช้งาน Auto-Sync
 */
export const getAutoSyncEnabled = (): boolean => {
  const saved = localStorage.getItem(STORAGE_AUTO_SYNC_KEY);
  return saved === null ? true : saved === 'true';
};

/**
 * บันทึกการตั้งค่าเปิด/ปิด Auto-Sync อัตโนมัติ และแจ้งเตือนระบบ Auto-Sync ทันที
 * 
 * @param enabled - สถานะเปิด (true) หรือปิด (false)
 * @returns void
 */
export const setAutoSyncEnabled = (enabled: boolean): void => {
  localStorage.setItem(STORAGE_AUTO_SYNC_KEY, String(enabled));
  emitGistConfigChangedEvent(getLastSyncedGistSha());
};

/**
 * ดึงสถานะการเชื่อมต่อ GitHub Gist ปัจจุบันจาก LocalStorage
 * 
 * @returns GistSyncStatus สถานะการเชื่อมต่อ รหัส Gist เวลาซิงค์ล่าสุด SHA ล่าสุด และสถานะ Auto-Sync
 */
export const getGistSyncStatus = (): GistSyncStatus => {
  const token = localStorage.getItem(STORAGE_GIST_TOKEN_KEY);
  const gistId = localStorage.getItem(STORAGE_GIST_ID_KEY);
  const lastSyncAt = localStorage.getItem(STORAGE_LAST_SYNC_KEY);
  const lastSyncedSha = localStorage.getItem(STORAGE_LAST_SYNC_SHA_KEY);

  return {
    isConnected: Boolean(token && token.trim()),
    gistId,
    gistUrl: gistId ? `https://gist.github.com/${gistId}` : null,
    lastSyncAt,
    lastSyncedSha,
    autoSyncEnabled: getAutoSyncEnabled(),
  };
};

/**
 * บันทึกหรือลบ GitHub Personal Access Token
 * 
 * @param token - GitHub PAT
 * @returns void
 */
export const saveGitHubToken = (token: string): void => {
  if (token.trim()) {
    localStorage.setItem(STORAGE_GIST_TOKEN_KEY, token.trim());
  } else {
    localStorage.removeItem(STORAGE_GIST_TOKEN_KEY);
    localStorage.removeItem(STORAGE_GIST_ID_KEY);
    localStorage.removeItem(STORAGE_LAST_SYNC_KEY);
    localStorage.removeItem(STORAGE_LAST_SYNC_SHA_KEY);
  }
  emitGistConfigChangedEvent(null);
};

/**
 * ดึง Snapshot ข้อมูลล่าสุดและค่า SHA สดใหม่จาก GitHub Gist (ไม่ใช้แคช)
 * 
 * @param customConfig - ตัวเลือกสำหรับส่ง token/gistId เอง (หากไม่ระบุจะอ่านจาก LocalStorage)
 * @returns Promise<GistSnapshotResult> ข้อมูลไฟล์และค่า SHA ล่าสุดจาก GitHub
 */
export const fetchGistSnapshot = async (
  customConfig?: GistSyncConfig
): Promise<GistSnapshotResult> => {
  const { token, gistId } = customConfig ?? getGistSyncConfig();

  if (!gistId) {
    return {
      success: false,
      exists: false,
      sha: null,
      updatedAt: null,
      rawContent: null,
      message: 'ไม่มีการตั้งค่า Gist ID ในเครื่องนี้',
    };
  }

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.v3+json',
  };
  if (token) {
    headers.Authorization = `token ${token}`;
  }

  try {
    const getRes = await fetch(withCacheBuster(`https://api.github.com/gists/${gistId}`), {
      method: 'GET',
      headers,
      cache: 'no-store',
    });

    if (getRes.status === 404) {
      return {
        success: true,
        exists: false,
        sha: null,
        updatedAt: null,
        rawContent: null,
        message: 'ไม่พบ Gist บน GitHub',
      };
    }

    if (!getRes.ok) {
      return {
        success: false,
        exists: false,
        sha: null,
        updatedAt: null,
        rawContent: null,
        message: `ไม่สามารถเข้าถึง Gist ได้ (${getRes.status})`,
      };
    }

    const gistData = await getRes.json();
    const fileObj = gistData.files?.[GIST_FILENAME];
    const sha = extractGistSha(gistData);

    if (!fileObj || !fileObj.content) {
      return {
        success: true,
        exists: false,
        sha: null,
        updatedAt: gistData.updated_at || null,
        rawContent: null,
        message: `ไม่พบไฟล์ ${GIST_FILENAME} บน Gist`,
      };
    }

    return {
      success: true,
      exists: true,
      sha,
      updatedAt: gistData.updated_at || null,
      rawContent: fileObj.content,
    };
  } catch (err: any) {
    return {
      success: false,
      exists: false,
      sha: null,
      updatedAt: null,
      rawContent: null,
      message: err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ Gist',
    };
  }
};

/**
 * ค้นหาหรือสร้าง Secret Gist สำหรับ MoneyLust บนบัญชี GitHub
 * 
 * @param token - GitHub PAT
 * @returns Promise<{ success: boolean; gistId?: string; sha?: string | null; message: string }>
 */
export const initializeOrLinkGist = async (
  token: string
): Promise<{ success: boolean; gistId?: string; sha?: string | null; message: string }> => {
  const cleanToken = token.trim();
  if (!cleanToken) {
    return { success: false, message: 'กรุณากรอก GitHub Personal Access Token' };
  }

  const headers = {
    Authorization: `token ${cleanToken}`,
    Accept: 'application/vnd.github.v3+json',
    'Content-Type': 'application/json',
  };

  try {
    // 1. ตรวจสอบว่าในบัญชีมี Gist ของ MoneyLust อยู่แล้วหรือไม่ (ไม่ใช้แคช)
    const listRes = await fetch(withCacheBuster('https://api.github.com/gists'), {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    if (!listRes.ok) {
      if (listRes.status === 401) {
        return { success: false, message: 'Token ไม่ถูกต้อง หรือไม่มีสิทธิ์เข้าถึง (ต้องมีสิทธิ์ gist)' };
      }
      return { success: false, message: `เกิดข้อผิดพลาดในการเชื่อมต่อ GitHub (${listRes.status})` };
    }

    const gists = await listRes.json();
    let existingGistId: string | null = null;

    if (Array.isArray(gists)) {
      const found = gists.find(
        (g: any) =>
          g.description === GIST_DESCRIPTION ||
          (g.files && g.files[GIST_FILENAME])
      );
      if (found) {
        existingGistId = found.id;
      }
    }

    // 2. หากพบ Gist เดิม ให้เชื่อมโยงทันที และแจ้งระบบ Auto-Sync ให้ดึงข้อมูลล่าสุด
    if (existingGistId) {
      localStorage.setItem(STORAGE_GIST_TOKEN_KEY, cleanToken);
      localStorage.setItem(STORAGE_GIST_ID_KEY, existingGistId);
      saveLastSyncedGistSha(null);
      emitGistConfigChangedEvent(null);
      return {
        success: true,
        gistId: existingGistId,
        sha: null,
        message: 'เชื่อมต่อกับ Gist ที่มีอยู่เดิมบน GitHub สำเร็จ!',
      };
    }

    // 3. หากยังไม่มี ให้สร้าง Secret Gist ใหม่
    const currentPayload = getExportPayload();
    const createBody = {
      description: GIST_DESCRIPTION,
      public: false, // Secret Gist (ส่วนตัว 100%)
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(currentPayload, null, 2),
        },
      },
    };

    const createRes = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers,
      cache: 'no-store',
      body: JSON.stringify(createBody),
    });

    if (!createRes.ok) {
      return { success: false, message: `ไม่สามารถสร้าง Gist ใหม่ได้ (${createRes.status})` };
    }

    const newGist = await createRes.json();
    const newSha = extractGistSha(newGist);
    localStorage.setItem(STORAGE_GIST_TOKEN_KEY, cleanToken);
    localStorage.setItem(STORAGE_GIST_ID_KEY, newGist.id);
    localStorage.setItem(STORAGE_LAST_SYNC_KEY, new Date().toISOString());
    saveLastSyncedGistSha(newSha);
    emitGistConfigChangedEvent(newSha);

    return {
      success: true,
      gistId: newGist.id,
      sha: newSha,
      message: 'สร้าง Secret Gist ใหม่บน GitHub และอัปโหลดข้อมูลตั้งต้นสำเร็จ!',
    };
  } catch (err: any) {
    return {
      success: false,
      message: `เกิดข้อผิดพลาดในการเชื่อมต่อ: ${err.message || 'โปรดตรวจสอบการเชื่อมต่ออินเทอร์เน็ต'}`,
    };
  }
};

/**
 * อัปโหลดข้อมูลปัจจุบันจากเครื่องขึ้นสู่ GitHub Gist
 * ดึง SHA สดใหม่ก่อนส่งทุกครั้ง และหากเจอ 409 Conflict จะดึง SHA ล่าสุดแล้วลองส่งซ้ำอัตโนมัติอีก 1 รอบ
 * 
 * @returns Promise<{ success: boolean; sha?: string | null; message: string }>
 */
export const uploadDataToGist = async (): Promise<{
  success: boolean;
  sha?: string | null;
  message: string;
}> => {
  const token = localStorage.getItem(STORAGE_GIST_TOKEN_KEY)?.trim();
  let gistId = localStorage.getItem(STORAGE_GIST_ID_KEY)?.trim();

  if (!token) {
    return { success: false, message: 'ยังไม่ได้ตั้งค่า GitHub Token' };
  }

  // หากไม่มี Gist ID ให้สร้างหรือเชื่อมโยงก่อน
  if (!gistId) {
    const init = await initializeOrLinkGist(token);
    if (!init.success || !init.gistId) {
      return { success: false, message: init.message };
    }
    gistId = init.gistId;
  }

  const payload = getExportPayload();
  const headers = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github.v3+json',
    'Content-Type': 'application/json',
  };

  const requestBody = JSON.stringify({
    description: GIST_DESCRIPTION,
    files: {
      [GIST_FILENAME]: {
        content: JSON.stringify(payload, null, 2),
      },
    },
  });

  const executePatch = async (): Promise<Response> => {
    // ดึง SHA สดใหม่ก่อนส่งทุกครั้งเพื่อป้องกันแคชและยืนยันสถานะล่าสุดบน GitHub
    await fetchGistSnapshot({ token, gistId: gistId! });
    return fetch(`https://api.github.com/gists/${gistId}`, {
      method: 'PATCH',
      headers,
      cache: 'no-store',
      body: requestBody,
    });
  };

  try {
    let patchRes = await executePatch();

    // หากเจอ 409 Conflict ให้ดึง SHA ล่าสุดแล้วลองส่งซ้ำอัตโนมัติอีก 1 รอบ
    if (patchRes.status === 409) {
      patchRes = await executePatch();
    }

    if (!patchRes.ok) {
      return { success: false, message: `อัปโหลดไม่สำเร็จ (${patchRes.status})` };
    }

    const updatedGist = await patchRes.json();
    const newSha = extractGistSha(updatedGist);
    const now = new Date().toISOString();

    localStorage.setItem(STORAGE_LAST_SYNC_KEY, now);
    saveLastSyncedGistSha(newSha);
    emitGistPushedEvent(newSha);

    return {
      success: true,
      sha: newSha,
      message: 'อัปโหลดข้อมูลขึ้น GitHub Gist สำเร็จเรียบร้อย!',
    };
  } catch (err: any) {
    return { success: false, message: `เกิดข้อผิดพลาด: ${err.message}` };
  }
};

/**
 * ดึงข้อมูลล่าสุดจาก GitHub Gist มาเขียนทับลงใน LocalStorage ของเครื่องนี้ (ไม่ใช้แคช)
 * 
 * @returns Promise<{ success: boolean; sha?: string | null; message: string; plansCount?: number }>
 */
export const downloadDataFromGist = async (): Promise<{
  success: boolean;
  sha?: string | null;
  message: string;
  plansCount?: number;
}> => {
  const { token, gistId } = getGistSyncConfig();

  if (!token || !gistId) {
    return { success: false, message: 'ยังไม่ได้เชื่อมต่อกับ GitHub Gist' };
  }

  const snapshot = await fetchGistSnapshot({ token, gistId });
  if (!snapshot.success || !snapshot.exists || !snapshot.rawContent) {
    return {
      success: false,
      message: snapshot.message || `ไม่พบไฟล์ ${GIST_FILENAME} ใน Gist นี้`,
    };
  }

  const importRes = importBackupFromJson(snapshot.rawContent);
  if (importRes.success) {
    localStorage.setItem(STORAGE_LAST_SYNC_KEY, new Date().toISOString());
    saveLastSyncedGistSha(snapshot.sha);
    emitGistPushedEvent(snapshot.sha, 'pull');
    return {
      success: true,
      sha: snapshot.sha,
      message: `ดึงข้อมูลจาก GitHub สำเร็จ! (${importRes.plansCount} แผน, ${importRes.portfoliosCount} พอร์ต)`,
      plansCount: importRes.plansCount,
    };
  }

  return { success: false, message: importRes.message };
};

/**
 * ยกเลิกการเชื่อมต่อกับ GitHub Gist ในเครื่องนี้
 * 
 * @returns void
 */
export const disconnectGist = (): void => {
  localStorage.removeItem(STORAGE_GIST_TOKEN_KEY);
  localStorage.removeItem(STORAGE_GIST_ID_KEY);
  localStorage.removeItem(STORAGE_LAST_SYNC_KEY);
  localStorage.removeItem(STORAGE_LAST_SYNC_SHA_KEY);
  emitGistConfigChangedEvent(null);
};

export interface GistDiffResult {
  hasDiff: boolean;
  cloudPlansCount: number;
  localPlansCount: number;
  cloudPortfoliosCount: number;
  localPortfoliosCount: number;
  cloudUpdatedAt: string | null;
  cloudRawContent: string | null;
  cloudSha: string | null;
  message?: string;
}

/**
 * ตรวจสอบความแตกต่างระหว่างข้อมูลในเครื่อง (Local) กับข้อมูลบน GitHub Gist (Cloud)
 * 
 * @returns Promise<GistDiffResult> ผลลัพธ์การเปรียบเทียบข้อมูลพร้อมค่า SHA ล่าสุด
 */
export const checkGistDifference = async (): Promise<GistDiffResult> => {
  const snapshot = await fetchGistSnapshot();

  if (!snapshot.success || !snapshot.exists || !snapshot.rawContent) {
    return {
      hasDiff: false,
      cloudPlansCount: 0,
      localPlansCount: 0,
      cloudPortfoliosCount: 0,
      localPortfoliosCount: 0,
      cloudUpdatedAt: snapshot.updatedAt,
      cloudRawContent: null,
      cloudSha: snapshot.sha,
      message: snapshot.message,
    };
  }

  try {
    const cloudRawContent = snapshot.rawContent;
    const parsedCloud = JSON.parse(cloudRawContent);
    const cloudData: Record<string, string> = parsedCloud?.data || parsedCloud || {};

    const localPayload = getExportPayload();
    const localData = localPayload.data || {};

    // นับจำนวนแผนและพอร์ตของทั้งสองฝั่ง
    const parseCount = (val: string | undefined): number => {
      if (!val) return 0;
      try {
        const arr = JSON.parse(val);
        return Array.isArray(arr) ? arr.length : 0;
      } catch {
        return 0;
      }
    };

    const cloudPlansCount = parseCount(cloudData['wealthflow_saved_plans']);
    const localPlansCount = parseCount(localData['wealthflow_saved_plans']);
    const cloudPortfoliosCount = parseCount(cloudData['wealthflow_portfolios']);
    const localPortfoliosCount = parseCount(localData['wealthflow_portfolios']);

    // เปรียบเทียบข้อมูลสาระสำคัญ (Saved Plans, Portfolios, Investment Plan Form)
    const isPlansDiff = (cloudData['wealthflow_saved_plans'] || '') !== (localData['wealthflow_saved_plans'] || '');
    const isPortfoliosDiff = (cloudData['wealthflow_portfolios'] || '') !== (localData['wealthflow_portfolios'] || '');
    const isFormDiff = (cloudData['wealthflow_investment_plan_form'] || '') !== (localData['wealthflow_investment_plan_form'] || '');

    const hasDiff = isPlansDiff || isPortfoliosDiff || isFormDiff;

    return {
      hasDiff,
      cloudPlansCount,
      localPlansCount,
      cloudPortfoliosCount,
      localPortfoliosCount,
      cloudUpdatedAt: snapshot.updatedAt || parsedCloud.exportedAt || null,
      cloudRawContent,
      cloudSha: snapshot.sha,
    };
  } catch (err: any) {
    return {
      hasDiff: false,
      cloudPlansCount: 0,
      localPlansCount: 0,
      cloudPortfoliosCount: 0,
      localPortfoliosCount: 0,
      cloudUpdatedAt: null,
      cloudRawContent: null,
      cloudSha: null,
      message: err.message || 'เกิดข้อผิดพลาดในการอ่านข้อมูล Gist',
    };
  }
};

/**
 * นำเข้าข้อมูล JSON จาก Cloud Gist ลงใน LocalStorage ของเครื่องทันที
 * 
 * @param cloudRawContent - เนื้อหา JSON จาก Gist
 * @param sha - ค่า SHA เวอร์ชันล่าสุดของ Gist (ถ้ามี)
 * @returns ImportResult ผลลัพธ์การบันทึก
 */
export const applyGistBackup = (cloudRawContent: string, sha?: string | null) => {
  const result = importBackupFromJson(cloudRawContent);
  if (result.success) {
    localStorage.setItem(STORAGE_LAST_SYNC_KEY, new Date().toISOString());
    if (sha) {
      saveLastSyncedGistSha(sha);
    }
  }
  return result;
};
