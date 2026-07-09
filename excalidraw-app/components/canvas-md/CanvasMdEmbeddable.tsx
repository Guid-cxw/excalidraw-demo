import {
  getElementBounds,
  isQinghuiCanvasMdEmbeddableElement,
  readQinghuiCanvasMdMarkdown,
} from "@excalidraw/element";
import {
  arrayToMap,
  sceneCoordsToViewportCoords,
  THEME,
} from "@excalidraw/common";
import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawEmbeddableElement } from "@excalidraw/element/types";
import type { NonDeleted } from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { appJotaiStore, useAtomValue } from "../../app-jotai";

import {
  canvasMdEditElementIdAtom,
  CANVAS_MD_WRAP_MIN_WIDTH,
  computeCanvasMdTypographyVars,
  ensureCanvasMdShotSplitCleanupSubscription,
  ensureCanvasMdLockedSceneDimensions,
  readCanvasMdShotSplitChildData,
  syncCanvasMdLockedSceneDimensionsFromElement,
  fitCanvasMdElementToContentSize,
  markdownToHtml,
  normalizeMarkdownInput,
  readCanvasMdLockSceneSize,
  readCanvasMdTitle,
  updateCanvasMdMarkdown,
  updateCanvasMdTitle,
} from "../../lib";

import { CanvasMdLabelGlyphIcon } from "../icons/canvasMdIcons";
import {
  CanvasElementMetaRow,
  useCanvasElementTitleEdit,
} from "../canvas-element-meta";

import "./CanvasMdEmbeddable.scss";

/** 与成图 labels 的 `LABEL_GAP_ABOVE_IMAGE_PX` 一致 */
const LABEL_GAP_ABOVE_MD_PX = 6;

type MdSizeChromeLayout = {
  left: number;
  top: number;
  width: number;
};

type ShotSplitLineLayout = {
  id: string;
  path: string;
};

const computeMdSizeChromeLayout = (
  api: ExcalidrawImperativeAPI,
  element: NonDeleted<ExcalidrawEmbeddableElement>,
): MdSizeChromeLayout | null => {
  if (api.isDestroyed) {
    return null;
  }

  const appState = api.getAppState();
  const elementsMap = arrayToMap(api.getSceneElements());
  const [x1, y1, x2] = getElementBounds(element, elementsMap);
  const tl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y1 }, appState);
  const tr = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y1 }, appState);

  return {
    left: tl.x,
    top: tl.y - LABEL_GAP_ABOVE_MD_PX,
    width: Math.max(1, tr.x - tl.x),
  };
};

const computeShotSplitLineLayouts = (
  api: ExcalidrawImperativeAPI,
  element: NonDeleted<ExcalidrawEmbeddableElement>,
): ShotSplitLineLayout[] => {
  if (api.isDestroyed) {
    return [];
  }

  const appState = api.getAppState();
  const childElements = api.getSceneElements().filter((item) => {
    if (item.isDeleted || item.id === element.id) {
      return false;
    }
    const childData = readCanvasMdShotSplitChildData(item);
    return childData?.rootElementId === element.id;
  });

  return childElements.map((child) => {
    const start = sceneCoordsToViewportCoords(
      {
        sceneX: element.x + element.width,
        sceneY: element.y + element.height / 2,
      },
      appState,
    );
    const end = sceneCoordsToViewportCoords(
      {
        sceneX: child.x,
        sceneY: child.y + child.height / 2,
      },
      appState,
    );
    const dx = Math.max(80, Math.abs(end.x - start.x));
    const controlOffset = Math.min(Math.max(dx * 0.35, 60), 240);

    return {
      id: child.id,
      path: `M ${start.x} ${start.y} C ${start.x + controlOffset} ${start.y}, ${end.x - controlOffset} ${end.y}, ${end.x} ${end.y}`,
    };
  });
};

/** 将 DOM 内容尺寸换算为场景坐标，使 embeddable 外框贴合 MD 内容 */
const measureMdContentSceneSize = (
  rootHost: HTMLElement,
  block: HTMLElement,
  element: Pick<ExcalidrawEmbeddableElement, "width" | "height">,
): { width: number; height: number } | null => {
  if (rootHost.clientHeight <= 0 || rootHost.clientWidth <= 0) {
    return null;
  }

  const scenePerHostY = element.height / rootHost.clientHeight;
  const scenePerHostX = element.width / rootHost.clientWidth;

  const blockStyles = getComputedStyle(block);
  const blockPadY =
    parseFloat(blockStyles.paddingTop) + parseFloat(blockStyles.paddingBottom);
  const blockPadX =
    parseFloat(blockStyles.paddingLeft) + parseFloat(blockStyles.paddingRight);

  const body = block.querySelector(
    ".canvas-md-block__body",
  ) as HTMLElement | null;

  const contentHeightCss =
    (body?.scrollHeight ?? block.scrollHeight) + blockPadY;
  const contentWidthCss = (body?.scrollWidth ?? block.scrollWidth) + blockPadX;

  const hostChromeY = Math.max(0, rootHost.clientHeight - block.clientHeight);
  const hostChromeX = Math.max(0, rootHost.clientWidth - block.clientWidth);

  return {
    width: Math.ceil((contentWidthCss + hostChromeX) * scenePerHostX),
    height: Math.ceil((contentHeightCss + hostChromeY) * scenePerHostY),
  };
};

const isPointerOverHost = (
  host: HTMLElement,
  clientX: number,
  clientY: number,
): boolean => {
  const rect = host.getBoundingClientRect();
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
};

const isWheelBlockedByDesignAssistant = (
  clientX: number,
  clientY: number,
): boolean =>
  document.elementFromPoint(clientX, clientY)?.closest(".design-assistant") !==
  null;

