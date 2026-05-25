import type { CSSProperties, FC } from "react";
import type {
  ChatMouseLogHistoryFile,
  ChatPanelGenerationOptions,
  KjgnEditTextEntry,
} from "../../../api/v1";

export type ChatImageSkillModel = "sd" | "sd5.0" | "img2";

type ChatVideoSkillModel =
  | "Doubao-Seedance-2.0"
  | "Doubao-Seedance-1.5-pro";

/** 模型偏好 / 出图请求 `model` 字段可选值 */
export type ChatSkillModel = ChatImageSkillModel | ChatVideoSkillModel;

/** 出图画幅，与接口 `size` 字段对应 */
export const CHAT_ASPECT_RATIO_OPTIONS: readonly {
  value: string;
  label: string;
}[] = [
  { value: "auto", label: "自动" },
  { value: "1:1", label: "1:1" },
  { value: "4:3", label: "4:3" },
  { value: "3:4", label: "3:4" },
  { value: "16:9", label: "16:9" },
  { value: "9:16", label: "9:16" },
  { value: "21:9", label: "21:9" },
];

/** 出图清晰度，与接口 `resolution` 字段对应（仅图像模型） */
export const CHAT_RESOLUTION_OPTIONS: readonly {
  value: string;
  label: string;
  description: string;
}[] = [
  {
    value: "2K",
    label: "2K",
    description: "默认高清，兼顾质量和速度",
  },
  {
    value: "4K",
    label: "4K",
    description: "超高清，耗时更长，部分画幅会使用最大安全尺寸",
  },
];

/** 出视频时长，与接口 `time` 字段对应（仅视频模型）；`value` 与 `label` 一一捆绑 */
export const CHAT_DURATION_OPTIONS: readonly {
  value: number;
  label: string;
  description: string;
}[] = [
  {
    value: 5,
    label: "5秒",
    description: "默认时长，短视频生成更快",
  },
  {
    value: 10,
    label: "10秒",
    description: "兼顾内容与速度",
  },
];

type ChatModelPreferenceSkill = {
  value: ChatSkillModel;
  title: string;
  description: string;
};

export const CHAT_IMAGE_SKILLS: readonly ChatModelPreferenceSkill[] = [
  {
    value: "sd",
    title: "seedream4.5",
    description: "Seedream 4.5 高质量图像生成与编辑。",
  },
  {
    value: "sd5.0",
    title: "seedream5.0",
    description: "豆包超强图像创作模型,海量世界知识、可与seedance2.0配合使用。",
  },
  {
    value: "img2",
    title: "GPT-Image-2",
    description: "通用 GPT Image 2 图片生成与参考图编辑。",
  },
];

/** 视频模型（与 {@link CHAT_IMAGE_SKILLS} 共用请求体 `model` 字段） */
export const CHAT_VIDEO_SKILLS: readonly ChatModelPreferenceSkill[] = [
  {
    value: "Doubao-Seedance-1.5-pro",
    title: "Doubao-Seedance-1.5-pro",
    description: "全球领先的视频生成模型，可生成音画高精同步的视频内容。",
  },
  {
    value: "Doubao-Seedance-2.0",
    title: "Doubao-Seedance-2.0",
    description: "豆包最强多模态创作视频模型，音视图文均可参考",
  },
];

/** 模型分区 / 接口 `type` 字段：`image` 图像，`video` 视频 */
export type ModelPreferenceTab = "image" | "video";

export const CHAT_MODEL_PREFERENCE_SECTIONS: readonly {
  /** 与请求体 `type`、模型偏好弹层分区一致 */
  type: ModelPreferenceTab;
  label: string;
  skills: readonly ChatModelPreferenceSkill[];
}[] = [
  { type: "image", label: "图像", skills: CHAT_IMAGE_SKILLS },
  { type: "video", label: "视频", skills: CHAT_VIDEO_SKILLS },
];

export const ALL_CHAT_MODEL_PREFERENCE_SKILLS: readonly ChatModelPreferenceSkill[] =
  CHAT_MODEL_PREFERENCE_SECTIONS.flatMap((section) => section.skills);

/** 当前 `model` 所属分区展示名：「图像」或「视频」 */
export function modelPreferenceKindLabel(
  model: ChatSkillModel,
): string | undefined {
  return CHAT_MODEL_PREFERENCE_SECTIONS.find((section) =>
    section.skills.some((skill) => skill.value === model),
  )?.label;
}

export function mediaTypeForSkillModel(
  model: ChatSkillModel,
): ModelPreferenceTab {
  return CHAT_VIDEO_SKILLS.some((skill) => skill.value === model)
    ? "video"
    : "image";
}

