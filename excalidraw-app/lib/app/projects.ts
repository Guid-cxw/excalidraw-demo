import {
  clearAppStateForLocalStorage,
  getDefaultAppState,
} from "@excalidraw/excalidraw/appState";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { getNormalizedZoom } from "@excalidraw/excalidraw/scene/normalize";
import {
  restoreAppState,
  restoreElements,
} from "@excalidraw/excalidraw/data/restore";
import { debounce, IMAGE_MIME_TYPES, MIME_TYPES } from "@excalidraw/common";
import { exportToCanvas } from "@excalidraw/utils";
import { createStore, del, get, getMany, set, setMany } from "idb-keyval";

import {
  getNonDeletedElements,
  isInitializedImageElement,
} from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { FileId } from "@excalidraw/element/types";
import type {
  AppState,
  BinaryFileData,
  BinaryFiles,
  DataURL,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { CANVAS_INITIAL_ZOOM, STORAGE_KEYS } from "../../app_constants";

import { importFromLocalStorage } from "../../data/localStorage";

import { updateBrowserStateVersion } from "../../data/tabSync";

import {
  deleteHbProject,
  fetchHbProjectDetail,
  fetchHbProjectList,
  updateHbProject,
  type HbProjectDetailData,
  type HbProjectDetailFile,
  type HbProjectListItem,
} from "../../api/v1";

import { hasComposerSegmentsContent } from "../design-assistant/composerDom";
import {
  normalizeProjectTitle,
  resolveStoredProjectName,
} from "../home-entry/homeEntryFormat";

import { appStateWithoutFocusSelection } from "./appClientUtils";
import { reconcileCanvasMdElementsInScene } from "../canvas-md/canvasMdBlock";
import { isAppUserLoggedIn } from "./appUser";
import { repairCanvasGeneratorPlaceholderFilesInScene } from "./canvasImageGenerator";
import {
  normalizeCanvasSceneElements,
  sanitizeCanvasSceneElements,
} from "./designAssistantCanvasImage";
import { markHbProjectSceneSyncedFromServer } from "./hbProjectSceneSync";
import { prepareDesignAssistantFilesForExport } from "./designAssistantImageAdjust";

import type { ChatPanelGenerationOptions } from "../../api/v1";
import type { UserMessageSegment } from "../design-assistant/generationOptions";

const metaStore = createStore(
  "excalidraw-projects-meta-db",
  "excalidraw-projects-meta-store",
);
const sceneStore = createStore(
  "excalidraw-project-scenes-db",
  "excalidraw-project-scenes-store",
);
const filesStore = createStore("files-db", "files-store");

const META_REGISTRY_KEY = "project-meta-registry";
/** 最近一次服务端 list 返回的项目 id 顺序（仅用于缓存刷新，避免混入本地孤儿项目） */
const SERVER_SYNC_ORDER_KEY = "project-meta-server-sync-order";

export type ProjectMeta = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl?: string;
};

type StoredProjectScene = {
  elements: readonly ExcalidrawElement[];
  appState: ReturnType<typeof clearAppStateForLocalStorage>;
};

export type LoadedProjectScene = {
  elements: readonly ExcalidrawElement[];
  appState: ReturnType<typeof restoreAppState>;
  /** 与 elements 中图片 fileId 对齐的可渲染二进制（进入画布时注入 initialData） */
  files: BinaryFiles;
};

const emptyLoadedScene = (): LoadedProjectScene => ({
  elements: [],
  appState: restoreAppState(getDefaultAppState(), null),
  files: {},
});

const storedSceneToLoaded = (
  payload: StoredProjectScene,
): Omit<LoadedProjectScene, "files"> & { files?: BinaryFiles } => ({
  // 不在此处 sanitize：缺 files 时会误保留「有 fileId、无二进制」图元；由 loadProjectScene 统一剔除
  elements: normalizeCanvasSceneElements(payload.elements ?? []),
  appState: appStateWithoutFocusSelection(
    restoreAppState(
      {
        ...getDefaultAppState(),
        ...payload.appState,
      },
      null,
    ),
  ),
});

const toStoredScene = (
  elements: readonly ExcalidrawElement[],
  appState: Parameters<typeof clearAppStateForLocalStorage>[0],
  files?: BinaryFiles,
): StoredProjectScene => ({
  elements: sanitizeCanvasSceneElements(
    reconcileCanvasMdElementsInScene(
      normalizeCanvasSceneElements(getNonDeletedElements(elements)),
    ),
    files,
  ),
  appState: clearAppStateForLocalStorage(appState),
});

const generateProjectId = () => crypto.randomUUID();

const readMetaRegistry = async (): Promise<ProjectMeta[]> => {
  const registry = await get<ProjectMeta[]>(META_REGISTRY_KEY, metaStore);
  return registry ?? [];
};

const writeMetaRegistry = async (registry: ProjectMeta[]) => {
  await set(META_REGISTRY_KEY, registry, metaStore);
};

const sceneKey = (id: string) => `project-scene-${id}`;

