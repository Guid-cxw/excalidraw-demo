import {
  CaptureUpdateAction,
  getDesignAssistantEmbeddableVideoSrc,
} from "@excalidraw/element";
import { viewportCoordsToSceneCoords } from "@excalidraw/common";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawEmbeddableElement } from "@excalidraw/element/types";
import type { NonDeleted } from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import {
  fitDesignAssistantVideoElementToIntrinsicSize,
  isDesignAssistantDirectVideoUrl,
  readDesignAssistantImageMark,
  writeDesignAssistantVideoDurationSeconds,
} from "../../../utils/designAssistantCanvasImage";

import {
  applyCanvasEmbedVideoPlaybackSnapshot,
  CANVAS_EMBED_VIDEO_CLASS,
  CANVAS_EMBED_VIDEO_DATA_ATTR,
  getCanvasVideoPreviewStage,
  hasCanvasEmbedVideoPlaybackSnapshot,
  isAnyCanvasEmbedVideoPreviewOpen,
  isCanvasEmbedVideoPreviewOpen,
  PREVIEW_EMBED_VIDEO_CLASS,
  subscribeCanvasVideoPreviewStage,
} from "../../../utils/canvasEmbedVideoPlayback";

import { bringDesignAssistantVideoToFront } from "../lib/bringDesignAssistantVideoToFront";
import { getTopmostDesignAssistantVideoElementIdAtViewport } from "../lib/canvasVideoViewportHit";

import "./DesignAssistantVideoEmbeddable.scss";

const DRAG_THRESHOLD_PX = 4;

/** 悬停播放：不改动预览里调好的音量/静音，仅 resume */
function playVideoOnHover(video: HTMLVideoElement) {
  void video.play().catch(() => {});
}

/** 按下拖拽时默认有声（用户主动操作） */
function playVideoWithSound(video: HTMLVideoElement) {
  video.muted = false;
  video.volume = 1;
  void video.play().catch(() => {});
}

function clientInRect(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): boolean {
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
}

type DragSession = {
  phase: "idle" | "pending" | "dragging";
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startSceneX: number;
  startSceneY: number;
  elementStartX: number;
  elementStartY: number;
};

const IDLE_DRAG: DragSession = {
  phase: "idle",
  pointerId: -1,
  startClientX: 0,
  startClientY: 0,
  startSceneX: 0,
  startSceneY: 0,
  elementStartX: 0,
  elementStartY: 0,
};

