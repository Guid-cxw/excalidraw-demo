import { findModelPreferenceSkill } from "../app/hbTemplateDictionaries";

/** 助手气泡日期：`2026年5月22日`；无参时用当前时间 */
export function formatDesignAssistantCnDate(d = new Date()): string {
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 由 `model` 查展示名；未知时回退原值 */
export function modelTitleFromGenerationOptions(model: string): string {
  return findModelPreferenceSkill(model)?.title ?? model;
}

/** 由 `model` 查完整偏好项（图标 URL 等） */
export function modelPreferenceSkillFromGenerationOptions(model: string) {
  return findModelPreferenceSkill(model);
}
