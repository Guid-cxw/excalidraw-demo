import { useCallback, useEffect, useRef, useState } from "react";

import {
  fetchHbUserBillingInfoList,
  formatV1RequestError,
} from "../../../api/v1";
import { showAppToast } from "../../../lib/app/appToast";
import {
  appendUniqueCreditsDetailRecords,
  CREDITS_DETAIL_PAGE_SIZE,
  creditsDetailFilterToChangeType,
  mapHbUserBillingInfoListToCreditsDetailRecords,
} from "../../../lib";

import type { CreditsDetailFilter, CreditsDetailRecord } from "../../../lib";

export const useHomeCreditsDetailList = (
  enabled: boolean,
  filter: CreditsDetailFilter,
) => {
  const [records, setRecords] = useState<CreditsDetailRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const bodyRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadedPageRef = useRef(0);
  const loadMoreInflightRef = useRef(false);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const loadMoreRef = useRef<() => void>(() => {});
  const filterRef = useRef(filter);

  filterRef.current = filter;

  const hasMore = records.length < total;

  const abortAndClear = useCallback(() => {
    fetchAbortRef.current?.abort();
    fetchAbortRef.current = null;
    loadMoreInflightRef.current = false;
    loadedPageRef.current = 0;
    setRecords([]);
    setTotal(0);
    setLoading(false);
    setLoadingMore(false);
  }, []);

  const fetchPage = useCallback(
    async (nextPage: number, mode: "replace" | "append") => {
      if (loadMoreInflightRef.current) {
        return;
      }

      fetchAbortRef.current?.abort();
      const controller = new AbortController();
      fetchAbortRef.current = controller;
      const requestFilter = filterRef.current;

      loadMoreInflightRef.current = true;
      setLoading(mode === "replace");
      setLoadingMore(mode === "append");

      try {
        const data = await fetchHbUserBillingInfoList(
          {
            page: nextPage,
            pageSize: CREDITS_DETAIL_PAGE_SIZE,
            change_type: creditsDetailFilterToChangeType(requestFilter),
          },
          { signal: controller.signal },
        );
        if (controller.signal.aborted || requestFilter !== filterRef.current) {
          return;
        }

        const mapped = mapHbUserBillingInfoListToCreditsDetailRecords(
          data.list ?? [],
        );
        setTotal(data.total ?? 0);
        loadedPageRef.current = data.page ?? nextPage;
        setRecords((prev) =>
          mode === "append"
            ? appendUniqueCreditsDetailRecords(prev, mapped)
            : mapped,
        );
      } catch (error) {
        if (controller.signal.aborted || requestFilter !== filterRef.current) {
          return;
        }
        showAppToast(
          formatV1RequestError(error, "积分明细加载失败，请稍后重试"),
          "error",
        );
        if (mode === "replace") {
          setRecords([]);
          setTotal(0);
          loadedPageRef.current = 0;
        }
      } finally {
        if (!controller.signal.aborted && requestFilter === filterRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
        loadMoreInflightRef.current = false;
      }
    },
    [],
  );

  const reloadFromFirstPage = useCallback(() => {
    fetchAbortRef.current?.abort();
    fetchAbortRef.current = null;
    loadMoreInflightRef.current = false;
    loadedPageRef.current = 0;
    setRecords([]);
    setTotal(0);
    setLoadingMore(false);
    void fetchPage(1, "replace");
  }, [fetchPage]);

  const loadMore = useCallback(() => {
    if (
      loadMoreInflightRef.current ||
      loading ||
      loadingMore ||
      records.length >= total ||
      loadedPageRef.current < 1
    ) {
      return;
    }
    void fetchPage(loadedPageRef.current + 1, "append");
  }, [fetchPage, loading, loadingMore, records.length, total]);

  loadMoreRef.current = loadMore;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    reloadFromFirstPage();
  }, [enabled, filter, reloadFromFirstPage]);

  useEffect(() => {
    if (!enabled || loading || loadingMore || !hasMore) {
      return;
    }

    const root = bodyRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreRef.current();
        }
      },
      { root, rootMargin: "96px", threshold: 0 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [enabled, hasMore, loading, loadingMore, records.length]);

  return {
    records,
    loading,
    loadingMore,
    hasMore,
    bodyRef,
    sentinelRef,
    abortAndClear,
  };
};
