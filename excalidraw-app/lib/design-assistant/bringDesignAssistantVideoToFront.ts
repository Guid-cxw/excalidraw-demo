import {
  isDesignAssistantEmbeddableVideoElement,
  moveAllRight,
} from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

/** 将设计助手成视频置于场景最前（与「置于顶层」一致，供拖拽开始时调用） */
export function bringDesignAssistantVideoToFront(
  api: ExcalidrawImperativeAPI,
  elementId: string,
): readonly ExcalidrawElement[] | null {
  if (api.isDestroyed) {
    return null;
  }

  const elements = api.getSceneElements();
  const target = elements.find((el) => el.id === elementId && !el.isDeleted);
  if (!target || !isDesignAssistantEmbeddableVideoElement(target)) {
    return null;
  }

  const appState = api.getAppState();
  return moveAllRight(elements, {
    ...appState,
    selectedElementIds: { [elementId]: true },
  });
}
