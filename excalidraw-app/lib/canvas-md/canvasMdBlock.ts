import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { viewportCoordsToSceneCoords } from "@excalidraw/common";
import {
  isQinghuiCanvasMdEmbeddableElement,
  newElementWith,
  newEmbeddableElement,
  QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY,
  QINGHUI_CANVAS_MD_EMBEDDABLE_LINK,
} from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawEmbeddableElement,
  NonDeleted,
} from "@excalidraw/element/types";

import { type Radians } from "@excalidraw/math";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { QinghuiCanvasMdCustomData } from "@excalidraw/element";

import { atom } from "../../app-jotai";
import {
  insertDesignAssistantGeneratingPlaceholder,
  removeDesignAssistantCanvasPlaceholder,
} from "../app";

import { normalizeMarkdownInput } from "./markdownToHtml";

/** 当前处于编辑态的 MD 块 element id；双击进入，失焦提交后清空 */
export const canvasMdEditElementIdAtom = atom<string | null>(null);

/** 场景宽度 ≥ 此值时表格在容器内换行；< 此值时允许横向滚动（与右上角尺寸宽一致） */
export const CANVAS_MD_WRAP_MIN_WIDTH = 1600;

/** 新建 MD 块默认场景尺寸（对话生成、工具栏插入等） */
export const CANVAS_MD_DEFAULT_WIDTH = 3600;
export const CANVAS_MD_DEFAULT_HEIGHT = 3600;
export const CANVAS_MD_SHOT_SPLIT_EVENT = "qinghui:canvas-md-shot-split";
export const CANVAS_MD_SHOT_SPLIT_CHILD_DATA_KEY =
  "qinghuiCanvasMdShotSplitChild" as const;

export type CanvasMdShotSplitEventDetail = {
  elementId: string;
  title: string;
  markdown: string;
};

export type CanvasMdShotSplitChildData = {
  rootElementId: string;
  index: number;
};

type CanvasMdShotSplitChildFrame = {
  index: number;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  title: string;
};

const CANVAS_MD_SHOT_SPLIT_CHILD_COUNT = 4;
const CANVAS_MD_SHOT_SPLIT_DELAY_MS = 15_000;
const CANVAS_MD_SHOT_SPLIT_CHILD_WIDTH = 2200;
const CANVAS_MD_SHOT_SPLIT_CHILD_HEIGHT = 1600;
const CANVAS_MD_SHOT_SPLIT_X_GAP = 1600;
const CANVAS_MD_SHOT_SPLIT_Y_GAP = 700;

const canvasMdShotSplitTimers = new Map<
  string,
  {
    timeoutId: ReturnType<typeof setTimeout> | null;
    placeholderIds: string[];
    childFrames: CanvasMdShotSplitChildFrame[];
  }
>();

const canvasMdShotSplitCleanupSubscriptions = new WeakSet<ExcalidrawImperativeAPI>();

/** 画布 MD 固定排版基准正文字号（与 CanvasMdEmbeddable.scss 默认一致） */
export const CANVAS_MD_BASE_FONT_SIZE_PX = 80;
export const CANVAS_MD_SMALL_FONT_SIZE_PX = 70;
export const CANVAS_MD_TINY_FONT_SIZE_PX = 60;
export const CANVAS_MD_TABLE_FONT_SIZE_PX = 64;

/** 场景宽 > {@link CANVAS_MD_DEFAULT_WIDTH} 时，每增加该值正文字号 +1px */
export const CANVAS_MD_FONT_WIDTH_STEP = 100;

/** 宽 > 3600 时正文字号上限（相对基准 80px 最多再增 60px） */
export const CANVAS_MD_MAX_FONT_SIZE_PX = 140;

export type CanvasMdTypographyVars = {
  fontSize: number;
  smallFontSize: number;
  tinyFontSize: number;
  tableFontSize: number;
};

