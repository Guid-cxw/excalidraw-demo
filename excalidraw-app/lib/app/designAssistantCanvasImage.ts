import {
  MIME_TYPES,
  THEME,
  viewportCoordsToSceneCoords,
} from "@excalidraw/common";

import {
  CaptureUpdateAction,
  newEmbeddableElement,
  newImageElement,
  syncInvalidIndicesImmutable,
} from "@excalidraw/element";

import {
  generateIdFromFile,
  getDataURL,
} from "@excalidraw/excalidraw/data/blob";

import type { Radians } from "@excalidraw/math";

import type {
  ExcalidrawElement,
  ExcalidrawImageElement,
  FileId,
} from "@excalidraw/element/types";
import type {
  BinaryFileData,
  BinaryFiles,
  DataURL,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  computeChatGenerationPlaceholderDisplaySize,
  isAutoAspectSize,
} from "../design-assistant/generationOptions";
import {
  CANVAS_MD_DEFAULT_HEIGHT,
  CANVAS_MD_DEFAULT_WIDTH,
} from "../canvas-md/canvasMdBlock";

import type { ModelPreferenceTab } from "./hbTemplateDictionaries";
import type { UserMessageSegment } from "../design-assistant/generationOptions";
/** 写入图片 `customData`，供画布上「设计助手」来源图标签识别 */
export const DESIGN_ASSISTANT_IMAGE_MARK = "designAssistantImage" as const;

/** 占位三点动画离屏 decoy 图元标记（禁止持久化到项目场景） */
export const DESIGN_ASSISTANT_PLACEHOLDER_DECOY_MARK =
  "designAssistantPlaceholderDecoy" as const;

/** 主占位图元标记（生成中，禁止持久化；重载后无轮播文件会显示为破损 X） */
export const DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_MARK =
  "designAssistantGeneratingPlaceholder" as const;

/** 生成中占位上的临时文案，替换默认「生成中」；占位替换为结果后移除 */
export const DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_LABEL_MARK =
  "designAssistantGeneratingPlaceholderLabel" as const;

/** decoy 固定落在画布远外，避免随视口中心偏移而出现在可见区域 */
const PLACEHOLDER_DECOY_OFFSCREEN_X = -1_000_000;
const PLACEHOLDER_DECOY_OFFSCREEN_Y = -1_000_000;

/** 占位替换为成图/成视频后剔除临时标记，否则会被 {@link sanitizeCanvasSceneElements} 过滤导致无法保存 */
function stripDesignAssistantPlaceholderEphemeralCustomDataKeys(
  customData: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...customData };
  delete next[DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_MARK];
  delete next[DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_LABEL_MARK];
  delete next[DESIGN_ASSISTANT_PLACEHOLDER_DECOY_MARK];
  return next;
}

export function readDesignAssistantGeneratingPlaceholderLabel(
  customData: Record<string, unknown> | null | undefined,
): string {
  const raw =
    customData?.[DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_LABEL_MARK];
  return typeof raw === "string" ? raw.trim() : "";
}

/** 出图 / 上传接口返回的 `fileId` 优先，否则按文件内容生成（占位轮播等本地图） */
async function resolveDesignAssistantCanvasFileId(
  file: File,
  apiFileId?: string,
): Promise<FileId> {
  const trimmed = apiFileId?.trim();
  if (trimmed) {
    return trimmed as FileId;
  }
  return generateIdFromFile(file);
}

export type DesignAssistantImageMark = {
  /** 与对话区合并后的 `text02` */
  title: string;
  /**
   * 对话出图等场景下、与当前像素对应的外链（如 TOS / viewPath）。
   * 供 kjgn 等接口作 `image` 复用，避免对同一图重复 `upload/simple`。
   */
  sourceImageUrl?: string;
  fileId?: string;
  /** 原图像素尺寸（用于标签区展示） */
  naturalWidth?: number;
  naturalHeight?: number;
  /** 画布 embeddable 以原生 `<video>` 渲染（成视频替换占位后写入） */
  embedAsVideo?: boolean;
  /** 成视频总时长（秒），供画布角标 Portal 展示 */
  durationSeconds?: number;
  /** 画布内联生成器：image / video（未发送前） */
  canvasGeneratorKind?: "image" | "video";
  /** 生成器占位当前画幅（如 `1:1`） */
  canvasGeneratorSize?: string;
  /** 生成器占位当前清晰度（如 `2K`） */
  canvasGeneratorResolution?: string;
  /** 生成器输入区草稿（图文片段，随场景持久化） */
  canvasGeneratorComposerSegments?: UserMessageSegment[];
  /** 生成器输入区所选模型 */
  canvasGeneratorComposerModel?: string;
  /** 生成器输入区视频时长（秒） */
  canvasGeneratorComposerTime?: number;
};

/** 从图元 mark 提取画布生成器持久字段（成图后仍保留输入框与草稿） */
export function pickCanvasGeneratorMarkFields(
  mark: DesignAssistantImageMark | null | undefined,
): Partial<DesignAssistantImageMark> {
  if (!mark?.canvasGeneratorKind) {
    return {};
  }
  return {
    canvasGeneratorKind: mark.canvasGeneratorKind,
    ...(mark.canvasGeneratorSize
      ? { canvasGeneratorSize: mark.canvasGeneratorSize }
      : {}),
    ...(mark.canvasGeneratorResolution
      ? { canvasGeneratorResolution: mark.canvasGeneratorResolution }
      : {}),
    ...(mark.canvasGeneratorComposerSegments?.length
      ? { canvasGeneratorComposerSegments: mark.canvasGeneratorComposerSegments }
      : {}),
    ...(mark.canvasGeneratorComposerModel
      ? { canvasGeneratorComposerModel: mark.canvasGeneratorComposerModel }
      : {}),
    ...(mark.canvasGeneratorComposerTime != null
      ? { canvasGeneratorComposerTime: mark.canvasGeneratorComposerTime }
      : {}),
  };
}

/** 见 `.env.*` 的 `VITE_APP_DESIGN_ASSISTANT_VIDEO_ORIGINS`（逗号分隔 origin / hostname） */
function designAssistantVideoOriginsFromEnv(): string {
  return import.meta.env.VITE_APP_DESIGN_ASSISTANT_VIDEO_ORIGINS?.trim() ?? "";
}

/** 解析 `VITE_APP_DESIGN_ASSISTANT_VIDEO_ORIGINS` 为允许的主机名集合 */
export function getDesignAssistantVideoAllowedHostnames(): ReadonlySet<string> {
  const hosts = new Set<string>();
  for (const part of designAssistantVideoOriginsFromEnv().split(/[,;\s]+/)) {
    const token = part.trim();
    if (!token) {
      continue;
    }
    try {
      if (/^https?:\/\//i.test(token)) {
        hosts.add(new URL(token).hostname.toLowerCase());
      } else {
        hosts.add(token.replace(/^\.+/, "").toLowerCase());
      }
    } catch {
      // ignore malformed entry
    }
  }
  if (hosts.size === 0) {
    hosts.add("video.hnaieden.com");
  }
  return hosts;
}

