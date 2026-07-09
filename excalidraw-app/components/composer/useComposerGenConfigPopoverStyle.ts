import {
  useLayoutEffect,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

const VIEWPORT_MARGIN_PX = 12;
const POPOVER_GAP_PX = 8;

/** 将画幅/清晰度弹层固定在视口内，并始终向下展开（用于首页输入框） */
export function useComposerGenConfigPopoverStyle(
  isOpen: boolean,
  wrapRef: RefObject<HTMLElement | null>,
  popoverRef: RefObject<HTMLElement | null>,
): CSSProperties | undefined {
  const [style, setStyle] = useState<CSSProperties | undefined>(undefined);

  useLayoutEffect(() => {
    if (!isOpen) {
      setStyle(undefined);
      return;
    }

    const update = () => {
      const wrap = wrapRef.current;
      const popover = popoverRef.current;
      if (!wrap || !popover) {
        return;
      }

      const anchor = wrap.getBoundingClientRect();
      const popoverRect = popover.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = popoverRect.width || popover.offsetWidth;
      const height = popoverRect.height || popover.offsetHeight;

      let top = anchor.bottom + POPOVER_GAP_PX;
      if (top + height > vh - VIEWPORT_MARGIN_PX) {
        top = Math.max(VIEWPORT_MARGIN_PX, vh - VIEWPORT_MARGIN_PX - height);
      }

      let left = anchor.left;
      if (left + width > vw - VIEWPORT_MARGIN_PX) {
        left = vw - VIEWPORT_MARGIN_PX - width;
      }
      left = Math.max(VIEWPORT_MARGIN_PX, left);

      setStyle({
        position: "fixed",
        top: Math.round(top),
        left: Math.round(left),
        right: "auto",
        bottom: "auto",
        zIndex: 10400,
      });
    };

    update();
    const raf = requestAnimationFrame(() => {
      update();
      requestAnimationFrame(update);
    });
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [isOpen, wrapRef, popoverRef]);

  return style;
}
