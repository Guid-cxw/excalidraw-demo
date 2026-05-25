import { useLayoutEffect, useState, type RefObject } from "react";

import { useCloseOnPointerDownOutside } from "./useCloseOnPointerDownOutside";

type MenuPositionBox = { left: number; top: number };

const MENU_OFFSET_BELOW_ANCHOR_PX = 6;

/** 设计助手画布图片条：档位 / 格式下拉（锚点下方居中 + 点击外侧关闭，与「放大」条一致） */
export function useFlowMenuBelowAnchor(
  isMenuOpen: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  menuRef: RefObject<HTMLElement | null>,
  onRequestClose: () => void,
  layoutDeps: readonly unknown[],
): {
  menuBox: MenuPositionBox | null;
} {
  const [menuBox, setMenuBox] = useState<MenuPositionBox | null>(null);
  const layoutDepsKey = JSON.stringify(layoutDeps);

  useLayoutEffect(() => {
    if (!isMenuOpen) {
      return;
    }
    const updateMenuPosition = () => {
      const anchorElement = anchorRef.current;
      if (!anchorElement) {
        return;
      }
      const anchorRect = anchorElement.getBoundingClientRect();
      setMenuBox({
        left: Math.round(anchorRect.left + anchorRect.width / 2),
        top: Math.round(anchorRect.bottom + MENU_OFFSET_BELOW_ANCHOR_PX),
      });
    };
    updateMenuPosition();
    window.addEventListener("scroll", updateMenuPosition, true);
    window.addEventListener("resize", updateMenuPosition);
    return () => {
      window.removeEventListener("scroll", updateMenuPosition, true);
      window.removeEventListener("resize", updateMenuPosition);
    };
  }, [isMenuOpen, anchorRef, layoutDepsKey]);

  useLayoutEffect(() => {
    if (!isMenuOpen) {
      setMenuBox(null);
    }
  }, [isMenuOpen]);

  useCloseOnPointerDownOutside(isMenuOpen, anchorRef, menuRef, onRequestClose);

  return { menuBox };
}