const tryScrollHost = (host: HTMLElement, event: WheelEvent): boolean => {
  if (event.metaKey || event.ctrlKey) {
    return false;
  }

  const canScrollY = host.scrollHeight > host.clientHeight + 1;
  const canScrollX = host.scrollWidth > host.clientWidth + 1;
  if (!canScrollY && !canScrollX) {
    return false;
  }

  const deltaX = event.shiftKey ? event.deltaY || event.deltaX : event.deltaX;
  const deltaY = event.shiftKey ? 0 : event.deltaY;
  let consumed = false;

  if (canScrollY && deltaY !== 0) {
    const prevTop = host.scrollTop;
    host.scrollTop += deltaY;
    consumed = host.scrollTop !== prevTop || consumed;
  }

  if (canScrollX && deltaX !== 0) {
    const prevLeft = host.scrollLeft;
    host.scrollLeft += deltaX;
    consumed = host.scrollLeft !== prevLeft || consumed;
  }

  return consumed;
};

const shouldTrapWheelForHost = (
  host: HTMLElement,
  event: WheelEvent,
): boolean => {
  if (event.metaKey || event.ctrlKey) {
    return false;
  }
  const canScrollX = host.scrollWidth > host.clientWidth + 1;
  const canScrollY = host.scrollHeight > host.clientHeight + 1;
  const deltaX = event.shiftKey ? event.deltaY || event.deltaX : event.deltaX;
  const deltaY = event.shiftKey ? 0 : event.deltaY;
  return (canScrollX && deltaX !== 0) || (canScrollY && deltaY !== 0);
};

const findWheelScrollTarget = (
  host: HTMLElement,
  event: WheelEvent,
): HTMLElement => {
  const canHandleWheelIntent = (item: HTMLElement): boolean =>
    shouldTrapWheelForHost(item, event);

  const path =
    typeof event.composedPath === "function" ? event.composedPath() : [];

  for (const item of path) {
    if (!(item instanceof HTMLElement)) {
      continue;
    }
    if (item === host) {
      break;
    }
    if (!host.contains(item)) {
      continue;
    }
    if (canHandleWheelIntent(item)) {
      return item;
    }
  }

  const nestedScrollable = Array.from(host.querySelectorAll<HTMLElement>("*"))
    .filter(
      (item) =>
        canHandleWheelIntent(item) &&
        isPointerOverHost(item, event.clientX, event.clientY),
    )
    .sort((a, b) => {
      const aRect = a.getBoundingClientRect();
      const bRect = b.getBoundingClientRect();
      return aRect.width * aRect.height - bRect.width * bRect.height;
    })[0];

  if (nestedScrollable) {
    return nestedScrollable;
  }

  return host;
};

/** 滚动条轨道厚度（视口 px） */
const CUSTOM_SCROLLBAR_VIEWPORT_WIDTH_PX = 8;
const CUSTOM_SCROLLBAR_MIN_THUMB_VIEWPORT_PX = 28;
/** 选区线内侧最大留白（视口 px），实际随 gutter 缩放 */
const SCROLLBAR_SELECTION_EDGE_GAP_MAX_PX = 6;
/** 四角缩放手柄保护区（视口 px），此区域内不响应滚动条 */
const RESIZE_CORNER_EXCLUSION_PX = 36;

const isPointerInResizeCornerZone = (
  hostRect: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  clientX: number,
  clientY: number,
): boolean => {
  const inset = RESIZE_CORNER_EXCLUSION_PX;
  const fromLeft = clientX - hostRect.left;
  const fromRight = hostRect.right - clientX;
  const fromTop = clientY - hostRect.top;
  const fromBottom = hostRect.bottom - clientY;
  return (
    (fromLeft < inset || fromRight < inset) &&
    (fromTop < inset || fromBottom < inset)
  );
};

const computeRailChrome = (
  gutterPx: number,
): { thickness: number; edgeGap: number } => {
  const thickness = CUSTOM_SCROLLBAR_VIEWPORT_WIDTH_PX;
  if (gutterPx <= 1) {
    return { thickness, edgeGap: 4 };
  }
  const edgeGap = Math.min(
    SCROLLBAR_SELECTION_EDGE_GAP_MAX_PX,
    Math.max(3, gutterPx * 0.22),
  );
  return {
    thickness: Math.min(thickness, Math.max(4, gutterPx - edgeGap - 1)),
    edgeGap,
  };
};

type VerticalScrollbarLayout = {
  visible: boolean;
  railTop: number;
  railLeft: number;
  railHeight: number;
  railWidth: number;
  thumbTop: number;
  thumbHeight: number;
};

type HorizontalScrollbarLayout = {
  visible: boolean;
  scrollHost: HTMLElement | null;
  railTop: number;
  railLeft: number;
  railWidth: number;
  railHeight: number;
  thumbLeft: number;
  thumbWidth: number;
};

type MdScrollbarsLayout = {
  hostRect: Pick<DOMRect, "left" | "right" | "top" | "bottom"> | null;
  vertical: VerticalScrollbarLayout;
  horizontal: HorizontalScrollbarLayout;
};

const EMPTY_VERTICAL_SCROLLBAR: VerticalScrollbarLayout = {
  visible: false,
  railTop: 0,
  railLeft: 0,
  railHeight: 0,
  railWidth: CUSTOM_SCROLLBAR_VIEWPORT_WIDTH_PX,
  thumbTop: 0,
  thumbHeight: 0,
};

const EMPTY_HORIZONTAL_SCROLLBAR: HorizontalScrollbarLayout = {
  visible: false,
  scrollHost: null,
  railTop: 0,
  railLeft: 0,
  railWidth: 0,
  railHeight: CUSTOM_SCROLLBAR_VIEWPORT_WIDTH_PX,
  thumbLeft: 0,
  thumbWidth: 0,
};

const EMPTY_MD_SCROLLBARS: MdScrollbarsLayout = {
  hostRect: null,
  vertical: EMPTY_VERTICAL_SCROLLBAR,
  horizontal: EMPTY_HORIZONTAL_SCROLLBAR,
};

