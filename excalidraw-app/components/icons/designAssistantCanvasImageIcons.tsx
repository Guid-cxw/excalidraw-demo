import { iconStroke } from "./iconStroke";

/** 与 `DesignAssistantCanvasImageLabels.scss` 中 `.design-assistant-canvas-image-labels__toolbar-icon` 对应 */
const CANVAS_IMAGE_LABEL_TOOLBAR_ICON_CLASS =
  "design-assistant-canvas-image-labels__toolbar-icon";

const CANVAS_IMAGE_LABEL_GLYPH_CLASS =
  "design-assistant-canvas-image-labels__glyph";

const CANVAS_IMAGE_LABEL_EDIT_TEXT_FIELD_ICON_CLASS =
  "design-assistant-canvas-image-labels__edit-text-field-icon";

/** 画布选中设计助手图片：工具栏「放大」（面性 HD + 外框） */
export const CanvasImageLabelToolbarHdUpscaleIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_TOOLBAR_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M18.753 2A3.247 3.247 0 0 1 22 5.247v13.506A3.247 3.247 0 0 1 18.753 22H5.247l-.167-.004A3.247 3.247 0 0 1 2 18.753V5.247a3.247 3.247 0 0 1 3.08-3.243L5.247 2zM5.247 3.5c-.965 0-1.747.782-1.747 1.747v13.506c0 .965.782 1.747 1.747 1.747h13.506c.965 0 1.747-.782 1.747-1.747V5.247c0-.965-.782-1.747-1.747-1.747zm1.874 7.75h2.797V8.075h1.5v8h-1.5V12.75H7.121v3.325h-1.5v-8h1.5zm8.155-3.17c1.5.055 3.768.605 3.768 4.044 0 3.44-2.333 3.903-3.78 3.947l-.277.004h-1.993v-8h1.993zm-.782 6.495h.493c.65 0 1.295-.079 1.754-.368.327-.206.803-.667.803-2.083 0-1.434-.472-1.929-.807-2.152-.45-.3-1.091-.397-1.75-.397h-.493z"
    />
  </svg>
);

/** 画布选中设计助手图片：工具栏「移除背景」 */
export const CanvasImageLabelToolbarRemoveBgIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_TOOLBAR_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M18.665 2a3.33 3.33 0 0 1 3.33 3.33v6.193l.01.01-.01.009v7.128a3.33 3.33 0 0 1-3.33 3.33H5.325l-.172-.004a3.33 3.33 0 0 1-3.158-3.326V5.33a3.33 3.33 0 0 1 3.158-3.326L5.325 2zm-6.383 12.295a1.25 1.25 0 0 0-1.699.035L5.7 19.05l-1.24 1.232c.258.139.552.218.865.218h13.34q.269-.002.515-.075l-3.255-2.893-.02.019-.191-.206zm4.766 2.194-.02.017 3.296 2.93c.108-.233.171-.492.171-.766v-5.628zM3.495 13.07v5.6q.001.212.047.41l.435-.43.672-.67 5.61-5.609 9.038-8.756a1.8 1.8 0 0 0-.632-.114h-5.601zm8.7-.487c.39.11.763.305 1.084.59l2.623 2.333.105-.096 4.488-4.488V5.33c0-.236-.046-.46-.127-.667zM5.325 3.5c-1.01 0-1.83.82-1.83 1.83v5.617L10.942 3.5z"
    />
  </svg>
);

/** 画布选中设计助手图片：工具栏「编辑文字」 */
export const CanvasImageLabelToolbarEditTextIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_TOOLBAR_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M17.55 12.497a1.35 1.35 0 0 1 1.845-.494l3.29 1.9a1.35 1.35 0 0 1 .495 1.844L20.58 20.25c-.214.37-.556.649-.96.784l-2.79.933a1.15 1.15 0 0 1-1.491-.861l-.587-2.882a1.75 1.75 0 0 1 .125-1.082l.073-.142zM19 2a3 3 0 0 1 3 3v5.7a.3.3 0 0 1-.3.3h-.9a.3.3 0 0 1-.3-.3V5A1.5 1.5 0 0 0 19 3.5H5A1.5 1.5 0 0 0 3.5 5v14A1.5 1.5 0 0 0 5 20.5h6.7a.3.3 0 0 1 .3.3v.9a.3.3 0 0 1-.3.3H5l-.154-.004a3 3 0 0 1-2.842-2.842L2 19V5a3 3 0 0 1 3-3zm-2.749 15.749-.02.041a.25.25 0 0 0-.008.133l.508 2.495 2.414-.808a.25.25 0 0 0 .136-.111l2.525-4.371-3.032-1.75zm.95-11.249a.3.3 0 0 1 .299.3v.9a.3.3 0 0 1-.3.3h-4.45v8.7a.3.3 0 0 1-.3.3h-.9a.3.3 0 0 1-.3-.3V8H6.8a.3.3 0 0 1-.3-.3v-.9a.3.3 0 0 1 .3-.3z"
    />
  </svg>
);