/**
 * 仅随 MD 场景宽度变化字号，与 zoom 无关。
 * 宽 ≤ 3600：默认 80/70/60/64；宽 > 3600：每 +100 正文 +1px，上限 140px。
 */
export function computeCanvasMdTypographyVars(
  sceneWidth: number,
): CanvasMdTypographyVars {
  const defaults: CanvasMdTypographyVars = {
    fontSize: CANVAS_MD_BASE_FONT_SIZE_PX,
    smallFontSize: CANVAS_MD_SMALL_FONT_SIZE_PX,
    tinyFontSize: CANVAS_MD_TINY_FONT_SIZE_PX,
    tableFontSize: CANVAS_MD_TABLE_FONT_SIZE_PX,
  };

  if (!Number.isFinite(sceneWidth) || sceneWidth <= CANVAS_MD_DEFAULT_WIDTH) {
    return defaults;
  }

  const extraSteps = Math.floor(
    (sceneWidth - CANVAS_MD_DEFAULT_WIDTH) / CANVAS_MD_FONT_WIDTH_STEP,
  );
  const fontSize = Math.min(
    CANVAS_MD_BASE_FONT_SIZE_PX + extraSteps,
    CANVAS_MD_MAX_FONT_SIZE_PX,
  );
  const scale = fontSize / CANVAS_MD_BASE_FONT_SIZE_PX;

  return {
    fontSize,
    smallFontSize: Math.round(CANVAS_MD_SMALL_FONT_SIZE_PX * scale),
    tinyFontSize: Math.round(CANVAS_MD_TINY_FONT_SIZE_PX * scale),
    tableFontSize: Math.round(CANVAS_MD_TABLE_FONT_SIZE_PX * scale),
  };
}

export const isCanvasMdEmbeddableLink = (link: string): boolean =>
  link === QINGHUI_CANVAS_MD_EMBEDDABLE_LINK ||
  link.startsWith(`${QINGHUI_CANVAS_MD_EMBEDDABLE_LINK}/`);

export type InsertCanvasMdBlockOptions = {
  sceneFrame?: {
    centerX: number;
    centerY: number;
    width?: number;
    height?: number;
  };
  /** 默认 true：锁定插入时的场景外框，预览态不随内容缩小 */
  lockSceneSize?: boolean;
};

/** 文本类 skill 画布 MD：以给定中心落位 3600×3600 场景框 */
export function buildCanvasMdSkillTextSceneFrame(
  centerX: number,
  centerY: number,
): NonNullable<InsertCanvasMdBlockOptions["sceneFrame"]> {
  return {
    centerX,
    centerY,
    width: CANVAS_MD_DEFAULT_WIDTH,
    height: CANVAS_MD_DEFAULT_HEIGHT,
  };
}

const readCanvasMdPayload = (element: {
  customData?: Record<string, unknown> | null;
}): QinghuiCanvasMdCustomData | null => {
  const raw = element.customData?.[QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY];
  if (raw != null && typeof raw === "object") {
    return raw as QinghuiCanvasMdCustomData;
  }
  return null;
};

export const readCanvasMdShotSplitChildData = (element: {
  customData?: Record<string, unknown> | null;
}): CanvasMdShotSplitChildData | null => {
  const raw = element.customData?.[CANVAS_MD_SHOT_SPLIT_CHILD_DATA_KEY];
  if (raw != null && typeof raw === "object") {
    const data = raw as Partial<CanvasMdShotSplitChildData>;
    if (
      typeof data.rootElementId === "string" &&
      typeof data.index === "number" &&
      Number.isFinite(data.index)
    ) {
      return {
        rootElementId: data.rootElementId,
        index: data.index,
      };
    }
  }
  return null;
};

export function readCanvasMdLockSceneSize(element: {
  customData?: Record<string, unknown> | null;
}): boolean {
  const payload = readCanvasMdPayload(element);
  return payload?.lockSceneSize === true;
}