/** 是否为配置内的设计助手成视频直链（对话框 / 画布 `<video src>`） */
export function isDesignAssistantDirectVideoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }
  try {
    const hostname = new URL(trimmed).hostname.toLowerCase();
    for (const allowed of getDesignAssistantVideoAllowedHostnames()) {
      if (hostname === allowed || hostname.endsWith(`.${allowed}`)) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * 扩展 Excalidraw embeddable 白名单：允许 {@link getDesignAssistantVideoAllowedHostnames} 上的视频直链。
 * 返回 `undefined` 时交由库内默认域名规则。
 */
export function validateDesignAssistantEmbeddable(
  link: string,
): boolean | undefined {
  if (isDesignAssistantDirectVideoUrl(link)) {
    return true;
  }
  return undefined;
}

/** 从图元 `customData` 读取设计助手标记（image / embeddable 均可） */
export function readDesignAssistantImageMark(
  customData: Record<string, unknown> | null | undefined,
): DesignAssistantImageMark | null {
  if (!customData || typeof customData !== "object") {
    return null;
  }
  const raw = customData[DESIGN_ASSISTANT_IMAGE_MARK];
  if (!raw || typeof raw !== "object") {
    const nested = customData.customData;
    if (nested && typeof nested === "object") {
      return readDesignAssistantImageMark(nested as Record<string, unknown>);
    }
    return null;
  }
  const mark = raw as DesignAssistantImageMark;
  const title = typeof mark.title === "string" ? mark.title : "";
  const sourceImageUrl =
    typeof mark.sourceImageUrl === "string" ? mark.sourceImageUrl.trim() : "";
  const fileId = typeof mark.fileId === "string" ? mark.fileId.trim() : "";
  const naturalWidth =
    typeof mark.naturalWidth === "number" &&
    Number.isFinite(mark.naturalWidth) &&
    mark.naturalWidth > 0
      ? Math.round(mark.naturalWidth)
      : undefined;
  const naturalHeight =
    typeof mark.naturalHeight === "number" &&
    Number.isFinite(mark.naturalHeight) &&
    mark.naturalHeight > 0
      ? Math.round(mark.naturalHeight)
      : undefined;
  const durationSeconds =
    typeof mark.durationSeconds === "number" &&
    Number.isFinite(mark.durationSeconds) &&
    mark.durationSeconds > 0
      ? mark.durationSeconds
      : undefined;
  const canvasGeneratorKind =
    mark.canvasGeneratorKind === "image" || mark.canvasGeneratorKind === "video"
      ? mark.canvasGeneratorKind
      : undefined;
  const canvasGeneratorSize =
    typeof mark.canvasGeneratorSize === "string"
      ? mark.canvasGeneratorSize.trim()
      : undefined;
  const canvasGeneratorResolution =
    typeof mark.canvasGeneratorResolution === "string"
      ? mark.canvasGeneratorResolution.trim()
      : undefined;
  const canvasGeneratorComposerSegments = parseDesignAssistantComposerSegments(
    mark.canvasGeneratorComposerSegments,
  );
  const canvasGeneratorComposerModel =
    typeof mark.canvasGeneratorComposerModel === "string"
      ? mark.canvasGeneratorComposerModel.trim()
      : undefined;
  const canvasGeneratorComposerTime =
    typeof mark.canvasGeneratorComposerTime === "number" &&
    Number.isFinite(mark.canvasGeneratorComposerTime) &&
    mark.canvasGeneratorComposerTime > 0
      ? mark.canvasGeneratorComposerTime
      : undefined;
  return {
    title,
    ...(sourceImageUrl ? { sourceImageUrl } : {}),
    ...(fileId ? { fileId } : {}),
    ...(naturalWidth != null ? { naturalWidth } : {}),
    ...(naturalHeight != null ? { naturalHeight } : {}),
    ...(mark.embedAsVideo === true ? { embedAsVideo: true } : {}),
    ...(durationSeconds != null ? { durationSeconds } : {}),
    ...(canvasGeneratorKind ? { canvasGeneratorKind } : {}),
    ...(canvasGeneratorSize ? { canvasGeneratorSize } : {}),
    ...(canvasGeneratorResolution ? { canvasGeneratorResolution } : {}),
    ...(canvasGeneratorComposerSegments.length > 0
      ? { canvasGeneratorComposerSegments }
      : {}),
    ...(canvasGeneratorComposerModel
      ? { canvasGeneratorComposerModel }
      : {}),
    ...(canvasGeneratorComposerTime != null
      ? { canvasGeneratorComposerTime }
      : {}),
  };
}

function parseDesignAssistantComposerSegments(
  value: unknown,
): UserMessageSegment[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const segments: UserMessageSegment[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const seg = item as Record<string, unknown>;
    if (seg.type === "text" && typeof seg.text === "string") {
      segments.push({ type: "text", text: seg.text });
      continue;
    }
    if (
      seg.type === "chip" &&
      typeof seg.viewPath === "string" &&
      typeof seg.fileName === "string"
    ) {
      const viewPath = seg.viewPath.trim();
      if (!viewPath) {
        continue;
      }
      segments.push({
        type: "chip",
        viewPath,
        fileName: seg.fileName,
        ...(typeof seg.fileId === "string" && seg.fileId.trim()
          ? { fileId: seg.fileId.trim() }
          : {}),
        ...(seg.mediaType === "video" ? { mediaType: "video" as const } : {}),
      });
    }
  }
  return segments;
}

/** 是否为画布内联图像/视频生成器（含已成图、仍展示输入框） */
export function isCanvasGeneratorImageElement(el: {
  type: string;
  isDeleted: boolean;
  customData?: Record<string, unknown> | null;
}): boolean {
  if (el.type !== "image" || el.isDeleted) {
    return false;
  }
  const kind = readDesignAssistantImageMark(el.customData)?.canvasGeneratorKind;
  return kind === "image" || kind === "video";
}

/**
 * 服务端/历史数据可能把 `designAssistantImage` 包在 `customData.customData` 内；
 * 规范为 Excalidraw 单层结构，便于持久化与标签读取。
 */
export function normalizeDesignAssistantElementCustomData<
  T extends ExcalidrawElement,
>(element: T): T {
  if (element.type !== "image" && element.type !== "embeddable") {
    return element;
  }
  const cd = element.customData;
  if (!cd || typeof cd !== "object") {
    return element;
  }
  if (cd[DESIGN_ASSISTANT_IMAGE_MARK]) {
    return element;
  }
  const nested = cd.customData;
  if (!nested || typeof nested !== "object") {
    return element;
  }
  const mark = (nested as Record<string, unknown>)[DESIGN_ASSISTANT_IMAGE_MARK];
  if (!mark) {
    return element;
  }
  const {
    customData: _nested,
    type: _type,
    ...rest
  } = cd as Record<string, unknown>;
  return {
    ...element,
    customData: {
      ...rest,
      ...(nested as Record<string, unknown>),
    },
  };
}

export function normalizeCanvasSceneElements<T extends ExcalidrawElement>(
  elements: readonly T[],
): T[] {
  return elements.map(normalizeDesignAssistantElementCustomData);
}

const IMAGE_OPAQUE_ALPHA_MIN = 12;

type ImageOpaqueContentBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
};

/** 检测位图非透明内容区域（用于收紧成图外框，避免四角手柄漂在留白上） */
async function detectImageOpaqueContentBounds(
  blob: Blob,
): Promise<ImageOpaqueContentBounds> {
  const bitmap = await createImageBitmap(blob);
  const naturalWidth = bitmap.width;
  const naturalHeight = bitmap.height;
  if (naturalWidth < 1 || naturalHeight < 1) {
    bitmap.close();
    throw new Error("invalid dimensions");
  }

  const canvas = document.createElement("canvas");
  canvas.width = naturalWidth;
  canvas.height = naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    return {
      x: 0,
      y: 0,
      width: naturalWidth,
      height: naturalHeight,
      naturalWidth,
      naturalHeight,
    };
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, naturalWidth, naturalHeight);

  let minX = naturalWidth;
  let minY = naturalHeight;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < naturalHeight; y++) {
    for (let x = 0; x < naturalWidth; x++) {
      if (data[(y * naturalWidth + x) * 4 + 3]! > IMAGE_OPAQUE_ALPHA_MIN) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      x: 0,
      y: 0,
      width: naturalWidth,
      height: naturalHeight,
      naturalWidth,
      naturalHeight,
    };
  }

  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const isFullBleed =
    minX <= 1 &&
    minY <= 1 &&
    width >= naturalWidth - 2 &&
    height >= naturalHeight - 2;

  if (isFullBleed) {
    return {
      x: 0,
      y: 0,
      width: naturalWidth,
      height: naturalHeight,
      naturalWidth,
      naturalHeight,
    };
  }

  return {
    x: minX,
    y: minY,
    width,
    height,
    naturalWidth,
    naturalHeight,
  };
}

/** 按媒体比例缩放，使较长边等于 `longEdge` */
export function elementSizeFromMediaWithLongEdge(
  mediaW: number,
  mediaH: number,
  longEdge: number,
): { width: number; height: number } {
  const edge = Math.max(1, longEdge);
  if (mediaW < 1 || mediaH < 1) {
    return { width: edge, height: edge };
  }
  const scale = edge / Math.max(mediaW, mediaH);
  return {
    width: Math.max(1, Math.round(mediaW * scale)),
    height: Math.max(1, Math.round(mediaH * scale)),
  };
}

function probeVideoFromElement(
  url: string,
  useCrossOrigin: boolean,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.playsInline = true;
    video.muted = true;
    if (useCrossOrigin) {
      video.crossOrigin = "anonymous";
    }

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
    };

    video.onloadedmetadata = () => {
      const width = video.videoWidth;
      const height = video.videoHeight;
      cleanup();
      if (width > 0 && height > 0) {
        resolve({ width, height });
        return;
      }
      reject(new Error("invalid video dimensions"));
    };
    video.onerror = () => {
      cleanup();
      reject(new Error("video metadata load failed"));
    };
    video.src = url;
  });
}

export function sceneRectCenteredWithSize(
  centerX: number,
  centerY: number,
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  return {
    x: centerX - w / 2,
    y: centerY - h / 2,
    width: w,
    height: h,
  };
}