/** `setActiveProjectId` 变更后触发，供设计助手等在场景就绪后重拉数据 */
export const HB_ACTIVE_PROJECT_ID_CHANGED = "hb-active-project-id-changed";

export const getActiveProjectId = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ACTIVE_PROJECT_ID);
  } catch {
    return null;
  }
};

/** 从地址栏 `?project=` 读取项目 id（排除 `new`） */
export const getHbProjectIdFromLocation = (
  search: string = typeof window !== "undefined" ? window.location.search : "",
): string | null => {
  const project = new URLSearchParams(search).get("project");
  if (!project || project === "new") {
    return null;
  }
  const trimmed = project.trim();
  return trimmed || null;
};

/**
 * 接口 `hbProjectId`：直链打开画布时 URL 上的 project 优先于 localStorage，
 * 避免 `initializeScene` 完成前仍使用上一次会话的 activeProjectId。
 */
export const resolveHbProjectIdForApi = (): string => {
  return getHbProjectIdFromLocation() ?? getActiveProjectId() ?? "";
};

export const setActiveProjectId = (id: string) => {
  let previous: string | null = null;
  try {
    previous = localStorage.getItem(
      STORAGE_KEYS.LOCAL_STORAGE_ACTIVE_PROJECT_ID,
    );
    localStorage.setItem(STORAGE_KEYS.LOCAL_STORAGE_ACTIVE_PROJECT_ID, id);
  } catch (error) {
    console.error(error);
    return;
  }
  if (previous !== id && typeof window !== "undefined") {
    window.dispatchEvent(new Event(HB_ACTIVE_PROJECT_ID_CHANGED));
  }
};

export const clearActiveProjectId = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_ACTIVE_PROJECT_ID);
  } catch (error) {
    console.error(error);
  }
};

/** 旧版单文档 localStorage（`excalidraw` / `excalidraw-state`），多项目模式下仅作一次性迁移，不作数据源 */
export const clearLegacyLocalStorageSnapshot = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS);
    localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_STATE);
    // 勿更新 version-dataState：多项目场景数据在 IndexedDB，抬高版本会让其他标签用空 localStorage 覆盖画布
  } catch (error) {
    console.error(error);
  }
};

const collectFileIdsFromElements = (
  elements: readonly ExcalidrawElement[],
): FileId[] => {
  const ids: FileId[] = [];
  for (const element of getNonDeletedElements(elements)) {
    if (isInitializedImageElement(element)) {
      ids.push(element.fileId);
    }
  }
  return ids;
};

const collectFileIdsAcrossProjects = async (
  registry: readonly ProjectMeta[],
): Promise<Set<FileId>> => {
  const all = new Set<FileId>();
  await Promise.all(
    registry.map(async (meta) => {
      const payload = await get<StoredProjectScene>(
        sceneKey(meta.id),
        sceneStore,
      );
      if (payload?.elements) {
        for (const fileId of collectFileIdsFromElements(payload.elements)) {
          all.add(fileId);
        }
      }
    }),
  );
  return all;
};

/** 仅保留场景元素实际引用的 file 条目 */
export const pickBinaryFilesForSceneElements = (
  files: BinaryFiles,
  elements: readonly ExcalidrawElement[],
): BinaryFiles => {
  const needed = new Set(collectFileIdsFromElements(elements));
  if (!needed.size) {
    return {};
  }
  const picked: BinaryFiles = {};
  for (const fileId of needed) {
    const data = files[fileId];
    if (data) {
      picked[fileId] = data;
    }
  }
  return picked;
};

/** 从 IndexedDB files-store 加载场景引用的图片二进制，供 sanitize 剔除缺文件的图元 */
export const loadProjectSceneFilesFromStore = async (
  elements: readonly ExcalidrawElement[],
): Promise<BinaryFiles> => {
  const fileIds = collectFileIdsFromElements(elements);
  if (!fileIds.length) {
    return {};
  }
  const loaded = await getMany<BinaryFileData | undefined>(fileIds, filesStore);
  const files: BinaryFiles = {};
  fileIds.forEach((id, index) => {
    const data = loaded[index];
    if (data) {
      files[id] = data;
    }
  });
  return files;
};

/** 空场景不应保留缩略图（避免展示旧图或空白 JPEG） */
const reconcileProjectThumbnailMeta = async (
  meta: ProjectMeta,
): Promise<ProjectMeta> => {
  const scene = await loadProjectScene(meta.id);
  if (!scene) {
    return meta;
  }
  const visibleElements = getNonDeletedElements(scene.elements);
  if (!visibleElements.length) {
    if (meta.thumbnailDataUrl) {
      await touchProjectMeta(meta.id, { thumbnailDataUrl: undefined });
      return { ...meta, thumbnailDataUrl: undefined };
    }
    return meta;
  }
  if (!meta.thumbnailDataUrl) {
    void generateProjectThumbnail(
      meta.id,
      scene.elements,
      scene.appState as AppState,
    );
  }
  return meta;
};

