import { findModelPreferenceSkill } from "../app/hbTemplateDictionaries";

/** 助手气泡日期：`2026年5月22日 14:30`；无参时用当前时间 */
export function formatDesignAssistantCnDate(d = new Date()): string {
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}`;
}

/** 助手气泡模型行展示名：有 `skillsName` 时优先技能名，否则由 `model` 查展示名 */
export function modelTitleFromGenerationOptions(
  model: string,
  skillsName?: string | null,
): string {
  const trimmedSkillsName = skillsName?.trim();
  if (trimmedSkillsName) {
    return trimmedSkillsName;
  }
  return findModelPreferenceSkill(model)?.title ?? model;
}

function resolveAssistantSkillOrModelLabel(
  model: string,
  options?: {
    skillsName?: string | null;
    skillsType?: number | null;
  },
): string {
  if (options?.skillsType != null) {
    return modelTitleFromGenerationOptions(model, options.skillsName);
  }
  return modelTitleFromGenerationOptions(model);
}

/**
 * 历史回放模型行展示名：
 * - `skillsType` 有值：优先展示 skill 名
 * - `skillsType` 无值：展示模型名
 */
export function resolveAssistantHistoryModelLabel(
  model: string,
  options?: {
    skillsName?: string | null;
    skillsType?: number | null;
  },
): string {
  return resolveAssistantSkillOrModelLabel(model, options);
}

/**
 * 发送时回复模型行展示名：
 * - `skillsType` 有值：展示 skill 名
 * - `skillsType` 无值：展示模型名
 */
export function resolveAssistantReplyModelLabel(
  model: string,
  options?: {
    skillsName?: string | null;
    skillsType?: number | null;
  },
): string {
  return resolveAssistantSkillOrModelLabel(model, options);
}

/** 由 `model` 查完整偏好项（图标 URL 等） */
export function modelPreferenceSkillFromGenerationOptions(model: string) {
  return findModelPreferenceSkill(model);
}

/** 画布/对话区视频时长展示（如 `00:05`、`01:02:03`） */
export function formatVideoDurationSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "--:--";
  }
  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  return `${pad2(minutes)}:${pad2(seconds)}`;
}

/** 预览播放器时间（如 `0:06`，小时以内不补零分钟） */
export function formatPreviewPlayerTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "0:00";
  }
  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  return `${minutes}:${pad2(seconds)}`;
}