/** 输入框内联参考图上限：图像模型 */
const COMPOSER_MAX_INLINE_IMAGE_CHIPS_IMAGE = 3;

/** 输入框内联参考图上限：视频模型 */
const COMPOSER_MAX_INLINE_IMAGE_CHIPS_VIDEO = 1;

export function composerMaxInlineImageChips(
  mediaType: ModelPreferenceTab,
): number {
  return mediaType === "video"
    ? COMPOSER_MAX_INLINE_IMAGE_CHIPS_VIDEO
    : COMPOSER_MAX_INLINE_IMAGE_CHIPS_IMAGE;
}

/** 生成失败（无成片 / 历史无文件） */
export function generationMediaFailureMessage(
  mediaType: ModelPreferenceTab,
): string {
  return mediaType === "video" ? "生成视频失败" : "生成图片失败";
}

/** 接口异常且无 `message` 时的统一兜底文案 */
export const CHAT_API_BUSY_FALLBACK_MESSAGE = "当前访问人数过多、请稍后重试";

/** 接口异常展示：`message` 有值则原样使用，否则 {@link CHAT_API_BUSY_FALLBACK_MESSAGE} */
export function resolveChatApiErrorMessage(
  message: string | undefined | null,
): string {
  const trimmed = typeof message === "string" ? message.trim() : "";
  return trimmed || CHAT_API_BUSY_FALLBACK_MESSAGE;
}

/** 将接口/历史里带「出图」「图片」的文案按类型换成「出视频」「视频」 */
export function normalizeGenerationErrorMessage(
  message: string,
  mediaType: ModelPreferenceTab,
): string {
  if (mediaType !== "video") {
    return message;
  }
  return message
    .replaceAll("生成图片失败", "生成视频失败")
    .replaceAll("出图接口", "出视频接口")
    .replaceAll("出图未返回", "出视频未返回")
    .replaceAll("出图", "出视频")
    .replaceAll("图片数据", "视频数据")
    .replaceAll("图片插入", "视频插入");
}

export function generationStreamApiFailureMessage(
  mediaType: ModelPreferenceTab,
  status: number,
): string {
  const label = mediaType === "video" ? "出视频" : "出图";
  return `${label}接口失败 (${status})`;
}

export function generationStreamNoUrlMessage(
  mediaType: ModelPreferenceTab,
): string {
  return mediaType === "video"
    ? "出视频接口未返回展示用 url"
    : "出图接口未返回展示用 url";
}

export function generationStreamNoCanvasDataMessage(
  mediaType: ModelPreferenceTab,
): string {
  return mediaType === "video"
    ? "出视频未返回 url，无法插入画布"
    : "出图未返回可用图片数据，无法插入画布";
}

export const DEFAULT_GENERATION_OPTIONS: ChatPanelGenerationOptions = {
  type: "image",
  model: "sd",
  size: "3:4",
  quality: "medium",
  resolution: "2K",
  time: 5,
  conversationId: "",
  image: [],
  user_upload_file_ids: [],
};

/**
 * 视频模型无「清晰度」档位 UI，画布「生成中」占位默认按 2K 长边 + 当前画幅比例（与出图占位一致）。
 */
export const CHAT_VIDEO_PLACEHOLDER_RESOLUTION = "2K";

/** 与 {@link CHAT_RESOLUTION_OPTIONS}、`HD_UPSCALE_PRESETS` 对齐的出图目标长边（像素 / 场景坐标 1:1） */
const CHAT_RESOLUTION_LONG_EDGE_PX: Record<string, number> = {
  "1K": 1024,
  "2K": 2048,
  "4K": 4096,
};

/**
 * 对话出图：画布占位与目标成片的长边像素（场景坐标与像素 1:1，便于与接口返回尺寸对齐）。
 */
function chatGenerationPlaceholderLongEdgePx(
  resolution: string,
): number {
  const key = resolution.trim();
  return (
    CHAT_RESOLUTION_LONG_EDGE_PX[key] ?? CHAT_RESOLUTION_LONG_EDGE_PX["2K"]!
  );
}

/**
 * 由出图画幅 `size`（如 `16:9`、`3:4`；`auto` 等非法时退回 3:4）与清晰度长边得到占位矩形宽高。
 * 例如 2K + 16:9 → 2048×1152；与成片替换后按解码像素的逻辑一致（比例 + 分辨率档位）。
 */