/** 解析接口 `createTime` / `updateTime`（`YYYY-MM-DD HH:mm:ss`） */
const parseHbProjectDateTime = (value: string): number => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return Date.now();
  }
  const isoLike = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const parsed = Date.parse(isoLike);
  return Number.isFinite(parsed) ? parsed : Date.now();
};

const mapHbProjectListItemToMeta = (
  item: HbProjectListItem,
  existing?: ProjectMeta,
): ProjectMeta => {
  const serverThumb = item.thumbnailDataUrl?.trim() || undefined;
  return {
    id: item.id,
    title: item.title?.trim() || existing?.title || "未命名",
    createdAt: parseHbProjectDateTime(item.createTime),
    updatedAt: parseHbProjectDateTime(item.updateTime),
    thumbnailDataUrl: serverThumb ?? existing?.thumbnailDataUrl,
  };
};

/** 将服务端项目列表写入 IndexedDB 元数据注册表，返回与接口顺序一致的项目 */
const mergeServerProjectsIntoRegistry = async (
  items: readonly HbProjectListItem[],
): Promise<ProjectMeta[]> => {
  const registry = await readMetaRegistry();
  const byId = new Map(registry.map((p) => [p.id, p] as const));
  const synced: ProjectMeta[] = [];

  for (const item of items) {
    const existing = byId.get(item.id);
    const meta = mapHbProjectListItemToMeta(item, existing);
    byId.set(item.id, meta);
    synced.push(meta);
  }

  const serverIds = new Set(synced.map((p) => p.id));
  const rest = registry
    .filter((p) => !serverIds.has(p.id))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  await writeMetaRegistry([...synced, ...rest]);
  await set(
    SERVER_SYNC_ORDER_KEY,
    synced.map((p) => p.id),
    metaStore,
  );
  return synced;
};

const listRecentProjectsFromLocalRegistry = async (
  limit: number,
): Promise<ProjectMeta[]> => {
  const registry = await readMetaRegistry();
  const recent = [...registry]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit);
  return Promise.all(recent.map(reconcileProjectThumbnailMeta));
};

const listRecentProjectsFromServerSyncCache = async (
  limit: number,
): Promise<ProjectMeta[] | null> => {
  const order = await get<string[]>(SERVER_SYNC_ORDER_KEY, metaStore);
  if (!order?.length) {
    return null;
  }
  const registry = await readMetaRegistry();
  const byId = new Map(registry.map((p) => [p.id, p] as const));
  const recent = order
    .slice(0, limit)
    .map((id) => byId.get(id))
    .filter((p): p is ProjectMeta => p != null);
  if (!recent.length) {
    return null;
  }
  return Promise.all(recent.map(reconcileProjectThumbnailMeta));
};

/** 仅从 IndexedDB 读取最近项目（不请求 `/api/v1/list/hb/project`） */
export const listRecentProjectsFromCache = async (
  limit = 8,
): Promise<ProjectMeta[]> => {
  await migrateLegacyLocalStorageIfNeeded();
  if (!isAppUserLoggedIn()) {
    return [];
  }
  const fromServerSync = await listRecentProjectsFromServerSyncCache(limit);
  if (fromServerSync) {
    return fromServerSync;
  }
  return listRecentProjectsFromLocalRegistry(limit);
};

/** 首页「最近项目」区块最多展示条数 */
export const RECENT_PROJECTS_DISPLAY_LIMIT = 6;

/** 项目列表页（/items）每页条数 */
export const ITEMS_PAGE_PROJECTS_PAGE_SIZE = 50;

type SyncRecentProjectsFromServerResult = {
  projects: ProjectMeta[];
  total: number;
};

let syncRecentProjectsInflight: Promise<SyncRecentProjectsFromServerResult> | null =
  null;

const syncRecentProjectsFromServer = async (
  limit: number,
): Promise<SyncRecentProjectsFromServerResult> => {
  if (syncRecentProjectsInflight) {
    return syncRecentProjectsInflight;
  }

  syncRecentProjectsInflight = (async () => {
    const data = await fetchHbProjectList({ page: 1, pageSize: limit });
    const synced = await mergeServerProjectsIntoRegistry(data.items);
    const projects = await Promise.all(
      synced.slice(0, limit).map(reconcileProjectThumbnailMeta),
    );
    return { projects, total: data.total };
  })();

  try {
    return await syncRecentProjectsInflight;
  } finally {
    syncRecentProjectsInflight = null;
  }
};

export type ListRecentProjectsResult = {
  projects: ProjectMeta[];
  /** 项目总数（服务端分页 total 或本地 registry 长度） */
  total: number;
  /** 已配置 v1 且服务端列表失败时为 false；未配置 v1 时不请求并返回空列表 */
  ok: boolean;
};

const EMPTY_PROJECT_LIST_RESULT: ListRecentProjectsResult = {
  projects: [],
  total: 0,
  ok: true,
};

