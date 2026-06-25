import React from "react";

import type { IconProps } from "./types";

export const HomePlusIcon: React.FC<IconProps> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M10 4v12M4 10h12"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

/** 主页 / 返回首页（入口侧栏与主菜单共用） */
export const HomeNavIcon: React.FC<IconProps> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M3 8.5L10 3l7 5.5V16a1 1 0 01-1 1H4a1 1 0 01-1-1V8.5z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const HomeFolderIcon: React.FC<IconProps> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M3 6a2 2 0 012-2h3l1.5 2H15a2 2 0 012 2v7a2 2 0 01-2 2H5a2 2 0 01-2-2V6z"
      stroke="currentColor"
      strokeWidth="1.5"
    />
  </svg>
);

export const HomeUserIcon: React.FC<IconProps> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
    <circle cx="10" cy="7" r="3" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M4 17c0-3.314 2.686-6 6-6s6 2.686 6 6"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

/** 最近项目卡片删除 */
export const HomeProjectDeleteIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
    <path
      fill="currentColor"
      d="M13.525 3.495c.26 0 .475.216.475.49v.253c0 .267-.216.49-.475.49H2.475A.486.486 0 0 1 2 4.237v-.253c0-.274.216-.49.476-.49H4.42c.395 0 .738-.28.827-.676l.102-.455c.158-.62.679-1.03 1.275-1.03h2.752c.59 0 1.116.41 1.269.997l.109.487a.854.854 0 0 0 .827.677zM12.537 12.756c.203-1.891.558-6.385.558-6.43a.5.5 0 0 0-.12-.372.48.48 0 0 0-.349-.156H3.379a.47.47 0 0 0-.349.156.53.53 0 0 0-.127.372l.035.431c.095 1.176.359 4.45.53 5.999.12 1.141.869 1.859 1.953 1.885q1.257.027 2.582.026 1.244.001 2.537-.026c1.122-.02 1.87-.724 1.997-1.885"
    />
  </svg>
);

export const HomeEyeIcon: React.FC<IconProps> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
    <path
      d="M1 7s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4z"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <circle cx="7" cy="7" r="1.75" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

/** API Key 输入框显示/隐藏切换 */
export const HomeApiKeyVisibilityIcon: React.FC<
  IconProps & { visible: boolean }
> = ({ size = 20, visible }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M2.5 10s2.75-5 7.5-5 7.5 5 7.5 5-2.75 5-7.5 5-7.5-5-7.5-5Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <circle cx="10" cy="10" r="2.25" stroke="currentColor" strokeWidth="1.35" />
    {visible ? (
      <path d="M3.5 3.5l13 13" stroke="currentColor" strokeWidth="1.35" />
    ) : null}
  </svg>
);

export const HomeHeartIcon: React.FC<IconProps & { filled?: boolean }> = ({
  size = 14,
  filled = false,
}) => (
  <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
    <path
      d="M7 12.25S1.75 8.75 1.75 5.25a2.75 2.75 0 014.9-1.65A2.75 2.75 0 017 4.6a2.75 2.75 0 014.35 3.35A2.75 2.75 0 0112.25 5.25C12.25 8.75 7 12.25 7 12.25z"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
      fill={filled ? "currentColor" : "none"}
    />
  </svg>
);

/** 首页 Hero 发送（浅灰圆底 + 白色向上箭头，对齐设计稿） */
export const HomeSendIcon: React.FC<IconProps> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M10 15V5M6 9l4-4 4 4"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** 首页快捷标签图标（固定配色，对齐设计稿） */
export const HomeQuickTagPosterIcon: React.FC<IconProps> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
    <path
      d="M9 2.5l1.2 2.2 2.5.4-1.8 1.7.3 2.4L9 10.2 6.8 11.2l.3-2.4-1.8-1.7 2.5-.4L9 2.5z"
      fill="#007AFF"
    />
    <circle cx="12.5" cy="5.5" r="1" fill="#5AC8FA" />
    <circle cx="5.5" cy="11.5" r="0.85" fill="#5AC8FA" />
  </svg>
);

