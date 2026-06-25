import React, { useEffect, useRef } from "react";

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

export type TooltipPosition = "bottom" | "top" | "right" | "left";

export const updateTooltipPosition = (
  tooltip: HTMLDivElement,
  item: {
    left: number;
    top: number;
    width: number;
    height: number;
  },
  position: TooltipPosition = "bottom",
) => {
  const tooltipRect = tooltip.getBoundingClientRect();

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  const viewportMargin = 5;
  /** 提示与触发元素之间的间距（原 5px 偏贴按钮） */
  const anchorGap = 10;

  const clampHorizontal = (left: number) => {
    if (left < viewportMargin) {
      return viewportMargin;
    }
    if (left + tooltipRect.width >= viewportWidth) {
      return viewportWidth - tooltipRect.width - viewportMargin;
    }
    return left;
  };

  const clampVertical = (top: number) => {
    if (top < viewportMargin) {
      return viewportMargin;
    }
    if (top + tooltipRect.height >= viewportHeight) {
      return viewportHeight - tooltipRect.height - viewportMargin;
    }
    return top;
  };

  let left: number;
  let top: number;

  if (position === "right") {
    left = item.left + item.width + anchorGap;
    top = item.top + item.height / 2 - tooltipRect.height / 2;
    if (left + tooltipRect.width >= viewportWidth) {
      left = item.left - tooltipRect.width - anchorGap;
    }
    left = clampHorizontal(left);
    top = clampVertical(top);
  } else if (position === "left") {
    left = item.left - tooltipRect.width - anchorGap;
    top = item.top + item.height / 2 - tooltipRect.height / 2;
    if (left < viewportMargin) {
      left = item.left + item.width + anchorGap;
    }
    left = clampHorizontal(left);
    top = clampVertical(top);
  } else if (position === "top") {
    left = clampHorizontal(
      item.left + item.width / 2 - tooltipRect.width / 2,
    );
    top = item.top - tooltipRect.height - anchorGap;
    if (top < 0) {
      top = item.top + item.height + anchorGap;
    }
  } else {
    left = clampHorizontal(
      item.left + item.width / 2 - tooltipRect.width / 2,
    );
    top = item.top + item.height + anchorGap;
    if (top + tooltipRect.height >= viewportHeight) {
      top = item.top - tooltipRect.height - anchorGap;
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
  position: TooltipPosition = "bottom",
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
  } else {
    tooltip.style.zIndex = "";
  }

  tooltip.textContent = label;

  const itemRect = item.getBoundingClientRect();
  updateTooltipPosition(tooltip, itemRect, position);
};

type TooltipProps = {
  children: React.ReactNode;
  label: string;
  long?: boolean;
  style?: React.CSSProperties;
  disabled?: boolean;
  /** 高于设计助手挂载层时需传入（默认 --zIndex-popup 会被面板遮住） */
  zIndex?: number | string;
  /** 默认在触发元素下方；靠屏幕边缘时可改为 top */
  position?: TooltipPosition;
};

export const hideTooltip = (tooltip: HTMLDivElement) => {
  tooltip.classList.remove("excalidraw-tooltip--visible");
  tooltip.style.zIndex = "";
  tooltip.style.minWidth = "";
  tooltip.style.maxWidth = "";
  tooltip.style.width = "";
};

let instantTooltipHideTimeoutId: number | null = null;
/** 当前展示 tooltip 的触发元素；leave 时仅当仍是该元素才关闭 */
let instantTooltipAnchor: HTMLElement | null = null;

const cancelScheduledInstantTooltipHide = () => {
  if (instantTooltipHideTimeoutId != null) {
    clearTimeout(instantTooltipHideTimeoutId);
    instantTooltipHideTimeoutId = null;
  }
};

const scheduleInstantTooltipHide = (
  anchor: HTMLElement,
  tooltip: HTMLDivElement,
) => {
  cancelScheduledInstantTooltipHide();
  instantTooltipHideTimeoutId = window.setTimeout(() => {
    instantTooltipHideTimeoutId = null;
    if (instantTooltipAnchor === anchor) {
      hideTooltip(tooltip);
      instantTooltipAnchor = null;
    }
  }, 0);
};

type InstantTooltipOptions = {
  long?: boolean;
  zIndex?: number | string;
  position?: TooltipPosition;
};

const showInstantTooltip = (
  target: HTMLElement,
  label: string,
  options?: InstantTooltipOptions,
) => {
  cancelScheduledInstantTooltipHide();
  instantTooltipAnchor = target;
  const { long = false, zIndex, position = "bottom" } = options ?? {};
  updateTooltip(
    target as HTMLDivElement,
    getTooltipDiv(),
    label,
    long,
    zIndex,
    position,
  );
};

/** 进入无 tooltip 区域（如 HoverCard 触发器）时立即关闭 */
export const dismissInstantTooltip = () => {
  cancelScheduledInstantTooltipHide();
  instantTooltipAnchor = null;
  hideTooltip(getTooltipDiv());
};

export const clearInstantTooltipIfAnchor = (anchor: HTMLElement | null) => {
  if (anchor != null && instantTooltipAnchor === anchor) {
    dismissInstantTooltip();
  }
};

/** 卸载时若当前 tooltip 仍挂在本元素上则关闭 */
export const useInstantTooltipAnchorCleanup = (
  anchorRef: React.RefObject<HTMLElement | null>,
) => {
  useEffect(() => {
    return () => clearInstantTooltipIfAnchor(anchorRef.current);
  }, [anchorRef]);
};

/** 替代原生 title（浏览器 hover 延迟约 1–2s），用于工具栏等需即时提示的场景 */
export const instantTooltipPointerHandlers = (
  label: string | undefined,
  options?: InstantTooltipOptions,
): Pick<
  React.HTMLAttributes<HTMLElement>,
  "onPointerEnter" | "onPointerLeave"
> => {
  if (!label) {
    return {};
  }
  return {
    onPointerEnter: (event) =>
      showInstantTooltip(event.currentTarget as HTMLElement, label, options),
    onPointerLeave: (event) =>
      scheduleInstantTooltipHide(
        event.currentTarget as HTMLElement,
        getTooltipDiv(),
      ),
  };
};

export const Tooltip = ({
  children,
  label,
  long = false,
  style,
  disabled,
  zIndex,
  position = "bottom",
}: TooltipProps) => {
  const wrapperRef = useRef<HTMLDivElement>(null);

  useInstantTooltipAnchorCleanup(wrapperRef);

  if (disabled) {
    return null;
  }
  return (
    <div
      ref={wrapperRef}
      className="excalidraw-tooltip-wrapper"
      style={style}
      {...instantTooltipPointerHandlers(label, { long, zIndex, position })}
    >
      {children}
    </div>
  );
};
