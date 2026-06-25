/**
 * 应用启动时拉取 `POST /api/v1/hb/template/list_by_type`、
 * `POST /api/v1/hb/label/list` 与 `POST /api/v1/hb/skills/list`，写入 Jotai atom，
 * 供设计助手 / 首页 composer / 灵感发现使用。
 */
import { useEffect, useMemo, useRef } from "react";

import {
  fetchHbLabelList,
  fetchHbSkillsList,
  fetchHbTemplateListByType,
  type ChatPanelGenerationOptions,
  type ChatStreamNewRequestBody,
  type HbLabelListData,
  type HbSkillBookItem,
  type HbSkillsListData,
  type HbTemplateItem,
  type HbTemplateListByTypeData,
} from "../../api/v1";
import { appJotaiStore, atom, useAtomValue } from "../../app-jotai";

// ---------------------------------------------------------------------------
// 字典编码（与请求体 `type` 一致）
// ---------------------------------------------------------------------------

/** 需拉取的字典 `type` 列表 */
export const HB_TEMPLATE_DICT_TYPES = [
  "tpcc", // 图片画幅
  "spcc", // 视频画幅
  "qxd", // 清晰度
  "spmx", // 视频模型
  "tpmx", // 图片模型
  "sc", // 时长
] as const;

export type HbTemplateDictType = typeof HB_TEMPLATE_DICT_TYPES[number];

// ---------------------------------------------------------------------------
// 启动拉取
// ---------------------------------------------------------------------------

const DICT_APPLIERS: Record<
  HbTemplateDictType,
  (data: HbTemplateListByTypeData) => void
> = {
  tpcc: applyTpccDictionary,
  spcc: applySpccDictionary,
  qxd: applyQxdDictionary,
  sc: applyScDictionary,
  tpmx: applyTpmxDictionary,
  spmx: applySpmxDictionary,
};

let startupLoadStarted = false;

/** 并行拉取模板字典与灵感标签，仅执行一次 */
export async function loadHbTemplateDictionariesOnStartup(): Promise<void> {
  if (startupLoadStarted) {
    return;
  }
  startupLoadStarted = true;

  await Promise.all([
    ...HB_TEMPLATE_DICT_TYPES.map(async (type) => {
      try {
        const data = await fetchHbTemplateListByType({ type });
        DICT_APPLIERS[type](data);
      } catch (error) {
        console.error(`[hb/template] type=${type}`, error);
      }
    }),
    (async () => {
      try {
        const data = await fetchHbLabelList();
        applyInspirationLabelList(data);
      } catch (error) {
        console.error("[hb/label/list]", error);
      }
    })(),
    (async () => {
      try {
        const data = await fetchHbSkillsList({ page: 1, pageSize: 50 });
        applyHbSkillBookList(data);
      } catch (error) {
        console.error("[hb/skills/list]", error);
      }
    })(),
  ]);
}

// ---------------------------------------------------------------------------
// 公共类型
// ---------------------------------------------------------------------------

/** 出图 / 出视频分区，与请求体 `type` 字段一致 */
export type ModelPreferenceTab = "image" | "video";

// ---------------------------------------------------------------------------
// tpcc / spcc · 画幅（`size`）
// ---------------------------------------------------------------------------

/** `{ value, label }` 下拉项；`title` 同时作为 value 与 label */
export type ChatLabelValueOption = {
  value: string;
  label: string;
};

function mapTemplateListToAspectRatioOptions(
  data: HbTemplateListByTypeData,
): readonly ChatLabelValueOption[] {
  return data.list.map((item) => ({
    value: item.title,
    label: item.title,
  }));
}

/** 图片模型画幅；加载前为空 */
export const chatImageAspectRatioOptionsAtom = atom<
  readonly ChatLabelValueOption[]
>([]);

/** 视频模型画幅；加载前为空 */
export const chatVideoAspectRatioOptionsAtom = atom<
  readonly ChatLabelValueOption[]
>([]);

function applyAspectRatioDictionary(
  targetAtom: typeof chatImageAspectRatioOptionsAtom,
  data: HbTemplateListByTypeData,
): void {
  if (data.list.length === 0) {
    return;
  }
  appJotaiStore.set(targetAtom, mapTemplateListToAspectRatioOptions(data));
}

function applyTpccDictionary(data: HbTemplateListByTypeData): void {
  applyAspectRatioDictionary(chatImageAspectRatioOptionsAtom, data);
}

function applySpccDictionary(data: HbTemplateListByTypeData): void {
  applyAspectRatioDictionary(chatVideoAspectRatioOptionsAtom, data);
}