export const HomeQuickTagEcommerceIcon: React.FC<IconProps> = ({
  size = 18,
}) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
    <rect
      x="3"
      y="4"
      width="12"
      height="9"
      rx="1.5"
      stroke="#FF9500"
      strokeWidth="1.4"
    />
    <path
      d="M6 14h6"
      stroke="#FF9500"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <path
      d="M7 7.5h4M7 10h2.5"
      stroke="#FF9500"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

export const HomeQuickTagPhotoIcon: React.FC<IconProps> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
    <path
      d="M4.5 13.5l6.5-6.5"
      stroke="#34C759"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M12.5 4.5l1.5 1.5M13.8 3.2l1.5 1.5M11.2 6.8l1.2 1.2"
      stroke="#34C759"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
    <circle cx="5.5" cy="5" r="1" fill="#34C759" />
    <circle cx="14" cy="7.5" r="0.75" fill="#34C759" />
  </svg>
);

export const HomeQuickTagVideoIcon: React.FC<IconProps> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
    <rect
      x="3"
      y="5"
      width="12"
      height="8"
      rx="1.5"
      stroke="#007AFF"
      strokeWidth="1.4"
    />
    <path d="M8 8.5l3.5 2-3.5 2V8.5z" fill="#007AFF" />
  </svg>
);

/** 灵感发现卡片：视频资源右上角标识 */
export const HomeInspirationVideoBadgeIcon: React.FC<IconProps> = ({
  size = 32,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden
    className="home-entry-inspiration__video-badge"
  >
    <circle cx="16" cy="16" r="16" fill="#0C0C0D" fillOpacity="0.55" />
    <path
      fill="#fff"
      fillOpacity="0.9"
      d="M12.185 10.943c1.899-.211 3.815-.211 5.714 0l.214.023a2.83 2.83 0 0 1 2.489 2.418q.036.268.065.535l1.723-.828a.916.916 0 0 1 1.313.825v4.168a.916.916 0 0 1-1.313.825l-1.751-.842q-.018.153-.037.307a2.83 2.83 0 0 1-2.489 2.417l-.214.025c-1.899.21-3.815.21-5.714 0l-.529-.06a2.42 2.42 0 0 1-2.13-2.068 20.2 20.2 0 0 1 0-5.618A2.42 2.42 0 0 1 11.656 11z"
    />
  </svg>
);

/** 积分明细等首页弹窗关闭 */
export const HomeCreditsDetailCloseIcon: React.FC<IconProps> = ({
  size = 25,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 25 25"
    fill="none"
    aria-hidden
  >
    <path
      fill="currentColor"
      d="m18.611 4.238 1.414 1.414L5.883 19.794 4.47 18.38z"
    />
    <path
      fill="currentColor"
      d="m4.469 5.652 1.414-1.414L20.025 18.38l-1.414 1.414z"
    />
  </svg>
);

/** 顶部活动推广条倒计时沙漏 */
export const HomePromoBannerHourglassIcon: React.FC<IconProps> = ({
  size = 14,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 14 14"
    fill="none"
    aria-hidden
    className={className}
  >
    <path
      d="M4.2 1.75h5.6M4.2 12.25h5.6M5.6 1.75v2.45c0 .58.24 1.13.66 1.52l1.08 1.01a2.1 2.1 0 0 1 0 3.04l-1.08 1.01a2.17 2.17 0 0 0-.66 1.52v2.45"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8.4 1.75v2.45c0 .58-.24 1.13-.66 1.52l-1.08 1.01a2.1 2.1 0 0 0 0 3.04l1.08 1.01c.42.39.66.94.66 1.52v2.45"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** 顶部活动推广条关闭 */
export const HomePromoBannerCloseIcon: React.FC<IconProps> = ({
  size = 12,
}) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden>
    <path
      d="M1.5 1.5l9 9M10.5 1.5l-9 9"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);
