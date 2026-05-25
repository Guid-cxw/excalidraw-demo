export const CANVAS_EMBED_VIDEO_SELECTOR =
  "video.design-assistant__canvas-embed-video";

export const CANVAS_EMBED_VIDEO_DATA_ATTR = "data-design-assistant-video-id";

export const CANVAS_EMBED_VIDEO_CLASS =
  "excalidraw__embeddable design-assistant__canvas-embed-video";

export const PREVIEW_EMBED_VIDEO_CLASS =
  "excalidraw__embeddable design-assistant__canvas-embed-video design-assistant-canvas-video-preview__video";

export type CanvasEmbedVideoPlaybackState = {
  currentTime: number;
  muted: boolean;
  volume: number;
  paused: boolean;
};

/** 打开预览瞬间的画布播放状态，用于 portal 迁移后继续播放、不重头开始 */
export type PreviewPlaybackHandoff = {
  continuePlaying: boolean;
  currentTime: number;
  muted: boolean;
  volume: number;
};

let previewOpenElementId: string | null = null;
let previewStageHost: HTMLElement | null = null;

/** 关闭预览时写入，portal 回画布后恢复到同一 <video>（或 remount 后的节点） */
const canvasPlaybackSnapshotByElementId = new Map<
  string,
  CanvasEmbedVideoPlaybackState
>();

const previewStageListeners = new Set<() => void>();

function notifyPreviewStageListeners(): void {
  previewStageListeners.forEach((listener) => listener());
}

export function subscribeCanvasVideoPreviewStage(
  listener: () => void,
): () => void {
  previewStageListeners.add(listener);
  return () => {
    previewStageListeners.delete(listener);
  };
}

export function registerCanvasVideoPreviewStage(
  host: HTMLElement | null,
): void {
  if (previewStageHost === host) {
    return;
  }
  previewStageHost = host;
  notifyPreviewStageListeners();
}

export function getCanvasVideoPreviewStage(): HTMLElement | null {
  return previewStageHost;
}

export function setCanvasEmbedVideoPreviewElementId(
  elementId: string | null,
): void {
  previewOpenElementId = elementId;
  if (elementId !== null) {
    pauseAllCanvasEmbedVideos();
  }
}

export function isAnyCanvasEmbedVideoPreviewOpen(): boolean {
  return previewOpenElementId !== null;
}

export function isCanvasEmbedVideoPreviewOpen(elementId: string): boolean {
  return previewOpenElementId === elementId;
}

export function getCanvasEmbedVideoElement(
  elementId: string,
): HTMLVideoElement | null {
  const byData = document.querySelector<HTMLVideoElement>(
    `${CANVAS_EMBED_VIDEO_SELECTOR}[${CANVAS_EMBED_VIDEO_DATA_ATTR}="${elementId}"]`,
  );
  if (byData) {
    return byData;
  }

  const container = document.querySelector<HTMLElement>(
    `.excalidraw__embeddable-container[data-element-id="${elementId}"]`,
  );
  return (
    container?.querySelector<HTMLVideoElement>(CANVAS_EMBED_VIDEO_SELECTOR) ??
    null
  );
}

export function getActiveCanvasEmbedVideoElement(
  elementId: string,
): HTMLVideoElement | null {
  return getCanvasEmbedVideoElement(elementId);
}

export function readCanvasEmbedVideoPlaybackStateFromVideo(
  video: HTMLVideoElement,
): CanvasEmbedVideoPlaybackState {
  return {
    currentTime: normalizeVideoTime(video.currentTime),
    muted: video.muted,
    volume: clampVolume(video.volume),
    paused: video.paused || video.ended,
  };
}

export function readCanvasEmbedVideoPlaybackState(
  elementId: string,
): CanvasEmbedVideoPlaybackState {
  const video = getCanvasEmbedVideoElement(elementId);
  if (!video) {
    return {
      currentTime: 0,
      muted: false,
      volume: 1,
      paused: true,
    };
  }
  return readCanvasEmbedVideoPlaybackStateFromVideo(video);
}

/** 关闭预览前保存，供回到画布后 apply */
export function saveCanvasEmbedVideoPlaybackSnapshot(
  elementId: string,
  video: HTMLVideoElement,
): void {
  canvasPlaybackSnapshotByElementId.set(
    elementId,
    readCanvasEmbedVideoPlaybackStateFromVideo(video),
  );
}