export function computeChatGenerationPlaceholderDisplaySize(
  size: string,
  resolution: string,
): { width: number; height: number } {
  const m = /^(\d+)\s*:\s*(\d+)$/.exec(size.trim());
  let aspectWidthUnits = 3;
  let aspectHeightUnits = 4;
  if (m) {
    const widthUnits = Number(m[1]);
    const heightUnits = Number(m[2]);
    if (widthUnits > 0 && heightUnits > 0) {
      aspectWidthUnits = widthUnits;
      aspectHeightUnits = heightUnits;
    }
  }
  const ratio = aspectWidthUnits / aspectHeightUnits;
  const L = chatGenerationPlaceholderLongEdgePx(resolution);

  if (ratio >= 1) {
    const width = L;
    const height = Math.max(1, Math.round(L / ratio));
    return { width, height };
  }
  const height = L;
  const width = Math.max(1, Math.round(L * ratio));
  return { width, height };
}

// --- 设计助手对话 UI 状态（接口类型见 `api/v1.ts`） ---

/** 用户气泡内一段纯文本或一张参考图胶囊 */
export type UserMessageSegment =
  | { type: "text"; text: string }
  | {
      type: "chip";
      viewPath: string;
      fileName: string;
      fileId?: string;
    };

/**
 * 对话 `question` 内嵌参考图占位：`[[da:img:N]]` 与 `image[N]` / `user_upload_file_ids[N]` 及历史接口 `user_upload_files[N]` 对齐（按输入区内胶囊从左到右顺序，N 从 0 递增）。
 */
function appendUserMessagePlainText(
  segments: UserMessageSegment[],
  raw: string,
): void {
  const s = raw.replace(/\u200b/g, "").replace(/\s+\n/g, "\n");
  if (s.length === 0) {
    return;
  }
  const last = segments[segments.length - 1];
  if (last?.type === "text") {
    last.text += s;
  } else {
    segments.push({ type: "text", text: s });
  }
}

/**
 * 由当前输入区片段序列生成发往接口的 `question`：文本原样拼接，每个胶囊变为 `[[da:img:i]]`（i 为胶囊在消息中的顺序下标，与 `image` / `user_upload_file_ids` 数组下标一致）。
 */
export function buildQuestionWithImagePlaceholders(
  segments: readonly UserMessageSegment[],
): string {
  let chipIndex = 0;
  const parts: string[] = [];
  for (const seg of segments) {
    if (seg.type === "text") {
      parts.push(seg.text);
    } else {
      parts.push(`[[da:img:${chipIndex}]]`);
      chipIndex += 1;
    }
  }
  return parts.join("");
}

/** 历史详情 `user_upload_files` 项；用于占位符解析 */
export type ChatHistoryUserUploadFilePayload = {
  viewPath: string;
  originalFilename: string;
  fileId: string;
};

/** 将历史详情 `user_upload_files` 转为占位符解析用结构 */
export function mapChatMouseLogHistoryFilesToPayload(
  files: readonly ChatMouseLogHistoryFile[],
): ChatHistoryUserUploadFilePayload[] {
  return files.map((file) => ({
    viewPath: file.viewPath,
    originalFilename: file.originalFilename,
    fileId: file.fileId,
  }));
}

/** 全角方括号 → 半角，便于匹配 `[[da:img:N]]` */
function normalizeDaImgBracketsInQuestion(question: string): string {
  return question.replace(/\uFF3B/g, "[").replace(/\uFF3D/g, "]");
}

