import React from "react";

import type { IconProps } from "./types";

/** 通用下拉箭头（12×12） */
export const ChevronDownIcon: React.FC<IconProps> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden>
    <path
      d="M3 4.5L6 7.5L9 4.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** 菜单选中勾选（16×16） */
export const MenuCheckIcon: React.FC<IconProps & { className?: string }> = ({
  size = 16,
  className,
}) => (
  <svg
    className={className}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M20 6L9 17l-5-5"
    />
  </svg>
);

/** 工具栏下拉触发器箭头（11×11） */
export const ToolbarChevronDownIcon: React.FC<
  IconProps & { className?: string }
> = ({ size = 11, className }) => (
  <svg
    className={className}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden
  >
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M6 9l6 6 6-6"
    />
  </svg>
);

/** 画布优化布局（按图片 / 视频 / MD 分区排列） */
export const CanvasOrganizeIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
    <rect
      x="1.5"
      y="1.5"
      width="5"
      height="5"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.25"
    />
    <rect
      x="9.5"
      y="1.5"
      width="5"
      height="5"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.25"
    />
    <rect
      x="1.5"
      y="9.5"
      width="5"
      height="5"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.25"
    />
    <rect
      x="9.5"
      y="9.5"
      width="5"
      height="5"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.25"
    />
  </svg>
);

/** 历史对话搜索 */
export const HistorySearchIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
    <path
      fill="currentColor"
      d="M7.333 1.333a6 6 0 1 1 0 12 6 6 0 0 1 0-12m0 1.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6m7.94 9.26a.6.6 0 0 1 .848.848l-1.414 1.415a.6.6 0 0 1-.848-.849z"
    />
  </svg>
);