/** 关闭预览：先暂停再写入快照，避免回到画布后多播一截 */
export function saveCanvasEmbedVideoPlaybackSnapshotOnPreviewClose(
  elementId: string,
  video: HTMLVideoElement,
): void {
  video.pause();
  const currentTime = video.ended ? 0 : normalizeVideoTime(video.currentTime);
  if (video.ended) {
    safeSeek(video, 0);
  }
  canvasPlaybackSnapshotByElementId.set(elementId, {
    currentTime,
    muted: video.muted,
    volume: clampVolume(video.volume),
    paused: true,
  });
}

export function hasCanvasEmbedVideoPlaybackSnapshot(
  elementId: string,
): boolean {
  return canvasPlaybackSnapshotByElementId.has(elementId);
}

export function applyCanvasEmbedVideoPlaybackSnapshot(
  elementId: string,
  video: HTMLVideoElement,
): void {
  const state = canvasPlaybackSnapshotByElementId.get(elementId);
  if (!state) {
    return;
  }

  video.muted = state.muted;
  video.volume = state.volume;

  const applySeekAndPlayback = () => {
    safeSeek(video, state.currentTime);
    if (state.paused) {
      video.pause();
    } else {
      void video.play().catch(() => {});
    }

    const seekOk =
      state.currentTime <= 0 ||
      Math.abs(video.currentTime - state.currentTime) < 0.35;
    if (seekOk) {
      canvasPlaybackSnapshotByElementId.delete(elementId);
    }
  };

  if (video.readyState >= 1) {
    applySeekAndPlayback();
  } else {
    video.addEventListener("loadedmetadata", applySeekAndPlayback, {
      once: true,
    });
  }
}

function normalizeVideoTime(time: number): number {
  if (!Number.isFinite(time) || time < 0) {
    return 0;
  }
  return time;
}

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) {
    return 1;
  }
  return Math.min(1, Math.max(0, volume));
}

function readVideoElementId(video: HTMLVideoElement): string | null {
  return video.getAttribute(CANVAS_EMBED_VIDEO_DATA_ATTR);
}

/** 暂停除指定 element 外的画布视频 */
export function pauseOtherCanvasEmbedVideos(exceptElementId: string): void {
  document
    .querySelectorAll<HTMLVideoElement>(CANVAS_EMBED_VIDEO_SELECTOR)
    .forEach((el) => {
      if (readVideoElementId(el) === exceptElementId) {
        return;
      }
      el.pause();
    });
}

export function pauseAllCanvasEmbedVideos(): void {
  document
    .querySelectorAll<HTMLVideoElement>(CANVAS_EMBED_VIDEO_SELECTOR)
    .forEach((el) => {
      el.pause();
    });
}

export function capturePreviewPlaybackHandoff(
  elementId: string,
): PreviewPlaybackHandoff {
  const video = getActiveCanvasEmbedVideoElement(elementId);
  if (!video) {
    return {
      continuePlaying: false,
      currentTime: 0,
      muted: false,
      volume: 1,
    };
  }
  if (video.ended) {
    return {
      continuePlaying: false,
      currentTime: 0,
      muted: video.muted,
      volume: clampVolume(video.volume),
    };
  }

  return {
    continuePlaying: !video.paused,
    currentTime: normalizeVideoTime(video.currentTime),
    muted: video.muted,
    volume: clampVolume(video.volume),
  };
}

function safeSeek(video: HTMLVideoElement, time: number): void {
  const next = normalizeVideoTime(time);
  if (!Number.isFinite(video.duration) || video.duration <= 0) {
    try {
      video.currentTime = next;
    } catch {
      // ignore seek before metadata
    }
    return;
  }
  try {
    video.currentTime = Math.min(video.duration, next);
  } catch {
    // ignore
  }
}

/** 预览 portal 就位后恢复进度/音量；已播完则停在 0 且保持暂停 */
export function applyPreviewPlaybackHandoff(
  video: HTMLVideoElement,
  handoff: PreviewPlaybackHandoff,
): void {
  video.muted = handoff.muted;
  video.volume = handoff.volume;

  const applyTimeAndPlayback = () => {
    safeSeek(video, handoff.currentTime);
    if (handoff.continuePlaying) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  if (video.readyState >= 1) {
    applyTimeAndPlayback();
  } else {
    video.addEventListener("loadedmetadata", applyTimeAndPlayback, {
      once: true,
    });
  }
}
