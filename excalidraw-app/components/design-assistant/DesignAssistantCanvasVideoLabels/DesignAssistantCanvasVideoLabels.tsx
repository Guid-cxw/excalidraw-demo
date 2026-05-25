import { arrayToMap, sceneCoordsToViewportCoords } from "@excalidraw/common";
import {
  getDesignAssistantEmbeddableVideoSrc,
  getElementBounds,
  isDesignAssistantEmbeddableVideoElement,
  type MaybeTransformHandleType,
} from "@excalidraw/element";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FC,
} from "react";
import { createPortal } from "react-dom";

import type {
  ExcalidrawElement,
  ExcalidrawEmbeddableElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  DESIGN_ASSISTANT_IMAGE_MARK,
  readDesignAssistantImageMark,
  type DesignAssistantImageMark,
} from "../../../utils/designAssistantCanvasImage";
import {
  capturePreviewPlaybackHandoff,
  getActiveCanvasEmbedVideoElement,
  setCanvasEmbedVideoPreviewElementId,
} from "../../../utils/canvasEmbedVideoPlayback";
import { getTopmostDesignAssistantVideoElementIdAtViewport } from "../lib/canvasVideoViewportHit";
import { formatVideoDurationSeconds } from "../lib/formatVideoDuration";
import {
  DesignAssistantCanvasVideoPreviewModal,
  type DesignAssistantCanvasVideoPreviewState,
} from "../DesignAssistantCanvasVideoPreviewModal/DesignAssistantCanvasVideoPreviewModal";
import {
  CanvasVideoHoverCornerIcon,
  CanvasVideoLabelPlayGlyphIcon,
} from "../shared/DesignAssistantIcons";

import "../DesignAssistantCanvasImageLabels/DesignAssistantCanvasImageLabels.scss";

const LABEL_GAP_ABOVE_VIDEO_PX = 6;
const MIN_VIEWPORT_WIDTH_FOR_DIMS_PX = 120;
const LABEL_ROTATION_RESERVE_PX = 4;
const VIDEO_CHROME_INSET_PX = 8;
const VIDEO_CHROME_HOVER_BTN_PX = 28;
/** 视口内视频短边达到此值时，角标为设计稿 1:1 尺寸 */
const VIDEO_CHROME_UI_BASE_SHORT_SIDE_PX = 160;

function computeVideoChromeUiScale(
  maskWidth: number,
  maskHeight: number,
): number {
  const short = Math.min(Math.max(1, maskWidth), Math.max(1, maskHeight));
  return Math.min(1, short / VIDEO_CHROME_UI_BASE_SHORT_SIDE_PX);
}

function videoChromeInsetPx(maskWidth: number, maskHeight: number): number {
  return (
    VIDEO_CHROME_INSET_PX * computeVideoChromeUiScale(maskWidth, maskHeight)
  );
}

type VideoDurationChromeLayout = {
  elementId: string;
  imageMaskLeft: number;
  imageMaskTop: number;
  imageMaskWidth: number;
  imageMaskHeight: number;
  durationSeconds: number | null;
};

type VideoOverlayLayout = VideoDurationChromeLayout & {
  left: number;
  top: number;
  width: number;
  title: string;
  dimW: number;
  dimH: number;
};

function shouldHideAllVideoDurationChromes(appState: AppState): boolean {
  return Boolean(
    appState.contextMenu ||
      appState.newElement ||
      appState.openMenu ||
      appState.viewModeEnabled,
  );
}

function shouldHideVideoDurationChromeForElement(
  appState: AppState,
  elementId: string,
): boolean {
  if (shouldHideAllVideoDurationChromes(appState)) {
    return true;
  }
  if (
    appState.resizingElement?.id === elementId &&
    shouldHideAssistantVideoLabelsForResize(appState)
  ) {
    return true;
  }
  return false;
}

function readDurationSecondsFromDomVideo(elementId: string): number | null {
  const video = getActiveCanvasEmbedVideoElement(elementId);
  if (
    video &&
    Number.isFinite(video.duration) &&
    video.duration > 0 &&
    video.duration !== Infinity
  ) {
    return video.duration;
  }
  return null;
}

