import { CaptureUpdateAction, THEME } from "@excalidraw/excalidraw";
import { viewportCoordsToSceneCoords } from "@excalidraw/common";
import { newImageElement } from "@excalidraw/element";
import { MIME_TYPES } from "@excalidraw/common";
import {
  generateIdFromFile,
  getDataURL,
} from "@excalidraw/excalidraw/data/blob";

import type {
  ExcalidrawElement,
  ExcalidrawImageElement,
  FileId,
} from "@excalidraw/element/types";
import type {
  BinaryFileData,
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  v1JsonRequestHeaders,
  type ChatPanelGenerationOptions,
  type ChatStreamNewApiResponse,
  type ChatStreamNewUserQuoteMdItem,
  type ChatStreamWbfhApiResponse,
  type ChatStreamWbfhRequestBody,
} from "../../api/v1";
import { API_V1 } from "../../api/v1Endpoints";

import {
  isV1UnauthorizedRedirectError,
  v1Fetch,
} from "./v1Unauthorized";
import {
  CHAT_VIDEO_PLACEHOLDER_RESOLUTION,
  computeChatGenerationPlaceholderDisplaySize,
} from "../design-assistant/generationOptions";

import {
  outputTypeFromChatStreamNewApiType,
  resolveGenerationStreamNewFailureMessage,
  type UserMessageSegment,
} from "../design-assistant/generationOptions";

import { hasComposerSegmentsContent } from "../design-assistant/composerDom";

import { setCanvasConversationGenerating } from "../design-assistant/canvasConversationGenerating";

import { modelTitleFromGenerationOptions } from "../design-assistant/designAssistantFormat";

import {
  activeGenerationSize,
  buildChatStreamNewRequestBody,
  getDefaultGenerationOptionsFromDict,
  type ModelPreferenceTab,
} from "./hbTemplateDictionaries";
import { resolveHbProjectIdForApi } from "./projects";
import { updateAppV1UserBalanceFromApi } from "./appUser";
import { showAppToast } from "./appToast";
import {
  DESIGN_ASSISTANT_IMAGE_MARK,
  buildDesignAssistantPlaceholderCardSvg,
  finalizeElementsForSceneUpdate,
  insertDesignAssistantGeneratingPlaceholder,
  isCanvasGeneratorImageElement,
  pickCanvasGeneratorMarkFields,
  readDesignAssistantImageMark,
  readImageElementSceneFrame,
  removeDesignAssistantCanvasPlaceholder,
  replaceDesignAssistantCanvasMediaFromStream,
  resolveDesignAssistantStreamReplaceOptions,
  resolveGeneratingPlaceholderSceneFrame,
  type DesignAssistantImageMark,
  type ReplaceDesignAssistantCanvasImageSceneFrame,
} from "./designAssistantCanvasImage";

export const CANVAS_IMAGE_GENERATOR_TITLE = "图像生成器";
export const CANVAS_VIDEO_GENERATOR_TITLE = "视频生成器";
export const CANVAS_GENERATOR_COMPOSER_PLACEHOLDER = "今天我们要创作什么";

let pendingCanvasGeneratorComposerFocusId: string | null = null;
const pendingCanvasGeneratorTitleDraftByElementId = new Map<string, string>();

/** 发送前暂存浮层中尚未 blur 提交的名称草稿 */
export function registerCanvasGeneratorTitleDraft(
  elementId: string,
  title: string,
): void {
  pendingCanvasGeneratorTitleDraftByElementId.set(elementId, title);
}

export function clearCanvasGeneratorTitleDraft(elementId: string): void {
  pendingCanvasGeneratorTitleDraftByElementId.delete(elementId);
}

function consumeCanvasGeneratorTitleDraft(
  elementId: string,
): string | undefined {
  const draft = pendingCanvasGeneratorTitleDraftByElementId.get(elementId);
  pendingCanvasGeneratorTitleDraftByElementId.delete(elementId);
  return draft;
}

