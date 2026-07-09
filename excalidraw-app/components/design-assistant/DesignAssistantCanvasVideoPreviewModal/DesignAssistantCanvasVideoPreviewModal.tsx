import { KEYS } from "@excalidraw/common";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FC,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";

import { downloadDesignAssistantAsset } from "../../../lib";
import {
  applyPreviewPlaybackHandoff,
  getActiveCanvasEmbedVideoElement,
  getCanvasVideoPreviewStage,
  pauseOtherCanvasEmbedVideos,
  registerCanvasVideoPreviewStage,
  saveCanvasEmbedVideoPlaybackSnapshotOnPreviewClose,
  setCanvasEmbedVideoPreviewElementId,
  subscribeCanvasVideoPreviewStage,
  type PreviewPlaybackHandoff,
} from "../../../lib";
import { formatPreviewPlayerTime } from "../../../lib";
import {
  CanvasVideoPreviewCenterPlayIcon,
  CanvasVideoPreviewCloseIcon,
  CanvasVideoPreviewDownloadIcon,
  CanvasVideoPreviewFullscreenIcon,
  CanvasVideoPreviewPauseIcon,
  CanvasVideoPreviewPlayIcon,
  CanvasVideoPreviewVolumeOffIcon,
  CanvasVideoPreviewVolumeOnIcon,
} from "../../icons";

import "./DesignAssistantCanvasVideoPreviewModal.scss";

function inferVideoFilenameFromUrl(url: string, fallbackBase: string): string {
  try {
    const u = new URL(url, window.location.origin);
    const last = u.pathname.split("/").filter(Boolean).pop();
    if (last && /\.(mp4|webm|mov|m4v)$/i.test(last)) {
      return decodeURIComponent(last);
    }
  } catch {
    // ignore
  }
  const safe = fallbackBase.replace(/[^\w\u4e00-\u9fa5-]+/g, "_").slice(0, 60);
  return `${safe || "excalidraw-video"}-${Date.now()}.mp4`;
}

export type DesignAssistantCanvasVideoPreviewState = {
  elementId: string;
  videoUrl: string;
  apiDataUrl?: string;
  titleHint?: string;
  /** 打开预览时从画布视频捕获，用于继续播放同一进度 */
  playbackHandoff: PreviewPlaybackHandoff;
  canvasMask: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
};

const safelyExitFullscreen = () => {
  if (!document.fullscreenElement) {
    return;
  }
  try {
    void document.exitFullscreen().catch(() => {});
  } catch {
    // Ignore browsers throwing when the document is no longer active.
  }
};

