import {
  formatV1RequestError,
  type ChatMouseLogHistoryFile,
  type ChatStreamNewApiDataType,
  type ChatStreamNewUserQuoteMdItem,
} from "../../api/v1";
import { isV1UnauthorizedRedirectError } from "../app/v1Unauthorized";
import { type ModelPreferenceTab } from "../app/hbTemplateDictionaries";

import type { ChatTurnModelMeta } from "./chatTurnModelMeta";
import { designAssistantCanvasStacking } from "./imageAdjustPanel";

import type { CSSProperties, FC } from "react";

/** 历史详情无成片文件时的展示文案（非接口 `message`；实时对话失败走 {@link resolveChatApiErrorMessage}） */
export const GENERATION_FAILURE_MESSAGE = "生成失败";

export type GeneratedOutputType = ModelPreferenceTab | "markdown";

export function outputTypeFromChatStreamNewApiType(
  type: ChatStreamNewApiDataType,
): GeneratedOutputType {
  switch (type) {
    case 1:
      return "image";
    case 2:
      return "video";
    case 3:
      return "markdown";
    default:
      throw new Error(`Unsupported stream/new type: ${type}`);
  }
}

/** 接口异常且无 `message` 时的统一兜底文案 */
const CHAT_API_BUSY_FALLBACK_MESSAGE = "当前访问人数过多、请稍后重试";

/** `stream/new` 网关超时等场景的用户提示 */
const GENERATION_STREAM_TIMEOUT_MESSAGE = "请求超时、请稍后重试";

const GENERATION_STREAM_TIMEOUT_HTTP_STATUSES = new Set([408, 502, 503, 504]);
const GENERATION_STREAM_TIMEOUT_ERROR_PATTERN =
  /504|502|503|408|gateway timeout/i;

/** 接口异常展示：`message` 有值则原样使用，否则 {@link CHAT_API_BUSY_FALLBACK_MESSAGE} */
export function resolveChatApiErrorMessage(
  message: string | undefined | null,
): string {
  const trimmed = typeof message === "string" ? message.trim() : "";
  return trimmed || CHAT_API_BUSY_FALLBACK_MESSAGE;
}

/** `stream/new` 失败时的用户文案（HTTP 非 2xx / 解析异常 / fetch 失败） */
export function resolveGenerationStreamNewFailureMessage(
  options: {
    httpStatus?: number;
    apiMessage?: string | null;
    error?: unknown;
  } = {},
): string {
  const { httpStatus, apiMessage, error } = options;

  if (
    (httpStatus !== undefined &&
      GENERATION_STREAM_TIMEOUT_HTTP_STATUSES.has(httpStatus)) ||
    (error instanceof Error &&
      GENERATION_STREAM_TIMEOUT_ERROR_PATTERN.test(error.message))
  ) {
    return GENERATION_STREAM_TIMEOUT_MESSAGE;
  }

  if (apiMessage !== undefined) {
    return resolveChatApiErrorMessage(apiMessage);
  }

  if (error !== undefined) {
    if (isV1UnauthorizedRedirectError(error)) {
      return "";
    }
    return formatV1RequestError(error);
  }

  return CHAT_API_BUSY_FALLBACK_MESSAGE;
}

/**
 * 画布「生成中」占位仍固定按 2K 长边 + 当前画幅比例计算，不跟随视频清晰度档位变化。
 */
export const CHAT_VIDEO_PLACEHOLDER_RESOLUTION = "2K";

/**
 * 对话出图：画幅 + 清晰度 → 画布占位矩形像素尺寸（场景坐标与像素 1:1，与接口成片尺寸对齐）。
 */
const CHAT_GENERATION_PLACEHOLDER_SIZE_PX: Record<
  string,
  { width: number; height: number }
> = {
  "1:1_2K": { width: 2048, height: 2048 },
  "1:1_4K": { width: 2816, height: 2816 },
  "16:9_2K": { width: 2048, height: 1152 },
  "16:9_4K": { width: 3840, height: 2160 },
  "9:16_2K": { width: 1152, height: 2048 },
  "9:16_4K": { width: 2160, height: 3840 },
  "4:3_2K": { width: 2048, height: 1536 },
  "4:3_4K": { width: 3264, height: 2448 },
  "3:4_2K": { width: 1536, height: 2048 },
  "3:4_4K": { width: 2448, height: 3264 },
  "9:21_2K": { width: 1152, height: 2688 },
  "9:21_4K": { width: 1728, height: 3840 },
  "21:9_2K": { width: 2688, height: 1152 },
  "21:9_4K": { width: 3840, height: 1728 },
  /** auto 画幅：生成中占位默认尺寸（成图按接口返回实际像素比替换） */
  auto_2K: { width: 1536, height: 2048 },
  auto_4K: { width: 2448, height: 3264 },
};