export const chatAspectRatioOptionsForMediaType = (
  type: ModelPreferenceTab,
): readonly ChatLabelValueOption[] =>
  type === "video"
    ? appJotaiStore.get(chatVideoAspectRatioOptionsAtom)
    : appJotaiStore.get(chatImageAspectRatioOptionsAtom);

export const useChatAspectRatioOptionsForMediaType = (
  mediaType: ModelPreferenceTab,
): readonly ChatLabelValueOption[] => {
  const imageOptions = useAtomValue(chatImageAspectRatioOptionsAtom);
  const videoOptions = useAtomValue(chatVideoAspectRatioOptionsAtom);
  return useMemo(
    () => (mediaType === "video" ? videoOptions : imageOptions),
    [mediaType, imageOptions, videoOptions],
  );
};

export const defaultAspectRatioSizeForMediaType = (
  type: ModelPreferenceTab,
): string => chatAspectRatioOptionsForMediaType(type)[0]?.value ?? "";

export const resolveAspectRatioSizeForMediaType = (
  type: ModelPreferenceTab,
  current: string,
): string => {
  const options = chatAspectRatioOptionsForMediaType(type);
  return options.some((option) => option.value === current)
    ? current
    : defaultAspectRatioSizeForMediaType(type);
};

/** 当前 `type` 对应的画幅值 */
export const activeGenerationSize = (
  options: Pick<ChatPanelGenerationOptions, "type" | "imageSize" | "videoSize">,
): string =>
  options.type === "video" ? options.videoSize : options.imageSize;

/** 仅更新当前媒体类型的画幅，不影响另一类 */
export const patchGenerationSizeForMediaType = (
  type: ModelPreferenceTab,
  size: string,
  prev: Pick<ChatPanelGenerationOptions, "imageSize" | "videoSize">,
): Pick<ChatPanelGenerationOptions, "imageSize" | "videoSize"> => {
  const validated = resolveAspectRatioSizeForMediaType(type, size);
  return type === "video"
    ? { imageSize: prev.imageSize, videoSize: validated }
    : { imageSize: validated, videoSize: prev.videoSize };
};

/** 初始化双画幅：当前媒体类型用 override 或字典默认，另一类保留字典默认 */
export function resolveGenerationSizes(
  defaults: Pick<ChatPanelGenerationOptions, "imageSize" | "videoSize">,
  mediaKind: ModelPreferenceTab,
  overrideSize?: string,
): Pick<ChatPanelGenerationOptions, "imageSize" | "videoSize"> {
  const activeRaw =
    overrideSize ||
    (mediaKind === "video" ? defaults.videoSize : defaults.imageSize) ||
    "1:1";
  const active = resolveAspectRatioSizeForMediaType(mediaKind, activeRaw);
  return {
    imageSize:
      mediaKind === "image"
        ? active
        : resolveAspectRatioSizeForMediaType("image", defaults.imageSize),
    videoSize:
      mediaKind === "video"
        ? active
        : resolveAspectRatioSizeForMediaType("video", defaults.videoSize),
  };
}

export type ChatStreamNewRequestBodyFields = Pick<
  ChatStreamNewRequestBody,
  | "question"
  | "chat_type"
  | "skillsConfigId"
  | "video"
  | "file_id_names"
  | "user_quote_md"
  | "image"
  | "user_upload_file_ids"
  | "hbProjectId"
>;

/** 由 UI 态 {@link ChatPanelGenerationOptions} 组装 `stream/new` 请求体 */
export function buildChatStreamNewRequestBody(
  options: ChatPanelGenerationOptions,
  fields: ChatStreamNewRequestBodyFields,
): ChatStreamNewRequestBody {
  const { imageSize: _imageSize, videoSize: _videoSize, ...rest } = options;
  return {
    ...rest,
    ...fields,
    size: activeGenerationSize(options),
  };
}

// ---------------------------------------------------------------------------
// qxd · 清晰度（`resolution`，仅图像）
// ---------------------------------------------------------------------------

export type ChatResolutionOption = {
  value: string;
  label: string;
  description: string;
};

/** 加载前为空 */
export const chatResolutionOptionsAtom = atom<readonly ChatResolutionOption[]>(
  [],
);

function applyQxdDictionary(data: HbTemplateListByTypeData): void {
  if (data.list.length === 0) {
    return;
  }
  appJotaiStore.set(
    chatResolutionOptionsAtom,
    data.list.map((item) => ({
      value: item.title,
      label: item.title,
      description: item.copywriting,
    })),
  );
}

// ---------------------------------------------------------------------------
// sc · 时长（`time`，仅视频）
// ---------------------------------------------------------------------------

export type ChatDurationOption = {
  value: number;
  label: string;
  description: string;
};

/** 加载前为空 */
export const chatDurationOptionsAtom = atom<readonly ChatDurationOption[]>([]);

