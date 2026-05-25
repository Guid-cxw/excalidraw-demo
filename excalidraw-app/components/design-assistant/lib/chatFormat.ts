import {
  ALL_CHAT_MODEL_PREFERENCE_SKILLS,
  CHAT_MODEL_PREFERENCE_SECTIONS,
  type ChatSkillModel,
} from "./generationOptions";

/** 助手气泡日期：`2026年5月22日`；无参时用当前时间 */
export function formatDesignAssistantCnDate(d = new Date()): string {
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 由 model 值查展示 title；未知时回退首项或原值 */
export function modelTitleFromGenerationOptions(model: ChatSkillModel): string {
  return (
    ALL_CHAT_MODEL_PREFERENCE_SKILLS.find((skill) => skill.value === model)
      ?.title ??
    CHAT_MODEL_PREFERENCE_SECTIONS[0]?.skills[0]?.title ??
    model
  );
}
