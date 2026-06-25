import { isImageElement } from "@excalidraw/element";

import type { ExcalidrawImageElement } from "@excalidraw/element/types";

/** 是否允许对该图片进入裁剪模式（双击 / Enter / 工具栏裁剪） */
export function isImageCropAllowed(
  element: ExcalidrawImageElement | null | undefined,
  isImageCropDisabled?: (element: ExcalidrawImageElement) => boolean,
): element is ExcalidrawImageElement {
  if (!element || !isImageElement(element)) {
    return false;
  }
  return !isImageCropDisabled?.(element);
}
