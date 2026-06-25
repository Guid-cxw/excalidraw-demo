import { MIME_TYPES } from "@excalidraw/common";

import type {
  ExcalidrawElement,
  ExcalidrawImageElement,
  FileId,
  ImageCrop,
} from "@excalidraw/element/types";

import type { BinaryFiles, DataURL } from "../types";

const EXPORT_FILE_ID_SUFFIX = "__da-export";

const loadHtmlImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image decode"));
    img.src = src;
  });

const rasterizeToPngDataUrl = (
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  fallback: string,
): string => {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return fallback;
  }
  draw(ctx, w, h);
  return canvas.toDataURL(MIME_TYPES.png);
};

/**
 * 将 crop 源区映射到实际位图尺寸并限制在图像范围内（仅导出用，不修改元素）。
 * 与画布 renderElement 中 drawImage 裁剪逻辑一致。
 */
const resolveCropSourceForImage = (
  crop: ImageCrop,
  imageNaturalWidth: number,
  imageNaturalHeight: number,
): { x: number; y: number; width: number; height: number } => {
  const scaleX =
    crop.naturalWidth > 0 ? imageNaturalWidth / crop.naturalWidth : 1;
  const scaleY =
    crop.naturalHeight > 0 ? imageNaturalHeight / crop.naturalHeight : 1;

  let x = crop.x * scaleX;
  let y = crop.y * scaleY;
  let width = crop.width * scaleX;
  let height = crop.height * scaleY;

  x = Math.max(0, Math.min(x, imageNaturalWidth - 1));
  y = Math.max(0, Math.min(y, imageNaturalHeight - 1));
  width = Math.max(1, Math.min(width, imageNaturalWidth - x));
  height = Math.max(1, Math.min(height, imageNaturalHeight - y));

  return { x, y, width, height };
};

/** 将 CSS filter 烘焙进位图 dataURL（导出/复制前使用，避免依赖绘制时 context.filter） */
export const rasterizeImageDataUrlWithCssFilter = async (
  dataUrl: string,
  filter: string,
): Promise<string> => {
  try {
    const img = await loadHtmlImage(dataUrl);
    return rasterizeToPngDataUrl(
      img.naturalWidth,
      img.naturalHeight,
      (ctx, w, h) => {
        ctx.filter = filter;
        ctx.drawImage(img, 0, 0, w, h);
      },
      dataUrl,
    );
  } catch {
    return dataUrl;
  }
};

/** 将图片裁剪区域烘焙进位图 dataURL（与画布 drawImage 裁剪一致） */
export const rasterizeImageDataUrlWithCrop = async (
  dataUrl: string,
  element: ExcalidrawImageElement,
): Promise<string> => {
  const crop = element.crop;
  if (!crop) {
    return dataUrl;
  }

  try {
    const img = await loadHtmlImage(dataUrl);
    const src = resolveCropSourceForImage(
      crop,
      img.naturalWidth,
      img.naturalHeight,
    );
    const flipX = element.scale[0] === -1;
    const flipY = element.scale[1] === -1;

    return rasterizeToPngDataUrl(
      src.width,
      src.height,
      (ctx, w, h) => {
        if (flipX || flipY) {
          ctx.translate(flipX ? w : 0, flipY ? h : 0);
          ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        }
        ctx.drawImage(img, src.x, src.y, src.width, src.height, 0, 0, w, h);
      },
      dataUrl,
    );
  } catch {
    return dataUrl;
  }
};

export type PrepareBinaryFilesForExportResult = {
  files: BinaryFiles;
  elements: readonly ExcalidrawElement[];
  /** 已为部分图元写入独立烘焙 file，SVG 导出应禁用跨图元图片复用 */
  remappedImageFileIds: boolean;
};

/**
 * 导出前烘焙图片滤镜。每张已调整图使用独立 export fileId（始终从原始 files 读取），
 * 避免多图共享 fileId 或 SVG reuseImages 导致样式错乱。
 */
export const bakeAdjustedImagesForExport = async (
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  getFilter: (element: ExcalidrawImageElement) => string | null,
): Promise<PrepareBinaryFilesForExportResult> => {
  const nextFiles: BinaryFiles = { ...files };
  const exportFileIdByElementId = new Map<string, FileId>();
  let remappedImageFileIds = false;

  for (const el of elements) {
    if (el.isDeleted || el.type !== "image") {
      continue;
    }
    const imageEl = el as ExcalidrawImageElement;
    if (!imageEl.fileId) {
      continue;
    }
    const filter = getFilter(imageEl);
    if (!filter) {
      continue;
    }

    const originalFile = files[imageEl.fileId];
    const dataURL = originalFile?.dataURL;
    if (typeof dataURL !== "string" || !dataURL) {
      continue;
    }

    try {
      const baked = await rasterizeImageDataUrlWithCssFilter(dataURL, filter);
      const exportFileId = `${imageEl.id}${EXPORT_FILE_ID_SUFFIX}` as FileId;
      nextFiles[exportFileId] = {
        ...originalFile,
        id: exportFileId,
        dataURL: baked as DataURL,
        mimeType: MIME_TYPES.png,
      };
      exportFileIdByElementId.set(imageEl.id, exportFileId);
      remappedImageFileIds = true;
    } catch (error) {
      console.warn("image filter bake failed", error);
    }
  }

  if (!remappedImageFileIds) {
    return { files, elements, remappedImageFileIds: false };
  }

  const elementsForExport = elements.map((el) => {
    const exportFileId = exportFileIdByElementId.get(el.id);
    if (!exportFileId || el.type !== "image") {
      return el;
    }
    return { ...el, fileId: exportFileId };
  });

  return {
    files: nextFiles,
    elements: elementsForExport,
    remappedImageFileIds: true,
  };
};

/** 导出前为带滤镜的图片生成已烘焙的 files 副本（每张图独立 fileId） */
export const prepareFilesWithImageCanvasFiltersForExport = async (
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  getImageElementCanvasFilter?: (
    element: ExcalidrawImageElement,
  ) => string | null,
): Promise<PrepareBinaryFilesForExportResult> => {
  if (!getImageElementCanvasFilter) {
    return { files, elements, remappedImageFileIds: false };
  }
  return bakeAdjustedImagesForExport(
    elements,
    files,
    getImageElementCanvasFilter,
  );
};
