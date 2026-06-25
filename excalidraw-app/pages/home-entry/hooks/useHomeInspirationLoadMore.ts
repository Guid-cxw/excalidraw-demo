import { useEffect, useRef } from "react";

import { useAtomValue } from "../../../app-jotai";

import {
  inspirationItemsCategoryLoadingAtom,
  inspirationItemsErrorAtom,
  inspirationItemsHasMoreAtom,
  inspirationItemsLoadingAtom,
  inspirationItemsLoadingMoreAtom,
  loadMoreHomeInspirationItems,
} from "../../../lib";

export const useHomeInspirationLoadMore = (enabled: boolean) => {
  const loading = useAtomValue(inspirationItemsLoadingAtom);
  const categoryLoading = useAtomValue(inspirationItemsCategoryLoadingAtom);
  const loadingMore = useAtomValue(inspirationItemsLoadingMoreAtom);
  const hasMore = useAtomValue(inspirationItemsHasMoreAtom);
  const error = useAtomValue(inspirationItemsErrorAtom);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<() => void>(() => {});

  loadMoreRef.current = () => {
    void loadMoreHomeInspirationItems();
  };

  useEffect(() => {
    if (
      !enabled ||
      loading ||
      categoryLoading ||
      error ||
      !hasMore ||
      loadingMore
    ) {
      return;
    }

    const sentinel = sentinelRef.current;
    if (!sentinel) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreRef.current();
        }
      },
      { root: null, rootMargin: "240px", threshold: 0 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [categoryLoading, enabled, error, hasMore, loading, loadingMore]);

  return {
    hasMore,
    loadingMore,
    sentinelRef,
  };
};