/** 须在 `updateScene` 选中生成器之前调用，确保浮层输入框可自动展开 */
export function requestCanvasGeneratorComposerFocus(elementId: string): void {
  pendingCanvasGeneratorComposerFocusId = elementId;
}

export function consumeCanvasGeneratorComposerFocus(
  elementId: string,
): boolean {
  if (pendingCanvasGeneratorComposerFocusId !== elementId) {
    return false;
  }
  pendingCanvasGeneratorComposerFocusId = null;
  return true;
}

function aspectRatioFromSizeLabel(size: string): number | null {
  const [w, h] = size.split(":").map((part) => Number(part.trim()));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return null;
  }
  return w / h;
}

/** 图元外框宽高比是否与画幅 label（如 `3:4`）一致 */
function sceneFrameMatchesAspectSize(
  frame: { width: number; height: number },
  aspectSize: string,
): boolean {
  const targetRatio = aspectRatioFromSizeLabel(aspectSize);
  if (targetRatio == null) {
    return false;
  }
  const frameRatio = frame.width / frame.height;
  const relativeErr =
    Math.abs(frameRatio - targetRatio) / Math.max(targetRatio, 1e-6);
  return relativeErr <= 0.02;
}

/** 视频占位固定 2K 查表；图像用 UI 清晰度档位 */
export function resolveCanvasGeneratorPlaceholderResolution(
  mediaKind: ModelPreferenceTab,
  options: Pick<ChatPanelGenerationOptions, "resolution">,
): string {
  return mediaKind === "video"
    ? CHAT_VIDEO_PLACEHOLDER_RESOLUTION
    : options.resolution?.trim() || "2K";
}

export type CanvasGeneratorComposerDraft = {
  segments: UserMessageSegment[];
  model?: string;
  time?: number;
  /** 当前画幅（如 `9:16`） */
  size?: string;
  /** 当前清晰度（如 `2K`） */
  resolution?: string;
};

/** 由当前 UI 状态组装待持久化的生成器草稿 */
export function buildCanvasGeneratorComposerDraftPayload(
  segments: UserMessageSegment[],
  options: ChatPanelGenerationOptions,
): CanvasGeneratorComposerDraft {
  return {
    segments,
    model: options.model,
    time: options.time,
    size: activeGenerationSize(options),
    resolution: options.resolution?.trim() || undefined,
  };
}

/** 读取生成器输入区草稿（存于图元 `customData`） */
export function readCanvasGeneratorComposerDraft(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): CanvasGeneratorComposerDraft | null {
  if (api.isDestroyed) {
    return null;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image" || !isCanvasGeneratorElement(el)) {
    return null;
  }
  const mark = readDesignAssistantImageMark(el.customData);
  if (!mark) {
    return null;
  }
  const segments = mark.canvasGeneratorComposerSegments ?? [];
  const model = mark.canvasGeneratorComposerModel?.trim();
  const time = mark.canvasGeneratorComposerTime;
  const size = mark.canvasGeneratorSize?.trim();
  const resolution = mark.canvasGeneratorResolution?.trim();
  if (
    !hasComposerSegmentsContent(segments) &&
    !model &&
    time == null &&
    !size &&
    !resolution
  ) {
    return null;
  }
  return {
    segments,
    ...(model ? { model } : {}),
    ...(time != null ? { time } : {}),
    ...(size ? { size } : {}),
    ...(resolution ? { resolution } : {}),
  };
}

