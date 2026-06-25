const CANVAS_VIDEO_LABEL_PLAY_GLYPH_CLASS =
  "design-assistant-canvas-image-labels__video-play-glyph";

/** 画布设计助手视频：名称行前播放按钮（深灰圆角方底 + 白色三角） */
export const CanvasVideoLabelPlayGlyphIcon = () => (
  <svg
    className={CANVAS_VIDEO_LABEL_PLAY_GLYPH_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <rect x="3" y="3" width="18" height="18" rx="4.5" fill="#2D333B" />
    <path d="M10.5 8v8l7-4-7-4z" fill="#FFFFFF" />
  </svg>
);

/** 画布视频预览弹窗：关闭 */
export const CanvasVideoPreviewCloseIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M6 6l12 12M18 6 6 18"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

/** 画布视频预览弹窗：工具栏播放 */
export const CanvasVideoPreviewPlayIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M6.65137 5.27734C6.65149 4.67994 7.298 4.30687 7.81543 4.60547L19.46 11.3281C19.9769 11.627 19.9769 12.373 19.46 12.6719L7.81543 19.3945C7.29794 19.6932 6.65137 19.3202 6.65137 18.7227V5.27734Z" />
  </svg>
);

/** 画布视频预览弹窗：中央大播放（80×80 半透明黑底 + 白三角） */
export const CanvasVideoPreviewCenterPlayIcon = () => (
  <svg width="80" height="80" viewBox="0 0 80 80" fill="none" aria-hidden>
    <path
      d="M0 40C0 17.9086 17.9086 0 40 0C62.0914 0 80 17.9086 80 40C80 62.0914 62.0914 80 40 80C17.9086 80 0 62.0914 0 40Z"
      fill="black"
      fillOpacity="0.7"
    />
    <path
      d="M31.2427 28.0479C31.2427 26.9855 32.393 26.3214 33.313 26.8525L54.0132 38.8037C54.933 39.3349 54.933 40.6631 54.0132 41.1943L33.313 53.1455C32.393 53.6767 31.2427 53.0125 31.2427 51.9502V28.0479Z"
      fill="white"
    />
  </svg>
);

/** 画布视频预览弹窗：暂停 */
export const CanvasVideoPreviewPauseIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M7 5h3v14H7V5zm7 0h3v14h-3V5z" />
  </svg>
);

/** 画布视频预览弹窗：音量开 */
export const CanvasVideoPreviewVolumeOnIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
  </svg>
);

/** 画布视频预览弹窗：静音 */
export const CanvasVideoPreviewVolumeOffIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
    <path
      d="M2 2l20 20"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

/** 画布视频预览弹窗：下载 */
export const CanvasVideoPreviewDownloadIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M21 14.001C21.5523 14.001 22 14.4487 22 15.001V19.001C22 19.7966 21.6837 20.5595 21.1211 21.1221C20.5585 21.6847 19.7957 22.001 19 22.001H5C4.20435 22.001 3.44152 21.6847 2.87891 21.1221C2.3163 20.5595 2 19.7966 2 19.001V15.001C2 14.4487 2.44772 14.001 3 14.001C3.55228 14.001 4 14.4487 4 15.001V19.001C4 19.2662 4.10543 19.5205 4.29297 19.708C4.48051 19.8955 4.73478 20.001 5 20.001H19C19.2652 20.001 19.5195 19.8955 19.707 19.708C19.8946 19.5205 20 19.2662 20 19.001V15.001C20 14.4487 20.4477 14.001 21 14.001ZM12 2.00098C12.5523 2.00098 13 2.44869 13 3.00098V12.5869L16.293 9.29395C16.6835 8.90342 17.3165 8.90342 17.707 9.29395C18.0976 9.68447 18.0976 10.3175 17.707 10.708L12.707 15.708C12.3165 16.0985 11.6835 16.0985 11.293 15.708L6.29297 10.708C5.90244 10.3175 5.90244 9.68447 6.29297 9.29395C6.68349 8.90342 7.31651 8.90342 7.70703 9.29395L11 12.5869V3.00098C11 2.44869 11.4477 2.00098 12 2.00098Z"
      fill="currentColor"
    />
  </svg>
);

/** 画布视频预览弹窗：全屏 */
export const CanvasVideoPreviewFullscreenIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M4 19.001C4 19.5533 4.44771 20.001 5 20.001H9.21094V22.001H5C3.34315 22.001 2 20.6578 2 19.001V14.7803H4V19.001ZM22 19.001C22 20.6578 20.6569 22.001 19 22.001H14.7637V20.001H19C19.5523 20.001 20 19.5533 20 19.001V14.7803H22V19.001ZM9.21094 4.00098H5C4.44772 4.00098 4 4.44869 4 5.00098V9.2207H2V5.00098C2 3.34412 3.34315 2.00098 5 2.00098H9.21094V4.00098ZM19 2.00098C20.6569 2.00098 22 3.34412 22 5.00098V9.2207H20V5.00098C20 4.44869 19.5523 4.00098 19 4.00098H14.7637V2.00098H19Z"
      fill="currentColor"
    />
  </svg>
);