/** 读取远程视频元数据宽高（metadata；失败时尝试 fetch 为 blob 再读） */
export async function probeVideoIntrinsicSize(
  url: string,
): Promise<{ width: number; height: number }> {
  const href = url.trim();
  if (!href) {
    throw new Error("empty video url");
  }

  try {
    return await probeVideoFromElement(href, false);
  } catch {
    // continue
  }
  try {
    return await probeVideoFromElement(href, true);
  } catch {
    // continue
  }

  const res = await fetch(href);
  if (!res.ok) {
    throw new Error(`video fetch ${res.status}`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    return await probeVideoFromElement(objectUrl, false);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** 将已成视频的 embeddable 外框收紧到媒体宽高比（中心不变） */
export function fitDesignAssistantVideoElementToIntrinsicSize(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  mediaW: number,
  mediaH: number,
): boolean {
  if (api.isDestroyed || mediaW < 1 || mediaH < 1) {
    return false;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "embeddable");
  if (!el || el.type !== "embeddable") {
    return false;
  }

  const target = elementSizeFromMediaWithLongEdge(
    mediaW,
    mediaH,
    Math.max(el.width, el.height),
  );
  if (
    Math.abs(el.width - target.width) < 2 &&
    Math.abs(el.height - target.height) < 2
  ) {
    return false;
  }

  const centerX = el.x + el.width / 2;
  const centerY = el.y + el.height / 2;
  const rect = sceneRectCenteredWithSize(
    centerX,
    centerY,
    target.width,
    target.height,
  );
  const prevMark = readDesignAssistantImageMark(el.customData);
  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};

  api.mutateElement(el, {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    customData: {
      ...prevCustom,
      [DESIGN_ASSISTANT_IMAGE_MARK]: {
        title: prevMark?.title ?? "",
        ...(prevMark?.sourceImageUrl
          ? { sourceImageUrl: prevMark.sourceImageUrl }
          : {}),
        ...(prevMark?.fileId ? { fileId: prevMark.fileId } : {}),
        embedAsVideo: true,
        naturalWidth: Math.round(mediaW),
        naturalHeight: Math.round(mediaH),
        ...(prevMark?.durationSeconds != null
          ? { durationSeconds: prevMark.durationSeconds }
          : {}),
      } as DesignAssistantImageMark,
    },
  });
  return true;
}

/** 将 `<video>` 解析出的总时长写入成视频标记，供画布角标 Portal 读取 */
export function writeDesignAssistantVideoDurationSeconds(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  durationSeconds: number,
): void {
  if (
    api.isDestroyed ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "embeddable");
  if (!el || el.type !== "embeddable") {
    return;
  }
  const prevMark = readDesignAssistantImageMark(el.customData);
  if (!prevMark?.embedAsVideo) {
    return;
  }
  if (prevMark.durationSeconds === durationSeconds) {
    return;
  }
  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
  api.mutateElement(el, {
    customData: {
      ...prevCustom,
      [DESIGN_ASSISTANT_IMAGE_MARK]: {
        ...prevMark,
        durationSeconds,
      },
    },
  });
}

const PLACEHOLDER_MAX_WIDTH = 280;

/** 画布 kjgn 结果图相对锚点图元的间距（「应用修改」等四周落位） */
const DESIGN_ASSISTANT_PLACEHOLDER_BESIDE_GAP_PX = 24;

type SceneAabb = { x: number; y: number; width: number; height: number };

function sceneAabbsOverlap(a: SceneAabb, b: SceneAabb, gap = 0): boolean {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
}

function sceneFrameToAabb(
  frame: ReplaceDesignAssistantCanvasImageSceneFrame,
): SceneAabb {
  return {
    x: frame.centerX - frame.width / 2,
    y: frame.centerY - frame.height / 2,
    width: frame.width,
    height: frame.height,
  };
}

function readElementSceneAabbIfMedia(el: ExcalidrawElement): SceneAabb | null {
  if (el.isDeleted) {
    return null;
  }
  if (el.type !== "image" && el.type !== "embeddable") {
    return null;
  }
  const w = el.width;
  const h = el.height;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) {
    return null;
  }
  return { x: el.x, y: el.y, width: w, height: h };
}

function sceneRectBlockedByMediaElements(
  rect: SceneAabb,
  elements: readonly ExcalidrawElement[],
  gap: number,
  excludeElementId?: string,
): boolean {
  for (const el of elements) {
    if (excludeElementId && el.id === excludeElementId) {
      continue;
    }
    const aabb = readElementSceneAabbIfMedia(el);
    if (!aabb) {
      continue;
    }
    if (sceneAabbsOverlap(rect, aabb, gap)) {
      return true;
    }
  }
  return false;
}

/**
 * 对话出图等：优先落在视口中心，与画布上已有图片/视频重叠时沿四周外扩寻位。
 */
export function resolveGeneratingPlaceholderSceneFrame(
  api: ExcalidrawImperativeAPI,
  preferredCenterX: number,
  preferredCenterY: number,
  width: number,
  height: number,
): ReplaceDesignAssistantCanvasImageSceneFrame {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const gap = DESIGN_ASSISTANT_PLACEHOLDER_BESIDE_GAP_PX;
  const elements = api.getSceneElements();

  const tryAt = (
    centerX: number,
    centerY: number,
  ): ReplaceDesignAssistantCanvasImageSceneFrame | null => {
    const frame: ReplaceDesignAssistantCanvasImageSceneFrame = {
      centerX,
      centerY,
      width: w,
      height: h,
    };
    if (
      !sceneRectBlockedByMediaElements(sceneFrameToAabb(frame), elements, gap)
    ) {
      return frame;
    }
    return null;
  };

  const preferred = tryAt(preferredCenterX, preferredCenterY);
  if (preferred) {
    return preferred;
  }

  const strideX = w + gap;
  const strideY = h + gap;
  const maxRings = 16;

  for (let ring = 1; ring <= maxRings; ring++) {
    const dx = ring * strideX;
    const dy = ring * strideY;
    const ringOffsets: [number, number][] = [
      [dx, 0],
      [-dx, 0],
      [0, dy],
      [0, -dy],
      [dx, dy],
      [-dx, dy],
      [dx, -dy],
      [-dx, -dy],
    ];
    for (const [ox, oy] of ringOffsets) {
      const hit = tryAt(preferredCenterX + ox, preferredCenterY + oy);
      if (hit) {
        return hit;
      }
    }
  }

  return {
    centerX: preferredCenterX,
    centerY: preferredCenterY,
    width: w,
    height: h,
  };
}

/** 文本类 skill 生成中占位：3600×3600，落位逻辑与对话出图占位一致 */
export function resolveCanvasMdSkillTextSceneFrame(
  api: ExcalidrawImperativeAPI,
): ReplaceDesignAssistantCanvasImageSceneFrame {
  const appState = api.getAppState();
  const { x: cx, y: cy } = viewportCoordsToSceneCoords(
    {
      clientX: appState.offsetLeft + appState.width / 2,
      clientY: appState.offsetTop + appState.height / 2,
    },
    appState,
  );
  return resolveGeneratingPlaceholderSceneFrame(
    api,
    cx,
    cy,
    CANVAS_MD_DEFAULT_WIDTH,
    CANVAS_MD_DEFAULT_HEIGHT,
  );
}

/**
 * `newImageElement` 等构造默认 `index: null`。`updateScene` 会把数组原样交给 `Scene.replaceAllElements`，
 * 后者在校验阶段（早于 `syncInvalidIndices`）会报 fractional index 被破坏。
 * 合并后再用与 Store 相同的逻辑分配 index，避免控制台报错及潜在顺序问题。
 */
export function finalizeElementsForSceneUpdate(
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] {
  const compact = elements.filter((e): e is ExcalidrawElement => e != null);
  const synced = syncInvalidIndicesImmutable(compact);
  if (!synced) {
    return [...compact];
  }
  return compact.map((el) => synced.get(el.id) ?? el);
}

/** 三点呼吸相位数量；与离屏预载图数量一致 */
const DOT_PHASE_COUNT = 3;

/** 是否为占位动画离屏 decoy（或历史遗留的 1×1 预载图） */
export function isDesignAssistantPlaceholderDecoyElement(
  el: ExcalidrawElement,
): boolean {
  if (el.type !== "image" || el.isDeleted) {
    return false;
  }
  if (el.customData?.[DESIGN_ASSISTANT_PLACEHOLDER_DECOY_MARK] === true) {
    return true;
  }
  // 兼容旧数据：未打标、无设计助手成图标记的极小预载 decoy
  const maxDim = Math.max(Math.round(el.width), Math.round(el.height));
  return maxDim <= 4 && !readDesignAssistantImageMark(el.customData);
}

/** 是否不应写入项目场景（decoy / 生成中占位 / 左上角残留碎图） */
export const isDesignAssistantEphemeralCanvasElement = (
  el: ExcalidrawElement,
): boolean => {
  if (isDesignAssistantPlaceholderDecoyElement(el)) {
    return true;
  }
  if (el.type !== "image" || el.isDeleted) {
    return false;
  }
  if (el.customData?.[DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_MARK] === true) {
    // 占位已替换为成图但遗留标记时仍应持久化（防御性兜底）
    if (
      el.fileId &&
      el.status === "saved" &&
      readDesignAssistantImageMark(el.customData)
    ) {
      return false;
    }
    return true;
  }
  // 离屏 decoy（含未打标的历史 1×1 预载图，见 isDesignAssistantPlaceholderDecoyElement）
  if (el.x < -10_000 || el.y < -10_000) {
    return true;
  }
  return false;
};

/** 从场景元素中剔除临时占位，避免持久化后在新建/重载项目出现破损 X */
export function stripDesignAssistantPlaceholderDecoysFromElements<
  T extends ExcalidrawElement,
>(elements: readonly T[]): T[] {
  return elements.filter((el) => !isDesignAssistantEphemeralCanvasElement(el));
}

const imageHasLoadableBinary = (
  fileId: FileId,
  files?: BinaryFiles,
): boolean => {
  const bin = files?.[fileId];
  return !!bin && typeof bin.dataURL === "string" && bin.dataURL.length > 0;
};

/**
 * 剔除临时占位、error 状态、无 fileId / 无二进制数据的图片（Excalidraw 会渲染成灰底 ×）。
 */
export function sanitizeCanvasSceneElements<T extends ExcalidrawElement>(
  elements: readonly T[],
  files?: BinaryFiles,
): T[] {
  return stripDesignAssistantPlaceholderDecoysFromElements(elements).filter(
    (el) => {
      if (el.type !== "image" || el.isDeleted) {
        return true;
      }
      if (el.status === "error") {
        return false;
      }
      if (!el.fileId) {
        return isCanvasGeneratorImageElement(el);
      }
      if (!files) {
        const maxDim = Math.max(Math.round(el.width), Math.round(el.height));
        if (maxDim <= 32) {
          return false;
        }
        if (readDesignAssistantImageMark(el.customData)) {
          return true;
        }
        // 有成图 fileId 的普通图片也应写入 scene（二进制在 files-db 单独存）
        return el.status === "saved";
      }
      if (imageHasLoadableBinary(el.fileId, files)) {
        return true;
      }
      // 已传入 files 映射仍缺二进制：重载/F5 会永久灰底 ×，勿仅凭 maxDim 放行
      if (files) {
        return isCanvasGeneratorImageElement(el);
      }
      const maxDim = Math.max(Math.round(el.width), Math.round(el.height));
      return maxDim > 32 && el.status === "saved";
    },
  );
}

/** 切换项目或卸载画布时停止全部占位轮播，避免定时器污染下一项目 */
export const clearAllDesignAssistantPlaceholderDotSpins = (): void => {
  for (const elementId of [...placeholderDotSpinByMainId.keys()]) {
    clearDesignAssistantPlaceholderDotSpin(elementId);
  }
};

type PlaceholderDotSpinHandle = {
  api: ExcalidrawImperativeAPI;
  armTimerId: ReturnType<typeof setTimeout> | null;
  intervalId: ReturnType<typeof setInterval> | null;
  decoyIds: string[];
};

const placeholderDotSpinByMainId = new Map<string, PlaceholderDotSpinHandle>();

function clearDesignAssistantPlaceholderDotSpin(elementId: string | null) {
  if (!elementId) {
    return;
  }
  const handle = placeholderDotSpinByMainId.get(elementId);
  if (!handle) {
    return;
  }
  if (handle.armTimerId != null) {
    clearTimeout(handle.armTimerId);
  }
  if (handle.intervalId != null) {
    clearInterval(handle.intervalId);
  }
  if (!handle.api.isDestroyed) {
    for (const decoyId of handle.decoyIds) {
      const dec = handle.api
        .getSceneElements()
        .find((e) => e.id === decoyId && e.type === "image");
      if (dec) {
        handle.api.mutateElement(dec, { isDeleted: true });
      }
    }
  }
  placeholderDotSpinByMainId.delete(elementId);
}

async function preloadDataUrlForDraw(src: DataURL): Promise<void> {
  const img = new Image();
  img.src = src as string;
  if (typeof img.decode === "function") {
    await img.decode().catch(
      () =>
        new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("preload image"));
        }),
    );
    return;
  }
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("preload image"));
  });
}

