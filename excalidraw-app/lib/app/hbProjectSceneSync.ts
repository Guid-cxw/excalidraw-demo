import { clearAppStateForLocalStorage } from "@excalidraw/excalidraw/appState";
import { debounce, isTestEnv } from "@excalidraw/common";
import { getNonDeletedElements } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";

import {
  saveHbProjectElements,
  type HbProjectSaveElementsRequestBody,
} from "../../api/v1";

import { isV1UnauthorizedRedirectError } from "./v1Unauthorized";

import { HB_PROJECT_SCENE_SYNC_TIMEOUT } from "../../app_constants";

import { showAppToast } from "./appToast";
import { isAppUserLoggedIn } from "./appUser";
import {
  DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_MARK,
  isDesignAssistantGeneratingPlaceholder,
  normalizeCanvasSceneElements,
  sanitizeCanvasSceneElements,
} from "./designAssistantCanvasImage";
import { reconcileCanvasMdElementsInScene } from "../canvas-md/canvasMdBlock";

/** 与 {@link projects.toStoredScene} 一致，供服务端与 IndexedDB 对齐 */
export const buildHbProjectSceneSaveBody = (
  hbProjectId: string,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files?: BinaryFiles,
): HbProjectSaveElementsRequestBody => ({
  hbProjectId,
  elements: sanitizeCanvasSceneElements(
    reconcileCanvasMdElementsInScene(
      normalizeCanvasSceneElements(getNonDeletedElements(elements)),
    ),
    files,
  ) as unknown as Record<string, unknown>[],
  appState: clearAppStateForLocalStorage(appState) as unknown as Record<
    string,
    unknown
  >,
});

const ELEMENT_VOLATILE_KEYS = ["version", "versionNonce", "updated"] as const;

/** 仅用于判断「是否需要再请求接口」，忽略轮播 fileId、版本号等 */
const normalizeElementForSyncDigest = (
  element: Record<string, unknown>,
): Record<string, unknown> => {
  const out = { ...element };
  for (const key of ELEMENT_VOLATILE_KEYS) {
    delete out[key];
  }
  const id = out.id;
  const customData = out.customData as Record<string, unknown> | undefined;
  const isGeneratingPlaceholder =
    customData?.[DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_MARK] === true;
  if (
    typeof id === "string" &&
    (isDesignAssistantGeneratingPlaceholder(id) || isGeneratingPlaceholder)
  ) {
    delete out.fileId;
  }
  return out;
};

/** 与 {@link buildHbProjectSceneSaveBody} 写入的 appState 一致（含 zoom / scroll / name） */
const stableDigest = (body: HbProjectSaveElementsRequestBody): string =>
  JSON.stringify({
    hbProjectId: body.hbProjectId,
    elements: body.elements.map((el) =>
      normalizeElementForSyncDigest(el as Record<string, unknown>),
    ),
    appState: body.appState,
  });

let lastSyncedHbProjectId: string | null = null;
let lastSyncedDigest: string | null = null;

/** 首屏 hydrate / 画布渲染完成前禁止向服务端同步，避免刷新时把空画布写回 */
let hbProjectSceneSyncAllowed = false;

let syncInFlight: Promise<void> | null = null;
let pendingBody: HbProjectSaveElementsRequestBody | null = null;

let latestSchedulePayload: {
  hbProjectId: string;
  elements: readonly ExcalidrawElement[];
  appState: AppState;
  files?: BinaryFiles;
} | null = null;

const resetDigestIfProjectChanged = (hbProjectId: string) => {
  if (lastSyncedHbProjectId !== hbProjectId) {
    lastSyncedHbProjectId = hbProjectId;
    lastSyncedDigest = null;
  }
};

const SAVE_ERROR_TOAST_COOLDOWN_MS = 8000;
let lastSaveErrorToastAt = 0;

const notifyHbSceneSaveFailed = () => {
  const now = Date.now();
  if (now - lastSaveErrorToastAt < SAVE_ERROR_TOAST_COOLDOWN_MS) {
    return;
  }
  lastSaveErrorToastAt = now;
  showAppToast("画布保存请求失败", "error");
};

