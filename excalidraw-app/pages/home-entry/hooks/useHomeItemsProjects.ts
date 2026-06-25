import { useCallback, useEffect, useRef, useState } from "react";

import {
  APP_USER_SESSION_CHANGED_EVENT,
  isAppUserLoggedIn,
  listProjectsPage,
} from "../../../lib";

import type { ProjectMeta } from "../../../lib";

const PROJECTS_LOAD_ERROR = "项目列表加载失败，请稍后重试";

const appendUniqueProjects = (
  prev: ProjectMeta[],
  incoming: ProjectMeta[],
): ProjectMeta[] => {
  if (!incoming.length) {
    return prev;
  }
  const ids = new Set(prev.map((p) => p.id));
  const next = [...prev];
  for (const project of incoming) {
    if (!ids.has(project.id)) {
      ids.add(project.id);
      next.push(project);
    }
  }
  return next;
};

export const useHomeItemsProjects = () => {
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(() => isAppUserLoggedIn());
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadedPageRef = useRef(0);
  const loadMoreInflightRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<() => void>(() => {});

  const hasMore = projects.length < total;

  const loadInitialPage = useCallback(async () => {
    if (!isAppUserLoggedIn()) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const {
        projects: list,
        total: count,
        ok,
      } = await listProjectsPage({
        page: 1,
      });
      if (!ok) {
        setLoadError(PROJECTS_LOAD_ERROR);
        setProjects([]);
        setTotal(0);
        loadedPageRef.current = 0;
        return;
      }
      setProjects(list);
      setTotal(count);
      loadedPageRef.current = 1;
    } catch (error) {
      console.error(error);
      setLoadError(PROJECTS_LOAD_ERROR);
      setProjects([]);
      setTotal(0);
      loadedPageRef.current = 0;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialPage();
  }, [loadInitialPage]);

  useEffect(() => {
    const onSessionChanged = () => {
      void loadInitialPage();
    };
    window.addEventListener(APP_USER_SESSION_CHANGED_EVENT, onSessionChanged);
    return () => {
      window.removeEventListener(
        APP_USER_SESSION_CHANGED_EVENT,
        onSessionChanged,
      );
    };
  }, [loadInitialPage]);

  const loadMore = useCallback(async () => {
    if (
      loadMoreInflightRef.current ||
      loading ||
      !hasMore ||
      loadedPageRef.current < 1
    ) {
      return;
    }

    loadMoreInflightRef.current = true;
    setLoadingMore(true);
    const nextPage = loadedPageRef.current + 1;

    try {
      const {
        projects: list,
        total: count,
        ok,
      } = await listProjectsPage({
        page: nextPage,
      });
      if (!ok) {
        setLoadError(PROJECTS_LOAD_ERROR);
        return;
      }
      setProjects((prev) => appendUniqueProjects(prev, list));
      setTotal(count);
      loadedPageRef.current = nextPage;
      setLoadError(null);
    } catch (error) {
      console.error(error);
      setLoadError(PROJECTS_LOAD_ERROR);
    } finally {
      setLoadingMore(false);
      loadMoreInflightRef.current = false;
    }
  }, [hasMore, loading]);

  loadMoreRef.current = () => {
    void loadMore();
  };

  useEffect(() => {
    if (loading || loadError || !hasMore) {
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
  }, [hasMore, loadError, loading]);

  const removeProject = useCallback((projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    setTotal((count) => Math.max(0, count - 1));
  }, []);

  return {
    projects,
    total,
    loading,
    loadingMore,
    loadError,
    hasMore,
    sentinelRef,
    removeProject,
  };
};