/** 将生成器输入区草稿写入图元 `customData`，随项目场景持久化 */
export function persistCanvasGeneratorComposerDraft(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  draft: CanvasGeneratorComposerDraft,
): void {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image" || !isCanvasGeneratorElement(el)) {
    return;
  }
  const prevMark = readDesignAssistantImageMark(el.customData);
  const kind =
    prevMark?.canvasGeneratorKind ?? readCanvasGeneratorKind(el) ?? "image";
  const hasSegments = hasComposerSegmentsContent(draft.segments);
  const model = draft.model?.trim();
  const time =
    typeof draft.time === "number" &&
    Number.isFinite(draft.time) &&
    draft.time > 0
      ? draft.time
      : undefined;
  const size = draft.size?.trim();
  const resolution = draft.resolution?.trim();

  const nextMark: DesignAssistantImageMark = mergeCanvasGeneratorMark(
    prevMark,
    {
      canvasGeneratorKind: kind,
      canvasGeneratorSize: size || prevMark?.canvasGeneratorSize,
      canvasGeneratorResolution:
        resolution || prevMark?.canvasGeneratorResolution,
    },
  );

  if (hasSegments) {
    nextMark.canvasGeneratorComposerSegments = draft.segments;
  } else {
    delete nextMark.canvasGeneratorComposerSegments;
  }
  if (model) {
    nextMark.canvasGeneratorComposerModel = model;
  } else {
    delete nextMark.canvasGeneratorComposerModel;
  }
  if (time != null) {
    nextMark.canvasGeneratorComposerTime = time;
  } else {
    delete nextMark.canvasGeneratorComposerTime;
  }

  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
  api.mutateElement(el, {
    customData: {
      ...prevCustom,
      [DESIGN_ASSISTANT_IMAGE_MARK]: nextMark,
    },
  });
}

export function clearCanvasGeneratorComposerDraft(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): void {
  persistCanvasGeneratorComposerDraft(api, elementId, { segments: [] });
}

export function isCanvasGeneratorElement(el: {
  type: string;
  isDeleted: boolean;
  customData?: Record<string, unknown> | null;
}): boolean {
  return isCanvasGeneratorImageElement(el);
}

export { isCanvasGeneratorPlaceholderElement } from "./designAssistantCanvasImage";

function applyCanvasGeneratorMarkToElement(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  sourceMark: DesignAssistantImageMark | null,
): void {
  const generatorFields = pickCanvasGeneratorMarkFields(sourceMark);
  if (!generatorFields.canvasGeneratorKind || api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image") {
    return;
  }
  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
  const prevMark = readDesignAssistantImageMark(prevCustom);
  api.mutateElement(el, {
    customData: {
      ...prevCustom,
      [DESIGN_ASSISTANT_IMAGE_MARK]: {
        title: sourceMark?.title?.trim() || prevMark?.title || "",
        ...generatorFields,
      },
    },
  });
}

export function readCanvasGeneratorKind(el: {
  customData?: Record<string, unknown> | null;
}): ModelPreferenceTab | null {
  const kind = readDesignAssistantImageMark(el.customData)?.canvasGeneratorKind;
  return kind === "image" || kind === "video" ? kind : null;
}

const imageHasLoadableBinary = (
  fileId: FileId | null | undefined,
  files: BinaryFiles,
): boolean => {
  if (!fileId) {
    return false;
  }
  const bin = files[fileId];
  return !!bin && typeof bin.dataURL === "string" && bin.dataURL.length > 0;
};

async function createGeneratorPlaceholderFile(
  displayW: number,
  displayH: number,
  theme: typeof THEME[keyof typeof THEME],
  existingFileId?: FileId | null,
): Promise<{ fileId: FileId; fileData: BinaryFileData }> {
  const svg = buildDesignAssistantPlaceholderCardSvg(displayW, displayH, theme);
  const blob = new Blob([svg], { type: MIME_TYPES.svg });
  const file = new File([blob], "canvas-generator-placeholder.svg", {
    type: MIME_TYPES.svg,
  });
  const generatedFileId = (await generateIdFromFile(file)) as FileId;
  const fileId = existingFileId ?? generatedFileId;
  const dataURL = (await getDataURL(file)) as BinaryFileData["dataURL"];
  const now = Date.now();
  return {
    fileId,
    fileData: {
      id: fileId,
      mimeType: MIME_TYPES.svg,
      dataURL,
      created: now,
      lastRetrieved: now,
    },
  };
}