/** 由 {@link CHAT_GENERATION_PLACEHOLDER_SIZE_PX} 表项推导的固定画幅（不含 `auto`） */
const CHAT_GENERATION_ASPECT_SIZE_KEYS = [
  ...new Set(
    Object.keys(CHAT_GENERATION_PLACEHOLDER_SIZE_PX)
      .filter((key) => !key.startsWith("auto_"))
      .map((key) => key.slice(0, key.lastIndexOf("_"))),
  ),
];

export function isAutoAspectSize(size: string): boolean {
  return size.trim().toLowerCase() === "auto";
}

/**
 * 由出图画幅 `size`（如 `16:9`、`3:4`、`auto`）与清晰度（如 `2K`、`4K`）查表得到占位矩形宽高。
 * `auto` 仅用清晰度决定占位默认尺寸；未命中表项时退回 `3:4_2K`。
 */
export function computeChatGenerationPlaceholderDisplaySize(
  size: string,
  resolution: string,
): { width: number; height: number } {
  const resKey = resolution.trim().toUpperCase();
  if (isAutoAspectSize(size)) {
    return (
      CHAT_GENERATION_PLACEHOLDER_SIZE_PX[`auto_${resKey}`] ??
      CHAT_GENERATION_PLACEHOLDER_SIZE_PX.auto_2K!
    );
  }
  const m = /^(\d+)\s*:\s*(\d+)$/.exec(size.trim());
  const aspect =
    m != null && Number(m[1]) > 0 && Number(m[2]) > 0
      ? `${m[1]}:${m[2]}`
      : "3:4";
  const key = `${aspect}_${resKey}`;
  return (
    CHAT_GENERATION_PLACEHOLDER_SIZE_PX[key] ??
    CHAT_GENERATION_PLACEHOLDER_SIZE_PX["3:4_2K"]!
  );
}

// --- 设计助手对话 UI 状态（接口类型见 `api/v1.ts`） ---

/** 用户气泡内一段纯文本、参考图胶囊或 MD 胶囊 */
export type UserMessageSegment =
  | { type: "text"; text: string }
  | {
      type: "chip";
      viewPath: string;
      fileName: string;
      fileId?: string;
      canvasElementId?: string;
      mediaType?: "image" | "video";
    }
  | {
      type: "mdChip";
      mdName: string;
      mdTxt: string;
      canvasElementId?: string;
    };

/**
 * 由输入区片段生成发往接口的 `question`：仅拼接纯文本段。
 * 附件在 `image` / `video` / `user_upload_file_ids`；MD 在 `user_quote_md`。
 */
export function buildQuestionPlainTextFromSegments(
  segments: readonly UserMessageSegment[],
): string {
  return segments
    .filter((s): s is { type: "text"; text: string } => s.type === "text")
    .map((s) => s.text)
    .join("");
}

/**
 * 将历史详情还原为 `UserMessageSegment[]`（与输入区一致）：
 * 附件胶囊 → MD 胶囊（若有）→ `question` 纯文字。
 */
export function buildUserMessageSegmentsFromHistoryQuestion(
  question: string,
  uploadFiles: readonly ChatMouseLogHistoryFile[],
  userQuoteMd?: readonly ChatStreamNewUserQuoteMdItem[],
): UserMessageSegment[] {
  const segments: UserMessageSegment[] = [];
  for (const file of uploadFiles) {
    const viewPath = file.viewPath?.trim() ?? "";
    if (!viewPath) {
      continue;
    }
    segments.push({
      type: "chip",
      viewPath,
      fileName: file.originalFilename || "image",
      fileId: file.fileId,
      mediaType: file.mimeType.toLowerCase().startsWith("video/")
        ? "video"
        : "image",
    });
  }

  const mdItem = userQuoteMd?.[0];
  if (mdItem && (mdItem.md_name.trim() || mdItem.md_txt.trim())) {
    segments.push({
      type: "mdChip",
      mdName: mdItem.md_name.trim() || "MD文档",
      mdTxt: mdItem.md_txt,
    });
  }

  const text = question.trim();
  if (text) {
    segments.push({ type: "text", text });
  }

  return segments;
}