const findHorizontalScrollHost = (
  rootHost: HTMLElement | null,
): HTMLElement | null => {
  if (!rootHost) {
    return null;
  }

  if (rootHost.scrollWidth > rootHost.clientWidth + 1) {
    return rootHost;
  }

  const tableWrap = rootHost.querySelector(".canvas-md-block__table-wrap");
  if (
    tableWrap instanceof HTMLElement &&
    tableWrap.scrollWidth > tableWrap.clientWidth + 1
  ) {
    return tableWrap;
  }

  return null;
};

const computeMdScrollbarsLayout = (
  rootHost: HTMLElement | null,
): MdScrollbarsLayout => {
  if (!rootHost) {
    return { ...EMPTY_MD_SCROLLBARS };
  }

  const chromeHost = rootHost.closest(".canvas-md-block-host");
  if (!(chromeHost instanceof HTMLElement)) {
    return { ...EMPTY_MD_SCROLLBARS };
  }

  const hostRect = chromeHost.getBoundingClientRect();
  const rootHostRect = rootHost.getBoundingClientRect();
  const hostRectSnapshot = {
    left: hostRect.left,
    right: hostRect.right,
    top: hostRect.top,
    bottom: hostRect.bottom,
  };
  const cornerPad = RESIZE_CORNER_EXCLUSION_PX;
  const rightGutter = Math.max(0, hostRect.right - rootHostRect.right);
  const bottomGutter = Math.max(0, hostRect.bottom - rootHostRect.bottom);
  const rightChrome = computeRailChrome(rightGutter);
  const bottomChrome = computeRailChrome(bottomGutter);

  let horizontal: HorizontalScrollbarLayout = { ...EMPTY_HORIZONTAL_SCROLLBAR };
  const horizontalHost = findHorizontalScrollHost(rootHost);
  if (horizontalHost) {
    const { clientWidth, scrollWidth, scrollLeft } = horizontalHost;
    if (scrollWidth > clientWidth + 1) {
      const { thickness: railHeight, edgeGap } = bottomChrome;
      const railLeft = rootHostRect.left + cornerPad;
      const railWidth = Math.max(0, rootHostRect.width - cornerPad * 2);
      const railTop = hostRect.bottom - edgeGap - railHeight;
      const thumbWidth = Math.max(
        CUSTOM_SCROLLBAR_MIN_THUMB_VIEWPORT_PX,
        (clientWidth / scrollWidth) * railWidth,
      );
      const maxScroll = scrollWidth - clientWidth;
      const maxThumbLeft = Math.max(0, railWidth - thumbWidth);
      const thumbLeft =
        maxScroll > 0 ? (scrollLeft / maxScroll) * maxThumbLeft : 0;

      horizontal = {
        visible: true,
        scrollHost: horizontalHost,
        railTop,
        railLeft,
        railWidth,
        railHeight,
        thumbLeft,
        thumbWidth,
      };
    }
  }

  let vertical: VerticalScrollbarLayout = { ...EMPTY_VERTICAL_SCROLLBAR };
  const { clientHeight, scrollHeight, scrollTop } = rootHost;
  if (scrollHeight > clientHeight + 1) {
    const { thickness: railWidth, edgeGap } = rightChrome;
    const railLeft = hostRect.right - edgeGap - railWidth;
    const railTop = rootHostRect.top + cornerPad;
    const bottomEnd =
      rootHostRect.bottom -
      (horizontal.visible
        ? bottomChrome.edgeGap + bottomChrome.thickness + cornerPad
        : cornerPad);
    const railHeight = Math.max(0, bottomEnd - railTop);
    const thumbHeight = Math.max(
      CUSTOM_SCROLLBAR_MIN_THUMB_VIEWPORT_PX,
      (clientHeight / scrollHeight) * railHeight,
    );
    const maxScroll = scrollHeight - clientHeight;
    const maxThumbTop = Math.max(0, railHeight - thumbHeight);
    const thumbTop = maxScroll > 0 ? (scrollTop / maxScroll) * maxThumbTop : 0;

    vertical = {
      visible: true,
      railTop,
      railLeft,
      railHeight,
      railWidth,
      thumbTop,
      thumbHeight,
    };
  }

  return {
    hostRect: hostRectSnapshot,
    vertical,
    horizontal,
  };
};

const SCROLLBAR_HIT_SLOP_PX = 4;

const isPointerOverRail = (
  layout: Pick<
    VerticalScrollbarLayout | HorizontalScrollbarLayout,
    "visible" | "railTop" | "railLeft" | "railWidth" | "railHeight"
  >,
  hostRect: Pick<DOMRect, "left" | "right" | "top" | "bottom"> | null,
  clientX: number,
  clientY: number,
): boolean => {
  if (!layout.visible || !hostRect) {
    return false;
  }

  if (isPointerInResizeCornerZone(hostRect, clientX, clientY)) {
    return false;
  }

  const slop = SCROLLBAR_HIT_SLOP_PX;
  return (
    clientX >= layout.railLeft - slop &&
    clientX <= layout.railLeft + layout.railWidth + slop &&
    clientY >= layout.railTop - slop &&
    clientY <= layout.railTop + layout.railHeight + slop
  );
};

let cachedInteractiveCanvas: HTMLElement | null = null;

const getInteractiveCanvas = (): HTMLElement | null => {
  if (cachedInteractiveCanvas && document.contains(cachedInteractiveCanvas)) {
    return cachedInteractiveCanvas;
  }
  cachedInteractiveCanvas = document.querySelector(
    ".excalidraw__canvas.interactive",
  ) as HTMLElement | null;
  return cachedInteractiveCanvas;
};

