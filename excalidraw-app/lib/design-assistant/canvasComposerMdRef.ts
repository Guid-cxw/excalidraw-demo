import {
  isQinghuiCanvasMdEmbeddableElement,
  readQinghuiCanvasMdMarkdown,
  readQinghuiCanvasMdTitle,
} from "@excalidraw/element";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

const CANVAS_MD_DEFAULT_NAME = "MD文档";

export type CanvasComposerMdRef = {
  elementId: string;
  mdName: string;
  mdTxt: string;
};

export function getCanvasMdDisplayName(title: string | undefined): string {
  const trimmed = title?.trim();
  return trimmed || CANVAS_MD_DEFAULT_NAME;
}

/** 当前选中的画布 MD 块，供输入区虚化胶囊占位 */
export function resolveFocusedCanvasComposerMdRef(
  api: ExcalidrawImperativeAPI | null,
): CanvasComposerMdRef | null {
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
    .find((e) => e.id === selectedIds[0] && !e.isDeleted);
  if (!el || !isQinghuiCanvasMdEmbeddableElement(el)) {
    return null;
  }

  return {
    elementId: el.id,
    mdName: getCanvasMdDisplayName(readQinghuiCanvasMdTitle(el)),
    mdTxt: readQinghuiCanvasMdMarkdown(el),
  };
}

/** 按 element id 从画布读取 MD 引用（发送时取最新内容） */
export function resolveCanvasComposerMdRefByElementId(
  api: ExcalidrawImperativeAPI | null,
  elementId: string,
): CanvasComposerMdRef | null {
  if (!api || api.isDestroyed || !elementId.trim()) {
    return null;
  }

  const el = api
    .getSceneElements()
    .find((e) => e.id === elementId && !e.isDeleted);
  if (!el || !isQinghuiCanvasMdEmbeddableElement(el)) {
    return null;
  }

  return {
    elementId: el.id,
    mdName: getCanvasMdDisplayName(readQinghuiCanvasMdTitle(el)),
    mdTxt: readQinghuiCanvasMdMarkdown(el),
  };
}
