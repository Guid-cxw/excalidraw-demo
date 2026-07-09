import { makeNextSelectedElementIds } from "@excalidraw/element";

import type { Component } from "react";

import type {
  AppClassProperties,
  AppState,
} from "@excalidraw/excalidraw/types";
import type { SearchMatchItem } from "@excalidraw/excalidraw/components/SearchMenu";

import { getDesignAssistantPanelInsetPx } from "../design-assistant/designAssistantPanelHooks";

const CANVAS_SEARCH_SCROLL_PADDING = 16;

type SetAppState = Component<any, AppState>["setState"];

/** 查找侧栏靠左 + 设计助手靠右时的可见画布 insets（修正库内默认按右侧栏计算的偏移） */
export function getCanvasSearchScrollOffsets(
  app: AppClassProperties,
): ReturnType<AppClassProperties["getViewportOffsets"]> {
  const base = app.getViewportOffsets({
    padding: CANVAS_SEARCH_SCROLL_PADDING,
  });
  const container = app.excalidrawContainerValue?.container;

  if (!container) {
    return base;
  }

  const containerRect = container.getBoundingClientRect();
  let left = base.left ?? CANVAS_SEARCH_SCROLL_PADDING;
  let right = base.right ?? CANVAS_SEARCH_SCROLL_PADDING;

  const dockedSearchSidebar = container.querySelector<HTMLElement>(
    ".app-sidebar--dock-left.sidebar--docked",
  );

  if (dockedSearchSidebar) {
    const sidebarRect = dockedSearchSidebar.getBoundingClientRect();
    left = Math.max(
      left,
      sidebarRect.right - containerRect.left + CANVAS_SEARCH_SCROLL_PADDING,
    );
    right = CANVAS_SEARCH_SCROLL_PADDING;
  }

  const designAssistantPanel =
    container.querySelector<HTMLElement>(".design-assistant");
  if (designAssistantPanel) {
    const panelRect = designAssistantPanel.getBoundingClientRect();
    right = Math.max(
      right,
      containerRect.right - panelRect.left + CANVAS_SEARCH_SCROLL_PADDING,
    );
  } else if (
    document
      .querySelector(".excalidraw-app")
      ?.classList.contains("design-assistant-panel-expanded")
  ) {
    right = Math.max(
      right,
      getDesignAssistantPanelInsetPx(containerRect.width) +
        CANVAS_SEARCH_SCROLL_PADDING,
    );
  }

  return {
    top: base.top,
    bottom: base.bottom,
    left,
    right,
  };
}

/** 查找命中图片/视频：保持 zoom 不变，在可见画布区域（扣除侧栏/设计助手）居中。 */
export function scrollCanvasSearchMatchIntoView(
  app: AppClassProperties,
  setAppState: SetAppState,
  match: SearchMatchItem,
) {
  const element = app.scene.getElement(match.element.id) ?? match.element;
  const offsets = getCanvasSearchScrollOffsets(app);

  setAppState((state) => ({
    selectedElementIds: makeNextSelectedElementIds(
      { [element.id]: true },
      state,
    ),
    selectedGroupIds: {},
    activeEmbeddable: null,
  }));

  requestAnimationFrame(() => {
    app.setViewport({
      target: element,
      fit: "none",
      animation: { duration: 300 },
      offsets,
    });
  });
}
