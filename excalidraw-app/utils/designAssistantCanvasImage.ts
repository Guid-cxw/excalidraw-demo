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

import type {
  ExcalidrawElement,
  ExcalidrawImageElement,
} from "@excalidraw/element/types";
import type {
  BinaryFileData,
  DataURL,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  computeChatGenerationPlaceholderDisplaySize,
  type ModelPreferenceTab,
} from "../components/design-assistant/lib/generationOptions";
/** 写入图片 `customData`，供画布上「设计助手」来源图标签识别 */
export const DESIGN_ASSISTANT_IMAGE_MARK = "designAssistantImage" as const;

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
};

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
  return {
    title,
    ...(sourceImageUrl ? { sourceImageUrl } : {}),
    ...(fileId ? { fileId } : {}),
    ...(naturalWidth != null ? { naturalWidth } : {}),
    ...(naturalHeight != null ? { naturalHeight } : {}),
    ...(mark.embedAsVideo === true ? { embedAsVideo: true } : {}),
    ...(durationSeconds != null ? { durationSeconds } : {}),
  };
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
function resolveGeneratingPlaceholderSceneFrame(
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

/**
 * `newImageElement` 等构造默认 `index: null`。`updateScene` 会把数组原样交给 `Scene.replaceAllElements`，
 * 后者在校验阶段（早于 `syncInvalidIndices`）会报 fractional index 被破坏。
 * 合并后再用与 Store 相同的逻辑分配 index，避免控制台报错及潜在顺序问题。
 */
function finalizeElementsForSceneUpdate(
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

function readAssistantNaturalSizeFromElement(
  el: ExcalidrawElement,
): { w: number; h: number } | null {
  if (el.type !== "image" || el.isDeleted || !el.customData) {
    return null;
  }
  const raw = el.customData[DESIGN_ASSISTANT_IMAGE_MARK];
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const nwRaw = (raw as DesignAssistantImageMark).naturalWidth;
  const nhRaw = (raw as DesignAssistantImageMark).naturalHeight;
  const w =
    typeof nwRaw === "number" && Number.isFinite(nwRaw) && nwRaw > 0
      ? Math.round(nwRaw)
      : null;
  const h =
    typeof nhRaw === "number" && Number.isFinite(nhRaw) && nhRaw > 0
      ? Math.round(nhRaw)
      : null;
  if (w == null || h == null) {
    return null;
  }
  return { w, h };
}

/**
 * 画布「生成中」占位及对话内骨架的宽高比。
 * 工具栏上传等会写入 {@link DESIGN_ASSISTANT_IMAGE_MARK} 的 `naturalWidth` / `naturalHeight`；
 * 若画布上仅有一张此类图，或当前选区里有一张，则用其像素比 `W:H`；否则用 `fallbackAspect`（如出图画幅）。
 */
export function resolveDesignAssistantPlaceholderAspectFromCanvas(
  api: ExcalidrawImperativeAPI | null,
  fallbackAspect: string,
): string {
  if (!api || api.isDestroyed) {
    return fallbackAspect;
  }

  const elements = api.getSceneElements();
  const withNatural: { id: string; w: number; h: number }[] = [];
  for (const el of elements) {
    if (el.type !== "image" || el.isDeleted) {
      continue;
    }
    const sz = readAssistantNaturalSizeFromElement(el);
    if (sz) {
      withNatural.push({ id: el.id, w: sz.w, h: sz.h });
    }
  }
  if (withNatural.length === 0) {
    return fallbackAspect;
  }
  if (withNatural.length === 1) {
    const only = withNatural[0]!;
    return `${only.w}:${only.h}`;
  }

  const selectedIds = api.getAppState().selectedElementIds;
  for (const id of Object.keys(selectedIds)) {
    const hit = withNatural.find((x) => x.id === id);
    if (hit) {
      return `${hit.w}:${hit.h}`;
    }
  }

  return fallbackAspect;
}

/**
 * 设计助手画布「生成中」占位 SVG：柔和卡片、静态高光条、文案 + 三点（相位用于多帧轮换动画）。
 */
function buildGeneratingCardSvg(
  aw: number,
  ah: number,
  theme: typeof THEME[keyof typeof THEME],
  dotPhase: number,
): string {
  const vw = 600;
  const vh = Math.round((600 * ah) / aw);
  const isDark = theme === THEME.DARK;
  const m = Math.min(vw, vh);
  const rx = Math.min(38, Math.max(20, Math.round(m * 0.06)));
  const cx = vw / 2;
  const cy = vh / 2;

  const bg0 = isDark ? "#2e313a" : "#f8f9fd";
  const bg1 = isDark ? "#252830" : "#eceff8";
  const ink = isDark ? "#e8ebf4" : "#374151";
  const dotFill = isDark ? "#9aa3b8" : "#64748b";
  const border = isDark ? "rgba(255,255,255,0.08)" : "rgba(71,85,105,0.14)";
  const sheen0 = isDark ? "0.1" : "0.14";
  const sheen1 = isDark ? "0.04" : "0.06";

  const fs = Math.max(23, Math.round(m * 0.066));
  const textY = cy - Math.round(m * 0.038);
  const dotsY = cy + Math.round(m * 0.078);
  const dotR = Math.max(4, m * 0.015);
  const dotGap = dotR * 3.15;

  const font =
    "system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif";

  const p = ((dotPhase % DOT_PHASE_COUNT) + DOT_PHASE_COUNT) % DOT_PHASE_COUNT;
  const hi = 0.92;
  const mid = 0.52;
  const lo = 0.3;
  const dotOpacities: [number, number, number][] = [
    [hi, mid, lo],
    [mid, hi, lo],
    [lo, mid, hi],
  ];
  const [o0, o1, o2] = dotOpacities[p]!;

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
<rect width="${vw}" height="${vh}" rx="${rx}" ry="${rx}" fill="url(#dcbG)"/>
<rect width="${vw}" height="${vh}" rx="${rx}" ry="${rx}" fill="url(#dcbS)"/>
<rect width="${vw}" height="${vh}" rx="${rx}" ry="${rx}" fill="none" stroke="${border}" stroke-width="1"/>
<text x="${cx}" y="${textY}" text-anchor="middle" dominant-baseline="middle" fill="${ink}" font-family="${font}" font-size="${fs}" font-weight="500" letter-spacing="0.1em">生成中</text>
<g transform="translate(${cx},${dotsY})">
  <circle cx="${-dotGap}" cy="0" r="${dotR}" fill="${dotFill}" opacity="${o0}"/>
  <circle cx="0" cy="0" r="${dotR}" fill="${dotFill}" opacity="${o1}"/>
  <circle cx="${dotGap}" cy="0" r="${dotR}" fill="${dotFill}" opacity="${o2}"/>
</g>
</svg>`;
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
  /** 传入时按对话清晰度缩放占位长边；不传则沿用固定宽 {@link PLACEHOLDER_MAX_WIDTH}（兼容 kjgn 等旧调用） */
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
      const svg = buildGeneratingCardSvg(aw, ah, theme, ph);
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
    const offX = cx - 14_000;
    const decoyIds: string[] = [];
    const decoys: ExcalidrawImageElement[] = [];
    for (let ph = 1; ph < DOT_PHASE_COUNT; ph++) {
      const d = newImageElement({
        type: "image",
        x: offX + ph * 4,
        y: cy,
        width: 1,
        height: 1,
        fileId: fileIds[ph]!,
        status: "saved",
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
    });

    api.updateScene({
      elements: finalizeElementsForSceneUpdate([
        ...api.getSceneElements(),
        ...decoys,
        imageEl,
      ]),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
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

/** 当前图元是否为设计助手「生成中」占位（仍在占位轮播表内；替换或 remove 后即非占位） */
export function isDesignAssistantGeneratingPlaceholder(
  elementId: string,
): boolean {
  return placeholderDotSpinByMainId.has(elementId);
}

/**
 * 将接口返回的 `dataUrl` 规范为浏览器可用的 Data URL。
 * 支持完整 `data:image/...;base64,...` 或纯 base64（按 JPEG 包装）。
 */
/** `dataUrl` 是否为视频（非封面图） */
export function isApiVideoDataUrl(raw: string): boolean {
  const s = raw.trim();
  return /^data:video\//i.test(s);
}

export function normalizeApiImageDataUrl(raw: string): DataURL {
  const s = raw.trim().replace(/\s/g, "");
  if (!s) {
    throw new Error("empty dataUrl");
  }
  if (s.startsWith("data:")) {
    return s as DataURL;
  }
  if (/^[A-Za-z0-9+/]+=*$/.test(s) && s.length >= 32) {
    return `data:${MIME_TYPES.jpg};base64,${s}` as DataURL;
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
  const fileId = await generateIdFromFile(file);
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
  const contentW = contentBounds.width;
  const contentH = contentBounds.height;
  const hasContentCrop =
    !useSceneFrame &&
    (contentBounds.x > 0 ||
      contentBounds.y > 0 ||
      contentW < nw ||
      contentH < nh);

  let w: number;
  let h: number;
  let centerX: number;
  let centerY: number;
  if (useSceneFrame) {
    w = Math.max(1, Math.round(sceneFrame.width));
    h = Math.max(1, Math.round(sceneFrame.height));
    centerX = sceneFrame.centerX;
    centerY = sceneFrame.centerY;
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

  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
  const prevMark = prevCustom[DESIGN_ASSISTANT_IMAGE_MARK];
  let prevTitle = "";
  if (
    prevMark &&
    typeof prevMark === "object" &&
    typeof (prevMark as DesignAssistantImageMark).title === "string"
  ) {
    prevTitle = (prevMark as DesignAssistantImageMark).title;
  }
  const mergedMark: DesignAssistantImageMark = {
    title:
      typeof assistantTitle === "string" ? assistantTitle.trim() : prevTitle,
    naturalWidth: nw,
    naturalHeight: nh,
  };
  const sourceTrim =
    typeof sourceImageUrl === "string" ? sourceImageUrl.trim() : "";
  if (sourceTrim) {
    mergedMark.sourceImageUrl = sourceTrim;
  }
  const fileIdTrim =
    typeof sourceFileId === "string" ? sourceFileId.trim() : "";
  if (fileIdTrim) {
    mergedMark.fileId = fileIdTrim;
  } else if (
    prevMark &&
    typeof prevMark === "object" &&
    typeof (prevMark as DesignAssistantImageMark).fileId === "string"
  ) {
    const prevFid = (prevMark as DesignAssistantImageMark).fileId?.trim();
    if (prevFid) {
      mergedMark.fileId = prevFid;
    }
  }

  api.mutateElement(el, {
    fileId,
    width: w,
    height: h,
    x: centerX - w / 2,
    y: centerY - h / 2,
    status: "saved",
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
    const sized = elementSizeFromMediaWithLongEdge(
      intrinsic.width,
      intrinsic.height,
      Math.max(w, h),
    );
    finalW = sized.width;
    finalH = sized.height;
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

  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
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
      [DESIGN_ASSISTANT_IMAGE_MARK]: {
        title: typeof assistantTitle === "string" ? assistantTitle.trim() : "",
        sourceImageUrl: trimmedUrl,
        embedAsVideo: true,
        ...(naturalWidth != null ? { naturalWidth } : {}),
        ...(naturalHeight != null ? { naturalHeight } : {}),
        ...(typeof sourceFileId === "string" && sourceFileId.trim()
          ? { fileId: sourceFileId.trim() }
          : {}),
      } as DesignAssistantImageMark,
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

export async function replaceDesignAssistantCanvasImageFromUrl(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  imageUrl: string,
  assistantTitle?: string,
  sourceFileId?: string,
  options?: ReplaceDesignAssistantCanvasImageOptions,
): Promise<void> {
  if (api.isDestroyed) {
    return;
  }
  const res = await fetch(imageUrl, { mode: "cors" });
  if (!res.ok) {
    throw new Error(String(res.status));
  }
  const blob = await res.blob();
  await replaceDesignAssistantCanvasImageWithBlob(
    api,
    elementId,
    blob,
    assistantTitle,
    imageUrl,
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
    const fileId = await generateIdFromFile(file);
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
    const hasMark =
      trimmedTitle.length > 0 ||
      trimmedSource.length > 0 ||
      trimmedApiFileId.length > 0;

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
                ...(trimmedApiFileId ? { fileId: trimmedApiFileId } : {}),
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
 * 在场景坐标处插入远程图片（居中，图元宽高为解码后的实际像素，失败返回 false）。
 * 用于设计助手对话内长按拖拽到画布（仅外链 `url` 时）。
 */
export async function insertDesignAssistantImageFromUrlAtScene(
  api: ExcalidrawImperativeAPI,
  imageUrl: string,
  sceneX: number,
  sceneY: number,
  assistantTitle?: string,
  sourceFileId?: string,
): Promise<boolean> {
  if (api.isDestroyed) {
    return false;
  }
  try {
    const res = await fetch(imageUrl, { mode: "cors" });
    if (!res.ok) {
      throw new Error(String(res.status));
    }
    const blob = await res.blob();
    return insertDesignAssistantImageFromBlobAtScene(
      api,
      blob,
      sceneX,
      sceneY,
      assistantTitle,
      imageUrl,
      sourceFileId,
    );
  } catch {
    return false;
  }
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
  api: ExcalidrawImperativeAPI,
  elementId: string | null,
): void {
  if (!elementId || api.isDestroyed) {
    return;
  }
  clearDesignAssistantPlaceholderDotSpin(elementId);
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && e.type === "image");
  if (!el) {
    return;
  }
  api.mutateElement(el, { isDeleted: true });
}