export const DesignAssistantCanvasVideoPreviewModal: FC<{
  preview: DesignAssistantCanvasVideoPreviewState;
  onClose: () => void;
}> = ({ preview, onClose }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bindStageRef = useCallback((el: HTMLDivElement | null) => {
    stageRef.current = el;
    registerCanvasVideoPreviewStage(el);
  }, []);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const previewStage = useSyncExternalStore(
    subscribeCanvasVideoPreviewStage,
    getCanvasVideoPreviewStage,
    () => null,
  );
  const handoffAppliedRef = useRef(false);
  const trackDragRef = useRef(false);
  const suppressTimeSyncRef = useRef(false);
  const scrubRafRef = useRef(0);
  const pendingScrubRatioRef = useRef<number | null>(null);
  const lastVideoSeekAtRef = useRef(0);
  const playbackHandoffRef = useRef(preview.playbackHandoff);
  playbackHandoffRef.current = preview.playbackHandoff;

  const [playing, setPlaying] = useState(
    () => preview.playbackHandoff.continuePlaying,
  );
  const [muted, setMuted] = useState(() => preview.playbackHandoff.muted);
  const [currentTime, setCurrentTime] = useState(
    () => preview.playbackHandoff.currentTime,
  );
  const [duration, setDuration] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubTime, setScrubTime] = useState(0);

  const filename = inferVideoFilenameFromUrl(
    preview.videoUrl,
    preview.titleHint?.trim() || "design-assistant-video",
  );

  const displayTime = isScrubbing ? scrubTime : currentTime;
  const progressRatio =
    duration > 0 ? Math.min(1, Math.max(0, displayTime / duration)) : 0;

  const syncPlaybackTimeFromVideo = useCallback(() => {
    if (suppressTimeSyncRef.current) {
      return;
    }
    const video = getActiveCanvasEmbedVideoElement(preview.elementId);
    if (!video) {
      return;
    }
    setCurrentTime(video.currentTime);
  }, [preview.elementId]);

  const syncFromVideo = useCallback(() => {
    const video = getActiveCanvasEmbedVideoElement(preview.elementId);
    if (!video) {
      return;
    }
    // 播放中由 rAF 驱动进度条，避免 timeupdate 稀疏 + CSS 过渡造成一顿一顿
    if (!suppressTimeSyncRef.current && (video.paused || video.ended)) {
      setCurrentTime(video.currentTime);
    }
    if (Number.isFinite(video.duration) && video.duration > 0) {
      setDuration(video.duration);
    }
    setPlaying(!video.paused && !video.ended);
    setMuted(video.muted);
  }, [preview.elementId]);

  useEffect(() => {
    if (!playing || isScrubbing) {
      return;
    }
    let rafId = 0;
    const tick = () => {
      syncPlaybackTimeFromVideo();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isScrubbing, playing, syncPlaybackTimeFromVideo]);

  const playVideo = useCallback(() => {
    const video = getActiveCanvasEmbedVideoElement(preview.elementId);
    if (!video) {
      return;
    }
    void video.play().catch(() => {});
    setPlaying(true);
    setMuted(video.muted);
  }, [preview.elementId]);

  const pauseVideo = useCallback(() => {
    getActiveCanvasEmbedVideoElement(preview.elementId)?.pause();
    setPlaying(false);
  }, [preview.elementId]);

  const togglePlay = useCallback(() => {
    const video = getActiveCanvasEmbedVideoElement(preview.elementId);
    if (!video) {
      return;
    }
    if (video.paused || video.ended) {
      playVideo();
    } else {
      pauseVideo();
    }
  }, [pauseVideo, playVideo, preview.elementId]);

  const onStageTogglePlay = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      e.stopPropagation();
      togglePlay();
    },
    [togglePlay],
  );

  const clampRatio = (ratio: number) => Math.min(1, Math.max(0, ratio));

  const ratioFromTrackClientX = useCallback(
    (clientX: number, trackEl: HTMLElement) => {
      const rect = trackEl.getBoundingClientRect();
      if (rect.width < 1) {
        return 0;
      }
      return clampRatio((clientX - rect.left) / rect.width);
    },
    [],
  );

  const seekToRatio = useCallback(
    (ratio: number) => {
      const video = getActiveCanvasEmbedVideoElement(preview.elementId);
      if (!video || !Number.isFinite(duration) || duration <= 0) {
        return;
      }
      const next = Math.min(duration, Math.max(0, ratio * duration));
      video.currentTime = next;
      setCurrentTime(next);
    },
    [duration, preview.elementId],
  );

  const applyVideoSeekWhileScrubbing = useCallback(
    (time: number, force = false) => {
      const video = getActiveCanvasEmbedVideoElement(preview.elementId);
      if (!video || !Number.isFinite(duration) || duration <= 0) {
        return;
      }
      const next = Math.min(duration, Math.max(0, time));
      const now = performance.now();
      if (!force && now - lastVideoSeekAtRef.current < 120) {
        return;
      }
      lastVideoSeekAtRef.current = now;
      try {
        if (typeof video.fastSeek === "function") {
          video.fastSeek(next);
        } else {
          video.currentTime = next;
        }
      } catch {
        video.currentTime = next;
      }
    },
    [duration, preview.elementId],
  );

  const flushScrubUi = useCallback(
    (ratio: number, forceVideoSeek = false) => {
      if (!Number.isFinite(duration) || duration <= 0) {
        return;
      }
      const next = ratio * duration;
      setScrubTime(next);
      applyVideoSeekWhileScrubbing(next, forceVideoSeek);
    },
    [applyVideoSeekWhileScrubbing, duration],
  );

  const scheduleScrubUi = useCallback(
    (ratio: number) => {
      pendingScrubRatioRef.current = ratio;
      if (scrubRafRef.current) {
        return;
      }
      scrubRafRef.current = requestAnimationFrame(() => {
        scrubRafRef.current = 0;
        const pending = pendingScrubRatioRef.current;
        if (pending == null) {
          return;
        }
        pendingScrubRatioRef.current = null;
        flushScrubUi(pending);
      });
    },
    [flushScrubUi],
  );

  const beginScrub = useCallback(
    (clientX: number, trackEl: HTMLElement) => {
      const ratio = ratioFromTrackClientX(clientX, trackEl);
      suppressTimeSyncRef.current = true;
      trackDragRef.current = true;
      setIsScrubbing(true);
      pendingScrubRatioRef.current = null;
      if (scrubRafRef.current) {
        cancelAnimationFrame(scrubRafRef.current);
        scrubRafRef.current = 0;
      }
      flushScrubUi(ratio, true);
    },
    [flushScrubUi, ratioFromTrackClientX],
  );

  const commitScrub = useCallback(
    (clientX: number, trackEl: HTMLElement) => {
      const ratio = ratioFromTrackClientX(clientX, trackEl);
      pendingScrubRatioRef.current = null;
      if (scrubRafRef.current) {
        cancelAnimationFrame(scrubRafRef.current);
        scrubRafRef.current = 0;
      }
      if (!Number.isFinite(duration) || duration <= 0) {
        suppressTimeSyncRef.current = false;
        trackDragRef.current = false;
        setIsScrubbing(false);
        return;
      }
      const next = Math.min(duration, Math.max(0, ratio * duration));
      const video = getActiveCanvasEmbedVideoElement(preview.elementId);
      if (video) {
        video.currentTime = next;
      }
      setCurrentTime(next);
      setScrubTime(next);
      setIsScrubbing(false);
      suppressTimeSyncRef.current = false;
      trackDragRef.current = false;
      lastVideoSeekAtRef.current = 0;
    },
    [duration, preview.elementId, ratioFromTrackClientX],
  );

  const onTrackPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || !e.isPrimary) {
        return;
      }
      e.stopPropagation();
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      beginScrub(e.clientX, e.currentTarget);
    },
    [beginScrub],
  );

  const onTrackPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!trackDragRef.current) {
        return;
      }
      e.stopPropagation();
      scheduleScrubUi(ratioFromTrackClientX(e.clientX, e.currentTarget));
    },
    [ratioFromTrackClientX, scheduleScrubUi],
  );

  const endTrackDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!trackDragRef.current) {
        return;
      }
      commitScrub(e.clientX, e.currentTarget);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    },
    [commitScrub],
  );

  useEffect(() => {
    return () => {
      if (scrubRafRef.current) {
        cancelAnimationFrame(scrubRafRef.current);
      }
    };
  }, []);

  const onDownload = useCallback(() => {
    void downloadDesignAssistantAsset({
      filename,
      displayUrl: preview.videoUrl,
      apiDataUrl: preview.apiDataUrl,
    });
  }, [filename, preview.apiDataUrl, preview.videoUrl]);

  const onToggleFullscreen = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }
    if (document.fullscreenElement) {
      safelyExitFullscreen();
      return;
    }
    const request =
      stage.requestFullscreen?.bind(stage) ??
      (
        stage as HTMLDivElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        }
      ).webkitRequestFullscreen?.bind(stage);
    if (request) {
      void Promise.resolve(request()).catch(() => {});
    }
  }, []);

  const detachVideoListeners = useCallback(
    (video: HTMLVideoElement) => {
      video.removeEventListener("loadedmetadata", syncFromVideo);
      video.removeEventListener("durationchange", syncFromVideo);
      video.removeEventListener("timeupdate", syncFromVideo);
      video.removeEventListener("volumechange", syncFromVideo);
      video.removeEventListener("play", syncFromVideo);
      video.removeEventListener("pause", syncFromVideo);
      video.removeEventListener("ended", syncFromVideo);
    },
    [syncFromVideo],
  );

  const attachVideoListeners = useCallback(
    (video: HTMLVideoElement) => {
      detachVideoListeners(video);
      video.addEventListener("loadedmetadata", syncFromVideo);
      video.addEventListener("durationchange", syncFromVideo);
      video.addEventListener("timeupdate", syncFromVideo);
      video.addEventListener("volumechange", syncFromVideo);
      video.addEventListener("play", syncFromVideo);
      video.addEventListener("pause", syncFromVideo);
      video.addEventListener("ended", syncFromVideo);
      syncFromVideo();
    },
    [detachVideoListeners, syncFromVideo],
  );

  const handleClose = useCallback(() => {
    if (document.fullscreenElement === stageRef.current) {
      safelyExitFullscreen();
    }
    const video = getActiveCanvasEmbedVideoElement(preview.elementId);
    if (video) {
      detachVideoListeners(video);
      saveCanvasEmbedVideoPlaybackSnapshotOnPreviewClose(
        preview.elementId,
        video,
      );
    }
    registerCanvasVideoPreviewStage(null);
    setCanvasEmbedVideoPreviewElementId(null);
    onClose();
  }, [detachVideoListeners, onClose, preview.elementId]);

  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  useLayoutEffect(() => {
    handoffAppliedRef.current = false;
  }, [preview.elementId]);

  useLayoutEffect(() => {
    if (!previewStage) {
      return;
    }

    pauseOtherCanvasEmbedVideos(preview.elementId);

    const video = getActiveCanvasEmbedVideoElement(preview.elementId);
    if (!video) {
      return;
    }

    attachVideoListeners(video);

    if (!handoffAppliedRef.current) {
      applyPreviewPlaybackHandoff(video, playbackHandoffRef.current);
      handoffAppliedRef.current = true;
      syncFromVideo();
    }

    return () => {
      detachVideoListeners(video);
    };
  }, [
    attachVideoListeners,
    detachVideoListeners,
    preview.elementId,
    previewStage,
    syncFromVideo,
  ]);

  useEffect(() => {
    setCanvasEmbedVideoPreviewElementId(preview.elementId);

    const syncFullscreenState = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === KEYS.ESCAPE) {
        e.preventDefault();
        e.stopPropagation();
        if (document.fullscreenElement) {
          safelyExitFullscreen();
          return;
        }
        handleCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey, { capture: true });
    document.addEventListener("fullscreenchange", syncFullscreenState);
    document.addEventListener("webkitfullscreenchange", syncFullscreenState);
    return () => {
      document.removeEventListener("keydown", onKey, { capture: true });
      document.removeEventListener("fullscreenchange", syncFullscreenState);
      document.removeEventListener(
        "webkitfullscreenchange",
        syncFullscreenState,
      );
    };
  }, [preview.elementId]);

  useEffect(() => {
    return () => {
      if (document.fullscreenElement === stageRef.current) {
        safelyExitFullscreen();
      }
    };
  }, []);

  const onBackdropClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      handleClose();
    }
  };

  return createPortal(
    <div
      className="design-assistant-canvas-video-preview"
      role="presentation"
      onClick={onBackdropClick}
    >
      <div
        className="design-assistant-canvas-video-preview__panel"
        role="dialog"
        aria-modal="true"
        aria-label="视频预览"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          ref={bindStageRef}
          className={`design-assistant-canvas-video-preview__stage${
            isFullscreen
              ? " design-assistant-canvas-video-preview__stage--fullscreen"
              : ""
          }`}
        >
          <button
            type="button"
            className="design-assistant-canvas-video-preview__close"
            aria-label="关闭预览"
            onClick={handleClose}
          >
            <CanvasVideoPreviewCloseIcon />
          </button>

          {!playing ? (
            <button
              type="button"
              className="design-assistant-canvas-video-preview__center-play"
              aria-label="播放"
              onClick={(e) => {
                e.stopPropagation();
                playVideo();
              }}
            >
              <CanvasVideoPreviewCenterPlayIcon />
            </button>
          ) : null}

          <div
            className="design-assistant-canvas-video-preview__stage-hit"
            role="button"
            tabIndex={-1}
            aria-label={playing ? "暂停" : "播放"}
            onClick={onStageTogglePlay}
          />

          <div className="design-assistant-canvas-video-preview__controls">
            <div className="design-assistant-canvas-video-preview__time-row">
              <span className="design-assistant-canvas-video-preview__time design-assistant-canvas-video-preview__time--current">
                {formatPreviewPlayerTime(displayTime)}
              </span>
              <span className="design-assistant-canvas-video-preview__time design-assistant-canvas-video-preview__time--duration">
                {formatPreviewPlayerTime(duration)}
              </span>
            </div>
            <div
              className={`design-assistant-canvas-video-preview__track${
                isScrubbing
                  ? " design-assistant-canvas-video-preview__track--scrubbing"
                  : ""
              }`}
              role="slider"
              aria-label="播放进度"
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={displayTime}
              tabIndex={0}
              onPointerDown={onTrackPointerDown}
              onPointerMove={onTrackPointerMove}
              onPointerUp={endTrackDrag}
              onPointerCancel={endTrackDrag}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  seekToRatio(progressRatio - 0.05);
                } else if (e.key === "ArrowRight") {
                  e.preventDefault();
                  seekToRatio(progressRatio + 0.05);
                }
              }}
            >
              <div
                className="design-assistant-canvas-video-preview__track-fill"
                style={{ width: `${progressRatio * 100}%` }}
              />
              <div
                className="design-assistant-canvas-video-preview__track-thumb"
                style={{ left: `${progressRatio * 100}%` }}
              />
            </div>

            <div className="design-assistant-canvas-video-preview__toolbar">
              <div className="design-assistant-canvas-video-preview__toolbar-left">
                <button
                  type="button"
                  className="design-assistant-canvas-video-preview__tool-btn"
                  aria-label={playing ? "暂停" : "播放"}
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlay();
                  }}
                >
                  {playing ? (
                    <CanvasVideoPreviewPauseIcon />
                  ) : (
                    <CanvasVideoPreviewPlayIcon />
                  )}
                </button>
                <button
                  type="button"
                  className="design-assistant-canvas-video-preview__tool-btn"
                  aria-label={muted ? "取消静音" : "静音"}
                  onClick={(e) => {
                    e.stopPropagation();
                    const video = getActiveCanvasEmbedVideoElement(
                      preview.elementId,
                    );
                    if (!video) {
                      return;
                    }
                    video.muted = !video.muted;
                    setMuted(video.muted);
                  }}
                >
                  {muted ? (
                    <CanvasVideoPreviewVolumeOffIcon />
                  ) : (
                    <CanvasVideoPreviewVolumeOnIcon />
                  )}
                </button>
              </div>
              <div className="design-assistant-canvas-video-preview__toolbar-right">
                <button
                  type="button"
                  className="design-assistant-canvas-video-preview__tool-btn"
                  aria-label="下载视频"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDownload();
                  }}
                >
                  <CanvasVideoPreviewDownloadIcon />
                </button>
                <button
                  type="button"
                  className="design-assistant-canvas-video-preview__tool-btn"
                  aria-label={isFullscreen ? "退出全屏" : "全屏"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFullscreen();
                  }}
                >
                  <CanvasVideoPreviewFullscreenIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