/** 画布内成视频：悬停播放、离开暂停；左键拖拽移动图元（拖动时继续播放） */
const DesignAssistantCanvasHoverVideo: React.FC<{
  element: NonDeleted<ExcalidrawEmbeddableElement>;
  src: string;
  appState: AppState;
  api: ExcalidrawImperativeAPI;
}> = ({ element, src, appState, api }) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [wrapEl, setWrapEl] = useState<HTMLDivElement | null>(null);
  const setWrapRef = useCallback((el: HTMLDivElement | null) => {
    wrapRef.current = el;
    setWrapEl(el);
  }, []);
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewStage = useSyncExternalStore(
    subscribeCanvasVideoPreviewStage,
    getCanvasVideoPreviewStage,
    () => null,
  );
  const previewOpen = isCanvasEmbedVideoPreviewOpen(element.id);
  const portalTarget = previewOpen && previewStage ? previewStage : wrapEl;

  const resetCanvasHoverPlaybackSession = useCallback(() => {
    pointerInsideVideoRef.current = false;
    hoverPlaybackEndedRef.current = false;
    suppressHoverPlayAfterPreviewRef.current = false;
  }, []);
  const appStateRef = useRef(appState);
  appStateRef.current = appState;
  const dragRef = useRef<DragSession>(IDLE_DRAG);
  const broughtToFrontThisDragRef = useRef(false);
  const fitToIntrinsicDoneRef = useRef(false);
  const pointerInsideVideoRef = useRef(false);
  /** 本次悬停内已播完：保持停在最后一帧，直到指针离开再进入才重播 */
  const hoverPlaybackEndedRef = useRef(false);
  /** 刚关闭预览且为暂停态：避免 hover 立刻再次 play 覆盖同步结果 */
  const suppressHoverPlayAfterPreviewRef = useRef(false);

  const tryFitElementToVideo = useCallback(() => {
    if (fitToIntrinsicDoneRef.current || api.isDestroyed) {
      return;
    }
    const video = videoRef.current;
    if (!video || video.videoWidth < 1 || video.videoHeight < 1) {
      return;
    }
    if (
      fitDesignAssistantVideoElementToIntrinsicSize(
        api,
        element.id,
        video.videoWidth,
        video.videoHeight,
      )
    ) {
      fitToIntrinsicDoneRef.current = true;
    }
  }, [api, element.id]);

  const canAutoplayOnHover = useCallback(() => {
    return !hoverPlaybackEndedRef.current;
  }, []);

  const onVideoEnded = useCallback(() => {
    if (pointerInsideVideoRef.current && !isAnyCanvasEmbedVideoPreviewOpen()) {
      hoverPlaybackEndedRef.current = true;
    }
  }, []);

  const syncHoverPlayback = useCallback(
    (pointerInside: boolean) => {
      const video = videoRef.current;
      if (!video) {
        return;
      }
      if (isAnyCanvasEmbedVideoPreviewOpen()) {
        if (!pointerInside) {
          pointerInsideVideoRef.current = false;
        }
        return;
      }
      if (hasCanvasEmbedVideoPlaybackSnapshot(element.id)) {
        video.pause();
        return;
      }
      if (!pointerInside) {
        hoverPlaybackEndedRef.current = false;
        suppressHoverPlayAfterPreviewRef.current = false;
        pointerInsideVideoRef.current = false;
        video.pause();
        return;
      }
      if (suppressHoverPlayAfterPreviewRef.current) {
        pointerInsideVideoRef.current = pointerInside;
        return;
      }
      if (dragRef.current.phase !== "idle") {
        if (canAutoplayOnHover()) {
          playVideoOnHover(video);
        }
        return;
      }
      if (pointerInsideVideoRef.current === pointerInside) {
        if (video.paused && canAutoplayOnHover()) {
          playVideoOnHover(video);
        }
        return;
      }
      pointerInsideVideoRef.current = pointerInside;
      if (canAutoplayOnHover()) {
        playVideoOnHover(video);
      }
    },
    [canAutoplayOnHover, element.id],
  );

  const pointerInsideVideoWrap = useCallback(
    (clientX: number, clientY: number) => {
      if (!wrapEl) {
        return false;
      }
      return clientInRect(clientX, clientY, wrapEl.getBoundingClientRect());
    },
    [wrapEl],
  );

  /** 重叠时仅最上层视频应响应悬停播放 */
  const shouldHoverPlayAt = useCallback(
    (clientX: number, clientY: number) => {
      if (!pointerInsideVideoWrap(clientX, clientY)) {
        return false;
      }
      return (
        getTopmostDesignAssistantVideoElementIdAtViewport(
          api,
          clientX,
          clientY,
        ) === element.id
      );
    },
    [api, element.id, pointerInsideVideoWrap],
  );

  const syncVideoDuration = useCallback(() => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
      return;
    }
    writeDesignAssistantVideoDurationSeconds(api, element.id, video.duration);
  }, [api, element.id]);

  const restorePlaybackSnapshotIfNeeded = useCallback(() => {
    const video = videoRef.current;
    if (!video || isCanvasEmbedVideoPreviewOpen(element.id)) {
      return;
    }
    if (!hasCanvasEmbedVideoPlaybackSnapshot(element.id)) {
      return;
    }
    applyCanvasEmbedVideoPlaybackSnapshot(element.id, video);
    suppressHoverPlayAfterPreviewRef.current = false;
    pointerInsideVideoRef.current = false;
    hoverPlaybackEndedRef.current =
      video.ended &&
      Number.isFinite(video.duration) &&
      video.duration > 0 &&
      video.currentTime >= video.duration - 0.35;
  }, [element.id]);

  const onLoadedMetadata = useCallback(() => {
    restorePlaybackSnapshotIfNeeded();
    tryFitElementToVideo();
    syncVideoDuration();
  }, [
    restorePlaybackSnapshotIfNeeded,
    syncVideoDuration,
    tryFitElementToVideo,
  ]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary || api.isDestroyed) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      const el = api
        .getSceneElements()
        .find((item) => item.id === element.id && !item.isDeleted);
      if (!el || el.locked) {
        return;
      }

      const video = videoRef.current;
      if (video) {
        playVideoWithSound(video);
      }

      const state = appStateRef.current;
      const { x: sceneX, y: sceneY } = viewportCoordsToSceneCoords(
        { clientX: e.clientX, clientY: e.clientY },
        state,
      );

      broughtToFrontThisDragRef.current = false;
      dragRef.current = {
        phase: "pending",
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startSceneX: sceneX,
        startSceneY: sceneY,
        elementStartX: el.x,
        elementStartY: el.y,
      };

      try {
        wrapRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      api.updateScene({
        appState: {
          selectedElementIds: { [element.id]: true },
          newElement: null,
          selectionElement: null,
        },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    [api, element.id],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (drag.phase === "idle" || e.pointerId !== drag.pointerId) {
        return;
      }
      if (api.isDestroyed) {
        return;
      }

      const dist = Math.hypot(
        e.clientX - drag.startClientX,
        e.clientY - drag.startClientY,
      );
      if (drag.phase === "pending" && dist >= DRAG_THRESHOLD_PX) {
        dragRef.current = { ...drag, phase: "dragging" };
        if (!broughtToFrontThisDragRef.current) {
          broughtToFrontThisDragRef.current = true;
          const reordered = bringDesignAssistantVideoToFront(api, element.id);
          if (reordered) {
            api.updateScene({
              elements: reordered,
              captureUpdate: CaptureUpdateAction.IMMEDIATELY,
            });
          }
        }
      }

      if (dragRef.current.phase !== "dragging") {
        return;
      }

      const state = appStateRef.current;
      const { x: sceneX, y: sceneY } = viewportCoordsToSceneCoords(
        { clientX: e.clientX, clientY: e.clientY },
        state,
      );
      const nextX = drag.elementStartX + (sceneX - drag.startSceneX);
      const nextY = drag.elementStartY + (sceneY - drag.startSceneY);

      const el = api
        .getSceneElements()
        .find((item) => item.id === element.id && !item.isDeleted);
      if (el) {
        api.mutateElement(el, { x: nextX, y: nextY });
      }
    },
    [api, element.id],
  );

  const endDrag = useCallback(
    (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (drag.phase === "idle" || e.pointerId !== drag.pointerId) {
        return;
      }

      dragRef.current = IDLE_DRAG;
      broughtToFrontThisDragRef.current = false;

      try {
        if (wrapRef.current?.hasPointerCapture(e.pointerId)) {
          wrapRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      syncHoverPlayback(shouldHoverPlayAt(e.clientX, e.clientY));
    },
    [shouldHoverPlayAt, syncHoverPlayback],
  );

  useEffect(() => {
    fitToIntrinsicDoneRef.current = false;
    pointerInsideVideoRef.current = false;
    hoverPlaybackEndedRef.current = false;
  }, [src, element.id]);

  /** 预览打开时清掉画布 hover 会话，避免预览内 ended 污染画布悬停 */
  useLayoutEffect(() => {
    if (!previewOpen) {
      return;
    }
    resetCanvasHoverPlaybackSession();
  }, [previewOpen, resetCanvasHoverPlaybackSession]);

  /** 预览关闭、video portal 回画布后恢复进度与音量 */
  useLayoutEffect(() => {
    if (previewOpen) {
      return;
    }
    restorePlaybackSnapshotIfNeeded();
  }, [previewOpen, previewStage, wrapEl, restorePlaybackSnapshotIfNeeded]);

  /** 选中时 embed 在画布下，DOM hover 常收不到；用视口坐标判断悬停并播放 */
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      syncHoverPlayback(shouldHoverPlayAt(e.clientX, e.clientY));
    };
    const onBlur = () => {
      pointerInsideVideoRef.current = false;
      hoverPlaybackEndedRef.current = false;
      if (dragRef.current.phase === "idle") {
        videoRef.current?.pause();
      }
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", onBlur);
    };
  }, [shouldHoverPlayAt, syncHoverPlayback]);

  return (
    <div
      ref={setWrapRef}
      className="design-assistant__canvas-embed-video-wrap"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {portalTarget
        ? createPortal(
            <video
              key={element.id}
              ref={videoRef}
              className={
                previewOpen && previewStage
                  ? PREVIEW_EMBED_VIDEO_CLASS
                  : CANVAS_EMBED_VIDEO_CLASS
              }
              src={src}
              crossOrigin="anonymous"
              playsInline
              preload="auto"
              draggable={false}
              {...{ [CANVAS_EMBED_VIDEO_DATA_ATTR]: element.id }}
              onLoadedMetadata={onLoadedMetadata}
              onDurationChange={syncVideoDuration}
              onEnded={onVideoEnded}
            />,
            portalTarget,
          )
        : null}
    </div>
  );
};

/**
 * 设计助手成视频：用原生 `<video>` 替代默认 iframe（绕过 YouTube/Vimeo 白名单）。
 */
export function renderDesignAssistantVideoEmbeddable(
  element: NonDeleted<ExcalidrawEmbeddableElement>,
  appState: AppState,
  api: ExcalidrawImperativeAPI | null,
): React.ReactElement | null {
  const mark = readDesignAssistantImageMark(element.customData);
  const src =
    getDesignAssistantEmbeddableVideoSrc(element)?.trim() ??
    element.link?.trim() ??
    "";
  if (!src) {
    return null;
  }

  if (!mark?.embedAsVideo && !isDesignAssistantDirectVideoUrl(src)) {
    return null;
  }

  if (!api || api.isDestroyed) {
    return null;
  }

  return (
    <DesignAssistantCanvasHoverVideo
      key={`${element.id}:${src}`}
      element={element}
      src={src}
      appState={appState}
      api={api}
    />
  );
}
