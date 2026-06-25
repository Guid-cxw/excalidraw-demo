import React from "react";

import { DESIGN_ASSISTANT_HEADER_ICON_PX, iconStroke } from "./iconStroke";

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

/** 新建对话（气泡 + 加号） */
export const PlusIcon = () => (
  <svg
    width={DESIGN_ASSISTANT_HEADER_ICON_PX}
    height={DESIGN_ASSISTANT_HEADER_ICON_PX}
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
    width={DESIGN_ASSISTANT_HEADER_ICON_PX}
    height={DESIGN_ASSISTANT_HEADER_ICON_PX}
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
    width={DESIGN_ASSISTANT_HEADER_ICON_PX}
    height={DESIGN_ASSISTANT_HEADER_ICON_PX}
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
    width={DESIGN_ASSISTANT_HEADER_ICON_PX}
    height={DESIGN_ASSISTANT_HEADER_ICON_PX}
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