/**
 * 服务端只存 elements/appState，生成器占位 SVG 常在本地 files-db；
 * hydrate 时补全缺失二进制，避免 {@link sanitizeCanvasSceneElements} 剔除图元。
 */
export async function repairCanvasGeneratorPlaceholderFilesInScene(
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  theme: typeof THEME[keyof typeof THEME] = THEME.LIGHT,
): Promise<{ elements: ExcalidrawElement[]; files: BinaryFiles }> {
  const nextFiles = { ...files };
  const nextElements: ExcalidrawElement[] = [...elements];
  const repairs: Promise<void>[] = [];

  for (let index = 0; index < nextElements.length; index++) {
    const el = nextElements[index]!;
    if (el.type !== "image" || el.isDeleted || !isCanvasGeneratorElement(el)) {
      continue;
    }
    if (imageHasLoadableBinary(el.fileId, nextFiles)) {
      continue;
    }

    const displayW = Math.max(1, Math.round(el.width));
    const displayH = Math.max(1, Math.round(el.height));
    const elementIndex = index;
    repairs.push(
      createGeneratorPlaceholderFile(displayW, displayH, theme, el.fileId).then(
        ({ fileId, fileData }) => {
          nextFiles[fileId] = fileData;
          const current = nextElements[elementIndex];
          if (!current || current.type !== "image") {
            return;
          }
          nextElements[elementIndex] = {
            ...current,
            fileId,
            status: "saved",
          };
        },
      ),
    );
  }

  if (repairs.length) {
    await Promise.all(repairs);
  }

  return { elements: nextElements, files: nextFiles };
}

function generatorTitleForKind(kind: ModelPreferenceTab): string {
  return kind === "video"
    ? CANVAS_VIDEO_GENERATOR_TITLE
    : CANVAS_IMAGE_GENERATOR_TITLE;
}

function mergeCanvasGeneratorMark(
  prevMark: DesignAssistantImageMark | null,
  patch: {
    title?: string;
    canvasGeneratorKind: ModelPreferenceTab;
    canvasGeneratorSize?: string;
    canvasGeneratorResolution?: string;
  },
): DesignAssistantImageMark {
  return {
    ...prevMark,
    title:
      patch.title ??
      prevMark?.title ??
      generatorTitleForKind(patch.canvasGeneratorKind),
    canvasGeneratorKind: patch.canvasGeneratorKind,
    ...(patch.canvasGeneratorSize ?? prevMark?.canvasGeneratorSize
      ? {
          canvasGeneratorSize:
            patch.canvasGeneratorSize ?? prevMark?.canvasGeneratorSize,
        }
      : {}),
    ...(patch.canvasGeneratorResolution ?? prevMark?.canvasGeneratorResolution
      ? {
          canvasGeneratorResolution:
            patch.canvasGeneratorResolution ??
            prevMark?.canvasGeneratorResolution,
        }
      : {}),
  };
}

/** 生成完成后使用的名称：沿用生成器上的名称（含未 blur 的编辑草稿） */
export function resolveCanvasGeneratorOutputTitle(
  elementId: string,
  markTitle: string | undefined,
  outputType: "image" | "video",
  model: string,
): string {
  const trimmed = (
    consumeCanvasGeneratorTitleDraft(elementId) ??
    markTitle ??
    ""
  ).trim();
  if (trimmed) {
    return trimmed;
  }
  if (outputType === "video") {
    return (
      modelTitleFromGenerationOptions(model) || CANVAS_VIDEO_GENERATOR_TITLE
    );
  }
  return CANVAS_IMAGE_GENERATOR_TITLE;
}

