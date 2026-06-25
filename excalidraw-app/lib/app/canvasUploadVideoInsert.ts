import { viewportCoordsToSceneCoords } from "@excalidraw/common";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { uploadSimpleImage } from "../../api/v1";

import { insertDesignAssistantVideoAtScene } from "./designAssistantCanvasImage";
import {
  notifyVideoUploadError,
  notifyVideoUploadSuccess,
} from "./imagePixelAspectRatio";

const VIDEO_FILE_ACCEPT =
  "video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.webm,.mov,.m4v";

const VIDEO_FILE_EXTENSIONS = new Set(["mp4", "webm", "mov", "m4v"]);

/** 将上传文件名转为画布展示标题 */
function canvasVideoTitleFromUploadFile(file: File): string {
  const trimmed = file.name.trim();
  if (!trimmed) {
    return "video";
  }
  const base = trimmed.replace(/^.*[/\\]/, "").trim();
  if (!base) {
    return "video";
  }
  const dot = base.lastIndexOf(".");
  if (dot > 0) {
    return base.slice(0, dot);
  }
  return base;
}

export function isSupportedCanvasVideoUploadFile(file: File): boolean {
  if (file.type.startsWith("video/")) {
    return true;
  }
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext != null && VIDEO_FILE_EXTENSIONS.has(ext);
}

export const CANVAS_VIDEO_FILE_INPUT_ACCEPT = VIDEO_FILE_ACCEPT;

/**
 * 上传视频并在视口中心插入可播放的 embeddable 图元。
 */
export async function insertCanvasVideoFromUpload(
  api: ExcalidrawImperativeAPI,
  file: File,
): Promise<boolean> {
  if (api.isDestroyed) {
    return false;
  }
  if (!isSupportedCanvasVideoUploadFile(file)) {
    throw new Error("不支持的视频格式");
  }

  const { viewPath, fileId: uploadFileId } = await uploadSimpleImage(file);
  const videoUrl = viewPath.trim();
  if (!videoUrl) {
    throw new Error("视频上传失败");
  }

  const appState = api.getAppState();
  const { x, y } = viewportCoordsToSceneCoords(
    {
      clientX: appState.width / 2 + appState.offsetLeft,
      clientY: appState.height / 2 + appState.offsetTop,
    },
    appState,
  );

  const inserted = await insertDesignAssistantVideoAtScene(
    api,
    videoUrl,
    x,
    y,
    canvasVideoTitleFromUploadFile(file),
    uploadFileId?.trim(),
  );
  if (!inserted) {
    throw new Error("视频插入画布失败");
  }

  notifyVideoUploadSuccess(api);
  return true;
}

export async function insertCanvasVideoFromUploadSafe(
  api: ExcalidrawImperativeAPI | null,
  file: File,
): Promise<boolean> {
  if (!api || api.isDestroyed) {
    return false;
  }
  try {
    return await insertCanvasVideoFromUpload(api, file);
  } catch (err) {
    notifyVideoUploadError(api, err);
    return false;
  }
}
