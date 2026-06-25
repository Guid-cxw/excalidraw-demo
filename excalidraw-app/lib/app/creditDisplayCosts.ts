import type { ModelPreferenceTab } from "./hbTemplateDictionaries";
import type { HdUpscalePresetKey } from "../design-assistant/generationOptions";

/** 前端展示积分折扣率（展示值 = 原始积分 × 折扣率） */
export const CREDIT_DISPLAY_DISCOUNT_RATE = 0.5;

function applyCreditDisplayDiscount(baseCost: number): number {
  return Math.round(baseCost * CREDIT_DISPLAY_DISCOUNT_RATE);
}

// ---------------------------------------------------------------------------
// Composer · 首页 / 设计助手发送钮积分（chat stream）
// ---------------------------------------------------------------------------

/** 出图 / 出视频 composer 积分计价输入 */
export type ComposerGenerationCreditInput = {
  mediaType: ModelPreferenceTab;
  model: string;
  resolution: string;
  time: number;
  /** 当前项目默认 medium；2K / 4K 档位均按 medium 计费 */
  quality?: string;
};

/**
 * 接口 tpmx / spmx 字典 `title`，与 composer `model` 字段一致（固定值，精确匹配）。
 * @see `applyTpmxDictionary` / `applySpmxDictionary` in `hbTemplateDictionaries.ts`
 */
export const COMPOSER_MODEL_TITLE = {
  SEEDREAM_45: "seedream4.5",
  SEEDREAM_50: "seedream5.0",
  GPT_IMAGE_2: "QinHui-image2",
  SEEDANCE_15_PRO: "Seedance-1.5-pro",
  SEEDANCE_20: "Seedance-2.0",
  DOUBAO_SEED_20_PRO: "Doubao-Seed-2.0-pro",
} as const;

/** 文本类 skill 未指定 `default_model_title` 时的计价模型 */
export const DEFAULT_TEXT_SKILL_MODEL = COMPOSER_MODEL_TITLE.DOUBAO_SEED_20_PRO;

/** 文本类 skill / chat 文本模型固定积分 */
const COMPOSER_TEXT_MODEL_CREDIT: Readonly<Record<string, number>> = {
  [COMPOSER_MODEL_TITLE.DOUBAO_SEED_20_PRO]: 126,
};

/** QinHui-image2：`{分辨率}/{quality}` → 原始积分 */
const GPT_IMAGE_2_CREDIT: Record<string, number> = {
  "1K:low": 18,
  "1K:medium": 48,
  "1K:high": 192,
  "2K:low": 18,
  "2K:medium": 72,
  "2K:high": 278,
  "4K:low": 24,
  "4K:medium": 128,
  "4K:high": 488,
};

/** 按张计费的图像模型（原始积分） */
const COMPOSER_IMAGE_MODEL_CREDIT: Readonly<Record<string, number>> = {
  [COMPOSER_MODEL_TITLE.SEEDREAM_45]: 78,
  [COMPOSER_MODEL_TITLE.SEEDREAM_50]: 68,
};

const SEEDANCE_15_PRO_CREDIT_BY_SECONDS: Record<number, number> = {
  5: 518,
  10: 999,
};

const SEEDANCE_20_CREDIT_BY_SECONDS: Record<number, number> = {
  5: 1499,
  10: 2999,
};

/** 按时长计费的视频模型 */
const COMPOSER_VIDEO_MODEL_CREDIT: Readonly<
  Record<string, Readonly<Record<number, number>>>
> = {
  [COMPOSER_MODEL_TITLE.SEEDANCE_15_PRO]: SEEDANCE_15_PRO_CREDIT_BY_SECONDS,
  [COMPOSER_MODEL_TITLE.SEEDANCE_20]: SEEDANCE_20_CREDIT_BY_SECONDS,
};

function normalizeResolutionKey(resolution: string): string {
  const compact = resolution.trim().toUpperCase().replace(/\s/g, "");
  if (compact === "1K" || compact === "2K" || compact === "4K") {
    return compact;
  }
  return "2K";
}