export function readCanvasMdLockedSceneDimensions(element: {
  width: number;
  height: number;
  customData?: Record<string, unknown> | null;
}): { width: number; height: number } | null {
  const payload = readCanvasMdPayload(element);
  if (payload?.lockSceneSize !== true) {
    return null;
  }

  const lockedWidth = payload.lockedSceneWidth;
  const lockedHeight = payload.lockedSceneHeight;
  if (
    lockedWidth !== undefined &&
    Number.isFinite(lockedWidth) &&
    lockedWidth > 0 &&
    lockedHeight !== undefined &&
    Number.isFinite(lockedHeight) &&
    lockedHeight > 0
  ) {
    return {
      width: Math.round(lockedWidth),
      height: Math.round(lockedHeight),
    };
  }

  return {
    width: CANVAS_MD_DEFAULT_WIDTH,
    height: CANVAS_MD_DEFAULT_HEIGHT,
  };
}

const getCanvasMdInitialSceneSize = (
  sceneFrame?: InsertCanvasMdBlockOptions["sceneFrame"],
): { width: number; height: number } => {
  const frameWidth = sceneFrame?.width;
  const frameHeight = sceneFrame?.height;
  const width =
    frameWidth !== undefined && Number.isFinite(frameWidth) && frameWidth > 0
      ? Math.round(frameWidth)
      : CANVAS_MD_DEFAULT_WIDTH;
  const height =
    frameHeight !== undefined && Number.isFinite(frameHeight) && frameHeight > 0
      ? Math.round(frameHeight)
      : CANVAS_MD_DEFAULT_HEIGHT;
  return { width, height };
};

const createCanvasMdEmbeddableElement = (
  markdown: string,
  options: {
    centerX: number;
    centerY: number;
    width: number;
    height: number;
    title?: string;
    lockSceneSize?: boolean;
    extraCustomData?: Record<string, unknown>;
  },
) => {
  const mdPayload = buildCanvasMdPayload(markdown, {
    title: options.title,
    lockSceneSize: options.lockSceneSize !== false,
    lockedSceneWidth: options.width,
    lockedSceneHeight: options.height,
  });

  return newEmbeddableElement({
    type: "embeddable",
    x: options.centerX - options.width / 2,
    y: options.centerY - options.height / 2,
    width: options.width,
    height: options.height,
    link: null,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 0,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    angle: 0 as Radians,
    roundness: null,
    locked: false,
    customData: {
      [QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY]: mdPayload,
      ...(options.extraCustomData ?? {}),
    },
  });
};

/** 内容自适应后的最小场景尺寸 */
export const CANVAS_MD_MIN_CONTENT_WIDTH = 800;
export const CANVAS_MD_MIN_CONTENT_HEIGHT = 600;

const CANVAS_MD_FIT_SIZE_EPSILON = 4;

const buildCanvasMdPayload = (
  markdown: string,
  options?: {
    title?: string;
    lockSceneSize?: boolean;
    lockedSceneWidth?: number;
    lockedSceneHeight?: number;
  },
): QinghuiCanvasMdCustomData => {
  const payload: QinghuiCanvasMdCustomData = {
    markdown: normalizeMarkdownInput(markdown),
  };
  const title = options?.title?.trim();
  if (title) {
    payload.title = title;
  }
  if (options?.lockSceneSize) {
    payload.lockSceneSize = true;
    payload.lockedSceneWidth = options.lockedSceneWidth;
    payload.lockedSceneHeight = options.lockedSceneHeight;
  }
  return payload;
};

export function readCanvasMdTitle(element: {
  customData?: Record<string, unknown> | null;
}): string {
  const payload = readCanvasMdPayload(element);
  return payload?.title?.trim() ?? "";
}

