import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { uploadSimpleImage } from "../../../api/v1";
import {
  DESIGN_ASSISTANT_IMAGE_MARK,
  isDesignAssistantGeneratingPlaceholder,
  type DesignAssistantImageMark,
} from "../../../utils/designAssistantCanvasImage";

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
};

function readAssistantImageMark(el: {
  type: string;
  isDeleted: boolean;
  customData?: Record<string, unknown>;
}): DesignAssistantImageMark | null {
  if (el.type !== "image" || el.isDeleted || !el.customData) {
    return null;
  }
  const raw = el.customData[DESIGN_ASSISTANT_IMAGE_MARK];
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const title =
    typeof (raw as DesignAssistantImageMark).title === "string"
      ? (raw as DesignAssistantImageMark).title
      : "";
  const surRaw = (raw as DesignAssistantImageMark).sourceImageUrl;
  const sur = typeof surRaw === "string" ? surRaw.trim() : "";
  const fidRaw = (raw as DesignAssistantImageMark).fileId;
  const fid = typeof fidRaw === "string" ? fidRaw.trim() : "";
  const mark: DesignAssistantImageMark = { title };
  if (sur) {
    mark.sourceImageUrl = sur;
  }
  if (fid) {
    mark.fileId = fid;
  }
  return mark;
}

/** 当前选中的单张设计助手画布图，供输入区虚化胶囊占位 */
export function resolveFocusedCanvasComposerImageRef(
  api: ExcalidrawImperativeAPI | null,
): CanvasComposerImageRef | null {
  if (!api || api.isDestroyed) {
    return null;
  }

  const appState = api.getAppState();
  const selectedIds = Object.keys(appState.selectedElementIds).filter(
    (id) => appState.selectedElementIds[id],
  );
  if (selectedIds.length !== 1) {
    return null;
  }

  const el = api
    .getSceneElements()
    .find((e) => e.id === selectedIds[0] && !e.isDeleted && e.type === "image");
  if (!el || el.type !== "image") {
    return null;
  }

  if (isDesignAssistantGeneratingPlaceholder(el.id)) {
    return null;
  }

  const mark = readAssistantImageMark(el);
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

  const title = mark.title?.trim();
  const fileName = title && title.length > 0 ? title : "画布图片";

  return {
    elementId: el.id,
    fileName,
    previewSrc,
    viewPath,
    ...(markFileId ? { fileId: markFileId } : {}),
    dataURL,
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

  const mark = readAssistantImageMark(el);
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