function parseAspectParts(size: string): { aw: number; ah: number } {
  const m = /^(\d+)\s*:\s*(\d+)$/.exec(size.trim());
  if (m) {
    const aw = Number(m[1]);
    const ah = Number(m[2]);
    if (aw > 0 && ah > 0) {
      return { aw, ah };
    }
  }
  return { aw: 3, ah: 4 };
}

export type DesignAssistantPlaceholderCardOptions = {
  /** 居中主文案；省略则仅展示卡片底纹 */
  label?: string;
  /** 三点动画相位（0–2），仅 `showDots: true` 且未开 `animatedDots` 时生效 */
  dotPhase?: number;
  /** 是否展示底部三点（生成中动画） */
  showDots?: boolean;
  /** 单张 SVG 内 SMIL 循环三点，避免多帧换图导致「生成中」文字闪烁 */
  animatedDots?: boolean;
};

/**
 * 设计助手 / 画布生成器占位 SVG：直角卡片、静态高光条，可选文案 + 三点。
 * `aw` / `ah` 为画幅比例（如 3:4），与 display 像素宽高同比例即可。
 */
export function buildDesignAssistantPlaceholderCardSvg(
  aw: number,
  ah: number,
  theme: typeof THEME[keyof typeof THEME],
  options: DesignAssistantPlaceholderCardOptions = {},
): string {
  const { label, dotPhase = 0, showDots = false, animatedDots = false } = options;
  const vw = 600;
  const vh = Math.round((600 * ah) / aw);
  const isDark = theme === THEME.DARK;
  const m = Math.min(vw, vh);
  const cx = vw / 2;
  const cy = vh / 2;

  const bg0 = isDark ? "#2e313a" : "#f8f9fd";
  const bg1 = isDark ? "#252830" : "#eceff8";
  const ink = isDark ? "#e8ebf4" : "#374151";
  const dotFill = isDark ? "#9aa3b8" : "#64748b";
  const border = isDark ? "rgba(255,255,255,0.08)" : "rgba(71,85,105,0.14)";
  const sheen0 = isDark ? "0.1" : "0.14";
  const sheen1 = isDark ? "0.04" : "0.06";

  const font =
    "system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif";

  const labelTrim = typeof label === "string" ? label.trim() : "";
  const fs = Math.max(23, Math.round(m * 0.066));
  const textY = cy - Math.round(m * 0.038);
  const dotsY = cy + Math.round(m * 0.078);
  const dotR = Math.max(4, m * 0.015);
  const dotGap = dotR * 3.15;

  let dotsMarkup = "";
  if (showDots) {
    if (animatedDots) {
      const dotAnimDur = "1.2s";
      const staggerSec = 0.4;
      const hi = 0.92;
      const lo = 0.3;
      dotsMarkup = `<g transform="translate(${cx},${dotsY})">
  <circle cx="${-dotGap}" cy="0" r="${dotR}" fill="${dotFill}" opacity="${lo}">
    <animate attributeName="opacity" values="${lo};${hi};${lo}" dur="${dotAnimDur}" repeatCount="indefinite" begin="0s"/>
  </circle>
  <circle cx="0" cy="0" r="${dotR}" fill="${dotFill}" opacity="${lo}">
    <animate attributeName="opacity" values="${lo};${hi};${lo}" dur="${dotAnimDur}" repeatCount="indefinite" begin="${staggerSec}s"/>
  </circle>
  <circle cx="${dotGap}" cy="0" r="${dotR}" fill="${dotFill}" opacity="${lo}">
    <animate attributeName="opacity" values="${lo};${hi};${lo}" dur="${dotAnimDur}" repeatCount="indefinite" begin="${staggerSec * 2}s"/>
  </circle>
</g>`;
    } else {
      const p =
        ((dotPhase % DOT_PHASE_COUNT) + DOT_PHASE_COUNT) % DOT_PHASE_COUNT;
      const hi = 0.92;
      const mid = 0.52;
      const lo = 0.3;
      const dotOpacities: [number, number, number][] = [
        [hi, mid, lo],
        [mid, hi, lo],
        [lo, mid, hi],
      ];
      const [o0, o1, o2] = dotOpacities[p]!;
      dotsMarkup = `<g transform="translate(${cx},${dotsY})">
  <circle cx="${-dotGap}" cy="0" r="${dotR}" fill="${dotFill}" opacity="${o0}"/>
  <circle cx="0" cy="0" r="${dotR}" fill="${dotFill}" opacity="${o1}"/>
  <circle cx="${dotGap}" cy="0" r="${dotR}" fill="${dotFill}" opacity="${o2}"/>
</g>`;
    }
  }

  const labelMarkup = labelTrim
    ? `<text x="${cx}" y="${textY}" text-anchor="middle" dominant-baseline="middle" fill="${ink}" font-family="${font}" font-size="${fs}" font-weight="500" letter-spacing="0.1em">${labelTrim}</text>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="0 0 ${vw} ${vh}">
<defs>
  <linearGradient id="dcbG" x1="0%" y1="0%" x2="0%" y2="100%" gradientUnits="objectBoundingBox">
    <stop offset="0%" stop-color="${bg0}"/>
    <stop offset="100%" stop-color="${bg1}"/>
  </linearGradient>
  <linearGradient id="dcbS" x1="0" y1="0" x2="1" y2="0.32" gradientUnits="objectBoundingBox" gradientTransform="rotate(108 0.5 0.5)">
    <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
    <stop offset="42%" stop-color="#ffffff" stop-opacity="${sheen0}"/>
    <stop offset="58%" stop-color="#ffffff" stop-opacity="${sheen1}"/>
    <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient>
</defs>
<rect width="${vw}" height="${vh}" fill="url(#dcbG)"/>
<rect width="${vw}" height="${vh}" fill="url(#dcbS)"/>
<rect width="${vw}" height="${vh}" fill="none" stroke="${border}" stroke-width="1"/>
${labelMarkup}
${dotsMarkup}
</svg>`;
}

