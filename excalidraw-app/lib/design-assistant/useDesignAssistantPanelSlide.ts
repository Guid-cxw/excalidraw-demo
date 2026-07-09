import {
  useEffect,
  useLayoutEffect,
  useState,
  type RefObject,
} from "react";

/** 与 `.design-assistant` 的 `transition: transform 0.28s linear` 一致；仅作 transitionend 兜底 */
const PANEL_SLIDE_FALLBACK_MS = 400;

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
    PANEL_SLIDE_FALLBACK_MS,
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
      finish();
      return;
    }

    return waitForSlideExit(slideTarget, finish);
  }, [exiting, slideTargetRef]);

  return { mounted, expanded, exiting };
}