/** 更新画布生成器占位上的可编辑名称 */
export function updateCanvasGeneratorElementTitle(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  title: string,
): void {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image" || !isCanvasGeneratorElement(el)) {
    return;
  }
  const prevMark = readDesignAssistantImageMark(el.customData);
  const kind =
    prevMark?.canvasGeneratorKind ?? readCanvasGeneratorKind(el) ?? "image";
  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};
  api.mutateElement(el, {
    customData: {
      ...prevCustom,
      [DESIGN_ASSISTANT_IMAGE_MARK]: mergeCanvasGeneratorMark(prevMark, {
        title: title.trim(),
        canvasGeneratorKind: kind,
        canvasGeneratorSize: prevMark?.canvasGeneratorSize,
        canvasGeneratorResolution: prevMark?.canvasGeneratorResolution,
      }),
    },
  });
}

function resolveInsertSceneFrame(
  api: ExcalidrawImperativeAPI,
  displayW: number,
  displayH: number,
): ReplaceDesignAssistantCanvasImageSceneFrame {
  const appState = api.getAppState();
  const { x: cx, y: cy } = viewportCoordsToSceneCoords(
    {
      clientX: appState.offsetLeft + appState.width / 2,
      clientY: appState.offsetTop + appState.height / 2,
    },
    appState,
  );
  return resolveGeneratingPlaceholderSceneFrame(
    api,
    cx,
    cy,
    displayW,
    displayH,
  );
}

/** 在画布视口中心插入图像/视频生成器占位，并选中 */
export async function insertCanvasImageGenerator(
  api: ExcalidrawImperativeAPI,
  kind: ModelPreferenceTab = "image",
): Promise<string | null> {
  if (api.isDestroyed) {
    return null;
  }

  try {
    const defaults = getDefaultGenerationOptionsFromDict();
    const aspectSize =
      (kind === "video" ? defaults.videoSize : defaults.imageSize) || "1:1";
    const resolution = resolveCanvasGeneratorPlaceholderResolution(
      kind,
      defaults,
    );
    const { width: displayW, height: displayH } =
      computeChatGenerationPlaceholderDisplaySize(aspectSize, resolution);
    const sceneFrame = resolveInsertSceneFrame(api, displayW, displayH);
    const theme = api.getAppState().theme;
    const { fileId, fileData } = await createGeneratorPlaceholderFile(
      displayW,
      displayH,
      theme,
    );

    api.addFiles([fileData]);

    const imageEl: ExcalidrawImageElement = newImageElement({
      type: "image",
      x: sceneFrame.centerX - displayW / 2,
      y: sceneFrame.centerY - displayH / 2,
      width: displayW,
      height: displayH,
      fileId,
      status: "saved",
      customData: {
        [DESIGN_ASSISTANT_IMAGE_MARK]: {
          title: generatorTitleForKind(kind),
          canvasGeneratorKind: kind,
          canvasGeneratorSize: aspectSize,
          canvasGeneratorResolution: resolution,
        },
      },
    });

    requestCanvasGeneratorComposerFocus(imageEl.id);

    api.updateScene({
      elements: finalizeElementsForSceneUpdate([
        ...api.getSceneElements(),
        imageEl,
      ]),
      appState: {
        selectedElementIds: { [imageEl.id]: true },
        selectedGroupIds: {},
        editingGroupId: null,
        croppingElementId: null,
      },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });

    return imageEl.id;
  } catch {
    showAppToast("无法插入生成器", "error");
    return null;
  }
}