/** 将 wbfh / new 两路结果归一化后的中间态（供 UI 合并渲染） */
export type WbfhPayload =
  | {
      ok: true;
      dateLabel: string;
      text01: string;
      text02: string;
      text03: string;
    }
  | { ok: false; message: string };

export type NewStreamPayload =
  | {
      ok: true;
      /** 接口 `data.url`；对话框内图片展示 */
      imageUrl: string;
      outputType: GeneratedOutputType;
      modelLabel: string;
      skillsType?: number | null;
      /** 接口 `data.dataUrl`；拖入画布与占位替换 */
      apiDataUrl?: string;
      fileId?: string;
    }
  | { ok: false; message: string };

export type AssistantViewState =
  | { phase: "typing" }
  | {
      phase: "error";
      error: string;
      dateLabel?: string;
      text01?: string;
    }
  | { phase: "await_image"; dateLabel: string; text01: string }
  | {
      phase: "complete";
      dateLabel: string;
      text01: string;
      modelLabel: string;
      text02?: string;
      /** 外链 `url` 或历史 `viewPath` 等；按 `outputType` 展示 */
      imageUrl: string;
      outputType: GeneratedOutputType;
      /** `stream/new` 的 `data.dataUrl`；拖画布用，历史详情等可无 */
      apiDataUrl?: string;
      fileId?: string;
      text03: string;
    };

export type ChatTurn = {
  id: string;
  user: UserMessageSegment[];
  assistant: AssistantViewState;
  /** 发送时的生成类型（与请求体 `type` 一致） */
  mediaType: ModelPreferenceTab;
  /** 发送时的画幅，用于骨架屏比例 */
  imageAspect: string;
  /** 模型行参数展示：脚本 skillsType=3 时隐藏 */
  modelMeta?: ChatTurnModelMeta;
};

/** 画布成图标题：来自 wbfh 响应 `data.text02` */
export function buildAssistantView(
  wbfhPayload: WbfhPayload | null,
  newStreamPayload: NewStreamPayload | null,
): AssistantViewState {
  if (wbfhPayload && !wbfhPayload.ok) {
    return { phase: "error", error: wbfhPayload.message };
  }
  if (!wbfhPayload?.ok) {
    return { phase: "typing" };
  }
  if (newStreamPayload && !newStreamPayload.ok) {
    return {
      phase: "error",
      error: newStreamPayload.message,
      dateLabel: wbfhPayload.dateLabel,
      text01: wbfhPayload.text01,
    };
  }
  if (!newStreamPayload) {
    return {
      phase: "await_image",
      dateLabel: wbfhPayload.dateLabel,
      text01: wbfhPayload.text01,
    };
  }
  return {
    phase: "complete",
    dateLabel: wbfhPayload.dateLabel,
    text01: wbfhPayload.text01,
    modelLabel: newStreamPayload.modelLabel,
    text02: wbfhPayload.text02.trim() || undefined,
    imageUrl: newStreamPayload.imageUrl,
    outputType: newStreamPayload.outputType,
    apiDataUrl: newStreamPayload.apiDataUrl,
    fileId: newStreamPayload.fileId,
    text03: wbfhPayload.text03,
  };
}

// --- 画布设计助手：选中图片 kjgn 工具栏（高清 / 扩图 / 编辑文字等）---

/** 画布 kjgn 工具栏项：接口 `id` / `question`、展示文案、处理中遮罩提示 */
export type KjgnToolbarActionConfig = {
  id: string;
  question: string;
  label: string;
  /** 请求进行中覆盖在图片上的提示文案 */
  busyMessage?: string;
  Icon: FC;
  /** 为 true 时不调用 kjgn，仅打开画布内置图片裁剪 */
  nativeCropOnly?: boolean;
};

/** 高清放大档位 */
export const HD_UPSCALE_PRESETS = ["2k", "4k"] as const;

export type HdUpscalePresetKey = typeof HD_UPSCALE_PRESETS[number];

/**
 * 由图片实际像素宽高比匹配 {@link CHAT_GENERATION_PLACEHOLDER_SIZE_PX} 中最接近的固定画幅。
 */
function resolveClosestChatGenerationAspectSize(
  naturalWidth: number,
  naturalHeight: number,
): string {
  const w = Math.max(1, Math.round(naturalWidth));
  const h = Math.max(1, Math.round(naturalHeight));
  const ratio = w / h;
  let best = "3:4";
  let bestDelta = Infinity;
  for (const key of CHAT_GENERATION_ASPECT_SIZE_KEYS) {
    const colon = key.indexOf(":");
    if (colon < 1) {
      continue;
    }
    const aw = Number(key.slice(0, colon));
    const ah = Number(key.slice(colon + 1));
    if (!Number.isFinite(aw) || !Number.isFinite(ah) || aw <= 0 || ah <= 0) {
      continue;
    }
    const delta = Math.abs(Math.log(ratio) - Math.log(aw / ah));
    if (delta < bestDelta) {
      bestDelta = delta;
      best = key;
    }
  }
  return best;
}