/** 设计助手画布「生成中」占位 SVG（仅底纹 + 三点；文案由 HTML 浮层渲染，避免换图闪字） */
function buildGeneratingCardSvg(
  aw: number,
  ah: number,
  theme: typeof THEME[keyof typeof THEME],
  dotPhase: number,
): string {
  return buildDesignAssistantPlaceholderCardSvg(aw, ah, theme, {
    dotPhase,
    showDots: true,
  });
}

/**
 * 场景坐标下扩图目标外框（与画布九宫格遮罩一致）。
 * 传入时替换后图元尺寸与中心落在此框内；未传入时图元宽高与解码后的实际像素一致。
 */
export type ReplaceDesignAssistantCanvasImageSceneFrame = {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
};

export type ReplaceDesignAssistantCanvasImageOptions = {
  sceneFrame?: ReplaceDesignAssistantCanvasImageSceneFrame;
  /** auto 画幅：成图按解码后的实际像素尺寸替换，不锁定占位外框 */
  useActualImageDimensions?: boolean;
  /** 仅替换图片文件，保留当前图元外框且不按透明内容自动裁剪 */
  preserveElementFrame?: boolean;
};

function isValidReplaceSceneFrame(
  sf: ReplaceDesignAssistantCanvasImageSceneFrame | undefined,
): sf is ReplaceDesignAssistantCanvasImageSceneFrame {
  return (
    sf != null &&
    Number.isFinite(sf.width) &&
    Number.isFinite(sf.height) &&
    Number.isFinite(sf.centerX) &&
    Number.isFinite(sf.centerY) &&
    sf.width > 0 &&
    sf.height > 0
  );
}

/** 将图片图元当前外框转为 sceneFrame（替换占位前读取，保留用户拖拽/缩放后的几何） */
export function readImageElementSceneFrame(
  el: ExcalidrawImageElement,
): ReplaceDesignAssistantCanvasImageSceneFrame {
  return {
    centerX: el.x + el.width / 2,
    centerY: el.y + el.height / 2,
    width: Math.max(1, Math.round(el.width)),
    height: Math.max(1, Math.round(el.height)),
  };
}

/** 读取图片图元实际像素尺寸：优先 `customData` 中的 natural 字段，否则退回场景外框 */
export function resolveImageElementNaturalPixelSize(
  el: ExcalidrawImageElement,
): { width: number; height: number } {
  const mark = readDesignAssistantImageMark(el.customData);
  if (mark?.naturalWidth != null && mark?.naturalHeight != null) {
    return { width: mark.naturalWidth, height: mark.naturalHeight };
  }
  const frame = readImageElementSceneFrame(el);
  return { width: frame.width, height: frame.height };
}

/** 异步解析图片实际像素尺寸（无 natural 标记时从 dataURL 解码） */
export async function resolveImageElementNaturalPixelSizeAsync(
  el: ExcalidrawImageElement,
  dataURL: string | undefined,
): Promise<{ width: number; height: number }> {
  const synced = resolveImageElementNaturalPixelSize(el);
  const mark = readDesignAssistantImageMark(el.customData);
  if (mark?.naturalWidth != null && mark?.naturalHeight != null) {
    return synced;
  }
  if (typeof dataURL !== "string" || !dataURL.trim()) {
    return synced;
  }
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("图片解码失败"));
    img.src = dataURL;
  });
  return {
    width: Math.max(1, Math.round(img.naturalWidth)),
    height: Math.max(1, Math.round(img.naturalHeight)),
  };
}

/** 流式成图/成视频替换选项：auto 画幅按返回媒体实际像素比替换，固定画幅锁定占位外框 */
export function resolveDesignAssistantStreamReplaceOptions(
  aspectSize: string,
  phEl: ExcalidrawImageElement | undefined,
): ReplaceDesignAssistantCanvasImageOptions | undefined {
  if (!phEl || phEl.type !== "image") {
    return undefined;
  }
  if (isAutoAspectSize(aspectSize)) {
    return { useActualImageDimensions: true };
  }
  return { sceneFrame: readImageElementSceneFrame(phEl) };
}

/**
 * 在锚点图元四周（右 / 左 / 下 / 上）选取落位，尺寸与 `size` 一致且不叠在源图上。
 * 若四周均有其它图元，仍优先右侧，避免盖住锚点。
 */
export function computeDesignAssistantSceneFrameBesideElement(
  api: ExcalidrawImperativeAPI,
  anchorElementId: string,
  size: { width: number; height: number },
): ReplaceDesignAssistantCanvasImageSceneFrame | null {
  if (api.isDestroyed) {
    return null;
  }
  const elements = api.getSceneElements();
  const anchor = elements.find(
    (e) => e.id === anchorElementId && !e.isDeleted && e.type === "image",
  );
  if (!anchor || anchor.type !== "image") {
    return null;
  }

  const w = Math.max(1, Math.round(size.width));
  const h = Math.max(1, Math.round(size.height));
  const acx = anchor.x + anchor.width / 2;
  const acy = anchor.y + anchor.height / 2;
  const gap = DESIGN_ASSISTANT_PLACEHOLDER_BESIDE_GAP_PX;

  const anchorAabb: SceneAabb = {
    x: anchor.x,
    y: anchor.y,
    width: anchor.width,
    height: anchor.height,
  };

  const rectBlockedByOtherImages = (rect: SceneAabb): boolean =>
    sceneRectBlockedByMediaElements(rect, elements, gap, anchorElementId);

  const candidates: ReplaceDesignAssistantCanvasImageSceneFrame[] = [
    {
      centerX: anchor.x + anchor.width + gap + w / 2,
      centerY: acy,
      width: w,
      height: h,
    },
    {
      centerX: anchor.x - gap - w / 2,
      centerY: acy,
      width: w,
      height: h,
    },
    {
      centerX: acx,
      centerY: anchor.y + anchor.height + gap + h / 2,
      width: w,
      height: h,
    },
    {
      centerX: acx,
      centerY: anchor.y - gap - h / 2,
      width: w,
      height: h,
    },
  ];

  for (const frame of candidates) {
    const rect = sceneFrameToAabb(frame);
    if (sceneAabbsOverlap(rect, anchorAabb, gap)) {
      continue;
    }
    if (rectBlockedByOtherImages(rect)) {
      continue;
    }
    return frame;
  }

  return candidates[0]!;
}

/**
 * 在视口中心插入「生成中」占位，返回元素 id；失败返回 null。
 * 未传 `sceneFrame` 时若与画布已有图片/视频重叠，会沿视口中心向外寻空位（间距 {@link DESIGN_ASSISTANT_PLACEHOLDER_BESIDE_GAP_PX}）。
 */
