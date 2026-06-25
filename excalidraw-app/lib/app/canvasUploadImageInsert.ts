import { IMAGE_MIME_TYPES, MIME_TYPES } from "@excalidraw/common";

import type { BinaryFileData, DataURL } from "@excalidraw/excalidraw/types";

import { uploadSimpleImage } from "../../api/v1";

import { DESIGN_ASSISTANT_IMAGE_MARK } from "./designAssistantCanvasImage";
import { assertImagePixelAspectRatioWithinLimit } from "./imagePixelAspectRatio";

/** 将接口 `dataBase` 转为 `Image` 可用的 Data URL（已是 `data:image/` 则原样使用，否则按 MIME 拼前缀） */
function dataBaseToDataUrlString(
  dataBase: string,
  fallbackMime: string,
): string {
  if (/^data:image\//i.test(dataBase)) {
    return dataBase;
  }
  const mime = fallbackMime.startsWith("image/")
    ? fallbackMime
    : MIME_TYPES.png;
  return `data:${mime};base64,${dataBase}`;
}

function inferMimeFromDataUrl(dataUrl: string, fallback: string): string {
  const m = /^data:([^;,]+)/i.exec(dataUrl);
  const raw = m?.[1]?.trim();
  if (raw && raw.startsWith("image/")) {
    return raw;
  }
  return fallback.startsWith("image/") ? fallback : MIME_TYPES.png;
}

function normalizeImageMimeForBinary(mime: string): BinaryFileData["mimeType"] {
  const lower = mime.toLowerCase();
  if ((Object.values(IMAGE_MIME_TYPES) as readonly string[]).includes(lower)) {
    return lower as BinaryFileData["mimeType"];
  }
  return MIME_TYPES.png;
}

/** 上传文件在画布上展示的名称（去掉路径与扩展名） */
function canvasImageTitleFromUploadFile(file: File): string {
  const trimmed = file.name.trim();
  if (!trimmed) {
    return "image";
  }
  const base = trimmed.replace(/^.*[/\\]/, "").trim();
  if (!base) {
    return "image";
  }
  const dot = base.lastIndexOf(".");
  if (dot > 0) {
    return base.slice(0, dot);
  }
  return base;
}

/**
 * 走 `upload/simple` 后使用 `dataBase` 插入画布；
 * 写入 {@link DESIGN_ASSISTANT_IMAGE_MARK} 以启用名称/尺寸/工具栏。
 */
export async function prepareCanvasImageFromUploadSimple(file: File): Promise<{
  dataURL: DataURL;
  mimeType: BinaryFileData["mimeType"];
  fileId?: string;
  customData: Record<string, unknown>;
}> {
  await assertImagePixelAspectRatioWithinLimit(file);

  const {
    viewPath,
    dataBase,
    fileId: uploadFileId,
  } = await uploadSimpleImage(file);
  const resolvedFileId = uploadFileId?.trim();
  const asString = dataBaseToDataUrlString(dataBase, file.type);
  const mimeType = normalizeImageMimeForBinary(
    inferMimeFromDataUrl(asString, file.type),
  );
  const dataURL = asString as DataURL;

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("图片解码失败"));
    img.src = dataURL as string;
  });
  const naturalWidth = img.naturalWidth;
  const naturalHeight = img.naturalHeight;
  img.onload = null;
  img.onerror = null;
  img.removeAttribute("src");

  return {
    dataURL,
    mimeType,
    ...(resolvedFileId ? { fileId: resolvedFileId } : {}),
    customData: {
      [DESIGN_ASSISTANT_IMAGE_MARK]: {
        title: canvasImageTitleFromUploadFile(file),
        sourceImageUrl: viewPath.trim(),
        ...(resolvedFileId ? { fileId: resolvedFileId } : {}),
        naturalWidth,
        naturalHeight,
      },
    },
  };
}
