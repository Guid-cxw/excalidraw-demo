import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type RefObject,
} from "react";

/** transitionend 兜底（略长于 `.design-assistant` 的 0.28s 滑入/滑出） */
const DESIGN_ASSISTANT_PANEL_SLIDE_EXIT_FALLBACK_MS = 400;

/** 与 `.design-assistant` 的 `transition: transform 0.28s linear` 一致；400ms 仅作 transitionend 兜底 */
export type DesignAssistantPanelSlideState = {
  /** 面板（及跟随 UI）仍挂在 DOM 上，含退出动画阶段 */
  mounted: boolean;
  /** 面板已滑入到位（`translateX(0)`） */
  expanded: boolean;
  /** 正在执行滑出动画 */
  exiting: boolean;
};

export function isDesignAssistantAnimationsDisabled(): boolean {
  return (
    typeof document !== "undefined" &&
    document.body.classList.contains("excalidraw-animations-disabled")
  );
}

function scheduleSlideExpand(
  slideTarget: HTMLElement | null | undefined,
  onExpand: () => void,
): number {
  return requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (slideTarget) {
        void slideTarget.getBoundingClientRect();
      }
      onExpand();
    }),
  );
}

function waitForSlideExit(
  slideTarget: HTMLElement,
  onFinish: () => void,
): () => void {
  let done = false;

  const finish = () => {
    if (done) {
      return;
    }
    done = true;
    slideTarget.removeEventListener("transitionend", onTransitionEnd);
    window.clearTimeout(timeoutId);
    onFinish();
  };

  const onTransitionEnd = (event: TransitionEvent) => {
    if (event.target !== slideTarget || event.propertyName !== "transform") {
      return;
    }
    finish();
  };

  slideTarget.addEventListener("transitionend", onTransitionEnd);
  const timeoutId = window.setTimeout(
    finish,
    DESIGN_ASSISTANT_PANEL_SLIDE_EXIT_FALLBACK_MS,
  );

  return () => {
    if (done) {
      return;
    }
    done = true;
    slideTarget.removeEventListener("transitionend", onTransitionEnd);
    window.clearTimeout(timeoutId);
  };
}

/**
 * 设计助手侧栏滑入/滑出阶段，与 `.design-assistant` 的 transform 动画同步。
 * 可选传入 `slideTargetRef`：退出时在目标元素 `transitionend` 后卸载。
 */
export function useDesignAssistantPanelSlide(
  open: boolean,
  slideTargetRef?: RefObject<HTMLElement | null>,
): DesignAssistantPanelSlideState {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(false);
  const [exiting, setExiting] = useState(false);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }

    setMounted(true);
    setExiting(false);
    setExpanded(false);

    const frameId = scheduleSlideExpand(slideTargetRef?.current, () => {
      setExpanded(true);
    });

    return () => cancelAnimationFrame(frameId);
  }, [open, slideTargetRef]);

  useLayoutEffect(() => {
    if (open || !mounted) {
      return;
    }
    setExiting(true);
    setExpanded(false);
  }, [open, mounted]);

  useEffect(() => {
    if (!exiting) {
      return;
    }

    const finish = () => {
      setMounted(false);
      setExiting(false);
    };

    const slideTarget = slideTargetRef?.current;
    if (!slideTarget) {
      // 无动画目标时仍保留 mounted，供工具栏等跟随 UI 完成滑出过渡
      const timeoutId = window.setTimeout(
        finish,
        DESIGN_ASSISTANT_PANEL_SLIDE_EXIT_FALLBACK_MS,
      );
      return () => window.clearTimeout(timeoutId);
    }

    return waitForSlideExit(slideTarget, finish);
  }, [exiting, slideTargetRef]);

  return { mounted, expanded, exiting };
}

export type CreditsBadgeAnchorLayout = {
  top: number;
  closedRight: number;
  slideDelta: number;
};

/** 与 `.design-assistant` 一致：宽 min(480px, 100vw - 1.5rem)，right 0.75rem */
export function getDesignAssistantPanelInsetPx(
  viewportWidth = window.innerWidth,
): number {
  const panelWidth = Math.min(480, Math.max(0, viewportWidth - 24));
  return 12 + panelWidth;
}

/** 积分徽章停靠在设计助手左侧，额外留 0.5rem 间距 */
function getCreditsDockedRightPx(viewportWidth = window.innerWidth): number {
  return getDesignAssistantPanelInsetPx(viewportWidth) + 8;
}

/** 视口变化时同步设计助手侧栏占位宽度（供工具栏居中等布局使用） */
export function useDesignAssistantPanelInset(remeasureToken?: boolean): number {
  const [inset, setInset] = useState(() => getDesignAssistantPanelInsetPx());

  useLayoutEffect(() => {
    const measure = () => {
      setInset(getDesignAssistantPanelInsetPx());
    };

    measure();
    window.addEventListener("resize", measure);

    return () => {
      window.removeEventListener("resize", measure);
    };
  }, [remeasureToken]);

  return inset;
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