export async function insertDesignAssistantGeneratingPlaceholder(
  api: ExcalidrawImperativeAPI,
  aspectSize: string,
  /** 传入时按画幅 + 清晰度查表得占位宽高；不传则沿用固定宽 {@link PLACEHOLDER_MAX_WIDTH}（兼容 kjgn 等旧调用） */
  resolution?: string,
  /** 传入时占位图元尺寸与中心落在此框内（如画布选中图 kjgn「应用修改」） */
  sceneFrame?: ReplaceDesignAssistantCanvasImageSceneFrame,
): Promise<string | null> {
  if (api.isDestroyed) {
    return null;
  }
  try {
    const appState = api.getAppState();
    const { x: cx, y: cy } = viewportCoordsToSceneCoords(
      {
        clientX: appState.offsetLeft + appState.width / 2,
        clientY: appState.offsetTop + appState.height / 2,
      },
      appState,
    );

    const framed = isValidReplaceSceneFrame(sceneFrame) ? sceneFrame : null;
    const { aw, ah } = parseAspectParts(aspectSize);
    let displayW: number;
    let displayH: number;
    if (framed != null) {
      displayW = Math.max(1, Math.round(framed.width));
      displayH = Math.max(1, Math.round(framed.height));
    } else if (resolution != null && resolution.trim() !== "") {
      ({ width: displayW, height: displayH } =
        computeChatGenerationPlaceholderDisplaySize(aspectSize, resolution));
    } else {
      const ratio = aw / ah;
      displayW = PLACEHOLDER_MAX_WIDTH;
      displayH = Math.max(120, Math.round(displayW / ratio));
    }

    let placeCenterX: number;
    let placeCenterY: number;
    if (framed != null) {
      placeCenterX = framed.centerX;
      placeCenterY = framed.centerY;
    } else {
      const resolved = resolveGeneratingPlaceholderSceneFrame(
        api,
        cx,
        cy,
        displayW,
        displayH,
      );
      placeCenterX = resolved.centerX;
      placeCenterY = resolved.centerY;
    }

    const now = Date.now();
    const theme = appState.theme;

    const filePack: BinaryFileData[] = [];
    for (let ph = 0; ph < DOT_PHASE_COUNT; ph++) {
      const svg = buildGeneratingCardSvg(displayW, displayH, theme, ph);
      const blob = new Blob([svg], { type: MIME_TYPES.svg });
      const file = new File([blob], `design-assistant-generating-${ph}.svg`, {
        type: MIME_TYPES.svg,
      });
      const fileId = await generateIdFromFile(file);
      const dataURL = (await getDataURL(file)) as DataURL;
      await preloadDataUrlForDraw(dataURL);
      filePack.push({
        id: fileId,
        mimeType: MIME_TYPES.svg,
        dataURL,
        created: now,
        lastRetrieved: now,
      });
    }

    api.addFiles(filePack);

    const fileIds = filePack.map((f) => f.id);
    const decoyIds: string[] = [];
    const decoys: ExcalidrawImageElement[] = [];
    for (let ph = 1; ph < DOT_PHASE_COUNT; ph++) {
      const d = newImageElement({
        type: "image",
        x: PLACEHOLDER_DECOY_OFFSCREEN_X + ph * 4,
        y: PLACEHOLDER_DECOY_OFFSCREEN_Y,
        width: 1,
        height: 1,
        fileId: fileIds[ph]!,
        status: "saved",
        customData: {
          [DESIGN_ASSISTANT_PLACEHOLDER_DECOY_MARK]: true,
        },
      });
      decoys.push(d);
      decoyIds.push(d.id);
    }

    const imageEl: ExcalidrawImageElement = newImageElement({
      type: "image",
      x: placeCenterX - displayW / 2,
      y: placeCenterY - displayH / 2,
      width: displayW,
      height: displayH,
      fileId: fileIds[0]!,
      status: "saved",
      customData: {
        [DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_MARK]: true,
      },
    });

    api.updateScene({
      elements: finalizeElementsForSceneUpdate([
        ...api.getSceneElements(),
        ...decoys,
        imageEl,
      ]),
      appState: {
        selectedElementIds: {},
        selectedGroupIds: {},
        editingGroupId: null,
        croppingElementId: null,
      },
      // 占位为短暂 UI，不写入撤销栈；用 EVENTUALLY 保持 store 快照不含占位，避免撤销后占位回显
      captureUpdate: CaptureUpdateAction.EVENTUALLY,
    });

    api.addFiles([]);

    const mainId = imageEl.id;
    const handle: PlaceholderDotSpinHandle = {
      api,
      decoyIds,
      armTimerId: null,
      intervalId: null,
    };
    placeholderDotSpinByMainId.set(mainId, handle);

    let phase = 0;
    handle.armTimerId = setTimeout(() => {
      handle.armTimerId = null;
      if (
        api.isDestroyed ||
        placeholderDotSpinByMainId.get(mainId) !== handle
      ) {
        return;
      }
      handle.intervalId = setInterval(() => {
        if (api.isDestroyed) {
          if (handle.intervalId != null) {
            clearInterval(handle.intervalId);
          }
          return;
        }
        phase = (phase + 1) % DOT_PHASE_COUNT;
        const main = api
          .getSceneElements()
          .find((e) => e.id === mainId && e.type === "image");
        if (
          !main ||
          main.type !== "image" ||
          placeholderDotSpinByMainId.get(mainId) !== handle
        ) {
          if (handle.intervalId != null) {
            clearInterval(handle.intervalId);
          }
          return;
        }
        api.mutateElement(main, { fileId: fileIds[phase]! });
      }, 400);
    }, 90);

    return mainId;
  } catch {
    return null;
  }
}

/** 图元是否为设计助手「生成中」占位（含已落库但未在轮播表内的遗留） */
export function isDesignAssistantGeneratingPlaceholderElement(
  el: ExcalidrawElement,
): boolean {
  if (el.type !== "image" || el.isDeleted) {
    return false;
  }
  if (el.customData?.[DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_MARK] === true) {
    return true;
  }
  return placeholderDotSpinByMainId.has(el.id);
}

/** 当前图元 id 是否在占位轮播表内（发送中） */
export function isDesignAssistantGeneratingPlaceholder(
  elementId: string,
): boolean {
  return placeholderDotSpinByMainId.has(elementId);
}

/** 画布生成器已成图（含仅有 dataUrl、无外链 url 的成图） */
export function isCanvasGeneratorCompletedImageElement(
  el: ExcalidrawElement,
): boolean {
  if (!isCanvasGeneratorImageElement(el)) {
    return false;
  }
  if (isDesignAssistantGeneratingPlaceholderElement(el)) {
    return false;
  }
  const mark = readDesignAssistantImageMark(el.customData);
  if (mark?.sourceImageUrl?.trim()) {
    return true;
  }
  if (
    mark?.naturalWidth != null &&
    mark?.naturalHeight != null &&
    mark?.fileId?.trim()
  ) {
    return true;
  }
  return false;
}

/** 生成器仍为占位 SVG（未成图 / 未成视频）：可随画幅切换替换占位尺寸 */
export function isCanvasGeneratorPlaceholderElement(el: {
  type: string;
  isDeleted: boolean;
  customData?: Record<string, unknown> | null;
}): boolean {
  if (!isCanvasGeneratorImageElement(el)) {
    return false;
  }
  if (readDesignAssistantImageMark(el.customData)?.canvasGeneratorKind === "video") {
    // 视频生成器成视频后会替换为 embeddable；仍为 image 图元时一律视为占位
    return true;
  }
  return !isCanvasGeneratorCompletedImageElement(el as ExcalidrawImageElement);
}

/** 画布生成器占位 / 「生成中」占位：禁止进入裁剪；生成器成图后允许裁剪 */
export function isImageCropBlockedForCanvasElement(el: {
  type: string;
  isDeleted: boolean;
  id?: string;
  customData?: Record<string, unknown> | null;
}): boolean {
  if (el.type !== "image" || el.isDeleted) {
    return false;
  }
  if (isCanvasGeneratorImageElement(el)) {
    return isCanvasGeneratorPlaceholderElement(el);
  }
  if (el.customData?.[DESIGN_ASSISTANT_GENERATING_PLACEHOLDER_MARK] === true) {
    return true;
  }
  if (el.id && placeholderDotSpinByMainId.has(el.id)) {
    return true;
  }
  return false;
}

function inferImageMimeFromBase64Payload(payload: string): string {
  if (payload.startsWith("iVBORw0KGgo")) {
    return MIME_TYPES.png;
  }
  if (payload.startsWith("/9j/")) {
    return MIME_TYPES.jpg;
  }
  if (payload.startsWith("R0lGOD")) {
    return MIME_TYPES.gif;
  }
  if (payload.startsWith("UklGR")) {
    try {
      if (atob(payload.slice(0, 24)).includes("WEBP")) {
        return MIME_TYPES.webp;
      }
    } catch {
      // ignore and fall through to default
    }
  }
  return MIME_TYPES.jpg;
}

/**
 * 将接口返回的 `dataUrl` 规范为浏览器可用的 Data URL。
 * 支持完整 `data:image/...;base64,...` 或纯 base64（优先按图片魔数推断 MIME）。
 */
export function normalizeApiImageDataUrl(raw: string): DataURL {
  const s = raw.trim().replace(/\s/g, "");
  if (!s) {
    throw new Error("empty dataUrl");
  }
  if (s.startsWith("data:")) {
    return s as DataURL;
  }
  if (/^[A-Za-z0-9+/]+=*$/.test(s) && s.length >= 32) {
    return `data:${inferImageMimeFromBase64Payload(s)};base64,${s}` as DataURL;
  }
  throw new Error("invalid dataUrl");
}

