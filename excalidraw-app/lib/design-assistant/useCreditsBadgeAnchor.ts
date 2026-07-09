import { useCallback, useLayoutEffect, useState, type RefObject } from "react";

export type CreditsBadgeAnchorLayout = {
  top: number;
  closedRight: number;
  slideDelta: number;
};

/** 与 `.design-assistant` 一致：宽 min(480px, 100vw - 1.5rem)，right 0.75rem，积分 gap 0.5rem */
function getCreditsDockedRightPx(viewportWidth = window.innerWidth): number {
  const panelWidth = Math.min(480, Math.max(0, viewportWidth - 24));
  return 12 + panelWidth + 8;
}

/**
 * 读取右上角占位元素的 fixed 锚点，保证积分徽章打开/关闭时 top 一致。
 * `remeasureToken` 在侧栏滑入/滑出阶段变化时触发重测。
 */
export function useCreditsBadgeAnchor(
  placeholderRef: RefObject<HTMLElement | null>,
  remeasureToken?: boolean,
): CreditsBadgeAnchorLayout | null {
  const [layout, setLayout] = useState<CreditsBadgeAnchorLayout | null>(null);

  const measure = useCallback(() => {
    const placeholder = placeholderRef.current;
    if (!placeholder) {
      return;
    }

    const rect = placeholder.getBoundingClientRect();
    const closedRight = window.innerWidth - rect.right;

    setLayout({
      top: rect.top,
      closedRight,
      slideDelta: closedRight - getCreditsDockedRightPx(),
    });
  }, [placeholderRef]);

  useLayoutEffect(() => {
    measure();

    const placeholder = placeholderRef.current;
    if (!placeholder) {
      return;
    }

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(placeholder);
    window.addEventListener("resize", measure);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, remeasureToken]);

  return layout;
}