function durationChromesEqual(
  a: readonly VideoDurationChromeLayout[],
  b: readonly VideoDurationChromeLayout[],
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    if (
      x.elementId !== y.elementId ||
      x.imageMaskLeft !== y.imageMaskLeft ||
      x.imageMaskTop !== y.imageMaskTop ||
      x.imageMaskWidth !== y.imageMaskWidth ||
      x.imageMaskHeight !== y.imageMaskHeight ||
      x.durationSeconds !== y.durationSeconds
    ) {
      return false;
    }
  }
  return true;
}

function computeVideoDurationChrome(
  api: ExcalidrawImperativeAPI,
  el: ExcalidrawElement,
): VideoDurationChromeLayout | null {
  if (
    api.isDestroyed ||
    el.isDeleted ||
    !isDesignAssistantEmbeddableVideoElement(el)
  ) {
    return null;
  }

  const mark = readDesignAssistantImageMark(el.customData);
  if (!mark) {
    return null;
  }

  const appState = api.getAppState();
  if (shouldHideVideoDurationChromeForElement(appState, el.id)) {
    return null;
  }

  const elementsMap = arrayToMap(api.getSceneElements());
  const [x1, y1, x2, y2] = getElementBounds(el, elementsMap);
  const mask = viewportAxisAlignedBoundsFromSceneAabb(appState, x1, y1, x2, y2);
  const fromMark =
    mark.durationSeconds != null && mark.durationSeconds > 0
      ? mark.durationSeconds
      : null;
  const durationSeconds = fromMark ?? readDurationSecondsFromDomVideo(el.id);

  return {
    elementId: el.id,
    imageMaskLeft: mask.left,
    imageMaskTop: mask.top,
    imageMaskWidth: mask.width,
    imageMaskHeight: mask.height,
    durationSeconds,
  };
}

function maxWidthNameHitBeforeRotationPx(barWidthPx: number): number {
  const half = barWidthPx / 2;
  return Math.max(28, half - LABEL_ROTATION_RESERVE_PX);
}

function isCornerTransformHandle(t: MaybeTransformHandleType): boolean {
  return t === "nw" || t === "ne" || t === "sw" || t === "se";
}

function shouldHideAssistantVideoLabelsForResize(appState: AppState): boolean {
  if (!appState.resizingElement) {
    return false;
  }
  const h = appState.activeTransformHandleType;
  if (h === "rotation" || isCornerTransformHandle(h)) {
    return false;
  }
  return true;
}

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

function videoHoverActionViewportRect(chrome: VideoDurationChromeLayout): {
  left: number;
  top: number;
  width: number;
  height: number;
} {
  const scale = computeVideoChromeUiScale(
    chrome.imageMaskWidth,
    chrome.imageMaskHeight,
  );
  const inset = VIDEO_CHROME_INSET_PX * scale;
  const btn = VIDEO_CHROME_HOVER_BTN_PX * scale;
  return {
    left: chrome.imageMaskLeft + chrome.imageMaskWidth - inset - btn,
    top: chrome.imageMaskTop + chrome.imageMaskHeight - inset - btn,
    width: btn,
    height: btn,
  };
}

/** 指针在视频区域或右下角 hover 按钮上（便于移入按钮时不闪灭） */
function pointerOverVideoHoverSurface(
  clientX: number,
  clientY: number,
  chrome: VideoDurationChromeLayout,
): boolean {
  if (
    pointerInViewportRect(clientX, clientY, {
      left: chrome.imageMaskLeft,
      top: chrome.imageMaskTop,
      width: chrome.imageMaskWidth,
      height: chrome.imageMaskHeight,
    })
  ) {
    return true;
  }
  return pointerInViewportRect(
    clientX,
    clientY,
    videoHoverActionViewportRect(chrome),
  );
}

function overlayLayoutsEqual(
  a: VideoOverlayLayout | null,
  b: VideoOverlayLayout | null,
): boolean {
  if (a === b) {
    return true;
  }
  if (a == null || b == null) {
    return false;
  }
  return (
    a.elementId === b.elementId &&
    a.left === b.left &&
    a.top === b.top &&
    a.width === b.width &&
    a.imageMaskLeft === b.imageMaskLeft &&
    a.imageMaskTop === b.imageMaskTop &&
    a.imageMaskWidth === b.imageMaskWidth &&
    a.imageMaskHeight === b.imageMaskHeight &&
    a.title === b.title &&
    a.dimW === b.dimW &&
    a.dimH === b.dimH &&
    a.durationSeconds === b.durationSeconds
  );
}

