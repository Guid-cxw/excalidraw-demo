/**
 * 应用启动时拉取 `POST /api/v1/hb/template/list_by_type`、
 * `POST /api/v1/hb/label/list` 与 `POST /api/v1/hb/skills/list`，写入 Jotai atom，
 * 供设计助手 / 首页 composer / 灵感发现使用。
 */
import { useEffect, useMemo, useRef } from "react";

import {
  HB_TEMPLATE_MODEL_DICT_TYPES,
  fetchHbLabelList,
  fetchHbSkillsList,
  fetchHbTemplateListByType,
  type ChatPanelGenerationOptions,
  type ChatStreamNewRequestBody,
  type HbLabelListData,
  type HbSkillBookItem,
  type HbSkillsListData,
  type HbTemplateModelDictType,
  type HbTemplateModelDictOptionItem,
  type HbTemplateItem,
  type HbTemplateListByTypeData,
} from "../../api/v1";
import { appJotaiStore, atom, useAtomValue } from "../../app-jotai";

import {
  activeGenerationSize as activeGenerationSizeFromModelScope,
  findSkillForMediaTypeFromLists,
  normalizeGenerationOptionsForModelScopeFromLists,
  patchGenerationSizeForMediaTypeFromLists,
  resolveAspectRatioSizeForMediaTypeFromLists,
  resolveDurationForMediaTypeFromLists,
  resolveResolutionForMediaTypeFromLists,
  resolveSkillModelForMediaTypeFromLists,
} from "./hbTemplateModelSelection";

// ---------------------------------------------------------------------------
// 字典编码（与请求体 `type` 一致）
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 启动拉取
// ---------------------------------------------------------------------------

const DICT_APPLIERS: Record<
  HbTemplateModelDictType,
  (data: HbTemplateListByTypeData) => void
