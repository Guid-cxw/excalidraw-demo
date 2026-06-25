import React from "react";

import type { IconProps } from "./types";

/** 画布积分徽章 / 个人中心积分明细：圆环 + 实心星 */
export const CanvasCreditsStarIcon: React.FC<IconProps> = ({
  className,
  size = 20,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    aria-hidden
    className={className}
  >
    <g transform="translate(-63.451 -63.429)">
      <path
        d="M73.451,83.429a10,10,0,1,1,10-10A10.011,10.011,0,0,1,73.451,83.429Zm0-19.2a9.2,9.2,0,1,0,9.2,9.2A9.21,9.21,0,0,0,73.451,64.229Z"
        fill="currentColor"
      />
      <path
        d="M247.318,235.52l1.57,2.9a.452.452,0,0,0,.316.229l3.252.593a.45.45,0,0,1,.246.754l-2.282,2.386a.45.45,0,0,0-.121.371l.44,3.268a.451.451,0,0,1-.643.466l-2.98-1.427a.453.453,0,0,0-.391,0l-2.98,1.427a.451.451,0,0,1-.643-.466l.44-3.268a.45.45,0,0,0-.121-.371L241.14,240a.45.45,0,0,1,.246-.754l3.252-.593a.452.452,0,0,0,.316-.229l1.57-2.9A.452.452,0,0,1,247.318,235.52Z"
        transform="translate(-173.47 -167.893)"
        fill="currentColor"
      />
    </g>
  </svg>
);

/** 画布积分徽章：右侧头像 */
export const CanvasCreditsAssistantAvatar: React.FC<IconProps> = ({
  className,
}) => (
  <img
    src={`${import.meta.env.BASE_URL}qinghui.png`}
    alt=""
    draggable={false}
    className={className ?? "app-canvas-credits-badge__avatar-img"}
  />
);