/**
 * 高清放大占位尺寸：先按源图实际像素比匹配画幅，再按 2k/4k 查表（与对话出图占位一致）。
 */
export function computeHdUpscalePlaceholderDisplaySize(
  naturalWidth: number,
  naturalHeight: number,
  preset: HdUpscalePresetKey,
): { width: number; height: number } {
  const aspectSize = resolveClosestChatGenerationAspectSize(
    naturalWidth,
    naturalHeight,
  );
  return computeChatGenerationPlaceholderDisplaySize(
    aspectSize,
    preset.trim().toUpperCase(),
  );
}

/** 扩图条：输出画幅（与参考稿一致） */
export const EXPAND_IMAGE_ASPECT_OPTIONS = [
  "1:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
] as const;

export type ExpandImageAspectKey = typeof EXPAND_IMAGE_ASPECT_OPTIONS[number];

/** 解析扩图画幅「宽:高」为宽高比（宽 / 高），非法时退回 1 */
export function parseExpandAspectRatioWidthOverHeight(
  key: ExpandImageAspectKey,
): number {
  const parts = key.split(":");
  if (parts.length !== 2) {
    return 1;
  }
  const w = Number(parts[0]);
  const h = Number(parts[1]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return 1;
  }
  return w / h;
}

/**
 * 在保持目标画幅的前提下，求「包住当前图片」的最小外接框尺寸（视口或场景像素均可，比例一致即可）。
 * 画幅居中叠在原图上：左右或上下留白为扩图区。
 */
export function computeExpandTargetFrameSizeContainingImage(
  imageWidth: number,
  imageHeight: number,
  targetAspectWidthOverHeight: number,
): { frameW: number; frameH: number } {
  const iw = Math.max(1, imageWidth);
  const ih = Math.max(1, imageHeight);
  const A = iw / ih;
  const R = Math.max(
    1e-6,
    Number.isFinite(targetAspectWidthOverHeight)
      ? targetAspectWidthOverHeight
      : 1,
  );
  if (A >= R) {
    return { frameW: iw, frameH: iw / R };
  }
  return { frameW: ih * R, frameH: ih };
}

/** 扩图画幅 SVG 与 `DesignAssistantCanvasImageLabels.scss` 中比例线样式选择器一致 */
export const EXPAND_ASPECT_SHAPE_CLASS =
  "design-assistant-canvas-image-labels__expand-aspect-shape";

/** kjgn 扩图：`POST /api/v1/chat/stream/kjgn` 的 `id` */
export const KJGN_EXPAND_IMAGE_ID = "5";

/** kjgn 扩图：`question` 与接口约定一致 */
export const KJGN_EXPAND_IMAGE_QUESTION = "扩图";

/** 扩图请求期间：盖在目标画幅九宫格遮罩上的提示 */
export const KJGN_EXPAND_IMAGE_PROGRESS_OVERLAY_MESSAGE = "智能扩图中...";

/** 档位 / 格式下拉 portal：须高于扩图预览与 layerUI，低于设计助手侧栏挂载点 */
export function flowMenuPortalFixedStyle(box: {
  left: number;
  top: number;
}): CSSProperties {
  return {
    position: "fixed",
    left: box.left,
    top: box.top,
    transform: "translateX(-50%)",
    zIndex: designAssistantCanvasStacking.toolbarHoverFlyout,
  };
}

/** kjgn「编辑文字」Group2 仅内存缓存（F5 / 整页刷新后清空），键为图元 id */
export type KjgnEditTextGroup2SessionRow = { position: string; text: string };

/** 接口成功但无条目时的提示（与缓存命中空结果共用） */
export const KJGN_EDIT_TEXT_EMPTY_RESULT_TOAST = "本图未识别到可编辑文字";

/** 「应用修改」kjgn 请求体 `id`（与工具栏 1–3 区分） */
export const KJGN_APPLY_EDIT_TEXT_ID = "4";

/** 应用修改出图写入画布的默认名称（`customData` 标题） */
export const KJGN_APPLY_EDIT_RESULT_IMAGE_TITLE = "image";
