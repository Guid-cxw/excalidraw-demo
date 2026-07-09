import { sceneCoordsToViewportCoords } from "@excalidraw/common";

import type { AppState } from "@excalidraw/excalidraw/types";

/** 视口坐标下的轴对齐矩形（与 `imageMask*` / 遮罩几何一致） */
export type ViewportRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * 场景轴对齐包围盒四角 → 视口轴对齐包围矩形。
 * 用于旋转图元等：场景 AABB 在视口中可能为斜四边形，须取四角 min/max。
 */
export function viewportAxisAlignedBoundsFromSceneAabb(
  appState: AppState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): ViewportRect {
  const tl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y1 }, appState);
  const tr = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y1 }, appState);
  const bl = sceneCoordsToViewportCoords({ sceneX: x1, sceneY: y2 }, appState);
  const br = sceneCoordsToViewportCoords({ sceneX: x2, sceneY: y2 }, appState);

  let left = tl.x;
  let top = tl.y;
  let right = tl.x;
  let bottom = tl.y;

  for (const { x, y } of [tr, bl, br]) {
    if (x < left) {
      left = x;
    }
    if (x > right) {
      right = x;
    }
    if (y < top) {
      top = y;
    }
    if (y > bottom) {
      bottom = y;
    }
  }

  return {
    left,
    top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
  };
}

export function isPointerInViewportRect(
  clientX: number,
  clientY: number,
  rect: ViewportRect,
): boolean {
  return (
    clientX >= rect.left &&
    clientX <= rect.left + rect.width &&
    clientY >= rect.top &&
    clientY <= rect.top + rect.height
  );
}
