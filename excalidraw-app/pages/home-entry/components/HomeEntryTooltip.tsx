import clsx from "clsx";
import React from "react";

type HomeEntryTooltipProps = {
  label: string;
  /** 侧栏默认右侧；Hero 工具栏附件等用上方 */
  placement?: "right" | "above";
  /** 仅 hover 显示，避免点击后 focus 导致提示常驻 */
  hoverOnly?: boolean;
  /** 强制隐藏（如个人中心浮层已打开） */
  hidden?: boolean;
  children: React.ReactNode;
};

/** 首页：hover 即时提示（勿用原生 title，系统延迟约 1s） */
export const HomeEntryTooltip: React.FC<HomeEntryTooltipProps> = ({
  label,
  placement = "right",
  hoverOnly = false,
  hidden = false,
  children,
}) => (
  <span
    className={clsx(
      "home-entry-tooltip",
      placement === "above" && "home-entry-tooltip--above",
      hoverOnly && "home-entry-tooltip--hover-only",
      hidden && "home-entry-tooltip--hidden",
    )}
    data-tooltip={label}
  >
    {children}
  </span>
);
