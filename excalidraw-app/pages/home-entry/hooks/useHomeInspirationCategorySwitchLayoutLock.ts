import { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * 切换灵感分类时锁定 scrollY 与内容区 min-height，
 * 避免下方高度变化导致上方 Hero / 最近项目区域闪动。
 */
export const useHomeInspirationCategorySwitchLayoutLock = (
  categoryLoading: boolean,
) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const scrollLockRef = useRef<number | null>(null);
  const [minHeight, setMinHeight] = useState<number | undefined>();

  const lockLayout = useCallback(() => {
    scrollLockRef.current = window.scrollY;
    const body = bodyRef.current;
    if (body) {
      setMinHeight(body.offsetHeight);
    }
  }, []);

  useLayoutEffect(() => {
    if (categoryLoading || scrollLockRef.current === null) {
      return;
    }

    const lockedScrollY = scrollLockRef.current;
    scrollLockRef.current = null;
    window.scrollTo(0, lockedScrollY);

    requestAnimationFrame(() => {
      setMinHeight(undefined);
    });
  }, [categoryLoading]);

  return { bodyRef, minHeight, lockLayout };
};
