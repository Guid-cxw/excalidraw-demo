import { useCallback, useEffect, useMemo, useState } from "react";

import { resolveTextSkillCreditCost } from "../app/creditDisplayCosts";
import {
  useHbSkillBookItems,
  type ChatModelPreferenceSection,
  type ChatModelPreferenceSkill,
  type ModelPreferenceTab,
} from "../app/hbTemplateDictionaries";

import { modelPreferenceSkillFromGenerationOptions } from "./designAssistantFormat";

import type { HbSkillBookItem } from "../../api/v1";

/** 技能书 popover 类型 Tab（与接口 `skill_type` 一致） */
export const SKILL_BOOK_TYPE_FILTERS = [
  { value: 1, label: "图片" },
  { value: 2, label: "视频" },
  { value: 3, label: "脚本" },
] as const;

export const VIDEO_STORYBOARD_SKILL_NAME = "视频生分镜头脚本";

export type SkillBookTypeFilter =
  typeof SKILL_BOOK_TYPE_FILTERS[number]["value"];

export type SkillBookAttachmentRuleSource = {
  fileUploadCount: number | null;
  fileExts: string | null;
};

export function isTextSkillBookType(skillType: number): boolean {
  return skillType === 3;
}

export function mediaTypeFromSkillBookType(
  skillType: number,
): ModelPreferenceTab | undefined {
  if (skillType === 1) {
    return "image";
  }
  if (skillType === 2) {
    return "video";
  }
  return undefined;
}

export function lockedMediaTypeFromSkillBook(
  skillBook: HbSkillBookItem | null | undefined,
): ModelPreferenceTab | null {
  return mediaTypeFromSkillBookType(skillBook?.skill_type ?? 0) ?? null;
}

export function isVideoStoryboardSkillBook(
  skillBook: HbSkillBookItem | null | undefined,
): boolean {
  return skillBook?.name.trim() === VIDEO_STORYBOARD_SKILL_NAME;
}

export function findSkillBookById(
  items: readonly HbSkillBookItem[],
  id: string | null,
): HbSkillBookItem | null {
  if (!id) {
    return null;
  }
  return items.find((item) => item.id === id) ?? null;
}

/** `stream/new` 发送时解析 skills 配置 id 与展示名 */
export function resolveSkillBookStreamSendContext(
  selectedSkillBookId: string | null,
  selectedSkillBook: HbSkillBookItem | null,
  skillBookItems: readonly HbSkillBookItem[],
  fallbackSkillName?: string | null,
): { skillsConfigId: string; skillName: string } {
  const skillsConfigId =
    selectedSkillBookId?.trim() ?? selectedSkillBook?.id.trim() ?? "";
  if (!skillsConfigId) {
    return { skillsConfigId: "", skillName: "" };
  }
  const skillBook =
    selectedSkillBook ?? findSkillBookById(skillBookItems, skillsConfigId);
  const skillName = skillBook?.name.trim() || fallbackSkillName?.trim() || "";
  return { skillsConfigId, skillName };
}

export function filterSkillBookItemsByType(
  items: readonly HbSkillBookItem[],
  typeFilter: SkillBookTypeFilter,
): readonly HbSkillBookItem[] {
  return items.filter((item) => item.skill_type === typeFilter);
}

export function skillBookTypeFilterLabel(
  typeFilter: SkillBookTypeFilter,
): string {
  return (
    SKILL_BOOK_TYPE_FILTERS.find((item) => item.value === typeFilter)?.label ??
    ""
  );
}

export function skillBookEmptyListMessage(
  typeFilter: SkillBookTypeFilter,
): string {
  return `暂无${skillBookTypeFilterLabel(typeFilter)}skills`;
}

export function resolveSkillBookAttachmentRuleSource(
  selectedSkillBook: HbSkillBookItem | null,
  activeModelSkill: ChatModelPreferenceSkill | undefined,
): SkillBookAttachmentRuleSource | null {
  if (selectedSkillBook) {
    return {
      fileUploadCount: selectedSkillBook.file_upload_count,
      fileExts: selectedSkillBook.file_exts,
    };
  }
  if (activeModelSkill) {
    return {
      fileUploadCount: activeModelSkill.fileUploadCount,
      fileExts: activeModelSkill.fileExts,
    };
  }
  return null;
}