function computeVideoOverlay(
  api: ExcalidrawImperativeAPI,
  el: ExcalidrawElement,
): VideoOverlayLayout | null {
  if (
    api.isDestroyed ||
    el.isDeleted ||
    !isDesignAssistantEmbeddableVideoElement(el)
  ) {
    return null;
  }

  const mark = readDesignAssistantImageMark(el.customData);
  if (!mark) {
    return null;
  }

  const appState = api.getAppState();
  if (
    appState.contextMenu ||
    appState.newElement ||
    shouldHideAssistantVideoLabelsForResize(appState) ||
    appState.openMenu ||
    appState.viewModeEnabled
  ) {
    return null;
  }

  const elementsMap = arrayToMap(api.getSceneElements());
  const [x1, y1, x2, y2] = getElementBounds(el, elementsMap);
  const tl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y1 }, appState);
  const tr = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y1 }, appState);
  const mask = viewportAxisAlignedBoundsFromSceneAabb(appState, x1, y1, x2, y2);
  const durationSeconds =
    mark.durationSeconds != null && mark.durationSeconds > 0
      ? mark.durationSeconds
      : null;

  return {
    elementId: el.id,
    left: tl.x,
    top: tl.y - LABEL_GAP_ABOVE_VIDEO_PX,
    width: Math.max(1, tr.x - tl.x),
    imageMaskLeft: mask.left,
    imageMaskTop: mask.top,
    imageMaskWidth: mask.width,
    imageMaskHeight: mask.height,
    title: mark.title,
    dimW: Math.round(el.width),
    dimH: Math.round(el.height),
    durationSeconds,
  };
}

function buildVideoMarkWithTitle(
  prevMark: DesignAssistantImageMark | null,
  title: string,
): DesignAssistantImageMark {
  return {
    title,
    embedAsVideo: true,
    ...(prevMark?.sourceImageUrl
      ? { sourceImageUrl: prevMark.sourceImageUrl }
      : {}),
    ...(prevMark?.fileId ? { fileId: prevMark.fileId } : {}),
    ...(prevMark?.naturalWidth != null && prevMark?.naturalHeight != null
      ? {
          naturalWidth: prevMark.naturalWidth,
          naturalHeight: prevMark.naturalHeight,
        }
      : {}),
    ...(prevMark?.durationSeconds != null
      ? { durationSeconds: prevMark.durationSeconds }
      : {}),
  };
}

function formatDurationChromeLabel(durationSeconds: number | null): string {
  if (durationSeconds == null || durationSeconds <= 0) {
    return "--:--";
  }
  return formatVideoDurationSeconds(durationSeconds);
}

/** 时长角标锚点（视频左下角内缘），用于按 z-order 判断是否被遮挡 */
function durationChromeBadgeViewportPoint(chrome: VideoDurationChromeLayout): {
  clientX: number;
  clientY: number;
} {
  const scale = computeVideoChromeUiScale(
    chrome.imageMaskWidth,
    chrome.imageMaskHeight,
  );
  const inset = VIDEO_CHROME_INSET_PX * scale;
  const probe = 12 * scale;
  return {
    clientX: chrome.imageMaskLeft + inset + probe,
    clientY: chrome.imageMaskTop + chrome.imageMaskHeight - inset - probe,
  };
}

function shouldShowVideoDurationChrome(
  api: ExcalidrawImperativeAPI | null,
  chrome: VideoDurationChromeLayout,
  hoveredElementId: string | null,
): boolean {
  if (hoveredElementId === chrome.elementId) {
    return true;
  }
  if (!api || api.isDestroyed) {
    return false;
  }
  const { clientX, clientY } = durationChromeBadgeViewportPoint(chrome);
  return (
    getTopmostDesignAssistantVideoElementIdAtViewport(api, clientX, clientY) ===
    chrome.elementId
  );
}