export function updateCanvasMdTitle(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  title: string,
): void {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "embeddable");
  if (!el || el.type !== "embeddable") {
    return;
  }
  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
  const prevMdRaw = prevCustom[QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY];
  const prevPayload =
    prevMdRaw != null && typeof prevMdRaw === "object"
      ? (prevMdRaw as QinghuiCanvasMdCustomData)
      : null;
  const prevMarkdown =
    typeof prevPayload?.markdown === "string" ? prevPayload.markdown : "";
  const mdPayload = buildCanvasMdPayload(prevMarkdown, {
    title: title.trim(),
    lockSceneSize: prevPayload?.lockSceneSize === true,
    lockedSceneWidth: prevPayload?.lockedSceneWidth,
    lockedSceneHeight: prevPayload?.lockedSceneHeight,
  });
  api.mutateElement(el, {
    customData: {
      ...prevCustom,
      [QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY]: mdPayload,
    },
  });
}

export function enforceCanvasMdLockedSceneSize(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): void {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "embeddable");
  if (!el || el.type !== "embeddable") {
    return;
  }

  const locked = readCanvasMdLockedSceneDimensions(el);
  if (!locked) {
    return;
  }

  const { width, height } = locked;
  if (
    Math.abs(el.width - width) <= CANVAS_MD_FIT_SIZE_EPSILON &&
    Math.abs(el.height - height) <= CANVAS_MD_FIT_SIZE_EPSILON
  ) {
    return;
  }

  api.mutateElement(el, { width, height });
}

const buildSyncedCanvasMdCustomData = (
  el: ExcalidrawElement & { type: "embeddable" },
  width: number,
  height: number,
): Record<string, unknown> => {
  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
  const prevMdRaw = prevCustom[QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY];
  const prevPayload =
    prevMdRaw != null && typeof prevMdRaw === "object"
      ? (prevMdRaw as QinghuiCanvasMdCustomData)
      : null;
  const prevMarkdown =
    typeof prevPayload?.markdown === "string" ? prevPayload.markdown : "";

  return {
    ...prevCustom,
    [QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY]: buildCanvasMdPayload(prevMarkdown, {
      title: prevPayload?.title,
      lockSceneSize: true,
      lockedSceneWidth: width,
      lockedSceneHeight: height,
    }),
  };
};