export function skillBookComposerPlaceholder(
  selectedSkillBook: HbSkillBookItem | null,
  fallback: string,
): string {
  return selectedSkillBook?.text_framework.trim() || fallback;
}

/** 选中文本类 skill 时写入发送钮积分（不写入 composer `model`） */
export function getTextSkillSendCreditCost(
  item: HbSkillBookItem,
): number | null {
  if (!isTextSkillBookType(item.skill_type)) {
    return null;
  }
  return resolveTextSkillCreditCost(item.default_model_title);
}

/** 选中技能书后应同步的模型与媒体类型（不含 composer 清空等副作用） */
export function resolveSkillBookApplyModelAndMediaType(
  item: HbSkillBookItem,
  modelPreferenceSections?: readonly ChatModelPreferenceSection[],
): { model?: string; mediaType?: ModelPreferenceTab } {
  const modelTitle = item.default_model_title?.trim();
  const mediaType = mediaTypeFromSkillBookType(item.skill_type);

  if (modelTitle && !isTextSkillBookType(item.skill_type)) {
    const sectionType = modelPreferenceSections?.find((section) =>
      section.skills.some((skill) => skill.value === modelTitle),
    )?.type;
    return {
      model: modelTitle,
      mediaType: mediaType ?? sectionType,
    };
  }
  if (mediaType) {
    return { mediaType };
  }
  return {};
}

type UseSkillBookComposerStateOptions = {
  model: string;
};

/** 技能书选择态与附件规则等派生值（首页 composer / 设计助手 footer 共用） */
export function useSkillBookComposerState({
  model,
}: UseSkillBookComposerStateOptions) {
  const [skillBookMenuOpen, setSkillBookMenuOpen] = useState(false);
  const [selectedSkillBookId, setSelectedSkillBookId] = useState<string | null>(
    null,
  );
  const [skillBookTypeFilter, setSkillBookTypeFilter] =
    useState<SkillBookTypeFilter>(1);
  const [textSkillSendCreditCost, setTextSkillSendCreditCost] = useState<
    number | null
  >(null);

  const skillBookItems = useHbSkillBookItems();
  const selectedSkillBook = useMemo(
    () => findSkillBookById(skillBookItems, selectedSkillBookId),
    [skillBookItems, selectedSkillBookId],
  );
  const filteredSkillBookItems = useMemo(
    () => filterSkillBookItemsByType(skillBookItems, skillBookTypeFilter),
    [skillBookItems, skillBookTypeFilter],
  );

  const isTextSkillBookSelected = selectedSkillBook
    ? isTextSkillBookType(selectedSkillBook.skill_type)
    : false;
  const lockedMediaType = lockedMediaTypeFromSkillBook(selectedSkillBook);
  const isVideoStoryboardSkillSelected =
    isVideoStoryboardSkillBook(selectedSkillBook);
  const activeModelSkill = modelPreferenceSkillFromGenerationOptions(model);
  const attachmentRuleSource = resolveSkillBookAttachmentRuleSource(
    selectedSkillBook,
    activeModelSkill,
  );

  useEffect(() => {
    if (
      selectedSkillBookId &&
      !skillBookItems.some((item) => item.id === selectedSkillBookId)
    ) {
      setSelectedSkillBookId(null);
    }
  }, [selectedSkillBookId, skillBookItems]);

  useEffect(() => {
    if (!selectedSkillBookId) {
      setTextSkillSendCreditCost(null);
    }
  }, [selectedSkillBookId]);

  const toggleSkillBookMenu = useCallback(() => {
    setSkillBookMenuOpen((open) => {
      if (!open) {
        setSkillBookTypeFilter(1);
      }
      return !open;
    });
  }, []);

  return {
    skillBookMenuOpen,
    setSkillBookMenuOpen,
    selectedSkillBookId,
    setSelectedSkillBookId,
    skillBookTypeFilter,
    setSkillBookTypeFilter,
    skillBookItems,
    selectedSkillBook,
    filteredSkillBookItems,
    isTextSkillBookSelected,
    lockedMediaType,
    isVideoStoryboardSkillSelected,
    activeModelSkill,
    attachmentRuleSource,
    toggleSkillBookMenu,
    textSkillSendCreditCost,
    setTextSkillSendCreditCost,
  };
}
