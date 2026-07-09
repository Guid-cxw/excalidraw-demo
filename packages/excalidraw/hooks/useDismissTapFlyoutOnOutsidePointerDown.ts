import { useEffect, type RefObject } from "react";

/**
 * H5 / 触控下关闭工具栏 tap flyout。
 * Radix DismissableLayer 对 touch 会等到 click 才触发 outside；
 * 画布侧 preventDefault 会吞掉 click，因此需在 pointerdown 捕获阶段关闭。
 */
export const useDismissTapFlyoutOnOutsidePointerDown = ({
  enabled,
  isOpen,
  onClose,
  triggerRef,
  contentSelector,
}: {
  enabled: boolean;
  isOpen: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
  contentSelector?: string;
}): void => {
  useEffect(() => {
    if (!enabled || !isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (triggerRef.current?.contains(target)) {
        return;
      }
      if (
        contentSelector &&
        target instanceof Element &&
        target.closest(contentSelector)
      ) {
        return;
      }
      onClose();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [contentSelector, enabled, isOpen, onClose, triggerRef]);
};