/** 将 customData 中的 locked 尺寸同步为当前场景外框（拖拽改尺寸后持久化） */
export function syncCanvasMdLockedSceneDimensionsFromElement(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): boolean {
  if (api.isDestroyed) {
    return false;
  }
  const elements = api.getSceneElements();
  const el = elements.find(
    (e) => e.id === elementId && !e.isDeleted && e.type === "embeddable",
  );
  if (!el || el.type !== "embeddable" || !isQinghuiCanvasMdEmbeddableElement(el)) {
    return false;
  }

  const width = Math.max(1, Math.round(el.width));
  const height = Math.max(1, Math.round(el.height));
  const locked = readCanvasMdLockedSceneDimensions(el);
  if (
    locked &&
    Math.abs(locked.width - width) <= CANVAS_MD_FIT_SIZE_EPSILON &&
    Math.abs(locked.height - height) <= CANVAS_MD_FIT_SIZE_EPSILON
  ) {
    return false;
  }

  const nextEl = newElementWith(el, {
    customData: buildSyncedCanvasMdCustomData(el, width, height),
  });

  api.updateScene({
    elements: elements.map((element) =>
      element.id === elementId ? nextEl : element,
    ),
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  return true;
}

/** hydrate 时以场景几何为准，修正 customData 中过期的 locked 尺寸 */
export function reconcileCanvasMdElementDimensions(
  element: ExcalidrawElement,
): ExcalidrawElement {
  if (
    !isQinghuiCanvasMdEmbeddableElement(element) ||
    element.type !== "embeddable"
  ) {
    return element;
  }

  const width = Math.max(1, Math.round(element.width));
  const height = Math.max(1, Math.round(element.height));
  const locked = readCanvasMdLockedSceneDimensions(element);
  if (
    locked &&
    Math.abs(locked.width - width) <= CANVAS_MD_FIT_SIZE_EPSILON &&
    Math.abs(locked.height - height) <= CANVAS_MD_FIT_SIZE_EPSILON
  ) {
    return element;
  }

  const embeddableEl = element as ExcalidrawEmbeddableElement;
  return newElementWith(embeddableEl, {
    customData: buildSyncedCanvasMdCustomData(embeddableEl, width, height),
  });
}

export function reconcileCanvasMdElementsInScene(
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  return elements.map(reconcileCanvasMdElementDimensions);
}

/** 进入编辑前锁定当前外框，避免旧数据缺少 lock 标记时在预览态被缩小 */
export function ensureCanvasMdLockedSceneDimensions(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): void {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "embeddable");
  if (!el || el.type !== "embeddable" || readCanvasMdLockSceneSize(el)) {
    return;
  }

  const width = Math.max(1, Math.round(el.width));
  const height = Math.max(1, Math.round(el.height));
  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
  const prevMdRaw = prevCustom[QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY];
  const prevMarkdown =
    prevMdRaw != null &&
    typeof prevMdRaw === "object" &&
    typeof (prevMdRaw as QinghuiCanvasMdCustomData).markdown === "string"
      ? (prevMdRaw as QinghuiCanvasMdCustomData).markdown
      : "";
  const prevTitle =
    prevMdRaw != null &&
    typeof prevMdRaw === "object" &&
    typeof (prevMdRaw as QinghuiCanvasMdCustomData).title === "string"
      ? (prevMdRaw as QinghuiCanvasMdCustomData).title
      : undefined;

  api.mutateElement(el, {
    customData: {
      ...prevCustom,
      [QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY]: buildCanvasMdPayload(prevMarkdown, {
        title: prevTitle,
        lockSceneSize: true,
        lockedSceneWidth: width,
        lockedSceneHeight: height,
      }),
    },
  });
}

export function fitCanvasMdElementToContentSize(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  size: { width: number; height: number },
): void {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "embeddable");
  if (!el || el.type !== "embeddable") {
    return;
  }
  if (readCanvasMdLockSceneSize(el)) {
    enforceCanvasMdLockedSceneSize(api, elementId);
    return;
  }

  const measuredWidth = Math.max(
    CANVAS_MD_MIN_CONTENT_WIDTH,
    Math.round(size.width),
  );
  const measuredHeight = Math.max(
    CANVAS_MD_MIN_CONTENT_HEIGHT,
    Math.round(size.height),
  );
  /** 只允许随内容增高/增宽，禁止缩小（避免编辑后预览外框变矮） */
  const width = Math.max(el.width, measuredWidth);
  const height = Math.max(el.height, measuredHeight);

  if (
    Math.abs(el.width - width) <= CANVAS_MD_FIT_SIZE_EPSILON &&
    Math.abs(el.height - height) <= CANVAS_MD_FIT_SIZE_EPSILON
  ) {
    return;
  }

  api.mutateElement(el, { width, height });
}