export const listRecentProjects = async (
  limit = RECENT_PROJECTS_DISPLAY_LIMIT,
): Promise<ListRecentProjectsResult> => {
  await migrateLegacyLocalStorageIfNeeded();

  if (!isAppUserLoggedIn()) {
    return EMPTY_PROJECT_LIST_RESULT;
  }

  try {
    const { projects, total } = await syncRecentProjectsFromServer(limit);
    return { projects, total, ok: true };
  } catch (error) {
    console.warn("[hb/project/list]", error);
    return { projects: [], total: 0, ok: false };
  }
};

export type ListProjectsPageParams = {
  page: number;
  pageSize?: number;
};

const listProjectsPageInflight = new Map<
  string,
  Promise<ListRecentProjectsResult>
>();

/** 项目列表页：按页拉取项目（服务端分页；本地按更新时间切片） */
export const listProjectsPage = async ({
  page,
  pageSize = ITEMS_PAGE_PROJECTS_PAGE_SIZE,
}: ListProjectsPageParams): Promise<ListRecentProjectsResult> => {
  await migrateLegacyLocalStorageIfNeeded();

  const safePage = Math.max(1, Math.floor(page));
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const cacheKey = `${safePage}:${safePageSize}`;

  const inflight = listProjectsPageInflight.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const task = (async (): Promise<ListRecentProjectsResult> => {
    if (!isAppUserLoggedIn()) {
      return EMPTY_PROJECT_LIST_RESULT;
    }

    try {
      const data = await fetchHbProjectList({
        page: safePage,
        pageSize: safePageSize,
      });
      const synced = await mergeServerProjectsIntoRegistry(data.items);
      const projects = await Promise.all(
        synced.map(reconcileProjectThumbnailMeta),
      );
      return { projects, total: data.total, ok: true };
    } catch (error) {
      console.warn("[hb/project/list]", error);
      return { projects: [], total: 0, ok: false };
    }
  })();

  listProjectsPageInflight.set(cacheKey, task);

  try {
    return await task;
  } finally {
    if (listProjectsPageInflight.get(cacheKey) === task) {
      listProjectsPageInflight.delete(cacheKey);
    }
  }
};

export const createProject = async (opts?: {
  title?: string;
}): Promise<ProjectMeta> => {
  await migrateLegacyLocalStorageIfNeeded();
  const now = Date.now();
  const meta: ProjectMeta = {
    id: generateProjectId(),
    title: opts?.title?.trim() || "未命名",
    createdAt: now,
    updatedAt: now,
  };
  const registry = await readMetaRegistry();
  registry.unshift(meta);
  await writeMetaRegistry(registry);
  await set(
    sceneKey(meta.id),
    toStoredScene([], getDefaultAppState()),
    sceneStore,
  );
  setActiveProjectId(meta.id);
  return meta;
};

/** 首页新建 HB 项目时的默认 appState（含初始 zoom，仅创建时写入一次） */
export const buildNewHbProjectAppState = (
  title: string,
): ReturnType<typeof clearAppStateForLocalStorage> =>
  clearAppStateForLocalStorage({
    ...getDefaultAppState(),
    name: title,
    zoom: { value: getNormalizedZoom(CANVAS_INITIAL_ZOOM) },
  });

/** 以服务端返回的项目 id 在本地登记场景（首页新建项目后跳转画布用） */
export const ensureLocalProjectRecord = async (opts: {
  id: string;
  title?: string;
  appState?: ReturnType<typeof clearAppStateForLocalStorage>;
}): Promise<ProjectMeta> => {
  await migrateLegacyLocalStorageIfNeeded();
  const registry = await readMetaRegistry();
  const existing = registry.find((p) => p.id === opts.id);
  if (existing) {
    setActiveProjectId(opts.id);
    return existing;
  }
  const now = Date.now();
  const meta: ProjectMeta = {
    id: opts.id,
    title: opts?.title?.trim() || "未命名",
    createdAt: now,
    updatedAt: now,
  };
  registry.unshift(meta);
  await writeMetaRegistry(registry);
  const appState =
    opts.appState ?? clearAppStateForLocalStorage(getDefaultAppState());
  await set(sceneKey(meta.id), toStoredScene([], appState), sceneStore);
  setActiveProjectId(meta.id);
  return meta;
};

