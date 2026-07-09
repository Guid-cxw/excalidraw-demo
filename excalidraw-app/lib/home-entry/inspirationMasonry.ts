/** 根据灵感区容器实际宽度计算列数（非视口，避免误判） */
export const getInspirationColumnCount = (containerWidth: number): number => {
  if (containerWidth < 1) {
    return 5;
  }
  if (containerWidth < 640) {
    return 2;
  }
  if (containerWidth < 960) {
    return 3;
  }
  if (containerWidth < 1200) {
    return 4;
  }
  return 5;
};

/** 按列轮询分配，形成瀑布流（避免 CSS column-count 宽度塌缩） */
export const distributeInspirationItems = <T>(
  items: readonly T[],
  columnCount: number,
): T[][] => {
  const count = Math.max(1, columnCount);
  const columns: T[][] = Array.from({ length: count }, () => []);
  items.forEach((item, index) => {
    columns[index % count]!.push(item);
  });
  return columns;
};