> = {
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
    ...HB_TEMPLATE_MODEL_DICT_TYPES.map(async (type) => {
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
// 公共选项类型
// ---------------------------------------------------------------------------

/** `{ value, label }` 下拉项；`title` 同时作为 value 与 label */
export type ChatLabelValueOption = {
  value: string;
  label: string;
};

export type ChatResolutionOption = {
  value: string;
  label: string;
  description: string;
};

export type ChatDurationOption = {
  value: number;
  label: string;
  description: string;
};

/** `value` → 接口 `model`；`title` / `description` ← `copywriting`；`iconUrl` ← `file_id` */
export type ChatModelPreferenceSkill = {
  value: string;
  title: string;
  description: string;
  iconUrl: string | null;
  fileUploadCount: number | null;
  fileExts: string | null;
  aspectRatioOptions: readonly ChatLabelValueOption[];
  resolutionOptions: readonly ChatResolutionOption[];
  durationOptions: readonly ChatDurationOption[];
};

/** 加载前为空 */
export const chatImageSkillsAtom = atom<readonly ChatModelPreferenceSkill[]>(
  [],
);

/** 加载前为空 */
export const chatVideoSkillsAtom = atom<readonly ChatModelPreferenceSkill[]>(
  [],
);

function mapTemplateOptionListToAspectRatioOptions(
  list: readonly HbTemplateModelDictOptionItem[] | null | undefined,
): readonly ChatLabelValueOption[] {
  return (list ?? []).map((item) => ({
    value: item.title,
    label: item.title,
  }));
}

function mapTemplateOptionListToResolutionOptions(
  list: readonly HbTemplateModelDictOptionItem[] | null | undefined,
): readonly ChatResolutionOption[] {
  return (list ?? []).map((item) => ({
    value: item.title,
    label: item.title,
    description: "",
  }));
}

function mapTemplateOptionListToDurationOptions(
  list: readonly HbTemplateModelDictOptionItem[] | null | undefined,
): readonly ChatDurationOption[] {
  return (list ?? [])
    .map((item) => {
      const value = Number(item.title);
      if (!Number.isFinite(value)) {
        return null;
      }
      return {
        value,
        label: `${item.title}秒`,
        description: "",
      };
    })
    .filter((item): item is ChatDurationOption => item != null);
}

function mapTemplateItemToChatModelPreferenceSkill(
  item: HbTemplateItem,
): ChatModelPreferenceSkill {
  const isVideoModel = item.type === "spmx";
  return {
    value: item.title,
    title: item.title,
    description: item.copywriting,
    iconUrl: item.file_id,
    fileUploadCount: item.file_upload_count,
    fileExts: item.file_exts,
    aspectRatioOptions: mapTemplateOptionListToAspectRatioOptions(
      isVideoModel ? item.mx_spcc_list : item.mx_tpcc_list,
    ),
    resolutionOptions: mapTemplateOptionListToResolutionOptions(
      isVideoModel ? item.mx_spqxd_list : item.mx_qxd_list,
    ),
    durationOptions: isVideoModel
      ? mapTemplateOptionListToDurationOptions(item.mx_sc_list)
      : [],
  };
}

function applyTpmxDictionary(data: HbTemplateListByTypeData): void {
  appJotaiStore.set(
    chatImageSkillsAtom,
    data.list.map(mapTemplateItemToChatModelPreferenceSkill),
  );
}

// ---------------------------------------------------------------------------
// spmx · 视频模型（`model`，分区 video）
// ---------------------------------------------------------------------------

function applySpmxDictionary(data: HbTemplateListByTypeData): void {
  appJotaiStore.set(
    chatVideoSkillsAtom,
    data.list.map(mapTemplateItemToChatModelPreferenceSkill),
  );
}

function resolveSkillForMediaTypeFromLists(
  type: ModelPreferenceTab,
  model: string,
  imageSkills: readonly ChatModelPreferenceSkill[],
  videoSkills: readonly ChatModelPreferenceSkill[],
): ChatModelPreferenceSkill | undefined {
  return findSkillForMediaTypeFromLists(type, model, imageSkills, videoSkills);
}

function resolveSkillForMediaType(
  type: ModelPreferenceTab,
  model: string,
): ChatModelPreferenceSkill | undefined {
  return resolveSkillForMediaTypeFromLists(
    type,
    model,
    appJotaiStore.get(chatImageSkillsAtom),
    appJotaiStore.get(chatVideoSkillsAtom),
  );
}

// ---------------------------------------------------------------------------
// 画幅（`size`）
// ---------------------------------------------------------------------------

export const chatAspectRatioOptionsForMediaType = (
  type: ModelPreferenceTab,
  model: string,
): readonly ChatLabelValueOption[] =>
  resolveSkillForMediaType(type, model)?.aspectRatioOptions ?? [];

export const useChatAspectRatioOptionsForMediaType = (
  mediaType: ModelPreferenceTab,
  model: string,
): readonly ChatLabelValueOption[] => {
  const imageSkills = useAtomValue(chatImageSkillsAtom);
  const videoSkills = useAtomValue(chatVideoSkillsAtom);
  return useMemo(
    () =>
      resolveSkillForMediaTypeFromLists(
        mediaType,
        model,
        imageSkills,
        videoSkills,
      )?.aspectRatioOptions ?? [],
    [mediaType, model, imageSkills, videoSkills],
  );
};

export const resolveAspectRatioSizeForMediaType = (
  type: ModelPreferenceTab,
  model: string,
  current: string,
): string => {
  return resolveAspectRatioSizeForMediaTypeFromLists(
    type,
    model,
    current,
    appJotaiStore.get(chatImageSkillsAtom),
    appJotaiStore.get(chatVideoSkillsAtom),
  );
};

/** 当前 `type` 对应的画幅值 */
export const activeGenerationSize = (
  options: Pick<ChatPanelGenerationOptions, "type" | "imageSize" | "videoSize">,
): string => activeGenerationSizeFromModelScope(options);

/** 仅更新当前媒体类型的画幅，不影响另一类 */
export const patchGenerationSizeForMediaType = (
  type: ModelPreferenceTab,
  model: string,
  size: string,
  prev: Pick<ChatPanelGenerationOptions, "imageSize" | "videoSize">,
): Pick<ChatPanelGenerationOptions, "imageSize" | "videoSize"> => {
  return patchGenerationSizeForMediaTypeFromLists(
    type,
    model,
    size,
    prev,
    appJotaiStore.get(chatImageSkillsAtom),
    appJotaiStore.get(chatVideoSkillsAtom),
  );
};

/** 初始化双画幅：当前媒体类型用 override 或模型默认，另一类保留各自默认 */
export function resolveGenerationSizes(
  defaults: Pick<ChatPanelGenerationOptions, "imageSize" | "videoSize">,
  mediaKind: ModelPreferenceTab,
  model: string,
  overrideSize?: string,
): Pick<ChatPanelGenerationOptions, "imageSize" | "videoSize"> {
  const activeRaw =
    overrideSize ||
    (mediaKind === "video" ? defaults.videoSize : defaults.imageSize) ||
    "1:1";
  const active = resolveAspectRatioSizeForMediaType(
    mediaKind,
    model,
    activeRaw,
  );
  return {
    imageSize:
      mediaKind === "image"
        ? active
        : resolveAspectRatioSizeForMediaType(
            "image",
            defaultSkillModelForMediaType("image"),
            defaults.imageSize,
          ),
    videoSize:
      mediaKind === "video"
        ? active
        : resolveAspectRatioSizeForMediaType(
            "video",
            defaultSkillModelForMediaType("video"),
            defaults.videoSize,
          ),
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
// 清晰度（`resolution`）
// ---------------------------------------------------------------------------

export const chatResolutionOptionsForMediaType = (
  type: ModelPreferenceTab,
  model: string,
): readonly ChatResolutionOption[] =>
  resolveSkillForMediaType(type, model)?.resolutionOptions ?? [];

export const useChatResolutionOptionsForMediaType = (
  mediaType: ModelPreferenceTab,
  model: string,
): readonly ChatResolutionOption[] => {
  const imageSkills = useAtomValue(chatImageSkillsAtom);
  const videoSkills = useAtomValue(chatVideoSkillsAtom);
  return useMemo(
    () =>
      resolveSkillForMediaTypeFromLists(
        mediaType,
        model,
        imageSkills,
        videoSkills,
      )?.resolutionOptions ?? [],
    [mediaType, model, imageSkills, videoSkills],
  );
};

export const resolveResolutionForMediaType = (
  type: ModelPreferenceTab,
  model: string,
  current: string,
): string => {
  return resolveResolutionForMediaTypeFromLists(
    type,
    model,
    current,
    appJotaiStore.get(chatImageSkillsAtom),
    appJotaiStore.get(chatVideoSkillsAtom),
  );
};

// ---------------------------------------------------------------------------
// 时长（`time`，仅视频）
// ---------------------------------------------------------------------------

export const chatDurationOptionsForMediaType = (
  type: ModelPreferenceTab,
  model: string,
): readonly ChatDurationOption[] =>
  type === "video"
    ? resolveSkillForMediaType(type, model)?.durationOptions ?? []
    : [];

export const useChatDurationOptionsForMediaType = (
  mediaType: ModelPreferenceTab,
  model: string,
): readonly ChatDurationOption[] => {
  const imageSkills = useAtomValue(chatImageSkillsAtom);
  const videoSkills = useAtomValue(chatVideoSkillsAtom);
  return useMemo(() => {
    if (mediaType !== "video") {
      return [];
    }
    return (
      resolveSkillForMediaTypeFromLists(
        mediaType,
        model,
        imageSkills,
        videoSkills,
      )?.durationOptions ?? []
    );
  }, [mediaType, model, imageSkills, videoSkills]);
};

export const resolveDurationForMediaType = (
  type: ModelPreferenceTab,
  model: string,
  current: number,
): number => {
  return resolveDurationForMediaTypeFromLists(
    type,
    model,
    current,
    appJotaiStore.get(chatImageSkillsAtom),
    appJotaiStore.get(chatVideoSkillsAtom),
  );
};

export function normalizeGenerationOptionsForActiveModel<
  T extends Pick<
    ChatPanelGenerationOptions,
    "type" | "model" | "imageSize" | "videoSize" | "resolution" | "time"
  >,
>(options: T): T {
  return normalizeGenerationOptionsForModelScopeFromLists(
    options,
    appJotaiStore.get(chatImageSkillsAtom),
    appJotaiStore.get(chatVideoSkillsAtom),
  ) as T;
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
  const imageSkills = appJotaiStore.get(chatImageSkillsAtom);
  const videoSkills = appJotaiStore.get(chatVideoSkillsAtom);
  const defaultImageSkill = imageSkills[0];
  const defaultVideoSkill = videoSkills[0];

  return {
    type: "image",
    model: defaultImageSkill?.value ?? "",
    imageSize: defaultImageSkill?.aspectRatioOptions[0]?.value ?? "",
    videoSize: defaultVideoSkill?.aspectRatioOptions[0]?.value ?? "",
    quality: "medium",
    resolution: defaultImageSkill?.resolutionOptions[0]?.value ?? "",
    time: defaultVideoSkill?.durationOptions[0]?.value ?? 0,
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
  const videoSkills = useAtomValue(chatVideoSkillsAtom);
  const syncedRef = useRef(false);

  const defaults = useMemo((): GenerationOptionsDictDefaults | null => {
    const defaultImageSkill = imageSkills[0];
    const defaultVideoSkill = videoSkills[0];
    if (!defaultImageSkill || !defaultVideoSkill) {
      return null;
    }
    return {
      model: defaultImageSkill.value,
      imageSize: defaultImageSkill.aspectRatioOptions[0]?.value ?? "",
      videoSize: defaultVideoSkill.aspectRatioOptions[0]?.value ?? "",
      resolution: defaultImageSkill.resolutionOptions[0]?.value ?? "",
      time: defaultVideoSkill.durationOptions[0]?.value ?? 0,
    };
  }, [imageSkills, videoSkills]);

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
  return skills.find((skill) => skill.value === model);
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
  return resolveSkillModelForMediaTypeFromLists(
    type,
    current,
    appJotaiStore.get(chatImageSkillsAtom),
    appJotaiStore.get(chatVideoSkillsAtom),
  );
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
  appJotaiStore.set(hbSkillBookItemsAtom, data.list);
}

export const useHbSkillBookItems = (): readonly HbSkillBookItem[] =>
  useAtomValue(hbSkillBookItemsAtom);
