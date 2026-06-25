import { arrayToMap } from "@excalidraw/common";
import { getElementBounds } from "@excalidraw/element";

import {
  bakeAdjustedImagesForExport,
  rasterizeImageDataUrlWithCrop,
  rasterizeImageDataUrlWithCssFilter,
} from "@excalidraw/excalidraw/data/imageCanvasFilters";

import type {
  ExcalidrawElement,
  ExcalidrawImageElement,
} from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { PrepareBinaryFilesForExportResult } from "@excalidraw/excalidraw/data/imageCanvasFilters";

import type { BinaryFiles, DataURL } from "@excalidraw/excalidraw/types";

import {
  createDefaultImageAdjustValues,
  imageAdjustValuesToCssFilter,
  isImageAdjustValuesDefault,
  type ImageAdjustValues,
} from "../design-assistant/imageAdjustPanel";

import { viewportAxisAlignedBoundsFromSceneAabb } from "../design-assistant/designAssistantCanvasViewport";

import { readDesignAssistantImageMark } from "./designAssistantCanvasImage";

/** 写入图片 `customData`，供画布渲染读取调整预览 */
export const DESIGN_ASSISTANT_IMAGE_ADJUST_KEY =
  "designAssistantImageAdjust" as const;

export type DesignAssistantImageAdjustPreviewLayout = {
  elementId: string;
  imageMaskLeft: number;
  imageMaskTop: number;
  imageMaskWidth: number;
  imageMaskHeight: number;
  zoomValue: number;
};

/** 滑块拖动时同步写入，避免仅依赖 customData 时画布刷新滞后 */
const runtimeImageAdjustByElementId = new Map<string, ImageAdjustValues>();

export function setRuntimeDesignAssistantImageAdjust(
  elementId: string,
  values: ImageAdjustValues,
): void {
  if (isImageAdjustValuesDefault(values)) {
    runtimeImageAdjustByElementId.delete(elementId);
    return;
  }
  runtimeImageAdjustByElementId.set(elementId, { ...values });
}

export function readDesignAssistantImageAdjust(
  customData: Record<string, unknown> | null | undefined,
): ImageAdjustValues | null {
  if (!customData || typeof customData !== "object") {
    return null;
  }
  const raw = customData[DESIGN_ASSISTANT_IMAGE_ADJUST_KEY];
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const defaults = createDefaultImageAdjustValues();
  const out: ImageAdjustValues = { ...defaults };
  for (const key of Object.keys(defaults)) {
    const v = (raw as Record<string, unknown>)[key];
    if (typeof v === "number" && Number.isFinite(v)) {
      out[key] = v;
    }
  }
  return out;
}

/** 读取某图当前生效的调整参数（拖动中优先 runtime，否则 customData） */
export function resolveDesignAssistantImageAdjustValues(
  elementId: string,
  customData: Record<string, unknown> | null | undefined,
): ImageAdjustValues | null {
  const runtime = runtimeImageAdjustByElementId.get(elementId);
  if (runtime) {
    return runtime;
  }
  return readDesignAssistantImageAdjust(customData);
}

export function computeImageAdjustPreviewLayoutForElement(
  api: ExcalidrawImperativeAPI,
  element: ExcalidrawImageElement,
): DesignAssistantImageAdjustPreviewLayout | null {
  if (api.isDestroyed || element.isDeleted) {
    return null;
  }
  const appState = api.getAppState();
  const elementsMap = arrayToMap(api.getSceneElements());
  const [x1, y1, x2, y2] = getElementBounds(element, elementsMap);
  const mask = viewportAxisAlignedBoundsFromSceneAabb(appState, x1, y1, x2, y2);
  return {
    elementId: element.id,
    imageMaskLeft: mask.left,
    imageMaskTop: mask.top,
    imageMaskWidth: mask.width,
    imageMaskHeight: mask.height,
    zoomValue: appState.zoom.value,
  };
}

export type DesignAssistantImageAdjustPreviewTarget = {
  layout: DesignAssistantImageAdjustPreviewLayout;
  values: ImageAdjustValues;
};

/** 场景中所有已调整且需 DOM 叠层预览的设计助手图片 */
export function collectDesignAssistantImageAdjustPreviews(
  api: ExcalidrawImperativeAPI,
): DesignAssistantImageAdjustPreviewTarget[] {
  if (api.isDestroyed || api.getAppState().viewModeEnabled) {
    return [];
  }
  const targets: DesignAssistantImageAdjustPreviewTarget[] = [];
  for (const el of api.getSceneElements()) {
    if (el.type !== "image" || el.isDeleted) {
      continue;
    }
    if (!readDesignAssistantImageMark(el.customData)) {
      continue;
    }
    const values = resolveDesignAssistantImageAdjustValues(
      el.id,
      el.customData,
    );
    if (values == null || isImageAdjustValuesDefault(values)) {
      continue;
    }
    const layout = computeImageAdjustPreviewLayoutForElement(api, el);
    if (layout == null) {
      continue;
    }
    targets.push({ layout, values });
  }
  return targets;
}

/** 设计助手图片导出用 dataURL：烘焙裁剪与调整参数，与画布所见一致 */
export async function getDesignAssistantImageExportDataUrl(
  element: ExcalidrawImageElement,
  rawDataUrl: string,
): Promise<string> {
  let dataUrl = rawDataUrl;

  if (element.crop) {
    dataUrl = await rasterizeImageDataUrlWithCrop(dataUrl, element);
  }

  const filter = resolveCssFilterForDesignAssistantImage(element);
  if (!filter) {
    return dataUrl;
  }
  return rasterizeImageDataUrlWithCssFilter(dataUrl, filter);
}

function resolveCssFilterForDesignAssistantImage(
  element: ExcalidrawImageElement,
): string | null {
  const values = resolveDesignAssistantImageAdjustValues(
    element.id,
    element.customData,
  );
  if (!values || isImageAdjustValuesDefault(values)) {
    return null;
  }
  return imageAdjustValuesToCssFilter(values);
}

/**
 * 画布实时显示由 DOM 叠层承担（`DesignAssistantImageAdjustOverlays`），此处恒为 null。
 * 导出/复制烘焙见 {@link prepareDesignAssistantFilesForExport}。
 */
export function getImageElementCanvasFilterForDesignAssistant(
  _element: ExcalidrawImageElement,
): string | null {
  return null;
}

/**
 * 导出/复制前将设计助手图片调整烘焙进 files（每张图独立 fileId，支持多图不同调整）。
 */
export async function prepareDesignAssistantFilesForExport(
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
): Promise<PrepareBinaryFilesForExportResult> {
  return bakeAdjustedImagesForExport(elements, files, (el) =>
    resolveCssFilterForDesignAssistantImage(el),
  );
}

export function applyDesignAssistantImageAdjustToElement(
  api: ExcalidrawImperativeAPI,
  elementId: string,
  values: ImageAdjustValues,
): void {
  if (api.isDestroyed) {
    return;
  }
  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted && e.type === "image") as
    | ExcalidrawImageElement
    | undefined;
  if (!el) {
    return;
  }

  const prevCustom =
    el.customData && typeof el.customData === "object"
      ? { ...el.customData }
      : {};

  const nextCustom = { ...prevCustom };
  if (isImageAdjustValuesDefault(values)) {
    delete nextCustom[DESIGN_ASSISTANT_IMAGE_ADJUST_KEY];
  } else {
    nextCustom[DESIGN_ASSISTANT_IMAGE_ADJUST_KEY] = { ...values };
  }

  setRuntimeDesignAssistantImageAdjust(elementId, values);

  api.mutateElement(el, {
    customData: nextCustom,
  });
}