const applyViewportScrollbarCursor = (overScrollbar: boolean) => {
  const interactiveCanvas = getInteractiveCanvas();
  if (
    !interactiveCanvas ||
    getComputedStyle(interactiveCanvas).pointerEvents === "none"
  ) {
    return;
  }
  interactiveCanvas.style.cursor = overScrollbar ? "default" : "";
  if (overScrollbar) {
    requestAnimationFrame(() => {
      interactiveCanvas.style.cursor = "default";
    });
  }
};

const applyScrollbarInteractionState = (interaction: ScrollbarInteraction) => {
  applyViewportScrollbarCursor(
    interaction.vertical === "hover" ||
      interaction.horizontal === "hover" ||
      interaction.vertical === "drag" ||
      interaction.horizontal === "drag",
  );
};

const clampRatio = (value: number): number => Math.max(0, Math.min(1, value));

type ScrollbarAxis = "y" | "x";

type ScrollbarInteraction = {
  vertical: "idle" | "hover" | "drag";
  horizontal: "idle" | "hover" | "drag";
};

const IDLE_SCROLLBAR_INTERACTION: ScrollbarInteraction = {
  vertical: "idle",
  horizontal: "idle",
};

const canHostScrollOnAxis = (host: HTMLElement, axis: ScrollbarAxis): boolean =>
  axis === "y"
    ? host.scrollHeight > host.clientHeight + 1
    : host.scrollWidth > host.clientWidth + 1;

const findScrollDragTarget = (
  rootHost: HTMLElement,
  clientX: number,
  clientY: number,
  layouts: MdScrollbarsLayout,
): {
  target: HTMLElement;
  axis: ScrollbarAxis;
} | null => {
  const { hostRect } = layouts;
  if (hostRect && isPointerInResizeCornerZone(hostRect, clientX, clientY)) {
    return null;
  }

  if (
    isPointerOverRail(layouts.vertical, hostRect, clientX, clientY) &&
    canHostScrollOnAxis(rootHost, "y")
  ) {
    return { target: rootHost, axis: "y" };
  }

  const horizontalHost = layouts.horizontal.scrollHost;
  if (
    horizontalHost &&
    isPointerOverRail(layouts.horizontal, hostRect, clientX, clientY) &&
    canHostScrollOnAxis(horizontalHost, "x")
  ) {
    return { target: horizontalHost, axis: "x" };
  }

  return null;
};

const jumpScrollToPointerOnVerticalLayout = (
  host: HTMLElement,
  layout: VerticalScrollbarLayout,
  clientY: number,
): void => {
  const { railTop, railHeight, thumbHeight } = layout;
  const maxScroll = Math.max(0, host.scrollHeight - host.clientHeight);
  const trackSize = Math.max(1, railHeight - thumbHeight);
  const offset = clientY - railTop - thumbHeight / 2;
  host.scrollTop = clampRatio(offset / trackSize) * maxScroll;
};

const jumpScrollToPointerOnHorizontalLayout = (
  host: HTMLElement,
  layout: HorizontalScrollbarLayout,
  clientX: number,
): void => {
  const { railLeft, railWidth, thumbWidth } = layout;
  const maxScroll = Math.max(0, host.scrollWidth - host.clientWidth);
  const trackSize = Math.max(1, railWidth - thumbWidth);
  const offset = clientX - railLeft - thumbWidth / 2;
  host.scrollLeft = clampRatio(offset / trackSize) * maxScroll;
};

const scrollFromVerticalDrag = (
  host: HTMLElement,
  layout: VerticalScrollbarLayout,
  clientY: number,
  grabOffset: number,
): void => {
  const { railTop, railHeight, thumbHeight } = layout;
  const maxScroll = Math.max(0, host.scrollHeight - host.clientHeight);
  const trackSize = Math.max(1, railHeight - thumbHeight);
  const thumbTop = clientY - grabOffset - railTop;
  host.scrollTop = clampRatio(thumbTop / trackSize) * maxScroll;
};

const scrollFromHorizontalDrag = (
  host: HTMLElement,
  layout: HorizontalScrollbarLayout,
  clientX: number,
  grabOffset: number,
): void => {
  const { railLeft, railWidth, thumbWidth } = layout;
  const maxScroll = Math.max(0, host.scrollWidth - host.clientWidth);
  const trackSize = Math.max(1, railWidth - thumbWidth);
  const thumbLeft = clientX - grabOffset - railLeft;
  host.scrollLeft = clampRatio(thumbLeft / trackSize) * maxScroll;
};

const beginScrollbarDragFromPointer = (
  axis: ScrollbarAxis,
  target: HTMLElement,
  event: PointerEvent,
  getLayouts: () => MdScrollbarsLayout,
  syncScrollbarsLayout: () => void,
  bindDrag: (
    host: HTMLElement,
    axis: ScrollbarAxis,
    pointerId: number,
    grabOffset: number,
  ) => void,
): void => {
  let layouts = getLayouts();

  if (axis === "y") {
    const layout = layouts.vertical;
    const thumbTop = layout.railTop + layout.thumbTop;
    const onThumb =
      event.clientY >= thumbTop &&
      event.clientY <= thumbTop + layout.thumbHeight;
    if (!onThumb) {
      jumpScrollToPointerOnVerticalLayout(target, layout, event.clientY);
      syncScrollbarsLayout();
      layouts = getLayouts();
    }
    const fresh = layouts.vertical;
    const grabOffset = event.clientY - (fresh.railTop + fresh.thumbTop);
    bindDrag(target, axis, event.pointerId, grabOffset);
    return;
  }

  const layout = layouts.horizontal;
  const thumbLeft = layout.railLeft + layout.thumbLeft;
  const onThumb =
    event.clientX >= thumbLeft &&
    event.clientX <= thumbLeft + layout.thumbWidth;
  if (!onThumb) {
    jumpScrollToPointerOnHorizontalLayout(target, layout, event.clientX);
    syncScrollbarsLayout();
    layouts = getLayouts();
  }
  const fresh = layouts.horizontal;
  const grabOffset = event.clientX - (fresh.railLeft + fresh.thumbLeft);
  bindDrag(target, axis, event.pointerId, grabOffset);
};