function applyScDictionary(data: HbTemplateListByTypeData): void {
  if (data.list.length === 0) {
    return;
  }
  appJotaiStore.set(
    chatDurationOptionsAtom,
    data.list.map((item) => ({
      value: Number(item.title),
      label: `${item.title}秒`,
      description: item.copywriting,
    })),
  );
}

// ---------------------------------------------------------------------------
// tpmx · 图片模型（`model`，分区 image）
// ---------------------------------------------------------------------------

/** `value` → 接口 `model`；`title` / `description` ← `copywriting`；`iconUrl` ← `file_id` */
export type ChatModelPreferenceSkill = {
  value: string;
  title: string;
  description: string;
  iconUrl: string | null;
  fileUploadCount: number | null;
  fileExts: string | null;
};

/** 加载前为空 */
export const chatImageSkillsAtom = atom<readonly ChatModelPreferenceSkill[]>(
  [],
);

function mapTemplateItemToChatModelPreferenceSkill(
  item: HbTemplateItem,
): ChatModelPreferenceSkill {
  return {
    value: item.title,
    title: item.title,
    description: item.copywriting,
    iconUrl: item.file_id,
    fileUploadCount: item.file_upload_count,
    fileExts: item.file_exts,
  };
}

function applyTpmxDictionary(data: HbTemplateListByTypeData): void {
  if (data.list.length === 0) {
    return;
  }
  appJotaiStore.set(
    chatImageSkillsAtom,
    data.list.map(mapTemplateItemToChatModelPreferenceSkill),
  );
}

// ---------------------------------------------------------------------------
// spmx · 视频模型（`model`，分区 video）
// ---------------------------------------------------------------------------

/** 加载前为空 */
export const chatVideoSkillsAtom = atom<readonly ChatModelPreferenceSkill[]>(
  [],
);

function applySpmxDictionary(data: HbTemplateListByTypeData): void {
  if (data.list.length === 0) {
    return;
  }
  appJotaiStore.set(
    chatVideoSkillsAtom,
    data.list.map(mapTemplateItemToChatModelPreferenceSkill),
  );
}

// ---------------------------------------------------------------------------
// 出图参数默认值（各字典列表首项）
// ---------------------------------------------------------------------------

export type GenerationOptionsDictDefaults = Pick<
  ChatPanelGenerationOptions,
  "model" | "imageSize" | "videoSize" | "resolution" | "time"
>;

/** 从已加载的字典 atom 组装默认出图参数（`model` 取 tpmx 首项） */
export function getDefaultGenerationOptionsFromDict(): ChatPanelGenerationOptions {
  const imageAspect = appJotaiStore.get(chatImageAspectRatioOptionsAtom);
  const videoAspect = appJotaiStore.get(chatVideoAspectRatioOptionsAtom);
  const resolutionOpts = appJotaiStore.get(chatResolutionOptionsAtom);
  const duration = appJotaiStore.get(chatDurationOptionsAtom);
  const imageSkills = appJotaiStore.get(chatImageSkillsAtom);

  return {
    type: "image",
    model: imageSkills[0]?.value ?? "",
    imageSize: imageAspect[0]?.value ?? "",
    videoSize: videoAspect[0]?.value ?? "",
    quality: "medium",
    resolution: resolutionOpts[0]?.value ?? "",
    time: duration[0]?.value ?? 0,
    conversationId: "",
    image: [],
    user_upload_file_ids: [],
    hbProjectId: "",
  };
}

/** 字典就绪后一次性将 model/imageSize/videoSize/resolution/time 设为各列表首项 */
export function useGenerationOptionsDictDefaults(
  onApply: (defaults: GenerationOptionsDictDefaults) => void,
): void {
  const imageSkills = useAtomValue(chatImageSkillsAtom);
  const imageAspectOptions = useAtomValue(chatImageAspectRatioOptionsAtom);
  const videoAspectOptions = useAtomValue(chatVideoAspectRatioOptionsAtom);
  const resolutionOptions = useAtomValue(chatResolutionOptionsAtom);
  const durationOptions = useAtomValue(chatDurationOptionsAtom);
  const syncedRef = useRef(false);

  const defaults = useMemo((): GenerationOptionsDictDefaults | null => {
    if (
      imageSkills.length === 0 ||
      imageAspectOptions.length === 0 ||
      videoAspectOptions.length === 0 ||
      resolutionOptions.length === 0 ||
      durationOptions.length === 0
    ) {
      return null;
    }
    return {
      model: imageSkills[0]!.value,
      imageSize: imageAspectOptions[0]!.value,
      videoSize: videoAspectOptions[0]!.value,
      resolution: resolutionOptions[0]!.value,
      time: durationOptions[0]!.value,
    };
  }, [
    imageSkills,
    imageAspectOptions,
    videoAspectOptions,
    resolutionOptions,
    durationOptions,
  ]);

  useEffect(() => {
    if (!defaults || syncedRef.current) {
      return;
    }
    syncedRef.current = true;
    onApply(defaults);
  }, [defaults, onApply]);
}

