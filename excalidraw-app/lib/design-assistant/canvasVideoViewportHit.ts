import { arrayToMap } from "@excalidraw/common";
import {
  getElementBounds,
  isDesignAssistantEmbeddableVideoElement,
} from "@excalidraw/element";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { readDesignAssistantImageMark } from "../app/designAssistantCanvasImage";
import {
  isPointerInViewportRect,
  viewportAxisAlignedBoundsFromSceneAabb,
} from "../app/viewportRectHit";

/** 视口坐标下最上层的设计助手成视频（与场景元素 z-order 一致，自顶向下命中） */
export function getTopmostDesignAssistantVideoElementIdAtViewport(
  api: ExcalidrawImperativeAPI,
  clientX: number,
  clientY: number,
): string | null {
  if (api.isDestroyed) {
    return null;
  }

  const appState = api.getAppState();
  const elements = api.getSceneElements();
  const elementsMap = arrayToMap(elements);

  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i]!;
    if (
      el.isDeleted ||
      el.locked ||
      !isDesignAssistantEmbeddableVideoElement(el) ||
      !readDesignAssistantImageMark(el.customData)
    ) {
      continue;
    }

    const [x1, y1, x2, y2] = getElementBounds(el, elementsMap);
    const mask = viewportAxisAlignedBoundsFromSceneAabb(
      appState,
      x1,
      y1,
      x2,
      y2,
    );
    if (isPointerInViewportRect(clientX, clientY, mask)) {
      return el.id;
    }
  }

  return null;
}
