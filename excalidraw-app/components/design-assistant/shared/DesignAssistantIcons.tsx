import React from "react";

const iconStroke = {
  fill: "none" as const,
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const HEADER_ICON_PX = 16;

/** 右侧窄栏示意（竖线在右），与常见「右侧边栏」图标一致 */
export const RightSidebarLayoutIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <rect x={5} y={5} width={14} height={14} rx={2.5} {...iconStroke} />
    <line x1={14.5} y1={7.5} x2={14.5} y2={16.5} {...iconStroke} />
  </svg>
);

/** 左侧窄栏示意（竖线在左），用于打开本弹窗 */
export const LeftSidebarLayoutIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <rect x={5} y={5} width={14} height={14} rx={2.5} {...iconStroke} />
    <line x1={9.5} y1={7.5} x2={9.5} y2={16.5} {...iconStroke} />
  </svg>
);

/** 历史对话用户气泡：复制提示词 */
export const UserMessageCopyIcon = () => {
  const clipId = React.useId().replace(/:/g, "");
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={14}
      height={14}
      fill="none"
      viewBox="0 0 14 14"
      color="#363636"
      aria-hidden
    >
      <g fill="#363636" clipPath={`url(#${clipId})`}>
        <path
          fillRule="evenodd"
          d="M2.128 4.142c-.934 0-1.692.757-1.692 1.691v5.834c0 .934.758 1.692 1.692 1.692h5.834c.934 0 1.692-.758 1.692-1.692V5.834c0-.935-.758-1.692-1.692-1.692zm5.834 1.05c.354 0 .641.287.641.641v5.834a.64.64 0 0 1-.641.641H2.128a.64.64 0 0 1-.641-.641V5.834c0-.355.287-.642.641-.642z"
          clipRule="evenodd"
        />
        <path d="M5.628.642c-.931 0-1.692.76-1.692 1.692a.525.525 0 0 0 1.05 0c0-.352.29-.642.642-.642h5.834c.351 0 .641.29.641.642v5.833c0 .352-.29.641-.641.641a.525.525 0 0 0-.054 1.048l.054.003.086-.003a1.696 1.696 0 0 0 1.606-1.69V2.334c0-.931-.76-1.691-1.692-1.691z" />
      </g>
      <defs>
        <clipPath id={clipId}>
          <path fill="#fff" d="M0 0h14v14H0z" />
        </clipPath>
      </defs>
    </svg>
  );
};

/** 出图模型信息前的「智能看图」示意（眼睛） */
export const ModelMetaEyeIcon = () => (
  <svg
    width={14}
    height={14}
    viewBox="0 0 24 24"
    aria-hidden
    className="design-assistant__model-eye"
  >
    <path
      d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"
      {...iconStroke}
      strokeWidth={2}
    />
    <circle cx="12" cy="12" r="3" {...iconStroke} strokeWidth={2} />
  </svg>
);

export const PaperclipIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <path
      d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"
      {...iconStroke}
    />
  </svg>
);

/** 清晰度 / 分辨率（阶梯条示意） */
export const ResolutionToolIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <path d="M6 18V10M12 18V6M18 18V4" {...iconStroke} />
  </svg>
);

/** 视频时长（时钟示意） */
export const DurationToolIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <circle cx={12} cy={13} r={8} {...iconStroke} />
    <path d="M12 9v4.25l2.75 1.75" {...iconStroke} />
    <path d="M10 3h4" {...iconStroke} strokeWidth={2} />
  </svg>
);

/** 画幅 / 比例（取景框示意） */
export const AspectRatioToolIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <path
      d="M4 9V7a2 2 0 012-2h2M15 5h2a2 2 0 012 2v2M19 15v2a2 2 0 01-2 2h-2M9 19H7a2 2 0 01-2-2v-2"
      {...iconStroke}
    />
    <rect x={8} y={8} width={8} height={8} rx={1.25} {...iconStroke} />
  </svg>
);

const aspectShapeStroke = {
  fill: "none" as const,
  stroke: "currentColor",
  strokeWidth: 2.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** 画幅选项内示意比例（默认与 `.design-assistant__aspect-shape` 样式配合） */
export function AspectRatioShapeIcon({
  ratioValue,
  svgClassName = "design-assistant__aspect-shape",
}: {
  ratioValue: string;
  /** 画布标签等场景可传入本地类名以控制尺寸，无需依赖设计助手弹窗样式表 */
  svgClassName?: string;
}) {
  switch (ratioValue) {
    case "auto":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="4"
            y="4"
            width="24"
            height="12"
            rx="2"
            {...aspectShapeStroke}
            strokeDasharray="3 2"
          />
        </svg>
      );
    case "2:3":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="11"
            y="2"
            width="10"
            height="16"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "3:2":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="5"
            y="5"
            width="22"
            height="10"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "1:1":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="9"
            y="3"
            width="14"
            height="14"
            rx="1.5"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "4:5":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="11.5"
            y="3"
            width="9"
            height="14"
            rx="1.15"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "5:4":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="6"
            y="6"
            width="20"
            height="8"
            rx="1.15"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "4:3":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="5"
            y="5"
            width="22"
            height="10"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "3:4":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="10"
            y="2"
            width="12"
            height="16"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "16:9":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="2"
            y="6"
            width="28"
            height="8"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "9:16":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="12"
            y="1"
            width="8"
            height="18"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "21:9":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="1"
            y="7"
            width="30"
            height="6"
            rx="1"
            {...aspectShapeStroke}
          />
        </svg>
      );
    default:
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="6"
            y="4"
            width="20"
            height="12"
            rx="1.5"
            {...aspectShapeStroke}
          />
        </svg>
      );
  }
}