export function insertCanvasMdBlock(
  api: ExcalidrawImperativeAPI,
  markdown: string = "",
  options?: InsertCanvasMdBlockOptions,
): void {
  if (api.isDestroyed) {
    return;
  }

  const appState = api.getAppState();
  const { x, y } = viewportCoordsToSceneCoords(
    {
      clientX: appState.width / 2,
      clientY: appState.height / 2,
    },
    appState,
  );

  const sceneFrame = options?.sceneFrame;
  const { width, height } = getCanvasMdInitialSceneSize(sceneFrame);
  const centerX =
    sceneFrame && Number.isFinite(sceneFrame.centerX) ? sceneFrame.centerX : x;
  const centerY =
    sceneFrame && Number.isFinite(sceneFrame.centerY) ? sceneFrame.centerY : y;
  const element = createCanvasMdEmbeddableElement(markdown, {
    centerX,
    centerY,
    width,
    height,
    lockSceneSize: options?.lockSceneSize !== false,
  });

  api.updateScene({
    elements: [...api.getSceneElements(), element],
    appState: {
      ...appState,
      selectedElementIds: { [element.id]: true },
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}

const setCanvasMdShotSplitChildData = (
  api: ExcalidrawImperativeAPI,
  elementId: string,
  data: CanvasMdShotSplitChildData | null,
) => {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((item) => item.id === elementId && !item.isDeleted);
  if (!el) {
    return;
  }
  const nextCustomData =
    el.customData && typeof el.customData === "object" ? { ...el.customData } : {};
  if (data) {
    nextCustomData[CANVAS_MD_SHOT_SPLIT_CHILD_DATA_KEY] = data;
  } else {
    delete nextCustomData[CANVAS_MD_SHOT_SPLIT_CHILD_DATA_KEY];
  }
  api.mutateElement(el, { customData: nextCustomData });
};

const buildCanvasMdShotSplitChildFrames = (
  rootElement: NonDeleted<ExcalidrawEmbeddableElement>,
): CanvasMdShotSplitChildFrame[] => {
  const rootCenterY = rootElement.y + rootElement.height / 2;
  const childCenterX =
    rootElement.x +
    rootElement.width +
    CANVAS_MD_SHOT_SPLIT_X_GAP +
    CANVAS_MD_SHOT_SPLIT_CHILD_WIDTH / 2;
  const offsetBase = (CANVAS_MD_SHOT_SPLIT_CHILD_COUNT - 1) / 2;

  return Array.from({ length: CANVAS_MD_SHOT_SPLIT_CHILD_COUNT }, (_, index) => ({
    index,
    centerX: childCenterX,
    centerY:
      rootCenterY +
      (index - offsetBase) *
        (CANVAS_MD_SHOT_SPLIT_CHILD_HEIGHT + CANVAS_MD_SHOT_SPLIT_Y_GAP),
    width: CANVAS_MD_SHOT_SPLIT_CHILD_WIDTH,
    height: CANVAS_MD_SHOT_SPLIT_CHILD_HEIGHT,
    title: `镜头 ${index + 1}`,
  }));
};

const createCanvasMdShotSplitChildEmbeddable = (
  rootElementId: string,
  childFrame: CanvasMdShotSplitChildFrame,
) =>
  createCanvasMdEmbeddableElement("", {
    centerX: childFrame.centerX,
    centerY: childFrame.centerY,
    width: childFrame.width,
    height: childFrame.height,
    title: childFrame.title,
    lockSceneSize: true,
    extraCustomData: {
      [CANVAS_MD_SHOT_SPLIT_CHILD_DATA_KEY]: {
        rootElementId,
        index: childFrame.index,
      } satisfies CanvasMdShotSplitChildData,
    },
  });

const finishCanvasMdShotSplitMock = (
  api: ExcalidrawImperativeAPI,
  rootElementId: string,
) => {
  const timer = canvasMdShotSplitTimers.get(rootElementId);
  if (!timer) {
    return;
  }
  if (timer.timeoutId) {
    clearTimeout(timer.timeoutId);
  }
  canvasMdShotSplitTimers.delete(rootElementId);

  const rootElement = api
    .getSceneElements()
    .find((item) => item.id === rootElementId && !item.isDeleted);
  if (!rootElement || !isQinghuiCanvasMdEmbeddableElement(rootElement)) {
    return;
  }

  for (const placeholderId of timer.placeholderIds) {
    removeDesignAssistantCanvasPlaceholder(api, placeholderId);
  }

  const currentElements = api.getSceneElements();

  const mdChildren = timer.childFrames.map((childFrame) =>
    createCanvasMdShotSplitChildEmbeddable(rootElementId, childFrame),
  );

  api.updateScene({
    elements: [
      ...currentElements,
      ...mdChildren,
    ],
    appState: {
      ...api.getAppState(),
      selectedElementIds: { [rootElementId]: true },
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
};

const clearCanvasMdShotSplitMockRun = (
  api: ExcalidrawImperativeAPI,
  rootElementId: string,
) => {
  const timer = canvasMdShotSplitTimers.get(rootElementId);
  if (timer) {
    if (timer.timeoutId) {
      clearTimeout(timer.timeoutId);
    }
    canvasMdShotSplitTimers.delete(rootElementId);
    for (const placeholderId of timer.placeholderIds) {
      removeDesignAssistantCanvasPlaceholder(api, placeholderId);
    }
  }

  const sceneElements = api.getSceneElements();
  const childIds = new Set<string>();
  const legacyArrowIds = new Set<string>();

  for (const item of sceneElements) {
    if (item.isDeleted) {
      continue;
    }
    const childData = readCanvasMdShotSplitChildData(item);
    if (childData?.rootElementId === rootElementId) {
      childIds.add(item.id);
    }
  }

  for (const item of sceneElements) {
    if (
      !item.isDeleted &&
      item.type === "arrow" &&
      (item.startBinding?.elementId === rootElementId ||
        item.endBinding?.elementId === rootElementId ||
        (item.startBinding?.elementId &&
          childIds.has(item.startBinding.elementId)) ||
        (item.endBinding?.elementId && childIds.has(item.endBinding.elementId)))
    ) {
      legacyArrowIds.add(item.id);
    }
  }

  if (childIds.size === 0 && legacyArrowIds.size === 0) {
    return;
  }

  const nextElements = sceneElements
    .filter(
      (item) => !childIds.has(item.id) && !legacyArrowIds.has(item.id),
    )
    .map((item) => {
      if (item.id !== rootElementId || !item.boundElements?.length) {
        return item;
      }
      const nextBoundElements = item.boundElements.filter(
        (bound) => !legacyArrowIds.has(bound.id),
      );
      return nextBoundElements.length === item.boundElements.length
        ? item
        : newElementWith(item, { boundElements: nextBoundElements });
    });

  api.updateScene({
    elements: nextElements,
    appState: {
      ...api.getAppState(),
      selectedElementIds: { [rootElementId]: true },
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
};

const pruneCanvasMdShotSplitTimerForDeletedChildren = (
  deletedChildren: readonly (ExcalidrawElement & {
    customData?: Record<string, unknown> | null;
  })[],
) => {
  for (const child of deletedChildren) {
    const childData = readCanvasMdShotSplitChildData(child);
    if (!childData) {
      continue;
    }
    const timer = canvasMdShotSplitTimers.get(childData.rootElementId);
    if (!timer) {
      continue;
    }
    canvasMdShotSplitTimers.set(childData.rootElementId, {
      ...timer,
      placeholderIds: timer.placeholderIds.filter((id) => id !== child.id),
      childFrames: timer.childFrames.filter(
        (frame) => frame.index !== childData.index,
      ),
    });
  }
};

const cleanupDeletedCanvasMdShotSplitChildren = (
  api: ExcalidrawImperativeAPI,
) => {
  if (api.isDestroyed) {
    return;
  }

  const elements = api.getSceneElementsIncludingDeleted();
  const deletedChildren = elements.filter(
    (item) => item.isDeleted && readCanvasMdShotSplitChildData(item),
  );
  if (deletedChildren.length === 0) {
    return;
  }
  pruneCanvasMdShotSplitTimerForDeletedChildren(deletedChildren);
};

export function startCanvasMdShotSplitMock(
  api: ExcalidrawImperativeAPI,
  rootElementId: string,
): void {
  if (api.isDestroyed) {
    return;
  }
  if (canvasMdShotSplitTimers.has(rootElementId)) {
    return;
  }

  const rootElement = api
    .getSceneElements()
    .find((item) => item.id === rootElementId && !item.isDeleted);
  if (!rootElement || !isQinghuiCanvasMdEmbeddableElement(rootElement)) {
    return;
  }

  clearCanvasMdShotSplitMockRun(api, rootElementId);

  const childFrames = buildCanvasMdShotSplitChildFrames(rootElement);
  canvasMdShotSplitTimers.set(rootElementId, {
    timeoutId: null,
    placeholderIds: [],
    childFrames,
  });

  void (async () => {
    try {
      const placeholderIds: string[] = [];
      for (const childFrame of childFrames) {
        const placeholderId = await insertDesignAssistantGeneratingPlaceholder(
          api,
          "1:1",
          undefined,
          {
            centerX: childFrame.centerX,
            centerY: childFrame.centerY,
            width: childFrame.width,
            height: childFrame.height,
          },
        );
        if (!placeholderId) {
          throw new Error("placeholder insert failed");
        }
        setCanvasMdShotSplitChildData(api, placeholderId, {
          rootElementId,
          index: childFrame.index,
        });
        placeholderIds.push(placeholderId);
      }

      const liveRootElement = api
        .getSceneElements()
        .find((item) => item.id === rootElementId && !item.isDeleted);
      if (
        !liveRootElement ||
        !isQinghuiCanvasMdEmbeddableElement(liveRootElement) ||
        !canvasMdShotSplitTimers.has(rootElementId)
      ) {
        for (const placeholderId of placeholderIds) {
          removeDesignAssistantCanvasPlaceholder(api, placeholderId);
        }
        return;
      }

      const timeoutId = setTimeout(() => {
        finishCanvasMdShotSplitMock(api, rootElementId);
      }, CANVAS_MD_SHOT_SPLIT_DELAY_MS);

      canvasMdShotSplitTimers.set(rootElementId, {
        timeoutId,
        placeholderIds,
        childFrames,
      });
    } catch {
      clearCanvasMdShotSplitMockRun(api, rootElementId);
    }
  })();
}

export function isCanvasMdShotSplitMockRunning(
  api: ExcalidrawImperativeAPI | null,
  rootElementId: string,
): boolean {
  if (!api || api.isDestroyed || !rootElementId.trim()) {
    return false;
  }
  if (canvasMdShotSplitTimers.has(rootElementId)) {
    return true;
  }
  return api.getSceneElements().some((item) => {
    if (item.isDeleted) {
      return false;
    }
    const childData = readCanvasMdShotSplitChildData(item);
    return childData?.rootElementId === rootElementId && item.type === "image";
  });
}

export const ensureCanvasMdShotSplitCleanupSubscription = (
  api: ExcalidrawImperativeAPI | null,
) => {
  if (!api || api.isDestroyed || canvasMdShotSplitCleanupSubscriptions.has(api)) {
    return;
  }
  canvasMdShotSplitCleanupSubscriptions.add(api);
  api.onChange(() => {
    cleanupDeletedCanvasMdShotSplitChildren(api);
  });
};

export function updateCanvasMdMarkdown(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  markdown: string,
): void {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "embeddable");
  if (!el || el.type !== "embeddable") {
    return;
  }
  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
  const prevMdRaw = prevCustom[QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY];
  const prevPayload =
    prevMdRaw != null && typeof prevMdRaw === "object"
      ? (prevMdRaw as QinghuiCanvasMdCustomData)
      : null;
  const prevLockSceneSize = prevPayload?.lockSceneSize === true;
  const mdPayload = buildCanvasMdPayload(markdown, {
    lockSceneSize: prevLockSceneSize,
    lockedSceneWidth: prevPayload?.lockedSceneWidth,
    lockedSceneHeight: prevPayload?.lockedSceneHeight,
    title: prevPayload?.title,
  });
  api.mutateElement(el, {
    customData: {
      ...prevCustom,
      [QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY]: mdPayload,
    },
  });
  syncCanvasMdLockedSceneDimensionsFromElement(api, elementId);
}
