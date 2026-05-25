import React, { useEffect } from "react";

import "./Tooltip.scss";

export const getTooltipDiv = () => {
  const existingDiv = document.querySelector<HTMLDivElement>(
    ".excalidraw-tooltip",
  );
  if (existingDiv) {
    return existingDiv;
  }
  const div = document.createElement("div");
  document.body.appendChild(div);
  div.classList.add("excalidraw-tooltip");
  return div;
};

export const updateTooltipPosition = (
  tooltip: HTMLDivElement,
  item: {
    left: number;
    top: number;
    width: number;
    height: number;
  },
  position: "bottom" | "top" = "bottom",
) => {
  const tooltipRect = tooltip.getBoundingClientRect();

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  const viewportMargin = 5;
  /** 提示与触发元素之间的间距（原 5px 偏贴按钮） */
  const anchorGap = 10;

  let left = item.left + item.width / 2 - tooltipRect.width / 2;
  if (left < 0) {
    left = viewportMargin;
  } else if (left + tooltipRect.width >= viewportWidth) {
    left = viewportWidth - tooltipRect.width - viewportMargin;
  }

  let top: number;

  if (position === "bottom") {
    top = item.top + item.height + anchorGap;
    if (top + tooltipRect.height >= viewportHeight) {
      top = item.top - tooltipRect.height - anchorGap;
    }
  } else {
    top = item.top - tooltipRect.height - anchorGap;
    if (top < 0) {
      top = item.top + item.height + anchorGap;
    }
  }

  Object.assign(tooltip.style, {
    top: `${top}px`,
    left: `${left}px`,
  });
};

const updateTooltip = (
  item: HTMLDivElement,
  tooltip: HTMLDivElement,
  label: string,
  long: boolean,
  zIndex?: number | string,
) => {
  tooltip.classList.add("excalidraw-tooltip--visible");
  if (long) {
    tooltip.style.minWidth = "50ch";
    tooltip.style.maxWidth = "50ch";
    tooltip.style.width = "";
  } else {
    tooltip.style.minWidth = "";
    tooltip.style.maxWidth = "24ch";
    tooltip.style.width = "max-content";
  }
  if (zIndex != null) {
    tooltip.style.zIndex = String(zIndex);
  }

  tooltip.textContent = label;

  const itemRect = item.getBoundingClientRect();
  updateTooltipPosition(tooltip, itemRect);
};

type TooltipProps = {
  children: React.ReactNode;
  label: string;
  long?: boolean;
  style?: React.CSSProperties;
  disabled?: boolean;
  /** 高于设计助手挂载层时需传入（默认 --zIndex-popup 会被面板遮住） */
  zIndex?: number | string;
};

const hideTooltip = (tooltip: HTMLDivElement) => {
  tooltip.classList.remove("excalidraw-tooltip--visible");
  tooltip.style.zIndex = "";
  tooltip.style.minWidth = "";
  tooltip.style.maxWidth = "";
  tooltip.style.width = "";
};

export const Tooltip = ({
  children,
  label,
  long = false,
  style,
  disabled,
  zIndex,
}: TooltipProps) => {
  useEffect(() => {
    return () => hideTooltip(getTooltipDiv());
  }, []);
  if (disabled) {
    return null;
  }
  return (
    <div
      className="excalidraw-tooltip-wrapper"
      onPointerEnter={(event) =>
        updateTooltip(
          event.currentTarget as HTMLDivElement,
          getTooltipDiv(),
          label,
          long,
          zIndex,
        )
      }
      onPointerLeave={() => hideTooltip(getTooltipDiv())}
      style={style}
    >
      {children}
    </div>
  );
};