/** 模型 / 能力（线框立方体） */
export const CubeIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <path
      d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"
      {...iconStroke}
    />
    <path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12" {...iconStroke} />
  </svg>
);

export const SendIcon = () => (
  <svg width={18} height={18} viewBox="0 0 24 24" aria-hidden>
    <path d="M12 19V5M5 12l7-7 7 7" {...iconStroke} strokeWidth={2} />
  </svg>
);

/** 生成结果图：对话框内 hover 下载（面性托盘 + 箭头） */
export const DownloadImageIcon = () => (
  <svg width={20} height={20} fill="none" viewBox="0 0 20 21" aria-hidden>
    <path
      fill="currentColor"
      d="M2.679 13.177c.315 0 .57.256.571.571v2.763a.917.917 0 0 0 .917.916h11.666a.917.917 0 0 0 .917-.916v-2.763c0-.315.256-.571.571-.571h.358c.315 0 .57.256.571.571v2.763a2.42 2.42 0 0 1-2.417 2.417H4.167A2.42 2.42 0 0 1 1.75 16.51v-2.763c0-.315.256-.571.571-.571zm7.5-10.833c.315 0 .571.255.571.571v9.284l2.482-2.482a.57.57 0 0 1 .808 0l.253.253a.57.57 0 0 1 0 .808l-3.763 3.763a.75.75 0 0 1-1.06 0l-3.763-3.763a.57.57 0 0 1 0-.808l.253-.253a.57.57 0 0 1 .808 0l2.482 2.482V2.915c0-.316.256-.571.571-.571z"
    />
  </svg>
);

/** 新建对话（气泡 + 加号） */
export const PlusIcon = () => (
  <svg
    width={HEADER_ICON_PX}
    height={HEADER_ICON_PX}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M12 1c6.075 0 11 4.925 11 11s-4.925 11-11 11a10.95 10.95 0 0 1-5.303-1.362l-4.095.984a1 1 0 0 1-1.206-1.206l.981-4.087A10.95 10.95 0 0 1 1 12C1 5.925 5.925 1 12 1m0 1.8a9.2 9.2 0 0 0-8.049 13.656l.34.612-.84 3.498 3.504-.841.611.336A9.2 9.2 0 1 0 12 2.8m.495 4.2c.221 0 .4.18.4.4v3.7H16.6c.22 0 .4.18.4.4v1a.4.4 0 0 1-.4.4h-3.705v3.7a.4.4 0 0 1-.4.4h-1a.4.4 0 0 1-.4-.4v-3.7H7.4a.4.4 0 0 1-.4-.4v-1c0-.22.18-.4.4-.4h3.695V7.4c0-.22.18-.4.4-.4z"
    />
  </svg>
);

/** 历史对话（时钟） */
export const HistoryIcon = () => (
  <svg
    width={HEADER_ICON_PX}
    height={HEADER_ICON_PX}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M15.18 8a7.537 7.537 0 1 1 0 15.074A7.537 7.537 0 0 1 15.18 8m0 1.8a5.737 5.737 0 0 0 0 11.473 5.737 5.737 0 0 0 0-11.473m-9.185 6.595c.22 0 .4.18.4.4v1.201a.4.4 0 0 1-.4.4H.985a.4.4 0 0 1-.401-.4v-1.2c0-.221.18-.4.4-.4zM15.145 12c.221 0 .4.18.4.4v3.08l2.012 1.163a.4.4 0 0 1 .145.546l-.5.866a.4.4 0 0 1-.546.146l-2.912-1.681V12.4c0-.22.18-.4.4-.4zm-9.15-2.8c.22 0 .399.179.399.4v1.2a.4.4 0 0 1-.4.4H1.05a.4.4 0 0 1-.4-.4V9.6c0-.221.179-.4.4-.4zm16.322-7.197c.221 0 .4.18.4.4v1.2a.4.4 0 0 1-.4.4H1.05a.4.4 0 0 1-.4-.4v-1.2c0-.22.179-.4.4-.4z"
    />
  </svg>
);

/** 历史对话列表项删除 */
export const HistoryDeleteIcon = () => (
  <svg
    width={HEADER_ICON_PX}
    height={HEADER_ICON_PX}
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

/** 关闭 / 收起侧栏（双向箭头） */
export const CloseXIcon = () => (
  <svg
    width={HEADER_ICON_PX}
    height={HEADER_ICON_PX}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="M11.036 12.117a.5.5 0 0 1 .5.5v8a.4.4 0 0 1-.4.4h-1a.4.4 0 0 1-.401-.4V15.3l-7.074 7.054a.4.4 0 0 1-.566 0l-.706-.708a.4.4 0 0 1 0-.566l7.183-7.162H3.036a.4.4 0 0 1-.4-.4v-1.002c0-.22.179-.4.4-.4zm9.787-10.472a.4.4 0 0 1 .565.001l.707.708a.4.4 0 0 1 0 .566l-7.109 7.083h5.538a.4.4 0 0 1 .4.4v1a.4.4 0 0 1-.4.401h-8a.5.5 0 0 1-.5-.5v-8c0-.222.179-.4.4-.4h1a.4.4 0 0 1 .4.4V8.62z"
    />
  </svg>
);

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