/** 画布选中设计助手图片：工具栏「扩展」 */
export const CanvasImageLabelToolbarExpandIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_TOOLBAR_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="m22 19-.003.155a3 3 0 0 1-2.842 2.842L19 22h-5.32v-1.5H19c.828 0 1.5-.672 1.5-1.5v-5.335H22zM9 13.25c.967 0 1.75.784 1.75 1.75v5A1.75 1.75 0 0 1 9 21.75H4A1.75 1.75 0 0 1 2.25 20v-5c0-.966.784-1.75 1.75-1.75zm-5 1.5a.25.25 0 0 0-.25.25v5c0 .138.113.25.25.25h5a.25.25 0 0 0 .25-.25v-5a.25.25 0 0 0-.25-.25zM19.155 2.005A3 3 0 0 1 22 5v6.14h-1.5V5q-.001-.183-.044-.355l-6.936 6.938-1.06-1.061 6.96-6.961a1.5 1.5 0 0 0-.42-.06h-5.32V2H19zm-8 1.496H5A1.5 1.5 0 0 0 3.5 5v6.14H2V5a3 3 0 0 1 2.846-2.996L5 2h6.155z"
    />
  </svg>
);

/** 画布选中设计助手图片：工具栏「调整」 */
export const CanvasImageLabelToolbarAdjustIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_TOOLBAR_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M7 17.5c.698 0 1.298.41 1.58 1h12.67a.75.75 0 0 1 0 1.5H8.58a1.748 1.748 0 0 1-3.16 0H2.75a.75.75 0 0 1 0 -1.5h2.67c.282-.59.882-1 1.58-1M19.25 4A2.75 2.75 0 0 1 22 6.75v7a2.75 2.75 0 0 1-2.75 2.75H4.75A2.75 2.75 0 0 1 2 13.75v-7A2.75 2.75 0 0 1 4.75 4zM8.12 10.498a1.25 1.25 0 0 0-1.456-.108L3.5 12.322v1.428c0 .69.56 1.25 1.25 1.25h8.736zM4.75 5.5c-.69 0-1.25.56-1.25 1.25v3.815L5.882 9.11a2.75 2.75 0 0 1 3.201.24l6.65 5.577a1 1 0 0 1 .075.074h3.442c.69 0 1.25-.56 1.25-1.25v-7c0-.69-.56-1.25-1.25-1.25zM16.25 7a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0 -4.5m0 1.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0 -1.5"
    />
  </svg>
);

/** 画布选中设计助手图片：工具栏「裁剪」（与主编辑器 crop 图标一致：双 L 取景框） */
export const CanvasImageLabelToolbarCropIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_TOOLBAR_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <g {...iconStroke}>
      <path d="M8 5v10a1 1 0 0 0 1 1h10" />
      <path d="M5 8h10a1 1 0 0 1 1 1v10" />
    </g>
  </svg>
);

/** 画布选中设计助手图片：工具栏「下载」 */
export const CanvasImageLabelToolbarDownloadIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_TOOLBAR_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M3.549 18.999a1.1 1.1 0 0 0 1.1 1.1h14a1.1 1.1 0 0 0 1.1-1.1v-4h1.8v4a2.9 2.9 0 0 1-2.9 2.9h-14a2.9 2.9 0 0 1-2.9-2.9v-4h1.8zm9-5.174 3.463-3.463 1.273 1.274-5 5a.9.9 0 0 1-1.273 0l-5-5 1.273-1.274 3.463 3.463V2h1.801z"
    />
  </svg>
);