/** 去掉 `[[da:img:N]]` 等内联占位，供标题等纯文案展示（连续空白压成单空格并 trim） */
function stripInternalImagePlaceholdersFromQuestion(
  question: string,
): string {
  const q = normalizeDaImgBracketsInQuestion(question);
  return q
    .replace(/\[\[da:img:\d+\]\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** 历史列表 / 侧栏标题：去掉内联图占位后的展示文案 */
export function formatDesignAssistantHistoryQuestionLabel(
  question: string | undefined | null,
  fallback: string,
): string {
  const raw = question?.trim() ?? "";
  if (!raw) {
    return fallback;
  }
  const plain = stripInternalImagePlaceholdersFromQuestion(raw);
  return plain.length > 0 ? plain : fallback;
}

/**
 * 将接口存盘的 `question`（含 `[[da:img:N]]`）与 `user_upload_files` 还原为 `UserMessageSegment[]`。
 * 若某下标无文件或缺少 `viewPath`，则跳过该占位（不插入 chip）。
 */
export function parseQuestionWithImagePlaceholders(
  question: string,
  uploadFiles: readonly ChatHistoryUserUploadFilePayload[],
): UserMessageSegment[] {
  const q = normalizeDaImgBracketsInQuestion(question);
  const segments: UserMessageSegment[] = [];
  const re = /\[\[da:img:(\d+)\]\]/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(q)) !== null) {
    appendUserMessagePlainText(segments, q.slice(lastIndex, m.index));
    const idx = Number.parseInt(m[1]!, 10);
    if (Number.isFinite(idx) && idx >= 0) {
      const file = uploadFiles[idx];
      if (file) {
        segments.push({
          type: "chip",
          viewPath: file.viewPath,
          fileName: file.originalFilename || "image",
          fileId: file.fileId,
        });
      }
    }
    lastIndex = m.index + m[0].length;
  }
  appendUserMessagePlainText(segments, q.slice(lastIndex));
  return segments;
}

/**
 * 将 `user` 片段里所有 **text** 中的 `[[da:img:N]]` 按 `files[N]` 展开为 chip；已是 `chip` 的片段原样保留。
 */
export function expandUserMessageSegmentsWithPlaceholderFiles(
  segments: readonly UserMessageSegment[],
  files: readonly ChatHistoryUserUploadFilePayload[],
): UserMessageSegment[] {
  if (files.length === 0) {
    return [...segments];
  }
  const out: UserMessageSegment[] = [];
  for (const seg of segments) {
    if (seg.type === "chip") {
      out.push(seg);
      continue;
    }
    out.push(...parseQuestionWithImagePlaceholders(seg.text, files));
  }
  return out;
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
      modelLabel: string;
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
      /** 外链 `url` 或历史 `viewPath` 等；对话框 `<img src>` */
      imageUrl: string;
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
  /**
   * 与接口 `question` 中 `[[da:img:N]]` 对齐：按 N 取 `viewPath` 等在气泡内展开为胶囊。
   * 有值时 {@link expandUserMessageSegmentsWithPlaceholderFiles} 会处理各 text 段。
   */
  userPlaceholderFiles?: readonly ChatHistoryUserUploadFilePayload[];
};

/** 画布成图标题：来自 wbfh 响应 `data.text02` */
export function assistantText02ForCanvas(wbfh: WbfhPayload | null): string {
  return wbfh?.ok ? wbfh.text02.trim() : "";
}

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
    text02: assistantText02ForCanvas(wbfhPayload) || undefined,
    imageUrl: newStreamPayload.imageUrl,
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

/** 高清放大档位：展示名 → 输出正方形边长（W/H 预览与请求文案一致） */
export const HD_UPSCALE_PRESETS = [
  { key: "2k", label: "2k", squareSide: 2048 },
  { key: "4k", label: "4k", squareSide: 4096 },
] as const;

export type HdUpscalePresetKey = typeof HD_UPSCALE_PRESETS[number]["key"];

type HdUpscalePresetRow = typeof HD_UPSCALE_PRESETS[number];

export function computeHdUpscaleSquareOutput(squareSide: number): {
  outW: number;
  outH: number;
} {
  const s = Math.max(1, Math.round(squareSide));
  return { outW: s, outH: s };
}

export function buildHdUpscaleKjgnQuestion(
  presetLabel: string,
  outW: number,
  outH: number,
): string {
  return `放大，目标约 ${outW}×${outH} 像素（${presetLabel}）`;
}

export function getHdUpscalePresetDef(
  key: HdUpscalePresetKey,
): HdUpscalePresetRow {
  return HD_UPSCALE_PRESETS.find((p) => p.key === key) ?? HD_UPSCALE_PRESETS[1];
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
export const KJGN_EXPAND_IMAGE_PROGRESS_OVERLAY_MESSAGE = "智能扩图中。。。";

/** 档位 / 格式下拉 portal：须高于扩图预览层与主界面层（--zIndex-layerUI），低于设计助手挂载点（--zIndex-design-assistant-mount） */
const FLOW_MENU_PORTAL_Z_INDEX = 10060;

export function flowMenuPortalFixedStyle(box: {
  left: number;
  top: number;
}): CSSProperties {
  return {
    position: "fixed",
    left: box.left,
    top: box.top,
    transform: "translateX(-50%)",
    zIndex: FLOW_MENU_PORTAL_Z_INDEX,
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

const KJGN_APPLY_EDIT_QUESTION_SUFFIX = "，画面主体保持不变";

export function buildKjgnApplyEditQuestion(
  entries: readonly KjgnEditTextEntry[],
): string {
  const segments = entries
    .filter((row) => row.editTxt !== row.text)
    .map((row) => `把${row.position}的“${row.text}”修改为“${row.editTxt}”`);
  return `${segments.join("，")}${KJGN_APPLY_EDIT_QUESTION_SUFFIX}`;
}