const bindScrollDrag = (
  host: HTMLElement,
  axis: ScrollbarAxis,
  pointerId: number,
  grabOffset: number,
  getLayouts: () => MdScrollbarsLayout,
  onLayoutSync: () => void,
  onInteractionChange?: (interaction: ScrollbarInteraction) => void,
  onDragActiveChange?: (dragging: boolean) => void,
) => {
  const dragInteraction: ScrollbarInteraction = {
    vertical: axis === "y" ? "drag" : "idle",
    horizontal: axis === "x" ? "drag" : "idle",
  };
  applyScrollbarInteractionState(dragInteraction);
  onInteractionChange?.(dragInteraction);
  onDragActiveChange?.(true);

  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) {
      return;
    }
    event.preventDefault();
    const layouts = getLayouts();
    if (axis === "y") {
      scrollFromVerticalDrag(host, layouts.vertical, event.clientY, grabOffset);
    } else {
      scrollFromHorizontalDrag(
        host,
        layouts.horizontal,
        event.clientX,
        grabOffset,
      );
    }
    onLayoutSync();
    applyViewportScrollbarCursor(true);
  };

  const onUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) {
      return;
    }
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    onDragActiveChange?.(false);
    applyScrollbarInteractionState(IDLE_SCROLLBAR_INTERACTION);
    onInteractionChange?.(IDLE_SCROLLBAR_INTERACTION);
  };

  window.addEventListener("pointermove", onMove, { passive: false });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
};