/** 画布选中设计助手图片：工具栏「预览」 */
export const CanvasImageLabelToolbarPreviewIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_TOOLBAR_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M12 5c4.814 0 8.744 3.033 10.61 6.642a.75.75 0 0 1 0 .716C20.744 15.967 16.814 19 12 19s-8.744-3.033-10.61-6.642a.75.75 0 0 1 0-.716C3.256 8.033 7.186 5 12 5m0 1.5c-4.01 0-7.354 2.443-9.088 5.5 1.734 3.057 5.078 5.5 9.088 5.5s7.354-2.443 9.088-5.5C19.354 8.943 16.01 6.5 12 6.5m0 2.25a3.25 3.25 0 1 1 0 6.5 3.25 3.25 0 0 1 0-6.5m0 1.5a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5"
    />
  </svg>
);

/** 画布成视频 hover 右下角：打开预览弹窗（对角外扩箭头） */
export const CanvasVideoHoverCornerIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      fill="currentColor"
      d="M4.149 12c.22 0 .4.179.4.4v5.544l5.262-5.262a.4.4 0 0 1 .566 0l.707.707a.4.4 0 0 1 0 .567L5.94 19.099h5.308c.221 0 .4.18.4.4v1.002a.4.4 0 0 1-.4.399h-7.7a.8.8 0 0 1-.8-.8v-7.7a.4.4 0 0 1 .4-.4zm15.6-8.9a.8.8 0 0 1 .8.8v7.7a.4.4 0 0 1-.4.4h-1.001a.4.4 0 0 1-.4-.4V6.236l-5.193 5.194a.4.4 0 0 1-.566 0l-.708-.708a.4.4 0 0 1 0-.565L17.538 4.9h-5.489a.4.4 0 0 1-.4-.4v-1a.4.4 0 0 1 .4-.4z"
    />
  </svg>
);

/** 画布选中设计助手图片：名称行左侧小图示意 */
export const CanvasImageLabelGlyphIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_GLYPH_CLASS}
    width="12"
    height="12"
    viewBox="0 0 24 24"
    aria-hidden
  >
    <rect
      x="3"
      y="5"
      width="18"
      height="14"
      rx="2"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <circle cx="8.5" cy="10" r="1.25" fill="currentColor" />
    <path
      d="M3 17l5.5-5.5 4 4L17 11l4 6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** 编辑文字行：将 `editTxt` 重置为接口返回的 `text` */
export const CanvasImageLabelEditTextRowResetIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_EDIT_TEXT_FIELD_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"
    />
  </svg>
);

/** 画布 kjgn 消耗钮：闪电积分图标 */
export const CanvasImageLabelCreditBoltIcon = ({
  className,
}: {
  className?: string;
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="8"
    height="10"
    fill="none"
    viewBox="0 0 8 10"
    className={className}
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M6.9 4.36H5.385V.76c0-.84-.447-1.01-.991-.38L4 .835.677 4.685c-.457.525-.265.955.422.955h1.517v3.6c0 .84.446 1.01.991.38L4 9.165l3.323-3.85c.456-.525.265-.955-.422-.955"
    />
  </svg>
);

/** 编辑文字行：清空 `editTxt`（垃圾桶） */
export const CanvasImageLabelEditTextRowTrashIcon = () => (
  <svg
    className={CANVAS_IMAGE_LABEL_EDIT_TEXT_FIELD_ICON_CLASS}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M13.649 1.25c.744 0 1.425.364 1.905.845.48.48.845 1.161.845 1.905v1.25h4.25a.75.75 0 0 1 0 1.5h-1.302l-.95 13.304c-.017.723-.374 1.383-.843 1.851-.48.48-1.162.845-1.905.845h-8c-.744 0-1.425-.364-1.906-.845-.468-.468-.825-1.128-.842-1.851L3.95 6.75H2.648a.75.75 0 0 1 0-1.5h4.25V4c0-.744.364-1.425.844-1.905S8.905 1.25 9.65 1.25zM6.397 19.946l.002.054c0 .256.135.575.405.845s.588.405.845.405h8c.256 0 .575-.136.844-.405.27-.27.406-.589.406-.845q0-.027.002-.054l.942-13.196H5.454zm3.252-9.696a.75.75 0 0 1 .75.75v6a.75.75 0 0 1-1.5 0v-6a.75.75 0 0 1 .75-.75m4 0a.75.75 0 0 1 .75.75v6a.75.75 0 0 1-1.5 0v-6a.75.75 0 0 1 .75-.75m-4-7.5c-.257 0-.575.136-.845.405-.27.27-.405.589-.405.845v1.25h6.5V4c0-.256-.136-.575-.406-.845s-.588-.405-.844-.405z"
    />
  </svg>
);
