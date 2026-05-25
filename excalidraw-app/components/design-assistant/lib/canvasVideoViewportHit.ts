import { arrayToMap, sceneCoordsToViewportCoords } from "@excalidraw/common";
import {
  getElementBounds,
  isDesignAssistantEmbeddableVideoElement,
} from "@excalidraw/element";

import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { readDesignAssistantImageMark } from "../../../utils/designAssistantCanvasImage";

function viewportAxisAlignedBoundsFromSceneAabb(
  appState: AppState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { left: number; top: number; width: number; height: number } {
  const tl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y1 }, appState);
  const tr = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y1 }, appState);
  const pBl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y2 }, appState);
  const pBr = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y2 }, appState);
  const xs = [tl.x, tr.x, pBl.x, pBr.x];
  const ys = [tl.y, tr.y, pBl.y, pBr.y];
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(1, Math.max(...xs) - left);
  const height = Math.max(1, Math.max(...ys) - top);
  return { left, top, width, height };
}

function pointerInViewportRect(
  clientX: number,
  clientY: number,
  rect: {
    left: number;
    top: number;
    width: number;
    height: number;
  },
): boolean {
  return (
    clientX >= rect.left &&
    clientX <= rect.left + rect.width &&
    clientY >= rect.top &&
    clientY <= rect.top + rect.height
  );
}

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
    if (pointerInViewportRect(clientX, clientY, mask)) {
      return el.id;
    }
  }

  return null;
}
