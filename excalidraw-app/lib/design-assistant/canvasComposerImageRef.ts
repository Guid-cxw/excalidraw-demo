import {
  getDesignAssistantEmbeddableVideoSrc,
  isDesignAssistantEmbeddableVideoElement,
} from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { uploadSimpleImage } from "../../api/v1";
import {
  isDesignAssistantGeneratingPlaceholderElement,
  isCanvasGeneratorPlaceholderElement,
  readDesignAssistantImageMark,
} from "../app/designAssistantCanvasImage";

export type CanvasComposerMediaKind = "image" | "video";

export type CanvasComposerImageRef = {
  elementId: string;
  fileName: string;
  /** 胶囊缩略图：外链 viewPath 或画布 dataURL */
  previewSrc: string;
  /** 已有上传地址时可直用，无需再传 simple */
  viewPath?: string;
  /** 出图/上传接口 `data.fileId`，写入 `user_upload_file_ids` */
  fileId?: string;
  dataURL?: string;
  mediaType: "image";
};

export type CanvasComposerVideoRef = {
  elementId: string;
  fileName: string;
  viewPath: string;
  fileId?: string;
  mediaType: "video";
};

export type CanvasComposerMediaRef =
  | CanvasComposerImageRef
  | CanvasComposerVideoRef;

const CANVAS_IMAGE_DEFAULT_NAME = "画布图片";
const CANVAS_VIDEO_DEFAULT_NAME = "画布视频";

function getSingleSelectedSceneElement(
  api: ExcalidrawImperativeAPI,
): ExcalidrawElement | null {
  const appState = api.getAppState();
  const selectedIds = Object.keys(appState.selectedElementIds).filter(
    (id) => appState.selectedElementIds[id],
  );
  if (selectedIds.length !== 1) {
    return null;
  }
  return (
    api
      .getSceneElements()
      .find((e) => e.id === selectedIds[0] && !e.isDeleted) ?? null
  );
}

export function getCanvasMediaDisplayName(
  title: string | undefined,
  mediaType: CanvasComposerMediaKind,
): string {
  const trimmed = title?.trim();
  if (trimmed) {
    return trimmed;
  }
  return mediaType === "video"
    ? CANVAS_VIDEO_DEFAULT_NAME
    : CANVAS_IMAGE_DEFAULT_NAME;
}

function resolveCanvasComposerVideoRefFromElement(
  el: ExcalidrawElement,
): CanvasComposerVideoRef | null {
  if (!isDesignAssistantEmbeddableVideoElement(el)) {
    return null;
  }
  const viewPath = getDesignAssistantEmbeddableVideoSrc(el)?.trim() ?? "";
  if (!viewPath) {
    return null;
  }
  const mark = readDesignAssistantImageMark(el.customData);
  return {
    elementId: el.id,
    fileName: getCanvasMediaDisplayName(mark?.title, "video"),
    viewPath,
    mediaType: "video",
    ...(mark?.fileId?.trim() ? { fileId: mark.fileId.trim() } : {}),
  };
}

/** 当前选中的画布媒体（图 / 视频），供输入区虚化胶囊占位 */
export function resolveFocusedCanvasComposerMediaRef(
  api: ExcalidrawImperativeAPI | null,
  mediaType: CanvasComposerMediaKind,
): CanvasComposerMediaRef | null {
  if (!api || api.isDestroyed) {
    return null;
  }

  const el = getSingleSelectedSceneElement(api);
  if (!el) {
    return null;
  }

  if (mediaType === "video") {
    return resolveCanvasComposerVideoRefFromElement(el);
  }

  if (el.type !== "image") {
    return null;
  }
  if (
    isDesignAssistantGeneratingPlaceholderElement(el) ||
    isCanvasGeneratorPlaceholderElement(el)
  ) {
    return null;
  }

  const mark = readDesignAssistantImageMark(el.customData);
  if (!mark) {
    return null;
  }

  const viewPath = mark.sourceImageUrl?.trim() || undefined;
  const markFileId = mark.fileId?.trim() || undefined;
  const bin = el.fileId ? api.getFiles()[el.fileId] : undefined;
  const dataURL =
    typeof bin?.dataURL === "string" && bin.dataURL ? bin.dataURL : undefined;
  const previewSrc = viewPath || dataURL || "";
  if (!previewSrc) {
    return null;
  }

  return {
    elementId: el.id,
    fileName: getCanvasMediaDisplayName(mark.title, "image"),
    previewSrc,
    viewPath,
    mediaType: "image",
    ...(markFileId ? { fileId: markFileId } : {}),
    ...(dataURL ? { dataURL } : {}),
  };
}

/** 将画布视频解析为接口 `video` / `user_upload_file_ids`（上传时已写入 mark，直接复用） */
export function resolveCanvasVideoUploadForApi(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): { viewPath: string; fileId: string } | null {
  if (api.isDestroyed) {
    return null;
  }

  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted);
  if (!el) {
    return null;
  }

  const ref = resolveCanvasComposerVideoRefFromElement(el);
  if (!ref) {
    return null;
  }

  return {
    viewPath: ref.viewPath,
    fileId: ref.fileId?.trim() ?? "",
  };
}

/** 将画布图解析为接口 `image` / `user_upload_file_ids`（有外链则复用 mark.fileId，否则上传） */
export async function resolveCanvasImageUploadForApi(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): Promise<{ viewPath: string; fileId: string } | null> {
  if (api.isDestroyed) {
    return null;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image") {
    return null;
  }

  const mark = readDesignAssistantImageMark(el.customData);
  const reuseUrl = mark?.sourceImageUrl?.trim();
  if (reuseUrl) {
    return {
      viewPath: reuseUrl,
      fileId: mark?.fileId?.trim() ?? "",
    };
  }

  const bin = el.fileId ? api.getFiles()[el.fileId] : undefined;
  const dataURL = bin?.dataURL;
  if (typeof dataURL !== "string" || !dataURL) {
    return null;
  }

  const blob = await (await fetch(dataURL)).blob();
  const mime = bin?.mimeType || blob.type || "image/png";
  const file = new File([blob], "design-assistant-canvas.png", { type: mime });
  const uploaded = await uploadSimpleImage(file);
  return {
    viewPath: uploaded.viewPath,
    fileId: uploaded.fileId.trim(),
  };
}

/** 将画布媒体解析为接口附件字段（视频复用 mark；图片无外链时上传） */
export async function resolveCanvasMediaUploadForApi(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  mediaType: CanvasComposerMediaKind,
): Promise<{ viewPath: string; fileId: string } | null> {
  return mediaType === "video"
    ? resolveCanvasVideoUploadForApi(api, elementId)
    : resolveCanvasImageUploadForApi(api, elementId);
}
