import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { showAppToast } from "./appToast";

/** 上传图片最长边与最短边之比上限（即宽高比不可超过 1:3） */
export const MAX_IMAGE_PIXEL_ASPECT_RATIO = 3;

/** 与 {@link ImagePixelAspectRatioError} 的 `name` 一致，供画布插入失败时识别 */
export const IMAGE_PIXEL_ASPECT_RATIO_ERROR_NAME = "ImagePixelAspectRatioError";

export function imagePixelAspectRatioErrorMessage(
  maxRatio: number = MAX_IMAGE_PIXEL_ASPECT_RATIO,
): string {
  return `图片宽高比不能超过 1:${maxRatio}`;
}

export class ImagePixelAspectRatioError extends Error {
  constructor(message = imagePixelAspectRatioErrorMessage()) {
    super(message);
    this.name = IMAGE_PIXEL_ASPECT_RATIO_ERROR_NAME;
  }
}

export const IMAGE_UPLOAD_SUCCESS_MESSAGE = "图片上传成功";

export const VIDEO_UPLOAD_SUCCESS_MESSAGE = "视频上传成功";

/** 统一用 Toast 展示图片上传相关提示 */
export function notifyImageUploadToast(
  api: ExcalidrawImperativeAPI | null | undefined,
  message: string,
  variant: "success" | "warning" | "error" | "info" = "error",
): void {
  if (api && !api.isDestroyed) {
    api.setToast({ message, variant, closable: true });
    return;
  }
  showAppToast(message, variant);
}

export function notifyImageUploadSuccess(
  api: ExcalidrawImperativeAPI | null | undefined,
  message: string = IMAGE_UPLOAD_SUCCESS_MESSAGE,
): void {
  notifyImageUploadToast(api, message, "success");
}

export function notifyVideoUploadSuccess(
  api: ExcalidrawImperativeAPI | null | undefined,
  message: string = VIDEO_UPLOAD_SUCCESS_MESSAGE,
): void {
  notifyImageUploadToast(api, message, "success");
}

export function notifyVideoUploadError(
  api: ExcalidrawImperativeAPI | null | undefined,
  err: unknown,
  fallback = "视频上传失败",
): void {
  notifyImageUploadError(api, err, fallback);
}

export function notifyImageUploadError(
  api: ExcalidrawImperativeAPI | null | undefined,
  err: unknown,
  fallback = "图片上传失败",
): void {
  const message =
    err instanceof Error && err.message.trim() ? err.message : fallback;
  notifyImageUploadToast(api, message);
}

export function isImagePixelAspectRatioWithinLimit(
  width: number,
  height: number,
  maxRatio: number = MAX_IMAGE_PIXEL_ASPECT_RATIO,
): boolean {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return false;
  }
  const longer = Math.max(width, height);
  const shorter = Math.min(width, height);
  return longer / shorter <= maxRatio;
}

/** 从本地图片文件读取像素尺寸 */
export async function readImageNaturalSizeFromFile(
  file: File,
): Promise<{ width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("图片解码失败"));
      img.src = objectUrl;
    });
    return { width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** 校验失败时抛出带提示文案的 Error */
export async function assertImagePixelAspectRatioWithinLimit(
  file: File,
  maxRatio: number = MAX_IMAGE_PIXEL_ASPECT_RATIO,
): Promise<void> {
  const { width, height } = await readImageNaturalSizeFromFile(file);
  if (!isImagePixelAspectRatioWithinLimit(width, height, maxRatio)) {
    throw new ImagePixelAspectRatioError(
      imagePixelAspectRatioErrorMessage(maxRatio),
    );
  }
}