/** 画幅 / 清晰度变更时同步占位尺寸与占位 SVG */
export async function resizeCanvasGeneratorElement(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  size: string,
  resolution: string,
): Promise<void> {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image" || !isCanvasGeneratorElement(el)) {
    return;
  }
  const sceneFrame = readImageElementSceneFrame(el);
  const { width, height } = computeChatGenerationPlaceholderDisplaySize(
    size,
    resolution,
  );
  const theme = api.getAppState().theme;
  const { fileId, fileData } = await createGeneratorPlaceholderFile(
    width,
    height,
    theme,
  );
  api.addFiles([fileData]);

  const prevMark = readDesignAssistantImageMark(el.customData);
  const kind =
    prevMark?.canvasGeneratorKind ?? readCanvasGeneratorKind(el) ?? "image";
  api.updateScene({
    elements: finalizeElementsForSceneUpdate(
      api.getSceneElements().map((item) => {
        if (item.id !== elementId || item.type !== "image") {
          return item;
        }
        return {
          ...item,
          x: sceneFrame.centerX - width / 2,
          y: sceneFrame.centerY - height / 2,
          width,
          height,
          fileId,
          customData: {
            ...item.customData,
            [DESIGN_ASSISTANT_IMAGE_MARK]: mergeCanvasGeneratorMark(prevMark, {
              canvasGeneratorKind: kind,
              canvasGeneratorSize: size,
              canvasGeneratorResolution: resolution,
            }),
          },
        };
      }),
    ),
    captureUpdate: CaptureUpdateAction.NEVER,
  });
}

/** 发送生成时：外框比例与目标画幅一致则保留（含成图实际像素与查表偏差）；否则按画幅+清晰度重算 */
function resolveCanvasGeneratorGeneratingSceneFrame(
  el: ExcalidrawImageElement,
  aspectSize: string,
  resolution: string,
): ReplaceDesignAssistantCanvasImageSceneFrame {
  const currentFrame = readImageElementSceneFrame(el);
  if (sceneFrameMatchesAspectSize(currentFrame, aspectSize)) {
    return currentFrame;
  }

  const { width, height } = computeChatGenerationPlaceholderDisplaySize(
    aspectSize,
    resolution,
  );
  return {
    centerX: currentFrame.centerX,
    centerY: currentFrame.centerY,
    width,
    height,
  };
}

async function promoteGeneratorToGeneratingPlaceholder(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  aspectSize: string,
  resolution: string,
): Promise<string | null> {
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image" || !isCanvasGeneratorElement(el)) {
    return null;
  }
  const sourceMark = readDesignAssistantImageMark(el.customData);
  const sceneFrame = resolveCanvasGeneratorGeneratingSceneFrame(
    el,
    aspectSize,
    resolution,
  );
  api.updateScene({
    elements: finalizeElementsForSceneUpdate(
      api.getSceneElements().filter((e) => e.id !== elementId),
    ),
    appState: {
      selectedElementIds: {},
      selectedGroupIds: {},
    },
    captureUpdate: CaptureUpdateAction.EVENTUALLY,
  });
  const placeholderId = await insertDesignAssistantGeneratingPlaceholder(
    api,
    aspectSize,
    resolution,
    sceneFrame,
  );
  if (placeholderId && sourceMark?.canvasGeneratorKind) {
    applyCanvasGeneratorMarkToElement(
      api,
      placeholderId,
      mergeCanvasGeneratorMark(sourceMark, {
        canvasGeneratorKind: sourceMark.canvasGeneratorKind,
        canvasGeneratorSize: aspectSize,
        canvasGeneratorResolution: resolution,
      }),
    );
  }
  return placeholderId;
}

type CanvasGeneratorSendRollbackSnapshot = {
  element: ExcalidrawImageElement;
};

function cloneCanvasGeneratorImageElement(
  el: ExcalidrawImageElement,
): ExcalidrawImageElement {
  return {
    ...el,
    customData:
      el.customData && typeof el.customData === "object"
        ? (JSON.parse(JSON.stringify(el.customData)) as Record<string, unknown>)
        : el.customData,
    crop: el.crop ? { ...el.crop } : el.crop,
  };
}

/** 发送前快照：生成失败时可还原成图/占位与输入区草稿 */
function captureCanvasGeneratorSendRollback(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): CanvasGeneratorSendRollbackSnapshot | null {
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image" || !isCanvasGeneratorElement(el)) {
    return null;
  }
  return { element: cloneCanvasGeneratorImageElement(el) };
}