const drainPendingHbProjectSceneSync = async (): Promise<void> => {
  while (pendingBody) {
    const body = pendingBody;
    pendingBody = null;

    const digest = stableDigest(body);
    if (digest === lastSyncedDigest) {
      continue;
    }

    try {
      await saveHbProjectElements(body);
      lastSyncedDigest = digest;
      lastSyncedHbProjectId = body.hbProjectId;
    } catch (error) {
      if (isV1UnauthorizedRedirectError(error)) {
        return;
      }
      notifyHbSceneSaveFailed();
      if (!pendingBody) {
        return;
      }
      continue;
    }
  }
};

export const setHbProjectSceneSyncAllowed = (allowed: boolean): void => {
  hbProjectSceneSyncAllowed = allowed;
  if (!allowed) {
    debouncedExecuteSync.cancel();
    pendingBody = null;
    latestSchedulePayload = null;
  }
};

const executeHbProjectSceneSync = async (
  hbProjectId: string,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files?: BinaryFiles,
): Promise<void> => {
  if (isTestEnv() || !isAppUserLoggedIn() || !hbProjectSceneSyncAllowed) {
    return;
  }

  resetDigestIfProjectChanged(hbProjectId);

  const body = buildHbProjectSceneSaveBody(
    hbProjectId,
    elements,
    appState,
    files,
  );
  const digest = stableDigest(body);
  if (digest === lastSyncedDigest) {
    return;
  }

  pendingBody = body;

  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = drainPendingHbProjectSceneSync().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
};

const debouncedExecuteSync = debounce(() => {
  const payload = latestSchedulePayload;
  if (!payload) {
    return;
  }
  void executeHbProjectSceneSync(
    payload.hbProjectId,
    payload.elements,
    payload.appState,
    payload.files,
  );
}, HB_PROJECT_SCENE_SYNC_TIMEOUT);

/**
 * 将当前画布同步到服务端（独立 debounce，与本地 300ms IDB 保存解耦）。
 * 失败时 Toast 提示用户（不影响本地持久化）。
 */
export const scheduleHbProjectSceneSync = (
  hbProjectId: string,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files?: BinaryFiles,
): void => {
  if (isTestEnv() || !isAppUserLoggedIn() || !hbProjectSceneSyncAllowed) {
    return;
  }

  latestSchedulePayload = { hbProjectId, elements, appState, files };
  debouncedExecuteSync();
};

/** 立即触发一次服务端同步（失焦 / 关页前与本地 flush 配合） */
export const flushHbProjectSceneSync = (): Promise<void> => {
  debouncedExecuteSync.flush();
  const payload = latestSchedulePayload;
  if (!payload) {
    return Promise.resolve();
  }
  return executeHbProjectSceneSync(
    payload.hbProjectId,
    payload.elements,
    payload.appState,
    payload.files,
  );
};

/** 新建/切换项目前调用，避免上一画布的场景被 debounce 同步到新 projectId */
export const resetHbProjectSceneSyncState = (): void => {
  setHbProjectSceneSyncAllowed(false);
  lastSyncedHbProjectId = null;
  lastSyncedDigest = null;
};

/** 从服务端 hydrate 后标记 digest，避免紧接着重复 save */
export const markHbProjectSceneSyncedFromServer = (
  hbProjectId: string,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files?: BinaryFiles,
): void => {
  lastSyncedHbProjectId = hbProjectId;
  lastSyncedDigest = stableDigest(
    buildHbProjectSceneSaveBody(hbProjectId, elements, appState, files),
  );
};

/** 页面卸载时用 keepalive 尽力再发一次（不 await） */
export const keepaliveHbProjectSceneSync = (
  hbProjectId: string,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files?: BinaryFiles,
): void => {
  if (isTestEnv() || !isAppUserLoggedIn() || !hbProjectSceneSyncAllowed) {
    return;
  }

  const body = buildHbProjectSceneSaveBody(
    hbProjectId,
    elements,
    appState,
    files,
  );
  const digest = stableDigest(body);
  if (digest === lastSyncedDigest) {
    return;
  }

  void saveHbProjectElements(body, { keepalive: true })
    .then(() => {
      lastSyncedDigest = digest;
      lastSyncedHbProjectId = hbProjectId;
    })
    .catch((error) => {
      console.warn("[hb/element/save] keepalive", error);
    });
};
