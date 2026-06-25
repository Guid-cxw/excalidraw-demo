import React from "react";

import { CanvasCreditsStarIcon } from "./canvasCreditsIcons";

import type { IconProps } from "./types";

export const HomeUserCenterKeyIcon: React.FC<IconProps> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
    <circle cx="9" cy="9" r="7.25" stroke="currentColor" strokeWidth="1.35" />
    <circle cx="9" cy="9" r="2" stroke="currentColor" strokeWidth="1.35" />
    <path
      d="M9 11v4.5M9 2.5V7"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
    />
    <path
      d="M11.2 11.2l2.8 2.8M4 4l2.8 2.8"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
    />
  </svg>
);

/** 与画布积分徽章左侧星标一致；实心图形略缩小以匹配侧栏线框图标视觉重量 */
export const HomeUserCenterCreditsIcon: React.FC<IconProps> = ({
  size = 16,
  className,
}) => (
  <CanvasCreditsStarIcon
    size={size}
    className={className ?? "home-entry-user-center__credits-star-icon"}
  />
);

export const HomeUserCenterMailIcon: React.FC<IconProps> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
    <rect
      x="2.5"
      y="4.5"
      width="13"
      height="9"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.35"
    />
    <path
      d="M3.5 5.5l5.5 4.2L14.5 5.5"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const HomeUserCenterLogoutIcon: React.FC<IconProps> = ({
  size = 18,
}) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
    <path
      d="M7.5 3.5H4.75A1.25 1.25 0 003.5 4.75v8.5a1.25 1.25 0 001.25 1.25H7.5M10.5 6.25L14.25 9 10.5 11.75M14.25 9H7.5"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
