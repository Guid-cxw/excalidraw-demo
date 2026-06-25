import { getDesignAssistantEmbeddableVideoSrc } from "@excalidraw/element";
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
  applyCanvasEmbedVideoPlaybackSnapshot,
  CANVAS_EMBED_VIDEO_CLASS,
  CANVAS_EMBED_VIDEO_DATA_ATTR,
  fitDesignAssistantVideoElementToIntrinsicSize,
  getCanvasVideoPreviewStage,
  getTopmostDesignAssistantVideoElementIdAtViewport,
  hasCanvasEmbedVideoPlaybackSnapshot,
  isAnyCanvasEmbedVideoPreviewOpen,
  isCanvasEmbedVideoHoverPointUnoccluded,
  isDesignAssistantDirectVideoUrl,
  isCanvasEmbedVideoPreviewOpen,
  isPointerInViewportRect,
  PREVIEW_EMBED_VIDEO_CLASS,
  readDesignAssistantImageMark,
  subscribeCanvasVideoPreviewStage,
  writeDesignAssistantVideoDurationSeconds,
} from "../../../lib";

import "./DesignAssistantVideoEmbeddable.scss";

function playVideoOnHover(video: HTMLVideoElement) {
  void video.play().catch(() => {});
}

function playVideoWithSound(video: HTMLVideoElement) {
  video.muted = false;
  video.volume = 1;
  void video.play().catch(() => {});
}

/**
 * 画布内成视频：悬停播放、离开暂停。
 * 选中/拖拽与图片一致：HTML 穿透 pointer，由 interactive canvas 处理。
 */
const DesignAssistantCanvasHoverVideo: React.FC<{
  element: NonDeleted<ExcalidrawEmbeddableElement>;
  src: string;
  api: ExcalidrawImperativeAPI;
}> = ({ element, src, api }) => {
  const [wrapEl, setWrapEl] = useState<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewStage = useSyncExternalStore(
    subscribeCanvasVideoPreviewStage,
    getCanvasVideoPreviewStage,
    () => null,
  );
  const previewOpen = isCanvasEmbedVideoPreviewOpen(element.id);
  const portalTarget = previewOpen && previewStage ? previewStage : wrapEl;

  const fitToIntrinsicDoneRef = useRef(false);
  const pointerInsideVideoRef = useRef(false);
  const hoverPlaybackEndedRef = useRef(false);
  const suppressHoverPlayAfterPreviewRef = useRef(false);

  const resetHoverSession = useCallback(() => {
    pointerInsideVideoRef.current = false;
    hoverPlaybackEndedRef.current = false;
    suppressHoverPlayAfterPreviewRef.current = false;
  }, []);

  const isTopmostVideoAt = useCallback(
    (clientX: number, clientY: number) => {
      if (!wrapEl) {
        return false;
      }
      if (!isCanvasEmbedVideoHoverPointUnoccluded(clientX, clientY)) {
        return false;
      }
      const rect = wrapEl.getBoundingClientRect();
      if (
        !isPointerInViewportRect(clientX, clientY, {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        })
      ) {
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
    [api, element.id, wrapEl],
  );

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
      const canPlay = !hoverPlaybackEndedRef.current;
      if (pointerInsideVideoRef.current === pointerInside) {
        if (video.paused && canPlay) {
          playVideoOnHover(video);
        }
        return;
      }
      pointerInsideVideoRef.current = pointerInside;
      if (canPlay) {
        playVideoOnHover(video);
      }
    },
    [element.id],
  );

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

  const onVideoEnded = useCallback(() => {
    if (pointerInsideVideoRef.current && !isAnyCanvasEmbedVideoPreviewOpen()) {
      hoverPlaybackEndedRef.current = true;
    }
  }, []);

  useEffect(() => {
    fitToIntrinsicDoneRef.current = false;
    resetHoverSession();
  }, [resetHoverSession, src, element.id]);

  useLayoutEffect(() => {
    if (previewOpen) {
      resetHoverSession();
      return;
    }
    restorePlaybackSnapshotIfNeeded();
  }, [
    previewOpen,
    previewStage,
    wrapEl,
    resetHoverSession,
    restorePlaybackSnapshotIfNeeded,
  ]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary || api.isDestroyed) {
        return;
      }
      if (!isTopmostVideoAt(event.clientX, event.clientY)) {
        return;
      }
      const video = videoRef.current;
      if (video) {
        playVideoWithSound(video);
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      syncHoverPlayback(isTopmostVideoAt(event.clientX, event.clientY));
    };
    const onBlur = () => {
      resetHoverSession();
      videoRef.current?.pause();
    };

    window.addEventListener("pointerdown", onPointerDown, { capture: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, {
        capture: true,
      });
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", onBlur);
    };
  }, [api, isTopmostVideoAt, resetHoverSession, syncHoverPlayback]);

  return (
    <div
      ref={setWrapEl}
      className="design-assistant__canvas-embed-video-wrap"
      aria-hidden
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

/** 设计助手成视频：原生 `<video>` 替代 iframe（绕过 YouTube/Vimeo 白名单）。 */
export function renderDesignAssistantVideoEmbeddable(
  element: NonDeleted<ExcalidrawEmbeddableElement>,
  _appState: AppState,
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
      api={api}
    />
  );
};
