import { useEffect, type RefObject } from "react";

/** 浮层打开时：点击锚点与面板外则关闭（capture 阶段，与画布工具条一致） */
export function useCloseOnPointerDownOutside(
  isOpen: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const targetNode = event.target as Node;
      if (
        anchorRef.current?.contains(targetNode) ||
        panelRef.current?.contains(targetNode)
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