export const DesignAssistantCanvasVideoLabels: FC<{
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}> = ({ excalidrawAPI }) => {
  const [layout, setLayout] = useState<VideoOverlayLayout | null>(null);
  const [durationChromes, setDurationChromes] = useState<
    VideoDurationChromeLayout[]
  >([]);
  const [hoveredVideoElementId, setHoveredVideoElementId] = useState<
    string | null
  >(null);
  const [videoPreview, setVideoPreview] =
    useState<DesignAssistantCanvasVideoPreviewState | null>(null);
  const videoPreviewRef = useRef<DesignAssistantCanvasVideoPreviewState | null>(
    null,
  );
  videoPreviewRef.current = videoPreview;
  const [portalThemeDark, setPortalThemeDark] = useState(false);
  const durationChromesRef = useRef<VideoDurationChromeLayout[]>([]);
  durationChromesRef.current = durationChromes;
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const editingElementIdRef = useRef<string | null>(null);
  const skipBlurCommitRef = useRef(false);

  const refresh = useCallback(() => {
    const api = excalidrawAPI;
    let next: VideoOverlayLayout | null = null;
    const nextDurationChromes: VideoDurationChromeLayout[] = [];

    if (api && !api.isDestroyed) {
      const appState = api.getAppState();
      const excalRoot = document.querySelector<HTMLElement>(
        ".excalidraw.excalidraw-container",
      );
      const editorDark = excalRoot?.classList.contains("theme--dark") ?? false;
      setPortalThemeDark((prev) => (prev === editorDark ? prev : editorDark));

      for (const el of api.getSceneElements()) {
        if (el.isDeleted) {
          continue;
        }
        const chrome = computeVideoDurationChrome(api, el);
        if (chrome) {
          nextDurationChromes.push(chrome);
        }
      }

      const selectedIds = Object.keys(appState.selectedElementIds).filter(
        (id) => appState.selectedElementIds[id],
      );
      if (selectedIds.length === 1) {
        const el = api
          .getSceneElements()
          .find((e) => e.id === selectedIds[0] && !e.isDeleted);
        if (el) {
          next = computeVideoOverlay(api, el);
        }
      }
    } else {
      setPortalThemeDark(false);
    }

    setLayout((prev) => (overlayLayoutsEqual(prev, next) ? prev : next));
    setDurationChromes((prev) =>
      durationChromesEqual(prev, nextDurationChromes)
        ? prev
        : nextDurationChromes,
    );

    const previewOpen = videoPreviewRef.current;
    if (previewOpen) {
      const previewEl = api
        ?.getSceneElements()
        .find(
          (e) =>
            e.id === previewOpen.elementId &&
            !e.isDeleted &&
            isDesignAssistantEmbeddableVideoElement(e),
        );
      if (api && previewEl) {
        const previewChrome = computeVideoDurationChrome(api, previewEl);
        if (previewChrome) {
          const nextMask = {
            left: previewChrome.imageMaskLeft,
            top: previewChrome.imageMaskTop,
            width: previewChrome.imageMaskWidth,
            height: previewChrome.imageMaskHeight,
          };
          const prevMask = previewOpen.canvasMask;
          if (
            prevMask.left !== nextMask.left ||
            prevMask.top !== nextMask.top ||
            prevMask.width !== nextMask.width ||
            prevMask.height !== nextMask.height
          ) {
            setVideoPreview({
              ...previewOpen,
              canvasMask: nextMask,
            });
          }
        }
      }
    }

    if (!next) {
      setEditingTitle(false);
      editingElementIdRef.current = null;
      return;
    }

    if (
      editingElementIdRef.current != null &&
      next.elementId !== editingElementIdRef.current
    ) {
      setEditingTitle(false);
      editingElementIdRef.current = null;
    }
  }, [excalidrawAPI]);

  const commitTitle = useCallback(() => {
    const api = excalidrawAPI;
    const targetId = editingElementIdRef.current;
    if (!api || api.isDestroyed || !targetId) {
      setEditingTitle(false);
      editingElementIdRef.current = null;
      return;
    }
    const el = api
      .getSceneElements()
      .find(
        (e) =>
          e.id === targetId &&
          !e.isDeleted &&
          isDesignAssistantEmbeddableVideoElement(e),
      );
    if (el && el.type === "embeddable") {
      const prevCustom =
        el.customData && typeof el.customData === "object"
          ? { ...el.customData }
          : {};
      const prevMark = readDesignAssistantImageMark(el.customData);
      api.mutateElement(el as ExcalidrawEmbeddableElement, {
        customData: {
          ...prevCustom,
          [DESIGN_ASSISTANT_IMAGE_MARK]: buildVideoMarkWithTitle(
            prevMark,
            draftTitle.trim(),
          ),
        },
      });
    }
    setEditingTitle(false);
    editingElementIdRef.current = null;
  }, [draftTitle, excalidrawAPI]);

  const cancelTitleEdit = useCallback(() => {
    skipBlurCommitRef.current = true;
    setEditingTitle(false);
    editingElementIdRef.current = null;
  }, []);

  const beginTitleEdit = useCallback(() => {
    if (!layout) {
      return;
    }
    editingElementIdRef.current = layout.elementId;
    setDraftTitle(layout.title);
    setEditingTitle(true);
  }, [layout]);

  const openVideoPreview = useCallback(
    (elementId: string) => {
      const api = excalidrawAPI;
      if (!api || api.isDestroyed) {
        return;
      }
      const el = api
        .getSceneElements()
        .find(
          (e) =>
            e.id === elementId &&
            !e.isDeleted &&
            isDesignAssistantEmbeddableVideoElement(e),
        );
      if (!el) {
        return;
      }
      const mark = readDesignAssistantImageMark(el.customData);
      const videoUrl =
        getDesignAssistantEmbeddableVideoSrc(el)?.trim() ??
        mark?.sourceImageUrl ??
        "";
      if (!videoUrl) {
        return;
      }
      const chrome = computeVideoDurationChrome(api, el);
      if (!chrome) {
        return;
      }
      const playbackHandoff = capturePreviewPlaybackHandoff(elementId);
      setCanvasEmbedVideoPreviewElementId(elementId);
      setVideoPreview({
        elementId,
        videoUrl,
        playbackHandoff,
        canvasMask: {
          left: chrome.imageMaskLeft,
          top: chrome.imageMaskTop,
          width: chrome.imageMaskWidth,
          height: chrome.imageMaskHeight,
        },
        ...(mark?.sourceImageUrl ? { apiDataUrl: mark.sourceImageUrl } : {}),
        ...(mark?.title ? { titleHint: mark.title } : {}),
      });
    },
    [excalidrawAPI],
  );

  useLayoutEffect(() => {
    refresh();
  }, [refresh]);

  useLayoutEffect(() => {
    if (!editingTitle) {
      return;
    }
    const input = titleInputRef.current;
    if (!input) {
      return;
    }
    input.focus();
    input.select();
  }, [editingTitle]);

  useEffect(() => {
    const api = excalidrawAPI;
    if (!api || api.isDestroyed) {
      return;
    }
    const unsubChange = api.onChange(() => {
      refresh();
    });
    const unsubScroll = api.onScrollChange(() => {
      refresh();
    });
    const unsubZoom = api.onStateChange("zoom", () => {
      refresh();
    });
    return () => {
      unsubChange();
      unsubScroll();
      unsubZoom();
    };
  }, [excalidrawAPI, refresh]);

  useEffect(() => {
    if (durationChromes.length === 0) {
      setHoveredVideoElementId(null);
      return;
    }
    const onPointerMove = (e: PointerEvent) => {
      const chromes = durationChromesRef.current;
      let hitId: string | null = null;
      for (let i = chromes.length - 1; i >= 0; i--) {
        const chrome = chromes[i]!;
        if (pointerOverVideoHoverSurface(e.clientX, e.clientY, chrome)) {
          hitId = chrome.elementId;
          break;
        }
      }
      setHoveredVideoElementId((prev) => (prev === hitId ? prev : hitId));
    };
    const clearHover = () => {
      setHoveredVideoElementId(null);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", clearHover);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", clearHover);
      setHoveredVideoElementId(null);
    };
  }, [durationChromes]);

  if (!layout && durationChromes.length === 0 && !videoPreview) {
    return null;
  }

  const displayTitle = layout?.title.trim() ?? "";
  const showDims =
    layout != null &&
    layout.width >= MIN_VIEWPORT_WIDTH_FOR_DIMS_PX &&
    !editingTitle;
  const nameHitMaxPx = layout
    ? maxWidthNameHitBeforeRotationPx(layout.width)
    : 0;

  const rootStyle = layout
    ? ({
        left: layout.left,
        top: layout.top,
        width: layout.width,
        "--da-name-hit-max": `${nameHitMaxPx}px`,
      } as CSSProperties)
    : undefined;

  const chromeAnchorBottom = (chrome: VideoDurationChromeLayout) =>
    chrome.imageMaskTop +
    chrome.imageMaskHeight -
    videoChromeInsetPx(chrome.imageMaskWidth, chrome.imageMaskHeight);

  const hoveredChrome = hoveredVideoElementId
    ? durationChromes.find((c) => c.elementId === hoveredVideoElementId)
    : undefined;

  const hoverActionStyle: CSSProperties | undefined = hoveredChrome
    ? (() => {
        const rect = videoHoverActionViewportRect(hoveredChrome);
        return {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        };
      })()
    : undefined;

  return createPortal(
    <>
      {layout && rootStyle ? (
        <div
          className={`design-assistant-canvas-image-labels design-assistant-canvas-image-labels--video${
            portalThemeDark ? " theme--dark" : ""
          }${
            editingTitle
              ? " design-assistant-canvas-image-labels--editing-title"
              : ""
          }${showDims ? "" : " design-assistant-canvas-image-labels--no-dims"}`}
          style={rootStyle}
          data-design-assistant-video-labels
        >
          <div className="design-assistant-canvas-image-labels__meta-row">
            <div className="design-assistant-canvas-image-labels__left">
              {editingTitle ? (
                <>
                  <CanvasVideoLabelPlayGlyphIcon />
                  <div className="design-assistant-canvas-image-labels__title-input-wrap">
                    <input
                      ref={titleInputRef}
                      type="text"
                      className="design-assistant-canvas-image-labels__title-input"
                      value={draftTitle}
                      aria-label="视频名称"
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitTitle();
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          cancelTitleEdit();
                        }
                      }}
                      onBlur={() => {
                        if (skipBlurCommitRef.current) {
                          skipBlurCommitRef.current = false;
                          return;
                        }
                        commitTitle();
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                    />
                  </div>
                </>
              ) : (
                <div
                  className="design-assistant-canvas-image-labels__name-hit"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    beginTitleEdit();
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <CanvasVideoLabelPlayGlyphIcon />
                  <span
                    className={`design-assistant-canvas-image-labels__title${
                      !displayTitle
                        ? " design-assistant-canvas-image-labels__title--placeholder"
                        : ""
                    }`}
                  >
                    {displayTitle || "双击编辑名称"}
                  </span>
                </div>
              )}
            </div>
            {showDims ? (
              <span className="design-assistant-canvas-image-labels__dims">
                {layout.dimW} × {layout.dimH}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
      {videoPreview ? (
        <div
          className="design-assistant-canvas-video-preview__canvas-mask"
          style={{
            left: videoPreview.canvasMask.left,
            top: videoPreview.canvasMask.top,
            width: videoPreview.canvasMask.width,
            height: videoPreview.canvasMask.height,
          }}
          aria-hidden
        />
      ) : null}
      {durationChromes.map((chrome) => {
        if (videoPreview?.elementId === chrome.elementId) {
          return null;
        }
        if (
          !shouldShowVideoDurationChrome(
            excalidrawAPI,
            chrome,
            hoveredVideoElementId,
          )
        ) {
          return null;
        }
        const chromeScale = computeVideoChromeUiScale(
          chrome.imageMaskWidth,
          chrome.imageMaskHeight,
        );
        const chromeInset = videoChromeInsetPx(
          chrome.imageMaskWidth,
          chrome.imageMaskHeight,
        );
        return (
          <span
            key={`duration:${chrome.elementId}`}
            className="design-assistant-canvas-video-chrome design-assistant-canvas-video-chrome__duration"
            style={{
              left: chrome.imageMaskLeft + chromeInset,
              top: chromeAnchorBottom(chrome),
              transform: `translateY(-100%) scale(${chromeScale})`,
              transformOrigin: "bottom left",
            }}
            aria-hidden
          >
            {formatDurationChromeLabel(chrome.durationSeconds)}
          </span>
        );
      })}
      {hoveredChrome && hoverActionStyle && !videoPreview ? (
        <button
          type="button"
          className="design-assistant-canvas-video-chrome design-assistant-canvas-video-chrome__hover-action"
          style={hoverActionStyle}
          aria-label="预览视频"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openVideoPreview(hoveredChrome.elementId);
          }}
        >
          <CanvasVideoHoverCornerIcon />
        </button>
      ) : null}
      {videoPreview ? (
        <DesignAssistantCanvasVideoPreviewModal
          preview={videoPreview}
          onClose={() => {
            setCanvasEmbedVideoPreviewElementId(null);
            setVideoPreview(null);
          }}
        />
      ) : null}
    </>,
    document.body,
  );
};