// ---------------------------------------------------------------------------
// tpmx / spmx · 模型偏好（查询与 React hooks）
// ---------------------------------------------------------------------------

export type ChatModelPreferenceSection = {
  type: ModelPreferenceTab;
  label: string;
  skills: readonly ChatModelPreferenceSkill[];
};

export const getChatModelPreferenceSections =
  (): readonly ChatModelPreferenceSection[] => [
    {
      type: "image",
      label: "图像",
      skills: appJotaiStore.get(chatImageSkillsAtom),
    },
    {
      type: "video",
      label: "视频",
      skills: appJotaiStore.get(chatVideoSkillsAtom),
    },
  ];

export const getAllChatModelPreferenceSkills =
  (): readonly ChatModelPreferenceSkill[] =>
    getChatModelPreferenceSections().flatMap((section) => section.skills);

export const findModelPreferenceSkill = (
  model: string,
): ChatModelPreferenceSkill | undefined => {
  const skills = getAllChatModelPreferenceSkills();
  return skills.find((skill) => skill.value === model) ?? skills[0];
};

export const useChatModelPreferenceSections =
  (): readonly ChatModelPreferenceSection[] => {
    const imageSkills = useAtomValue(chatImageSkillsAtom);
    const videoSkills = useAtomValue(chatVideoSkillsAtom);
    return useMemo(
      () => [
        { type: "image", label: "图像", skills: imageSkills },
        { type: "video", label: "视频", skills: videoSkills },
      ],
      [imageSkills, videoSkills],
    );
  };

export const useChatSkillsForMediaType = (
  mediaType: ModelPreferenceTab,
): readonly ChatModelPreferenceSkill[] => {
  const imageSkills = useAtomValue(chatImageSkillsAtom);
  const videoSkills = useAtomValue(chatVideoSkillsAtom);
  return useMemo(
    () => (mediaType === "video" ? videoSkills : imageSkills),
    [mediaType, imageSkills, videoSkills],
  );
};

export function modelPreferenceKindLabel(model: string): string | undefined {
  return getChatModelPreferenceSections().find((section) =>
    section.skills.some((skill) => skill.value === model),
  )?.label;
}

export function mediaTypeForSkillModel(model: string): ModelPreferenceTab {
  return appJotaiStore
    .get(chatVideoSkillsAtom)
    .some((skill) => skill.value === model)
    ? "video"
    : "image";
}

export const chatSkillsForMediaType = (
  type: ModelPreferenceTab,
): readonly ChatModelPreferenceSkill[] =>
  type === "video"
    ? appJotaiStore.get(chatVideoSkillsAtom)
    : appJotaiStore.get(chatImageSkillsAtom);

export const defaultSkillModelForMediaType = (
  type: ModelPreferenceTab,
): string => chatSkillsForMediaType(type)[0]?.value ?? "";

export const resolveSkillModelForMediaType = (
  type: ModelPreferenceTab,
  current: string,
): string => {
  const skills = chatSkillsForMediaType(type);
  return skills.some((skill) => skill.value === current)
    ? current
    : defaultSkillModelForMediaType(type);
};

// ---------------------------------------------------------------------------
// hb/label/list · 首页灵感发现分类 Tab
// ---------------------------------------------------------------------------

/** Tab 项；`code` 为空表示「全部」 */
export type InspirationCategoryTab = {
  id: string;
  code: string;
  label: string;
};

/** 加载前为空 */
export const inspirationCategoryTabsAtom = atom<
  readonly InspirationCategoryTab[]
>([]);

function applyInspirationLabelList(data: HbLabelListData): void {
  if (data.list.length === 0) {
    return;
  }
  appJotaiStore.set(
    inspirationCategoryTabsAtom,
    data.list.map((item) => ({
      id: item.id,
      code: item.code,
      label: item.name,
    })),
  );
}

// ---------------------------------------------------------------------------
// hb/skills/list · 技能书
// ---------------------------------------------------------------------------

/** 加载前为空 */
export const hbSkillBookItemsAtom = atom<readonly HbSkillBookItem[]>([]);

function applyHbSkillBookList(data: HbSkillsListData): void {
  if (data.list.length === 0) {
    return;
  }
  appJotaiStore.set(hbSkillBookItemsAtom, data.list);
}

export const useHbSkillBookItems = (): readonly HbSkillBookItem[] =>
  useAtomValue(hbSkillBookItemsAtom);