async function replaceDesignAssistantCanvasImageWithBlob(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  blob: Blob,
  assistantTitle?: string,
  sourceImageUrl?: string,
  sourceFileId?: string,
  options?: ReplaceDesignAssistantCanvasImageOptions,
): Promise<void> {
  clearDesignAssistantPlaceholderDotSpin(elementId);
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image") {
    return;
  }

  const mimeType = normalizeImageMime(blob.type || MIME_TYPES.png);
  const file = new File([blob], "design-assistant-result.png", {
    type: mimeType,
  });
  const fileId = await resolveDesignAssistantCanvasFileId(file, sourceFileId);
  const dataURL = (await getDataURL(file)) as DataURL;

  let contentBounds: ImageOpaqueContentBounds;
  try {
    contentBounds = await detectImageOpaqueContentBounds(blob);
  } catch {
    contentBounds = {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      naturalWidth: 0,
      naturalHeight: 0,
    };
  }

  const nw = contentBounds.naturalWidth;
  const nh = contentBounds.naturalHeight;
  if (!nw || !nh) {
    throw new Error("invalid dimensions");
  }

  const sceneFrame = options?.sceneFrame;
  const useSceneFrame = isValidReplaceSceneFrame(sceneFrame);
  const preserveElementFrame = options?.preserveElementFrame === true;
  const contentW = contentBounds.width;
  const contentH = contentBounds.height;
  const hasContentCrop =
    !preserveElementFrame &&
    !useSceneFrame &&
    (contentBounds.x > 0 ||
      contentBounds.y > 0 ||
      contentW < nw ||
      contentH < nh);

  let w: number;
  let h: number;
  let centerX: number;
  let centerY: number;
  if (preserveElementFrame) {
    w = Math.max(1, Math.round(el.width));
    h = Math.max(1, Math.round(el.height));
    centerX = el.x + el.width / 2;
    centerY = el.y + el.height / 2;
  } else if (useSceneFrame) {
    w = Math.max(1, Math.round(sceneFrame.width));
    h = Math.max(1, Math.round(sceneFrame.height));
    centerX = sceneFrame.centerX;
    centerY = sceneFrame.centerY;
  } else if (options?.useActualImageDimensions) {
    w = Math.max(1, Math.round(contentW));
    h = Math.max(1, Math.round(contentH));
    centerX = el.x + el.width / 2;
    centerY = el.y + el.height / 2;
  } else {
    /** 保持占位中心，按可见内容宽高比缩放至占位较长边 */
    const longEdge = Math.max(
      Math.max(1, Math.round(el.width)),
      Math.max(1, Math.round(el.height)),
    );
    const sized = elementSizeFromMediaWithLongEdge(
      contentW,
      contentH,
      longEdge,
    );
    w = sized.width;
    h = sized.height;
    centerX = el.x + el.width / 2;
    centerY = el.y + el.height / 2;
  }

  api.addFiles([
    {
      id: fileId,
      mimeType,
      dataURL,
      created: Date.now(),
      lastRetrieved: Date.now(),
    },
  ]);

  const prevCustom = stripDesignAssistantPlaceholderEphemeralCustomDataKeys(
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {},
  );
  const parsedPrevMark = readDesignAssistantImageMark(prevCustom);
  const prevTitle = parsedPrevMark?.title ?? "";
  const mergedMark: DesignAssistantImageMark = {
    title:
      typeof assistantTitle === "string" ? assistantTitle.trim() : prevTitle,
    naturalWidth: nw,
    naturalHeight: nh,
    ...pickCanvasGeneratorMarkFields(parsedPrevMark),
  };
  const sourceTrim =
    typeof sourceImageUrl === "string" ? sourceImageUrl.trim() : "";
  if (sourceTrim) {
    mergedMark.sourceImageUrl = sourceTrim;
  }
  const apiFileIdForMark =
    typeof sourceFileId === "string" ? sourceFileId.trim() : "";
  if (apiFileIdForMark) {
    mergedMark.fileId = apiFileIdForMark;
  } else if (parsedPrevMark?.fileId?.trim()) {
    mergedMark.fileId = parsedPrevMark.fileId.trim();
  } else {
    mergedMark.fileId = fileId;
  }

  api.mutateElement(el, {
    fileId,
    width: w,
    height: h,
    x: centerX - w / 2,
    y: centerY - h / 2,
    status: "saved",
    locked: false,
    crop: hasContentCrop
      ? {
          x: contentBounds.x,
          y: contentBounds.y,
          width: contentBounds.width,
          height: contentBounds.height,
          naturalWidth: nw,
          naturalHeight: nh,
        }
      : null,
    customData: {
      ...prevCustom,
      [DESIGN_ASSISTANT_IMAGE_MARK]: mergedMark,
    },
  });

  api.addFiles([]);
}

/** 用接口返回的 base64 / Data URL 替换占位图（不经外域 fetch，无 CORS）。 */
export async function replaceDesignAssistantCanvasImageFromDataUrl(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  rawDataUrl: string,
  assistantTitle?: string,
  /** 与 `dataUrl` 同源的外链（若对话同时返回 `url`），写入后 kjgn 可复用 */
  sourceImageUrl?: string,
  sourceFileId?: string,
  options?: ReplaceDesignAssistantCanvasImageOptions,
): Promise<void> {
  if (api.isDestroyed) {
    return;
  }
  const dataURL = normalizeApiImageDataUrl(rawDataUrl);
  const blob = await (await fetch(dataURL)).blob();
  await replaceDesignAssistantCanvasImageWithBlob(
    api,
    elementId,
    blob,
    assistantTitle,
    sourceImageUrl,
    sourceFileId,
    options,
  );
}

function normalizeImageMime(mime: string): BinaryFileData["mimeType"] {
  if (
    mime === MIME_TYPES.png ||
    mime === MIME_TYPES.jpg ||
    mime === MIME_TYPES.gif ||
    mime === MIME_TYPES.webp ||
    mime === MIME_TYPES.bmp ||
    mime === MIME_TYPES.ico ||
    mime === MIME_TYPES.avif ||
    mime === MIME_TYPES.jfif ||
    mime === MIME_TYPES.svg
  ) {
    return mime;
  }
  return MIME_TYPES.png;
}

/**
 * 将占位图替换为远程图片。
 * 未传 `options.sceneFrame` 时以占位中心为锚点，图元宽高为解码后的实际像素；
 * 传入 `sceneFrame` 时则固定为该外框（与对话发送后保留占位尺寸一致）。
 */
/**
 * 将「生成中」占位图元替换为可播放的外链视频（embeddable）。
 * 占位须为 {@link insertDesignAssistantGeneratingPlaceholder} 创建的图片图元。
 */
