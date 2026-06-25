import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { viewportCoordsToSceneCoords } from "@excalidraw/common";
import {
  isQinghuiCanvasMdEmbeddableElement,
  newElementWith,
  newEmbeddableElement,
  QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY,
  QINGHUI_CANVAS_MD_EMBEDDABLE_LINK,
} from "@excalidraw/element";

import type { ExcalidrawElement, ExcalidrawEmbeddableElement } from "@excalidraw/element/types";

import type { Radians } from "@excalidraw/math";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { QinghuiCanvasMdCustomData } from "@excalidraw/element";

import { atom } from "../../app-jotai";

import { normalizeMarkdownInput } from "./markdownToHtml";

/** 当前处于编辑态的 MD 块 element id；双击进入，失焦提交后清空 */
export const canvasMdEditElementIdAtom = atom<string | null>(null);

/** 场景宽度 ≥ 此值时表格在容器内换行；< 此值时允许横向滚动（与右上角尺寸宽一致） */
export const CANVAS_MD_WRAP_MIN_WIDTH = 1600;

/** 新建 MD 块默认场景尺寸（对话生成、工具栏插入等） */
export const CANVAS_MD_DEFAULT_WIDTH = 3600;
export const CANVAS_MD_DEFAULT_HEIGHT = 3600;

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
  const shouldLockSceneSize = options?.lockSceneSize !== false;
  const mdPayload = buildCanvasMdPayload(markdown, {
    lockSceneSize: shouldLockSceneSize,
    lockedSceneWidth: width,
    lockedSceneHeight: height,
  });

  const element = newEmbeddableElement({
    type: "embeddable",
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
    link: null,
    /** 画布层不绘制外框，视觉由 HTML 卡片承担 */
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
    },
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