function restoreCanvasGeneratorAfterSendFailure(
  api: ExcalidrawImperativeAPI,
  snapshot: CanvasGeneratorSendRollbackSnapshot,
  placeholderId: string | null,
): void {
  if (api.isDestroyed) {
    return;
  }
  removeDesignAssistantCanvasPlaceholder(api, placeholderId);

  const restored = snapshot.element;
  const nextElements = finalizeElementsForSceneUpdate([
    ...api
      .getSceneElements()
      .filter((e) => e.id !== restored.id && !e.isDeleted),
    restored,
  ]);

  requestCanvasGeneratorComposerFocus(restored.id);
  api.updateScene({
    elements: nextElements,
    appState: {
      selectedElementIds: { [restored.id]: true },
      selectedGroupIds: {},
      editingGroupId: null,
      croppingElementId: null,
    },
    captureUpdate: CaptureUpdateAction.NEVER,
  });
}

export async function sendCanvasImageGenerator(params: {
  api: ExcalidrawImperativeAPI;
  elementId: string;
  question: string;
  generationOptions: ChatPanelGenerationOptions;
  composerRefs?: {
    image: string[];
    video: string[];
    user_upload_file_ids: string[];
    file_id_names: { file_id: string; file_name: string }[];
    user_quote_md?: ChatStreamNewUserQuoteMdItem[];
  };
}): Promise<boolean> {
  const { api, elementId, question, generationOptions, composerRefs } = params;
  if (api.isDestroyed) {
    return false;
  }

  const trimmedQuestion = question.trim();
  if (!trimmedQuestion) {
    showAppToast("请输入创作描述", "warning");
    return false;
  }

  const sourceEl = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  const sourceMarkTitle =
    sourceEl && sourceEl.type === "image"
      ? readDesignAssistantImageMark(sourceEl.customData)?.title
      : undefined;

  const activeSize = activeGenerationSize(generationOptions);
  const placeholderResolution = resolveCanvasGeneratorPlaceholderResolution(
    generationOptions.type,
    generationOptions,
  );

  const rollback = captureCanvasGeneratorSendRollback(api, elementId);

  const placeholderId = await promoteGeneratorToGeneratingPlaceholder(
    api,
    elementId,
    activeSize,
    placeholderResolution,
  );
  if (!placeholderId) {
    showAppToast("无法开始生成", "error");
    return false;
  }

  const restoreOnFailure = () => {
    if (rollback) {
      restoreCanvasGeneratorAfterSendFailure(api, rollback, placeholderId);
    } else {
      removeDesignAssistantCanvasPlaceholder(api, placeholderId);
    }
  };

  let wbfhDataForWritingLog: ChatStreamWbfhApiResponse["data"] | undefined;

  const refs = composerRefs ?? {
    image: generationOptions.image,
    video: [],
    user_upload_file_ids: generationOptions.user_upload_file_ids,
    file_id_names: generationOptions.image.map((_, index) => ({
      file_id: generationOptions.user_upload_file_ids[index] ?? "",
      file_name: "",
    })),
    user_quote_md: [],
  };

  const body = buildChatStreamNewRequestBody(generationOptions, {
    question: trimmedQuestion,
    chat_type: 2,
    hbProjectId: resolveHbProjectIdForApi(),
    skillsConfigId: "",
    video: refs.video,
    file_id_names: refs.file_id_names,
    user_quote_md: refs.user_quote_md,
    image: refs.image,
    user_upload_file_ids: refs.user_upload_file_ids,
  });

  setCanvasConversationGenerating(true);
  try {
    const [wbfhResult, newStreamResult] = await Promise.all([
      (async () => {
        try {
          const wbfhBody: ChatStreamWbfhRequestBody = {
            question: trimmedQuestion,
            hbProjectId: resolveHbProjectIdForApi(),
          };
          const response = await v1Fetch(API_V1.CHAT_STREAM_WBFH, {
            method: "POST",
            headers: v1JsonRequestHeaders(),
            body: JSON.stringify(wbfhBody),
          });
          const json = (await response.json()) as ChatStreamWbfhApiResponse;
          if (!response.ok || json.success !== true || !json.data) {
            return { ok: false as const };
          }
          return { ok: true as const, data: json.data };
        } catch (error) {
          if (isV1UnauthorizedRedirectError(error)) {
            throw error;
          }
          return { ok: false as const };
        }
      })(),
      (async () => {
        let response: Response | undefined;
        try {
          response = await v1Fetch(API_V1.CHAT_STREAM_NEW, {
            method: "POST",
            headers: v1JsonRequestHeaders(),
            body: JSON.stringify(body),
          });
          const json = (await response.json()) as ChatStreamNewApiResponse;

          if (!response.ok || json.success !== true || !json.data?.url) {
            return {
              ok: false as const,
              message: resolveGenerationStreamNewFailureMessage({
                httpStatus: response.status,
                apiMessage: json.message,
              }),
            };
          }

          return { ok: true as const, data: json.data };
        } catch (error) {
          if (isV1UnauthorizedRedirectError(error)) {
            throw error;
          }
          return {
            ok: false as const,
            message: resolveGenerationStreamNewFailureMessage({
              httpStatus: response?.status,
              error,
            }),
          };
        }
      })(),
    ]);

    if (!newStreamResult.ok) {
      restoreOnFailure();
      showAppToast(newStreamResult.message, "error");
      return false;
    }

    if (wbfhResult.ok) {
      wbfhDataForWritingLog = wbfhResult.data;
    }

    const json = { data: newStreamResult.data };
    updateAppV1UserBalanceFromApi({
      balance: json.data.balance,
      balance_points: json.data.balance_points,
    });

    const outputType = outputTypeFromChatStreamNewApiType(json.data.type);
    const phEl = api
      .getSceneElements()
      .find(
        (x) => x.id === placeholderId && !x.isDeleted && x.type === "image",
      );
    const replaceOptions =
      phEl && phEl.type === "image"
        ? resolveDesignAssistantStreamReplaceOptions(activeSize, phEl)
        : undefined;

    const title = resolveCanvasGeneratorOutputTitle(
      elementId,
      sourceMarkTitle,
      outputType === "video" ? "video" : "image",
      generationOptions.model,
    );

    await replaceDesignAssistantCanvasMediaFromStream(
      api,
      placeholderId,
      outputType === "video" ? "video" : "image",
      json.data.url,
      json.data.dataUrl,
      title,
      json.data.fileId,
      replaceOptions,
    );

    if (outputType !== "video") {
      requestCanvasGeneratorComposerFocus(placeholderId);
      api.updateScene({
        appState: {
          selectedElementIds: { [placeholderId]: true },
          selectedGroupIds: {},
          editingGroupId: null,
          croppingElementId: null,
        },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }

    const mouseLogId = json.data.mouseLogId?.trim();
    if (mouseLogId && wbfhDataForWritingLog) {
      void v1Fetch(API_V1.CHAT_MOUSE_LOG_WRITING, {
        method: "POST",
        headers: v1JsonRequestHeaders(),
        body: JSON.stringify({
          mouseLogId,
          writing: JSON.stringify(wbfhDataForWritingLog),
        }),
      }).catch((error) => {
        if (isV1UnauthorizedRedirectError(error)) {
        }
      });
    }

    showAppToast("生成完成", "success");
    return true;
  } catch (error) {
    restoreOnFailure();
    if (isV1UnauthorizedRedirectError(error)) {
      return false;
    }
    showAppToast("生成失败，请稍后重试", "error");
    return false;
  } finally {
    setCanvasConversationGenerating(false);
  }
}
