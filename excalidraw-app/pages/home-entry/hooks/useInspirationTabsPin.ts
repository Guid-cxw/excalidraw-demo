import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

import { getHomeHeaderHeight } from "../../../lib";

const pinStyleEqual = (a: CSSProperties, b: CSSProperties): boolean =>
  a.position === b.position &&
  a.top === b.top &&
  a.left === b.left &&
  a.width === b.width &&
  a.zIndex === b.zIndex;

const measurePinStyle = (stickyEl: HTMLElement): CSSProperties => {
  const shell = stickyEl.closest(".home-entry__shell");
  const anchor = shell instanceof HTMLElement ? shell : stickyEl.parentElement;
  const top = getHomeHeaderHeight();

  if (!(anchor instanceof HTMLElement)) {
    return {
      position: "fixed",
      top,
      left: 0,
      width: "100%",
      zIndex: 90,
    };
  }

  const rect = anchor.getBoundingClientRect();
  return {
    position: "fixed",
    top,
    left: rect.left,
    // clientWidth 不受滚动条显隐影响，避免内容高度变化时 pinned tabs 左右跳动
    width: anchor.clientWidth,
    zIndex: 90,
  };
};

/**
 * 首页 html 上 overflow-x 裁剪会导致纯 CSS sticky 失效，
 * 用 sentinel + fixed 模拟粘在顶栏下方。
 */
export const useInspirationTabsPin = (
  sentinelRef: RefObject<HTMLDivElement | null>,
  stickyRef: RefObject<HTMLDivElement | null>,
  /** 内容区挂载后再绑定 scroll（骨架屏阶段 ref 为空） */
  enabled: boolean,
  /** 分类切换等布局波动时冻结 pin 状态，避免占位高度突变 */
  frozen = false,
) => {
  const [isPinned, setIsPinned] = useState(false);
  const [pinStyle, setPinStyle] = useState<CSSProperties>({});
  const [placeholderHeight, setPlaceholderHeight] = useState(0);
  const isPinnedRef = useRef(false);
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;

  useLayoutEffect(() => {
    if (!enabled) {
      isPinnedRef.current = false;
      setIsPinned(false);
      setPinStyle({});
      setPlaceholderHeight(0);
      return;
    }

    const sentinel = sentinelRef.current;
    const sticky = stickyRef.current;
    if (!sentinel || !sticky) {
      return;
    }

    const update = () => {
      if (frozenRef.current) {
        return;
      }

      const headerHeight = getHomeHeaderHeight();
      const shouldPin = sentinel.getBoundingClientRect().top <= headerHeight;

      if (shouldPin !== isPinnedRef.current) {
        isPinnedRef.current = shouldPin;
        setIsPinned(shouldPin);
      }

      if (!shouldPin) {
        setPlaceholderHeight((prev) => (prev === 0 ? prev : 0));
        return;
      }

      const marginBottom =
        parseFloat(getComputedStyle(sticky).marginBottom) || 0;
      const nextPinStyle = measurePinStyle(sticky);
      const nextPlaceholderHeight = sticky.offsetHeight + marginBottom;

      setPinStyle((prev) =>
        pinStyleEqual(prev, nextPinStyle) ? prev : nextPinStyle,
      );
      setPlaceholderHeight((prev) =>
        prev === nextPlaceholderHeight ? prev : nextPlaceholderHeight,
      );
    };

    update();

    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);

    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(sticky);

    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      resizeObserver.disconnect();
    };
  }, [enabled, sentinelRef, stickyRef]);

  return { isPinned, pinStyle, placeholderHeight };
};