export async function replaceDesignAssistantCanvasPlaceholderWithVideoUrl(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  videoUrl: string,
  assistantTitle?: string,
  sourceFileId?: string,
  options?: ReplaceDesignAssistantCanvasImageOptions,
): Promise<void> {
  if (api.isDestroyed) {
    return;
  }
  const trimmedUrl = videoUrl.trim();
  if (!trimmedUrl) {
    throw new Error("empty videoUrl");
  }

  clearDesignAssistantPlaceholderDotSpin(elementId);
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image") {
    return;
  }

  const sceneFrame = options?.sceneFrame;
  let x: number;
  let y: number;
  let w: number;
  let h: number;
  if (isValidReplaceSceneFrame(sceneFrame)) {
    w = Math.max(1, Math.round(sceneFrame.width));
    h = Math.max(1, Math.round(sceneFrame.height));
    x = sceneFrame.centerX - w / 2;
    y = sceneFrame.centerY - h / 2;
  } else {
    w = Math.max(1, Math.round(el.width));
    h = Math.max(1, Math.round(el.height));
    x = el.x;
    y = el.y;
  }

  const centerX = x + w / 2;
  const centerY = y + h / 2;
  let finalW = w;
  let finalH = h;
  let naturalWidth: number | undefined;
  let naturalHeight: number | undefined;

  try {
    const intrinsic = await probeVideoIntrinsicSize(trimmedUrl);
    naturalWidth = intrinsic.width;
    naturalHeight = intrinsic.height;
    if (options?.useActualImageDimensions) {
      finalW = Math.max(1, Math.round(intrinsic.width));
      finalH = Math.max(1, Math.round(intrinsic.height));
    } else {
      const sized = elementSizeFromMediaWithLongEdge(
        intrinsic.width,
        intrinsic.height,
        Math.max(w, h),
      );
      finalW = sized.width;
      finalH = sized.height;
    }
  } catch {
    // 元数据不可用时保留占位尺寸
  }

  const fittedRect = sceneRectCenteredWithSize(
    centerX,
    centerY,
    finalW,
    finalH,
  );
  x = fittedRect.x;
  y = fittedRect.y;
  w = fittedRect.width;
  h = fittedRect.height;

  const prevCustom = stripDesignAssistantPlaceholderEphemeralCustomDataKeys(
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {},
  );
  const parsedPrevMark = readDesignAssistantImageMark(prevCustom);
  const prevTitle = parsedPrevMark?.title ?? "";
  const mergedMark: DesignAssistantImageMark = {
    title:
      typeof assistantTitle === "string" ? assistantTitle.trim() : prevTitle,
    sourceImageUrl: trimmedUrl,
    embedAsVideo: true,
    ...(naturalWidth != null ? { naturalWidth } : {}),
    ...(naturalHeight != null ? { naturalHeight } : {}),
    ...pickCanvasGeneratorMarkFields(parsedPrevMark),
  };
  const apiFileIdForMark =
    typeof sourceFileId === "string" ? sourceFileId.trim() : "";
  if (apiFileIdForMark) {
    mergedMark.fileId = apiFileIdForMark;
  } else if (parsedPrevMark?.fileId?.trim()) {
    mergedMark.fileId = parsedPrevMark.fileId.trim();
  }
  const embed = newEmbeddableElement({
    type: "embeddable",
    x,
    y,
    width: w,
    height: h,
    /** 播放地址写入 `customData.sourceImageUrl`；不设 `link`，避免画布默认出现外链手柄 */
    link: null,
    strokeColor: el.strokeColor,
    backgroundColor: "transparent",
    fillStyle: el.fillStyle,
    strokeWidth: 0,
    strokeStyle: el.strokeStyle,
    roughness: el.roughness,
    opacity: el.opacity,
    angle: el.angle ?? 0,
    roundness: el.roundness,
    locked: el.locked,
    frameId: el.frameId,
    customData: {
      ...prevCustom,
      [DESIGN_ASSISTANT_IMAGE_MARK]: mergedMark,
    },
  });

  const nextElements = finalizeElementsForSceneUpdate([
    ...api.getSceneElements().filter((e) => e.id !== elementId),
    embed,
  ]);

  api.updateScene({
    elements: nextElements,
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  api.addFiles([]);
}

/** 视频模型：仅用接口 `url` 将占位替换为可播放的 embeddable 视频 */
export async function replaceDesignAssistantCanvasVideoFromStream(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  videoUrl: string,
  _dataUrlRaw?: string,
  assistantTitle?: string,
  sourceFileId?: string,
  options?: ReplaceDesignAssistantCanvasImageOptions,
): Promise<void> {
  await replaceDesignAssistantCanvasPlaceholderWithVideoUrl(
    api,
    elementId,
    videoUrl,
    assistantTitle,
    sourceFileId,
    options,
  );
}

/** 按生成类型将占位替换为成图/成视频 */
export async function replaceDesignAssistantCanvasMediaFromStream(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  mediaType: ModelPreferenceTab,
  mediaUrl: string,
  dataUrlRaw?: string,
  assistantTitle?: string,
  sourceFileId?: string,
  options?: ReplaceDesignAssistantCanvasImageOptions,
): Promise<void> {
  if (mediaType === "video") {
    await replaceDesignAssistantCanvasVideoFromStream(
      api,
      elementId,
      mediaUrl,
      dataUrlRaw,
      assistantTitle,
      sourceFileId,
      options,
    );
    return;
  }
  const dataTrim = dataUrlRaw?.trim() ?? "";
  if (!dataTrim) {
    throw new Error("missing image dataUrl");
  }
  await replaceDesignAssistantCanvasImageFromDataUrl(
    api,
    elementId,
    dataTrim,
    assistantTitle,
    mediaUrl,
    sourceFileId,
    options,
  );
}

async function insertDesignAssistantImageFromBlobAtScene(
  api: ExcalidrawImperativeAPI,
  blob: Blob,
  sceneX: number,
  sceneY: number,
  assistantTitle?: string,
  sourceImageUrl?: string,
  sourceFileId?: string,
): Promise<boolean> {
  if (api.isDestroyed) {
    return false;
  }
  try {
    const mimeType = normalizeImageMime(blob.type || MIME_TYPES.png);
    const file = new File([blob], "design-assistant-image.png", {
      type: mimeType,
    });
    const fileId = await resolveDesignAssistantCanvasFileId(file, sourceFileId);
    const dataURL = (await getDataURL(file)) as DataURL;

    let nw: number;
    let nh: number;
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(blob);
      nw = bitmap.width;
      nh = bitmap.height;
      bitmap.close();
    } else {
      const htmlImg = new Image();
      await new Promise<void>((resolve, reject) => {
        htmlImg.onload = () => resolve();
        htmlImg.onerror = () => reject(new Error("image decode"));
        htmlImg.src = dataURL as string;
      });
      nw = htmlImg.naturalWidth;
      nh = htmlImg.naturalHeight;
    }
    if (!nw || !nh) {
      throw new Error("invalid dimensions");
    }

    const w = Math.max(1, Math.round(nw));
    const h = Math.max(1, Math.round(nh));

    api.addFiles([
      {
        id: fileId,
        mimeType,
        dataURL,
        created: Date.now(),
        lastRetrieved: Date.now(),
      },
    ]);

    const trimmedTitle =
      typeof assistantTitle === "string" ? assistantTitle.trim() : "";
    const trimmedSource =
      typeof sourceImageUrl === "string" ? sourceImageUrl.trim() : "";
    const trimmedApiFileId =
      typeof sourceFileId === "string" ? sourceFileId.trim() : "";
    const markFileId = trimmedApiFileId || fileId;
    const hasMark =
      trimmedTitle.length > 0 ||
      trimmedSource.length > 0 ||
      markFileId.length > 0;

    const imageEl = newImageElement({
      type: "image",
      x: sceneX - w / 2,
      y: sceneY - h / 2,
      width: w,
      height: h,
      fileId,
      status: "saved",
      ...(hasMark
        ? {
            customData: {
              [DESIGN_ASSISTANT_IMAGE_MARK]: {
                title: trimmedTitle,
                naturalWidth: nw,
                naturalHeight: nh,
                ...(trimmedSource ? { sourceImageUrl: trimmedSource } : {}),
                fileId: markFileId,
              },
            },
          }
        : {}),
    });

    api.updateScene({
      elements: finalizeElementsForSceneUpdate([
        ...api.getSceneElements(),
        imageEl,
      ]),
      appState: {
        selectedElementIds: { [imageEl.id]: true },
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });

    api.addFiles([]);
    return true;
  } catch {
    return false;
  }
}

/**
 * 在场景坐标处插入远程视频（居中，embeddable + 原生 `<video>` 播放；失败返回 false）。
 */
export async function insertDesignAssistantVideoAtScene(
  api: ExcalidrawImperativeAPI,
  videoUrl: string,
  sceneX: number,
  sceneY: number,
  assistantTitle?: string,
  sourceFileId?: string,
): Promise<boolean> {
  if (api.isDestroyed) {
    return false;
  }
  const trimmedUrl = videoUrl.trim();
  if (!trimmedUrl) {
    return false;
  }

  let w = 480;
  let h = 270;
  let naturalWidth: number | undefined;
  let naturalHeight: number | undefined;

  try {
    const intrinsic = await probeVideoIntrinsicSize(trimmedUrl);
    naturalWidth = intrinsic.width;
    naturalHeight = intrinsic.height;
    w = Math.max(1, Math.round(intrinsic.width));
    h = Math.max(1, Math.round(intrinsic.height));
  } catch {
    // 元数据不可用时使用默认 16:9 尺寸
  }

  const fittedRect = sceneRectCenteredWithSize(sceneX, sceneY, w, h);
  const trimmedTitle =
    typeof assistantTitle === "string" ? assistantTitle.trim() : "";
  const trimmedFileId =
    typeof sourceFileId === "string" ? sourceFileId.trim() : "";

  const embed = newEmbeddableElement({
    type: "embeddable",
    x: fittedRect.x,
    y: fittedRect.y,
    width: fittedRect.width,
    height: fittedRect.height,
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
      [DESIGN_ASSISTANT_IMAGE_MARK]: {
        title: trimmedTitle,
        sourceImageUrl: trimmedUrl,
        embedAsVideo: true,
        ...(naturalWidth != null ? { naturalWidth } : {}),
        ...(naturalHeight != null ? { naturalHeight } : {}),
        ...(trimmedFileId ? { fileId: trimmedFileId } : {}),
      } as DesignAssistantImageMark,
    },
  });

  api.updateScene({
    elements: finalizeElementsForSceneUpdate([
      ...api.getSceneElements(),
      embed,
    ]),
    appState: {
      selectedElementIds: { [embed.id]: true },
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  api.addFiles([]);
  return true;
}

/**
 * 使用接口 `data.dataUrl` 原文插入画布（不经外域 fetch，无 CORS；图元尺寸为解码后的实际像素）。
 */
export async function insertDesignAssistantImageFromApiDataUrlAtScene(
  api: ExcalidrawImperativeAPI,
  rawDataUrl: string,
  sceneX: number,
  sceneY: number,
  assistantTitle?: string,
  /** 与出图同源的外链（若气泡上仍有 `url`），便于 kjgn 复用 */
  sourceImageUrl?: string,
  sourceFileId?: string,
): Promise<boolean> {
  if (api.isDestroyed) {
    return false;
  }
  try {
    const dataURL = normalizeApiImageDataUrl(rawDataUrl.trim());
    const blob = await (await fetch(dataURL)).blob();
    return insertDesignAssistantImageFromBlobAtScene(
      api,
      blob,
      sceneX,
      sceneY,
      assistantTitle,
      sourceImageUrl,
      sourceFileId,
    );
  } catch {
    return false;
  }
}

export function removeDesignAssistantCanvasPlaceholder(
  api: ExcalidrawImperativeAPI | null,
  elementId: string | null,
): void {
  if (!elementId) {
    return;
  }

  const spinHandle = placeholderDotSpinByMainId.get(elementId);
  const candidateApis: ExcalidrawImperativeAPI[] = [];
  if (api && !api.isDestroyed) {
    candidateApis.push(api);
  }
  if (
    spinHandle?.api &&
    !spinHandle.api.isDestroyed &&
    !candidateApis.includes(spinHandle.api)
  ) {
    candidateApis.push(spinHandle.api);
  }

  clearDesignAssistantPlaceholderDotSpin(elementId);

  for (const candidate of candidateApis) {
    const idsToDelete = new Set<string>();
    const byId = candidate
      .getSceneElements()
      .find((e) => e.id === elementId && e.type === "image" && !e.isDeleted);
    if (byId) {
      idsToDelete.add(byId.id);
    }
    for (const el of candidate.getSceneElements()) {
      if (
        !el.isDeleted &&
        (isDesignAssistantPlaceholderDecoyElement(el) || el.id === elementId)
      ) {
        idsToDelete.add(el.id);
      }
    }
    if (idsToDelete.size === 0) {
      continue;
    }

    candidate.updateScene({
      elements: finalizeElementsForSceneUpdate(
        candidate
          .getSceneElements()
          .map((el) =>
            idsToDelete.has(el.id) ? { ...el, isDeleted: true } : el,
          ),
      ),
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    return;
  }
}