function normalizeQualityKey(quality: string): string {
  const q = quality.trim().toLowerCase();
  if (q === "low" || q === "medium" || q === "high") {
    return q;
  }
  return "medium";
}

function lookupVideoCreditByDuration(
  table: Record<number, number>,
  time: number,
): number | null {
  if (table[time] != null) {
    return table[time]!;
  }
  const durations = Object.keys(table)
    .map(Number)
    .sort((a, b) => a - b);
  if (durations.length === 0) {
    return null;
  }
  let matched = durations[0]!;
  for (const d of durations) {
    if (time >= d) {
      matched = d;
    }
  }
  return table[matched] ?? null;
}

/** 按文本模型固定积分计价；未知模型返回 `null`（已应用展示折扣）。 */
function computeTextSkillCreditCost(model: string): number | null {
  const trimmed = model.trim();
  if (!trimmed) {
    return null;
  }
  const base = COMPOSER_TEXT_MODEL_CREDIT[trimmed];
  return base != null ? applyCreditDisplayDiscount(base) : null;
}

/** 文本类 skill 按默认模型 title 查积分 */
export function resolveTextSkillCreditCost(
  defaultModelTitle?: string | null,
): number | null {
  const model = defaultModelTitle?.trim() || DEFAULT_TEXT_SKILL_MODEL;
  return computeTextSkillCreditCost(model);
}

/**
 * Composer 发送：根据当前模型与参数计算展示积分；未知模型返回 `null`。
 */
export function computeComposerGenerationCreditCost(
  input: ComposerGenerationCreditInput,
): number | null {
  const model = input.model.trim();
  if (!model) {
    return null;
  }

  let base: number | null = null;

  if (input.mediaType === "video") {
    const table = COMPOSER_VIDEO_MODEL_CREDIT[model];
    if (table == null) {
      return null;
    }
    base = lookupVideoCreditByDuration(table, input.time);
  } else if (model === COMPOSER_MODEL_TITLE.GPT_IMAGE_2) {
    const res = normalizeResolutionKey(input.resolution);
    const quality = normalizeQualityKey(input.quality ?? "medium");
    base = GPT_IMAGE_2_CREDIT[`${res}:${quality}`] ?? null;
  } else {
    base = COMPOSER_IMAGE_MODEL_CREDIT[model] ?? null;
  }

  return base != null ? applyCreditDisplayDiscount(base) : null;
}

// ---------------------------------------------------------------------------
// KJGN · 画布图片工具栏积分（`/api/v1/chat/stream/kjgn`）
// ---------------------------------------------------------------------------

/** kjgn 高清放大（`id:1`）按档位原始积分 */
const KJGN_HD_UPSCALE_BASE_CREDIT_BY_SIZE: Record<
  HdUpscalePresetKey,
  number
> = {
  "2k": 36,
  "4k": 68,
};

/**
 * kjgn 单项功能原始积分（与接口 `id` 对齐）。
 * - `2` 移除背景
 * - `4` 编辑文字 · 应用修改
 * - `5` 扩图
 */
const KJGN_ACTION_BASE_CREDIT_COST: Readonly<
  Record<"2" | "4" | "5", number>
> = {
  "2": 68,
  "4": 126,
  "5": 68,
};

export function getKjgnHdUpscaleCreditCost(preset: HdUpscalePresetKey): number {
  return applyCreditDisplayDiscount(KJGN_HD_UPSCALE_BASE_CREDIT_BY_SIZE[preset]);
}

/** kjgn 工具栏单项展示积分；未知 `id` 返回 `null` */
export function getKjgnActionCreditCost(actionId: string): number | null {
  if (actionId === "2" || actionId === "4" || actionId === "5") {
    return applyCreditDisplayDiscount(KJGN_ACTION_BASE_CREDIT_COST[actionId]);
  }
  return null;
}