/** hydrate / 首屏加载完成后，用权威场景覆盖画布，避免竞态误标 `error` 留下灰底 × */
export const applyLoadedProjectSceneToCanvas = async (
  api: ExcalidrawImperativeAPI,
  loaded: LoadedProjectScene,
): Promise<void> => {
  if (api.isDestroyed) {
    return;
  }

  const fileDatas = Object.values(loaded.files);
  if (fileDatas.length) {
    api.addFiles(fileDatas);
  }

  const files = { ...loaded.files, ...api.getFiles() };
  const repaired = await repairCanvasGeneratorPlaceholderFilesInScene(
    loaded.elements,
    files,
    loaded.appState.theme,
  );
  const repairedFileDatas = Object.values(repaired.files);
  if (repairedFileDatas.length) {
    api.addFiles(repairedFileDatas);
  }
  await writeBinaryFilesMapToIndexedDB(repaired.files);
  const mergedFiles = { ...files, ...repaired.files };
  const sanitized = sanitizeCanvasSceneElements(
    restoreElements(
      reconcileCanvasMdElementsInScene(repaired.elements),
      null,
      {
        repairBindings: true,
        deleteInvisibleElements: true,
      },
    ),
    mergedFiles,
  );
  const restoredAppState = appStateWithoutFocusSelection(
    restoreAppState(loaded.appState, api.getAppState()),
  );
  api.updateScene({
    elements: sanitized,
    appState: {
      ...restoredAppState,
      name: resolveStoredProjectName(undefined, restoredAppState.name),
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
};

export const loadProjectScene = async (
  id: string,
): Promise<LoadedProjectScene | null> => {
  await migrateLegacyLocalStorageIfNeeded();
  const payload = await get<StoredProjectScene>(sceneKey(id), sceneStore);
  if (!payload) {
    return null;
  }
  const base = storedSceneToLoaded(payload);
  const filesForSanitize = await loadProjectSceneFilesFromStore(base.elements);
  const repaired = await repairCanvasGeneratorPlaceholderFilesInScene(
    base.elements,
    filesForSanitize,
    base.appState.theme,
  );
  await writeBinaryFilesMapToIndexedDB(repaired.files);
  const sanitized = sanitizeCanvasSceneElements(
    restoreElements(
      reconcileCanvasMdElementsInScene(repaired.elements),
      null,
      {
        repairBindings: true,
        deleteInvisibleElements: true,
      },
    ),
    repaired.files,
  );
  return {
    ...base,
    elements: sanitized,
    files: pickBinaryFilesForSceneElements(repaired.files, sanitized),
  };
};

export const saveProjectScene = async (
  id: string,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files?: BinaryFiles,
) => {
  await set(sceneKey(id), toStoredScene(elements, appState, files), sceneStore);
};

const deleteProjectLocally = async (id: string): Promise<boolean> => {
  const registry = await readMetaRegistry();
  if (!registry.some((p) => p.id === id)) {
    return false;
  }

  const scenePayload = await get<StoredProjectScene>(sceneKey(id), sceneStore);
  const deletedFileIds = scenePayload?.elements
    ? collectFileIdsFromElements(scenePayload.elements)
    : [];

  const next = registry.filter((p) => p.id !== id);
  await writeMetaRegistry(next);

  const syncOrder = await get<string[]>(SERVER_SYNC_ORDER_KEY, metaStore);
  if (syncOrder?.includes(id)) {
    await set(
      SERVER_SYNC_ORDER_KEY,
      syncOrder.filter((syncId) => syncId !== id),
      metaStore,
    );
  }

  try {
    await del(sceneKey(id), sceneStore);
  } catch (error) {
    console.warn("delete project scene failed", error);
  }

  if (getActiveProjectId() === id || next.length === 0) {
    clearActiveProjectId();
  }

  // 避免与 IndexedDB 项目列表不一致（切换账号 / 删除后残留旧快照）
  if (isLegacyLocalStorageSnapshotNonEmpty()) {
    clearLegacyLocalStorageSnapshot();
  }

  if (deletedFileIds.length > 0) {
    const remainingFileIds = await collectFileIdsAcrossProjects(next);
    let removedFileCount = 0;
    await Promise.all(
      deletedFileIds.map(async (fileId) => {
        if (remainingFileIds.has(fileId)) {
          return;
        }
        try {
          await del(fileId, filesStore);
          removedFileCount += 1;
        } catch (error) {
          console.warn("delete project file failed", fileId, error);
        }
      }),
    );
    if (removedFileCount > 0) {
      try {
        updateBrowserStateVersion(STORAGE_KEYS.VERSION_FILES);
      } catch (error) {
        console.error(error);
      }
    }
  }

  return true;
};

export const deleteProject = async (id: string): Promise<boolean> => {
  await migrateLegacyLocalStorageIfNeeded();

  if (isAppUserLoggedIn()) {
    await deleteHbProject({ projectId: id });
  }

  const removedLocally = await deleteProjectLocally(id);
  if (removedLocally) {
    return true;
  }

  return isAppUserLoggedIn();
};

export const getProjectMetaFromCache = async (
  id: string,
): Promise<ProjectMeta | null> => {
  await migrateLegacyLocalStorageIfNeeded();
  const registry = await readMetaRegistry();
  return registry.find((p) => p.id === id) ?? null;
};

/** 重命名项目：服务端更新 + 本地 meta；画布 `appState.name` 由调用方同步 */
export const renameProject = async (
  id: string,
  title: string,
): Promise<void> => {
  const trimmed = normalizeProjectTitle(title);
  if (isAppUserLoggedIn()) {
    await updateHbProject({ id, title: trimmed });
  }
  await touchProjectMeta(id, { title: trimmed });
};

export const touchProjectMeta = async (
  id: string,
  patch: Partial<Pick<ProjectMeta, "title" | "thumbnailDataUrl">>,
) => {
  const registry = await readMetaRegistry();
  const index = registry.findIndex((p) => p.id === id);
  if (index === -1) {
    return;
  }
  registry[index] = {
    ...registry[index],
    ...patch,
    updatedAt: Date.now(),
  };
  await writeMetaRegistry(registry);
};

let migrationDone = false;

const isLegacyLocalStorageSnapshotNonEmpty = (): boolean => {
  try {
    const elementsRaw = localStorage.getItem(
      STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS,
    );
    const appStateRaw = localStorage.getItem(
      STORAGE_KEYS.LOCAL_STORAGE_APP_STATE,
    );

    const hasElements =
      elementsRaw != null &&
      elementsRaw.trim() !== "" &&
      elementsRaw.trim() !== "[]";

    const hasAppState =
      appStateRaw != null &&
      appStateRaw.trim() !== "" &&
      appStateRaw.trim() !== "{}";

    return hasElements || hasAppState;
  } catch {
    return false;
  }
};

export const migrateLegacyLocalStorageIfNeeded = async () => {
  if (migrationDone) {
    return;
  }
  const registry = await readMetaRegistry();
  if (registry.length > 0) {
    if (isLegacyLocalStorageSnapshotNonEmpty()) {
      clearLegacyLocalStorageSnapshot();
    }
    migrationDone = true;
    return;
  }

  if (!isLegacyLocalStorageSnapshotNonEmpty()) {
    migrationDone = true;
    return;
  }

  const { elements, appState } = importFromLocalStorage();
  const hasContent = elements.length > 0;
  const now = Date.now();
  const meta: ProjectMeta = {
    id: generateProjectId(),
    title: appState?.name?.trim() || "未命名",
    createdAt: now,
    updatedAt: now,
  };

  await writeMetaRegistry([meta]);
  const restoredState = restoreAppState(
    appState ? { ...getDefaultAppState(), ...appState } : getDefaultAppState(),
    null,
  );
  await set(
    sceneKey(meta.id),
    {
      elements: elements ?? [],
      appState: clearAppStateForLocalStorage(restoredState as AppState),
    },
    sceneStore,
  );

  setActiveProjectId(meta.id);
  clearLegacyLocalStorageSnapshot();

  migrationDone = true;
};

const dataBaseToDataUrlString = (
  dataBase: string,
  fallbackMime: string,
): string => {
  const trimmed = dataBase.trim();
  if (/^data:/i.test(trimmed)) {
    return trimmed;
  }
  const mime = fallbackMime.startsWith("image/")
    ? fallbackMime
    : MIME_TYPES.png;
  return `data:${mime};base64,${trimmed}`;
};

const normalizeHbProjectFileMimeType = (
  mimeType: string | undefined,
  dataUrl: string,
): BinaryFileData["mimeType"] => {
  const fromField = mimeType?.trim().toLowerCase();
  if (
    fromField &&
    (Object.values(IMAGE_MIME_TYPES) as readonly string[]).includes(fromField)
  ) {
    return fromField as BinaryFileData["mimeType"];
  }
  const fromDataUrl = /^data:([^;,]+)/i.exec(dataUrl)?.[1]?.trim();
  if (fromDataUrl && fromDataUrl.startsWith("image/")) {
    return fromDataUrl as BinaryFileData["mimeType"];
  }
  return MIME_TYPES.png;
};

/** 将服务端 `fileList` 转为可渲染的 `BinaryFiles`（与 IndexedDB `files-db` 结构一致） */
export const buildBinaryFilesFromHbProjectFileList = (
  fileList: readonly HbProjectDetailFile[],
): BinaryFiles => {
  if (!fileList.length) {
    return {};
  }

  const now = Date.now();
  const files: BinaryFiles = {};

  for (const file of fileList) {
    const id = file.id?.trim();
    const rawDataUrl = file.dataURL?.trim();
    if (!id || !rawDataUrl) {
      continue;
    }
    const dataURL = (
      /^data:/i.test(rawDataUrl)
        ? rawDataUrl
        : dataBaseToDataUrlString(
            rawDataUrl,
            file.mimeType?.trim() || MIME_TYPES.png,
          )
    ) as DataURL;
    files[id as FileId] = {
      id: id as FileId,
      dataURL,
      mimeType: normalizeHbProjectFileMimeType(file.mimeType, dataURL),
      created: now,
      lastRetrieved: now,
    };
  }

  return files;
};

const writeBinaryFileEntriesToIndexedDB = async (
  entries: [FileId, BinaryFileData][],
): Promise<void> => {
  if (!entries.length) {
    return;
  }
  await setMany(entries, filesStore);
  try {
    updateBrowserStateVersion(STORAGE_KEYS.VERSION_FILES);
  } catch (error) {
    console.error(error);
  }
};

const writeHbProjectFilesToIndexedDB = async (
  fileList: readonly HbProjectDetailFile[],
): Promise<void> => {
  await writeBinaryFileEntriesToIndexedDB(
    Object.entries(buildBinaryFilesFromHbProjectFileList(fileList)) as [
      FileId,
      BinaryFileData,
    ][],
  );
};

const writeBinaryFilesMapToIndexedDB = async (
  files: BinaryFiles,
): Promise<void> => {
  await writeBinaryFileEntriesToIndexedDB(
    Object.entries(files) as [FileId, BinaryFileData][],
  );
};

const upsertProjectMetaFromHbDetail = async (
  detail: HbProjectDetailData,
): Promise<void> => {
  const registry = await readMetaRegistry();
  const index = registry.findIndex((p) => p.id === detail.id);
  const existing = index >= 0 ? registry[index] : undefined;
  const meta: ProjectMeta = {
    id: detail.id,
    title: detail.title?.trim() || existing?.title || "未命名",
    createdAt: parseHbProjectDateTime(detail.createTime),
    updatedAt: parseHbProjectDateTime(detail.updateTime),
    thumbnailDataUrl: existing?.thumbnailDataUrl,
  };
  if (index >= 0) {
    registry[index] = meta;
  } else {
    registry.unshift(meta);
  }
  await writeMetaRegistry(registry);
};

const hydrateProjectFromHbServerDetailInflight = new Map<
  string,
  Promise<LoadedProjectScene | null>
>();

const fetchAndPersistHbProjectDetail = async (
  projectId: string,
): Promise<LoadedProjectScene | null> => {
  let detail: HbProjectDetailData;
  try {
    detail = await fetchHbProjectDetail({ projectId });
  } catch (error) {
    console.warn("[hb/project/detail]", error);
    return null;
  }

  const rawElements = restoreElements(
    normalizeCanvasSceneElements(
      (detail.elements ?? []) as unknown as ExcalidrawElement[],
    ),
    null,
    {
      repairBindings: true,
      deleteInvisibleElements: true,
    },
  );
  const mergedAppState = restoreAppState(
    {
      ...getDefaultAppState(),
      ...(detail.appState ?? {}),
      name: resolveStoredProjectName(
        detail.title,
        typeof detail.appState?.name === "string" ? detail.appState.name : null,
      ),
    },
    null,
  ) as AppState;

  await upsertProjectMetaFromHbDetail(detail);

  // 仅 upsert 当前项目 fileList；勿 clear 整个 files-db（与并行 loadImages 竞态会误标 error → 灰底 ×）
  const serverFiles = buildBinaryFilesFromHbProjectFileList(
    detail.fileList ?? [],
  );
  await writeHbProjectFilesToIndexedDB(detail.fileList ?? []);
  const repaired = await repairCanvasGeneratorPlaceholderFilesInScene(
    rawElements,
    serverFiles,
    mergedAppState.theme,
  );
  await writeBinaryFilesMapToIndexedDB(repaired.files);
  const sanitized = sanitizeCanvasSceneElements(
    reconcileCanvasMdElementsInScene(repaired.elements),
    repaired.files,
  );
  const filesForScene = pickBinaryFilesForSceneElements(
    repaired.files,
    sanitized,
  );
  const elements = sanitized;
  const restoredAppState = appStateWithoutFocusSelection(mergedAppState);

  await saveProjectScene(projectId, elements, mergedAppState, filesForScene);
  setActiveProjectId(projectId);
  markHbProjectSceneSyncedFromServer(
    projectId,
    elements,
    mergedAppState,
    filesForScene,
  );

  return {
    elements,
    appState: restoredAppState,
    files: filesForScene,
  };
};

/** 用服务端项目详情覆盖 IndexedDB 中的 scene + files，并返回可加载场景 */
export const hydrateProjectFromHbServerDetail = async (
  projectId: string,
): Promise<LoadedProjectScene | null> => {
  if (!isAppUserLoggedIn()) {
    return null;
  }

  const inflight = hydrateProjectFromHbServerDetailInflight.get(projectId);
  if (inflight) {
    return inflight;
  }

  const task = fetchAndPersistHbProjectDetail(projectId).finally(() => {
    if (hydrateProjectFromHbServerDetailInflight.get(projectId) === task) {
      hydrateProjectFromHbServerDetailInflight.delete(projectId);
    }
  });
  hydrateProjectFromHbServerDetailInflight.set(projectId, task);
  return task;
};

const resolveProjectSceneForId = async (
  projectId: string,
): Promise<LoadedProjectScene | null> => {
  const serverScene = await hydrateProjectFromHbServerDetail(projectId);
  if (serverScene) {
    return serverScene;
  }

  const localScene = await loadProjectScene(projectId);
  if (localScene) {
    return localScene;
  }

  await ensureLocalProjectRecord({ id: projectId });
  return loadProjectScene(projectId);
};

export const resolveProjectFromQuery = async (
  projectParam: string | null,
): Promise<{ projectId: string; scene: LoadedProjectScene }> => {
  await migrateLegacyLocalStorageIfNeeded();

  if (projectParam === "new") {
    const meta = await createProject();
    return { projectId: meta.id, scene: emptyLoadedScene() };
  }

  if (projectParam) {
    const scene = await resolveProjectSceneForId(projectParam);
    if (scene) {
      setActiveProjectId(projectParam);
      return { projectId: projectParam, scene };
    }
  } else {
    const activeId = getActiveProjectId();
    if (activeId) {
      const scene = await resolveProjectSceneForId(activeId);
      if (scene) {
        return { projectId: activeId, scene };
      }
      clearActiveProjectId();
    }
  }

  const meta = await createProject();
  return { projectId: meta.id, scene: emptyLoadedScene() };
};

const generateProjectThumbnail = async (
  projectId: string,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files: BinaryFiles = {},
): Promise<void> => {
  const visibleElements = getNonDeletedElements(elements);
  if (!visibleElements.length) {
    return;
  }
  const registry = await readMetaRegistry();
  if (!registry.some((p) => p.id === projectId)) {
    return;
  }
  const filesForExport = {
    ...(await loadProjectSceneFilesFromStore(visibleElements)),
    ...files,
  };
  try {
    const canvas = await exportToCanvas({
      elements: visibleElements,
      appState: {
        ...clearAppStateForLocalStorage(appState),
        exportBackground: true,
        viewBackgroundColor: appState.viewBackgroundColor,
      },
      files: filesForExport,
      maxWidthOrHeight: 320,
      exportPadding: 10,
      prepareBinaryFilesForExport: prepareDesignAssistantFilesForExport,
    });
    const thumbnailDataUrl = canvas.toDataURL("image/jpeg", 0.75);
    await touchProjectMeta(projectId, { thumbnailDataUrl });
  } catch (error) {
    console.warn("project thumbnail generation failed", error);
  }
};

const debouncedThumbnailUpdate = debounce(
  (
    projectId: string,
    elements: readonly ExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ) => {
    void generateProjectThumbnail(projectId, elements, appState, files);
  },
  2000,
);

export const scheduleProjectThumbnailUpdate = (
  projectId: string,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files: BinaryFiles,
) => {
  debouncedThumbnailUpdate(projectId, elements, appState, files);
};

export const HOME_PENDING_PROMPT_KEY = "qinghui-home-pending-prompt";

/** 模块级缓存：StrictMode 二次挂载时仍能读到同一份待发送内容 */
let consumedHomePendingPrompt: HomePendingPrompt | null | undefined;

export type HomePendingPrompt = {
  /** 与首页输入区 DOM 顺序一致的文本 / 参考图 / MD 段 */
  composerSegments: UserMessageSegment[];
  model?: string;
  type?: "image" | "video";
  /** 图片模型画幅 */
  imageSize?: string;
  /** 视频模型画幅 */
  videoSize?: string;
  resolution?: string;
  time?: number;
  /** 首页选中的 skills 配置 id，跳转画布后恢复到右侧输入区 */
  selectedSkillBookId?: string;
  /** 首页选中的 skills 名称；技能列表未加载时用于实时对话展示 */
  selectedSkillBookName?: string;
  /** 进入画布后自动触发设计助手发送（默认由首页提交开启） */
  autoSend?: boolean;
};

/** 首页 pending → 设计助手 generationOptions 局部 patch */
export function homePendingToGenerationOptionsPatch(
  pending: HomePendingPrompt,
): Partial<ChatPanelGenerationOptions> {
  const patch: Partial<ChatPanelGenerationOptions> = {};
  if (pending.type) {
    patch.type = pending.type;
  }
  if (pending.model) {
    patch.model = pending.model;
  }
  if (pending.imageSize) {
    patch.imageSize = pending.imageSize;
  }
  if (pending.videoSize) {
    patch.videoSize = pending.videoSize;
  }
  if (pending.resolution) {
    patch.resolution = pending.resolution;
  }
  if (pending.time != null) {
    patch.time = pending.time;
  }
  return patch;
}

/** 首页待发送内容是否非空 */
export function hasHomePendingComposerContent(
  pending: HomePendingPrompt,
): boolean {
  return hasComposerSegmentsContent(pending.composerSegments);
}

export const setHomePendingPrompt = (data: HomePendingPrompt) => {
  consumedHomePendingPrompt = undefined;
  try {
    sessionStorage.setItem(HOME_PENDING_PROMPT_KEY, JSON.stringify(data));
  } catch (error) {
    console.error(error);
  }
};

export const clearHomePendingPrompt = (): void => {
  consumedHomePendingPrompt = undefined;
  try {
    sessionStorage.removeItem(HOME_PENDING_PROMPT_KEY);
  } catch (error) {
    console.error(error);
  }
};

export const consumeHomePendingPrompt = (): HomePendingPrompt | null => {
  if (consumedHomePendingPrompt !== undefined) {
    return consumedHomePendingPrompt;
  }
  try {
    const raw = sessionStorage.getItem(HOME_PENDING_PROMPT_KEY);
    if (!raw) {
      consumedHomePendingPrompt = null;
      return null;
    }
    sessionStorage.removeItem(HOME_PENDING_PROMPT_KEY);
    consumedHomePendingPrompt = JSON.parse(raw) as HomePendingPrompt;
    return consumedHomePendingPrompt;
  } catch {
    consumedHomePendingPrompt = null;
    return null;
  }
};
