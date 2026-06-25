/** 选区在视口中的宽度小于此值时隐藏尺寸，仅展示名称 */
export const MIN_VIEWPORT_WIDTH_FOR_DIMS_PX = 120;

/** 名称/输入区右缘与选区水平中线之间保留的 px（旋转钮在中线附近，过小易误挡） */
export const LABEL_ROTATION_RESERVE_PX = 4;

/** 非编辑：整块 name-hit（含图标）右缘 ≤ 中线 − 预留 */
export function maxWidthNameHitBeforeRotationPx(barWidthPx: number): number {
  const half = barWidthPx / 2;
  return Math.max(28, half - LABEL_ROTATION_RESERVE_PX);
}

export function shouldShowCanvasElementDims(viewportBarWidthPx: number): boolean {
  return viewportBarWidthPx >= MIN_VIEWPORT_WIDTH_FOR_DIMS_PX;
}
