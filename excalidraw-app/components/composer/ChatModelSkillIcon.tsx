import React from "react";

import type { ChatModelPreferenceSkill } from "../../lib/app/hbTemplateDictionaries";

type ChatModelSkillIconProps = {
  skill: ChatModelPreferenceSkill | undefined;
  className?: string;
};

/** 模型偏好图标（`tpmx` / `spmx` 字典 `file_id`） */
export const ChatModelSkillIcon: React.FC<ChatModelSkillIconProps> = ({
  skill,
  className,
}) => {
  if (!skill?.iconUrl) {
    return null;
  }
  return (
    <img src={skill.iconUrl} alt="" className={className} draggable={false} />
  );
};
