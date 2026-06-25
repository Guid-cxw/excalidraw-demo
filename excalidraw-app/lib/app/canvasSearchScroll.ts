import {
  getElementBounds,
  makeNextSelectedElementIds,
} from "@excalidraw/element";

import type { Component } from "react";

import type {
  AppClassProperties,
  AppState,
} from "@excalidraw/excalidraw/types";
import type { SearchMatchItem } from "@excalidraw/excalidraw/components/SearchMenu";
import { centerScrollOn } from "@excalidraw/excalidraw/scene/scroll";

import { getDesignAssistantPanelInsetPx } from "../design-assistant/designAssistantPanelHooks";

const CANVAS_SEARCH_SCROLL_PADDING = 16;

type SetAppState = Component<any, AppState>["setState"];

/** 查找侧栏靠左 + 设计助手靠右时的可见画布 insets（修正库内默认按右侧栏计算的偏移） */
export function getCanvasSearchScrollOffsets(
  app: AppClassProperties,
): ReturnType<AppClassProperties["getEditorUIOffsets"]> {
  const base = app.getEditorUIOffsets();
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

function computeHorizontalScrollX(
  state: Pick<AppState, "width" | "height" | "zoom">,
  centerX: number,
  offsets: ReturnType<typeof getCanvasSearchScrollOffsets>,
): number {
  return centerScrollOn({
    scenePoint: { x: centerX, y: 0 },
    viewportDimensions: {
      width: state.width,
      height: state.height,
    },
    zoom: state.zoom,
    offsets,
  }).scrollX;
}

/** 查找命中图片/视频：保持 zoom 不变，仅在可见画布区域水平居中。 */
export function scrollCanvasSearchMatchIntoView(
  app: AppClassProperties,
  setAppState: SetAppState,
  match: SearchMatchItem,
) {
  const element = app.scene.getElement(match.element.id) ?? match.element;
  const offsets = getCanvasSearchScrollOffsets(app);
  const [x1, , x2] = getElementBounds(
    element,
    app.scene.getNonDeletedElementsMap(),
  );
  const centerX = (x1 + x2) / 2;

  setAppState((state) => ({
    selectedElementIds: makeNextSelectedElementIds(
      { [element.id]: true },
      state,
    ),
    selectedGroupIds: {},
    activeEmbeddable: null,
    scrollX: computeHorizontalScrollX(state, centerX, offsets),
  }));
}
