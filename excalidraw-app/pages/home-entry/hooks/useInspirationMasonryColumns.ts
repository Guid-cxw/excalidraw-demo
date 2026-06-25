import { useLayoutEffect, useMemo, useRef, useState } from "react";

import {
  distributeInspirationItems,
  getInspirationColumnCount,
} from "../../../lib";

export const useInspirationMasonryColumns = <T>(items: readonly T[]) => {
  const gridRef = useRef<HTMLDivElement>(null);
  const [columnCount, setColumnCount] = useState(5);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) {
      return;
    }

    const shell = grid.closest(".home-entry__shell");
    const observeTarget = shell instanceof HTMLElement ? shell : grid;

    const measure = () => {
      setColumnCount(getInspirationColumnCount(observeTarget.clientWidth));
    };

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(observeTarget);

    return () => observer.disconnect();
  }, []);

  const columns = useMemo(
    () => distributeInspirationItems(items, columnCount),
    [items, columnCount],
  );

  return { gridRef, columns };
};
