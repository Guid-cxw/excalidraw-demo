/** 连续两帧 rAF，等待 React 提交 DOM 后再测量/滚动 */
export function waitForNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}