const CanvasMdBlockView: React.FC<{
  element: NonDeleted<ExcalidrawEmbeddableElement>;
  api: ExcalidrawImperativeAPI;
  isSelected: boolean;
  zoomValue: number;
  scrollX: number;
  scrollY: number;
  themeDark: boolean;
}> = ({ element, api, isSelected, zoomValue, scrollX, scrollY, themeDark }) => {
  const rawMarkdown = readQinghuiCanvasMdMarkdown(element);
  const displayTitle = readCanvasMdTitle(element);
  const markdown = useMemo(
    () => normalizeMarkdownInput(rawMarkdown),
    [rawMarkdown],
  );
  const editingElementId = useAtomValue(canvasMdEditElementIdAtom);
  const editing = editingElementId === element.id;
  const [draft, setDraft] = useState(markdown);
  const isEmpty = !markdown.trim();
  const lockSceneSize = readCanvasMdLockSceneSize(element);
  const shotSplitLineLayouts = computeShotSplitLineLayouts(api, element);
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wasEditingRef = useRef(false);
  const scrollbarsLayoutRef = useRef<MdScrollbarsLayout>({
    ...EMPTY_MD_SCROLLBARS,
  });
  const scrollbarLayoutRenderRafRef = useRef<number | null>(null);
  const isScrollbarDraggingRef = useRef(false);
  const [scrollbarsLayout, setScrollbarsLayout] = useState<MdScrollbarsLayout>(
    () => ({ ...EMPTY_MD_SCROLLBARS }),
  );
  const [scrollbarInteraction, setScrollbarInteraction] =
    useState<ScrollbarInteraction>(IDLE_SCROLLBAR_INTERACTION);
  const {
    editingTitle,
    draftTitle,
    setDraftTitle,
    titleInputRef,
    skipBlurCommitRef: skipTitleBlurCommitRef,
    beginTitleEdit,
    commitTitle,
    cancelTitleEdit,
  } = useCanvasElementTitleEdit({
    title: displayTitle,
    active: isSelected,
    onCommit: (nextTitle) => updateCanvasMdTitle(api, element.id, nextTitle),
  });

  const getScrollHost = useCallback(
    () => (editing ? textareaRef.current : containerRef.current),
    [editing],
  );

  useEffect(() => {
    ensureCanvasMdShotSplitCleanupSubscription(api);
  }, [api]);

  const syncScrollbarsLayoutImmediate = useCallback(() => {
    const layout = computeMdScrollbarsLayout(getScrollHost());
    scrollbarsLayoutRef.current = layout;
    return layout;
  }, [getScrollHost]);

  const syncScrollbarsLayout = useCallback(() => {
    syncScrollbarsLayoutImmediate();
    setScrollbarsLayout(scrollbarsLayoutRef.current);
  }, [syncScrollbarsLayoutImmediate]);

  const scheduleScrollbarsLayoutRender = useCallback(() => {
    syncScrollbarsLayoutImmediate();
    if (scrollbarLayoutRenderRafRef.current !== null) {
      return;
    }
    scrollbarLayoutRenderRafRef.current = requestAnimationFrame(() => {
      scrollbarLayoutRenderRafRef.current = null;
      setScrollbarsLayout(scrollbarsLayoutRef.current);
    });
  }, [syncScrollbarsLayoutImmediate]);

  useEffect(() => {
    if (!editing) {
      setDraft(markdown);
      wasEditingRef.current = false;
      return;
    }

    if (!wasEditingRef.current) {
      setDraft(markdown);
    }
    wasEditingRef.current = true;
  }, [editing, markdown]);

  const html = useMemo(() => markdownToHtml(markdown), [markdown]);

  useLayoutEffect(() => {
    syncScrollbarsLayout();
  }, [
    draft,
    editing,
    html,
    syncScrollbarsLayout,
    scrollX,
    scrollY,
    zoomValue,
    element.height,
    element.width,
    element.x,
    element.y,
  ]);

  useLayoutEffect(() => {
    if (editing) {
      return;
    }

    if (lockSceneSize) {
      if (api.getAppState().isResizing) {
        return;
      }
      syncCanvasMdLockedSceneDimensionsFromElement(api, element.id);
      return;
    }

    if (isEmpty) {
      return;
    }

    let cancelled = false;

    const runFit = () => {
      if (cancelled) {
        return;
      }
      const block = containerRef.current;
      const rootHost = block?.parentElement;
      if (!block || !rootHost) {
        return;
      }

      const measured = measureMdContentSceneSize(rootHost, block, element);
      if (!measured) {
        return;
      }

      fitCanvasMdElementToContentSize(api, element.id, measured);
    };

    runFit();
    const rafId = requestAnimationFrame(runFit);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [api, editing, element, element.id, html, isEmpty, lockSceneSize]);

  useEffect(() => {
    return () => {
      if (scrollbarLayoutRenderRafRef.current !== null) {
        cancelAnimationFrame(scrollbarLayoutRenderRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    syncScrollbarsLayout();
    const rootHost = getScrollHost();
    if (!rootHost) {
      return;
    }

    const scrollTargets = new Set<HTMLElement>([rootHost]);
    const horizontalHost = findHorizontalScrollHost(rootHost);
    if (horizontalHost) {
      scrollTargets.add(horizontalHost);
    }

    const onScroll = () => syncScrollbarsLayout();
    scrollTargets.forEach((target) => {
      target.addEventListener("scroll", onScroll, { passive: true });
    });

    const resizeObserver = new ResizeObserver(syncScrollbarsLayout);
    scrollTargets.forEach((target) => resizeObserver.observe(target));
    const bodyEl = rootHost.querySelector(".canvas-md-block__body");
    if (bodyEl instanceof HTMLElement) {
      resizeObserver.observe(bodyEl);
    }
    const tableWrap = rootHost.querySelector(".canvas-md-block__table-wrap");
    if (tableWrap instanceof HTMLElement) {
      resizeObserver.observe(tableWrap);
    }
    const tableEl = rootHost.querySelector(".canvas-md-block__table");
    if (tableEl instanceof HTMLElement) {
      resizeObserver.observe(tableEl);
    }

    return () => {
      scrollTargets.forEach((target) => {
        target.removeEventListener("scroll", onScroll);
      });
      resizeObserver.disconnect();
    };
  }, [draft, editing, getScrollHost, html, syncScrollbarsLayout]);

  const exitEdit = useCallback(() => {
    appJotaiStore.set(canvasMdEditElementIdAtom, null);
  }, []);

  const commitEdit = useCallback(() => {
    updateCanvasMdMarkdown(api, element.id, draft);
    exitEdit();
  }, [api, draft, element.id, exitEdit]);

  const enterEdit = useCallback(() => {
    ensureCanvasMdLockedSceneDimensions(api, element.id);
    setDraft(markdown);
    appJotaiStore.set(canvasMdEditElementIdAtom, element.id);
  }, [api, element.id, markdown]);

  useEffect(() => {
    if (!editing) {
      return;
    }

    const textarea = textareaRef.current;
    const root = containerRef.current;
    if (!textarea || !root) {
      return;
    }

    let destroyed = false;

    const submitEdit = () => {
      if (destroyed) {
        return;
      }
      commitEdit();
    };

    const bindBlurEvent = (event?: PointerEvent) => {
      window.removeEventListener("pointerup", onPointerUpAfterDown);
      setTimeout(() => {
        if (destroyed) {
          return;
        }
        textarea.onblur = submitEdit;
        // 点击 textarea 本身时浏览器已处理焦点与光标，勿再 focus() 以免重置 caret
        const target = event?.target;
        if (target instanceof HTMLTextAreaElement && target === textarea) {
          return;
        }
        textarea.focus();
      });
    };

    const onPointerUpAfterDown = (event: PointerEvent) => bindBlurEvent(event);

    const temporarilyDisableSubmit = () => {
      textarea.onblur = null;
      window.addEventListener("pointerup", onPointerUpAfterDown, {
        once: true,
      });
    };

    const onPointerDownCapture = (event: PointerEvent) => {
      const target = event.target;
      if (root.contains(target as Node)) {
        temporarilyDisableSubmit();
        return;
      }

      requestAnimationFrame(() => {
        if (!destroyed) {
          submitEdit();
        }
      });
    };

    textarea.onblur = null;
    bindBlurEvent();

    const rafId = requestAnimationFrame(() => {
      window.addEventListener("pointerdown", onPointerDownCapture, {
        capture: true,
      });
    });

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointerdown", onPointerDownCapture, {
        capture: true,
      });
      window.removeEventListener("pointerup", onPointerUpAfterDown);
      textarea.onblur = null;
    };
  }, [editing, commitEdit]);

  const stopEditPointerPropagation = useCallback(
    (event: React.PointerEvent | React.MouseEvent) => {
      event.stopPropagation();
    },
    [],
  );

  const stopBlockPointerPropagation = useCallback(
    (event: React.PointerEvent | React.MouseEvent) => {
      if (isSelected || editing) {
        event.stopPropagation();
      }
    },
    [isSelected, editing],
  );

  useEffect(() => {
    const onWheelCapture = (event: WheelEvent) => {
      const host = editing ? textareaRef.current : containerRef.current;
      if (
        !host ||
        !isPointerOverHost(host, event.clientX, event.clientY) ||
        isWheelBlockedByDesignAssistant(
          event.clientX,
          event.clientY,
        )
      ) {
        return;
      }

      const scrollTarget = findWheelScrollTarget(host, event);
      const shouldTrapWheel = shouldTrapWheelForHost(scrollTarget, event);
      if (tryScrollHost(scrollTarget, event) || shouldTrapWheel) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener("wheel", onWheelCapture, {
      capture: true,
      passive: false,
    });

    return () => {
      window.removeEventListener("wheel", onWheelCapture, {
        capture: true,
      });
    };
  }, [editing]);

  useEffect(() => {
    if (!isSelected && !editing) {
      return;
    }

    const onPointerDownCapture = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }

      const host = editing ? textareaRef.current : containerRef.current;
      if (!host) {
        return;
      }

      const dragTarget = findScrollDragTarget(
        host,
        event.clientX,
        event.clientY,
        scrollbarsLayoutRef.current,
      );
      if (!dragTarget) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const { target, axis } = dragTarget;
      beginScrollbarDragFromPointer(
        axis,
        target,
        event,
        () => scrollbarsLayoutRef.current,
        syncScrollbarsLayout,
        (host, dragAxis, pointerId, grabOffset) => {
          bindScrollDrag(
            host,
            dragAxis,
            pointerId,
            grabOffset,
            () => scrollbarsLayoutRef.current,
            scheduleScrollbarsLayoutRender,
            setScrollbarInteraction,
            (dragging) => {
              isScrollbarDraggingRef.current = dragging;
            },
          );
        },
      );
    };

    const onPointerMoveCapture = (event: PointerEvent) => {
      const host = editing ? textareaRef.current : containerRef.current;
      if (!host || !containerRef.current) {
        applyScrollbarInteractionState(IDLE_SCROLLBAR_INTERACTION);
        setScrollbarInteraction(IDLE_SCROLLBAR_INTERACTION);
        return;
      }

      if (isScrollbarDraggingRef.current) {
        applyViewportScrollbarCursor(true);
        return;
      }

      const layouts = scrollbarsLayoutRef.current;
      const nextInteraction: ScrollbarInteraction = {
        vertical: isPointerOverRail(
          layouts.vertical,
          layouts.hostRect,
          event.clientX,
          event.clientY,
        )
          ? "hover"
          : "idle",
        horizontal: isPointerOverRail(
          layouts.horizontal,
          layouts.hostRect,
          event.clientX,
          event.clientY,
        )
          ? "hover"
          : "idle",
      };
      applyScrollbarInteractionState(nextInteraction);
      setScrollbarInteraction(nextInteraction);
    };

    window.addEventListener("pointerdown", onPointerDownCapture, {
      capture: true,
    });
    window.addEventListener("pointermove", onPointerMoveCapture, {
      capture: true,
    });

    return () => {
      window.removeEventListener("pointerdown", onPointerDownCapture, {
        capture: true,
      });
      window.removeEventListener("pointermove", onPointerMoveCapture, {
        capture: true,
      });
      applyScrollbarInteractionState(IDLE_SCROLLBAR_INTERACTION);
      setScrollbarInteraction(IDLE_SCROLLBAR_INTERACTION);
      isScrollbarDraggingRef.current = false;
    };
  }, [
    editing,
    isSelected,
    scheduleScrollbarsLayoutRender,
    syncScrollbarsLayout,
  ]);

  const onDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      event.preventDefault();
      enterEdit();
    },
    [enterEdit],
  );

  const dimW = Math.round(element.width);
  const dimH = Math.round(element.height);

  const sizeChromeLayout = useMemo(
    () => computeMdSizeChromeLayout(api, element),
    [
      api,
      element,
      element.angle,
      element.height,
      element.width,
      element.x,
      element.y,
      scrollX,
      scrollY,
      zoomValue,
    ],
  );

  const canControlScrollbars = isSelected || editing;

  useEffect(() => {
    if (canControlScrollbars) {
      return;
    }
    setScrollbarInteraction(IDLE_SCROLLBAR_INTERACTION);
    isScrollbarDraggingRef.current = false;
    applyViewportScrollbarCursor(false);
  }, [canControlScrollbars]);

  const blockClassName = clsx("canvas-md-block", {
    "canvas-md-block--selected": isSelected,
    "canvas-md-block--editing": editing,
    "canvas-md-block--empty": isEmpty && !editing,
    "canvas-md-block--narrow-width": dimW < CANVAS_MD_WRAP_MIN_WIDTH,
  });

  const typographyStyle = useMemo((): React.CSSProperties => {
    const vars = computeCanvasMdTypographyVars(element.width);
    return {
      "--canvas-md-font-size": `${vars.fontSize}px`,
      "--canvas-md-small-font-size": `${vars.smallFontSize}px`,
      "--canvas-md-tiny-font-size": `${vars.tinyFontSize}px`,
      "--canvas-md-table-font-size": `${vars.tableFontSize}px`,
    } as React.CSSProperties;
  }, [element.width]);

  const renderBlockShell = (
    children: React.ReactNode,
    shellProps: Omit<
      React.HTMLAttributes<HTMLDivElement>,
      "children" | "className" | "ref"
    > = {},
  ) => (
    <div className="canvas-md-block-host">
      <div
        ref={containerRef}
        className={blockClassName}
        style={typographyStyle}
        onPointerDown={stopBlockPointerPropagation}
        onMouseDown={stopBlockPointerPropagation}
        {...shellProps}
      >
        {children}
      </div>
    </div>
  );

  const scrollbarPortals =
    canControlScrollbars &&
    createPortal(
      <>
        {scrollbarsLayout.vertical.visible ? (
          <div
            className={clsx(
              "canvas-md-custom-scrollbar-rail",
              "canvas-md-custom-scrollbar-rail--vertical",
              "canvas-md-custom-scrollbar-rail--interactive",
              {
                "canvas-md-custom-scrollbar-rail--hover":
                  scrollbarInteraction.vertical === "hover",
                "canvas-md-custom-scrollbar-rail--dragging":
                  scrollbarInteraction.vertical === "drag",
                "theme--dark": themeDark,
              },
            )}
            style={{
              top: scrollbarsLayout.vertical.railTop,
              left: scrollbarsLayout.vertical.railLeft,
              width: scrollbarsLayout.vertical.railWidth,
              height: scrollbarsLayout.vertical.railHeight,
            }}
            aria-hidden
          >
            <div
              className="canvas-md-custom-scrollbar-thumb"
              style={{
                height: scrollbarsLayout.vertical.thumbHeight,
                transform: `translateY(${scrollbarsLayout.vertical.thumbTop}px)`,
              }}
            />
          </div>
        ) : null}
        {scrollbarsLayout.horizontal.visible ? (
          <div
            className={clsx(
              "canvas-md-custom-scrollbar-rail",
              "canvas-md-custom-scrollbar-rail--horizontal",
              "canvas-md-custom-scrollbar-rail--interactive",
              {
                "canvas-md-custom-scrollbar-rail--hover":
                  scrollbarInteraction.horizontal === "hover",
                "canvas-md-custom-scrollbar-rail--dragging":
                  scrollbarInteraction.horizontal === "drag",
                "theme--dark": themeDark,
              },
            )}
            style={{
              top: scrollbarsLayout.horizontal.railTop,
              left: scrollbarsLayout.horizontal.railLeft,
              width: scrollbarsLayout.horizontal.railWidth,
              height: scrollbarsLayout.horizontal.railHeight,
            }}
            aria-hidden
          >
            <div
              className="canvas-md-custom-scrollbar-thumb"
              style={{
                width: scrollbarsLayout.horizontal.thumbWidth,
                transform: `translateX(${scrollbarsLayout.horizontal.thumbLeft}px)`,
              }}
            />
          </div>
        ) : null}
      </>,
      document.body,
    );

  const sizeChromePortal =
    isSelected &&
    sizeChromeLayout &&
    createPortal(
      <div
        className="canvas-md-block-host__chrome-stack canvas-md-block-host__chrome-stack--portal"
        style={{
          left: sizeChromeLayout.left,
          top: sizeChromeLayout.top,
          width: sizeChromeLayout.width,
        }}
      >
        {/* 临时注释工具栏，发版后回归
        <div
          className="canvas-md-toolbar-wrap"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div
            className="canvas-md-toolbar"
            role="toolbar"
            aria-label="MD 工具栏"
          >
            <button
              type="button"
              className="canvas-md-toolbar__item"
              aria-label="镜头拆分"
              title={isShotSplitBusy ? "镜头拆分生成中" : "镜头拆分"}
              aria-disabled={isShotSplitBusy}
              disabled={isShotSplitBusy}
              data-testid="canvas-md-shot-split"
              onClick={handleShotSplitClick}
            >
              <CanvasMdShotSplitIcon className="canvas-md-toolbar__icon" />
              <span className="canvas-md-toolbar__label">镜头拆分</span>
            </button>
          </div>
        </div>
        */}
        <CanvasElementMetaRow
          icon={<CanvasMdLabelGlyphIcon />}
          displayTitle={displayTitle}
          dimW={dimW}
          dimH={dimH}
          viewportBarWidth={sizeChromeLayout.width}
          editingTitle={editingTitle}
          draftTitle={draftTitle}
          onDraftTitleChange={setDraftTitle}
          titleInputRef={titleInputRef}
          onCommitTitle={commitTitle}
          onCancelTitleEdit={cancelTitleEdit}
          onBeginTitleEdit={beginTitleEdit}
          skipBlurCommitRef={skipTitleBlurCommitRef}
          titleAriaLabel="文档名称"
          className="canvas-md-meta-row"
          themeDark={themeDark}
        />
      </div>,
      document.body,
    );

  const shotSplitLinesPortal =
    shotSplitLineLayouts.length > 0
      ? createPortal(
          <svg
            className="canvas-md-shot-split-lines"
            aria-hidden
            preserveAspectRatio="none"
          >
            {shotSplitLineLayouts.map((line) => (
              <path
                key={line.id}
                className="canvas-md-shot-split-lines__path"
                d={line.path}
              />
            ))}
          </svg>,
          document.body,
        )
      : null;

  if (editing) {
    return (
      <>
        {renderBlockShell(
          <textarea
            ref={textareaRef}
            className="canvas-md-block__editor"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            wrap="soft"
            autoFocus
          />,
          {
            onPointerDown: stopEditPointerPropagation,
            onMouseDown: stopEditPointerPropagation,
          },
        )}
        {sizeChromePortal}
        {shotSplitLinesPortal}
        {scrollbarPortals}
      </>
    );
  }

  if (isEmpty) {
    return (
      <>
        {renderBlockShell(
          <>
            <span className="canvas-md-block__placeholder-badge">MD</span>
            <span className="canvas-md-block__placeholder">
              双击开始编辑 Markdown 文档
            </span>
          </>,
          {
            onDoubleClick,
            title: "双击编辑 Markdown",
          },
        )}
        {sizeChromePortal}
        {shotSplitLinesPortal}
        {scrollbarPortals}
      </>
    );
  }

  return (
    <>
      {renderBlockShell(
        <div
          className="canvas-md-block__body"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: html }}
        />,
        {
          onDoubleClick,
          title: "双击编辑 Markdown",
        },
      )}
      {sizeChromePortal}
      {shotSplitLinesPortal}
      {scrollbarPortals}
    </>
  );
};

export function renderCanvasMdEmbeddable(
  element: NonDeleted<ExcalidrawEmbeddableElement>,
  appState: AppState,
  api: ExcalidrawImperativeAPI | null,
): React.ReactElement | null {
  if (!isQinghuiCanvasMdEmbeddableElement(element)) {
    return null;
  }
  if (!api || api.isDestroyed) {
    return null;
  }

  const isSelected = Boolean(appState.selectedElementIds[element.id]);

  return (
    <CanvasMdBlockView
      key={element.id}
      element={element}
      api={api}
      isSelected={isSelected}
      zoomValue={appState.zoom.value}
      scrollX={appState.scrollX}
      scrollY={appState.scrollY}
      themeDark={appState.theme === THEME.DARK}
    />
  );
}
