import { useEffect, useRef, type RefObject } from "react";

/** 浮层打开时：点击锚点与面板外则关闭（capture 阶段，与画布工具条一致） */
export function useCloseOnPointerDownOutside(
  isOpen: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  /** 额外视为「内部」的区域（如调整面板打开时当前图片在画布上的视口矩形） */
  isInsideExtra?: (event: PointerEvent) => boolean,
): void {
  const isInsideExtraRef = useRef(isInsideExtra);
  isInsideExtraRef.current = isInsideExtra;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const targetNode = event.target as Node;
      if (
        anchorRef.current?.contains(targetNode) ||
        panelRef.current?.contains(targetNode) ||
        isInsideExtraRef.current?.(event)
      ) {
        return;
      }
      onClose();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [isOpen, anchorRef, panelRef, onClose]);
}
