import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  deleteProject,
  APP_USER_SESSION_CHANGED_EVENT,
  HOME_ENTRY_ROUTES,
  isAppUserLoggedIn,
  listRecentProjects,
  listRecentProjectsFromCache,
  openHbProjectOnHomeEntry,
  RECENT_PROJECTS_DISPLAY_LIMIT,
  showAppToast,
} from "../../../lib";

import { useCreateHbProject } from "../hooks/useCreateHbProject";

import { HomeDeleteProjectConfirmDialog } from "./HomeDeleteProjectConfirmDialog";
import { HomeProjectsSkeleton } from "./HomeEntrySkeleton";
import { HomeProjectCard } from "./HomeProjectCard";

import type { ProjectMeta } from "../../../lib";

export const HomeRecentProjects: React.FC = () => {
  const navigate = useNavigate();
  const { createProject, isCreating } = useCreateHbProject();
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [projectTotal, setProjectTotal] = useState(0);
  const [loading, setLoading] = useState(() => isAppUserLoggedIn());
  const [deleteTarget, setDeleteTarget] = useState<ProjectMeta | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [brokenThumbIds, setBrokenThumbIds] = useState<Set<string>>(
    () => new Set(),
  );

  const loadProjects = React.useCallback(
    async (opts?: { fromCache?: boolean }) => {
      if (opts?.fromCache) {
        const list = await listRecentProjectsFromCache(
          RECENT_PROJECTS_DISPLAY_LIMIT,
        );
        setProjects(list);
        setBrokenThumbIds(new Set());
        return list;
      }
      const { projects: list, total } = await listRecentProjects(
        RECENT_PROJECTS_DISPLAY_LIMIT,
      );
      setProjects(list);
      setProjectTotal(total);
      setBrokenThumbIds(new Set());
      return list;
    },
    [],
  );

  useEffect(() => {
    if (!isAppUserLoggedIn()) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const list = await loadProjects();
        if (
          !cancelled &&
          Array.isArray(list) &&
          list.some((p) => !p.thumbnailDataUrl)
        ) {
          window.setTimeout(() => {
            if (!cancelled) {
              void loadProjects({ fromCache: true }).then((next) => {
                if (cancelled) {
                  return;
                }
                const byId = new Map(next.map((p) => [p.id, p] as const));
                setProjects((prev) => prev.map((p) => byId.get(p.id) ?? p));
              });
            }
          }, 2500);
        }
      } catch (error) {
        console.error(error);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadProjects]);

  useEffect(() => {
    const onSessionChanged = () => {
      if (!isAppUserLoggedIn()) {
        return;
      }
      setLoading(true);
      void loadProjects().finally(() => setLoading(false));
    };
    window.addEventListener(APP_USER_SESSION_CHANGED_EVENT, onSessionChanged);
    return () => {
      window.removeEventListener(
        APP_USER_SESSION_CHANGED_EVENT,
        onSessionChanged,
      );
    };
  }, [loadProjects]);

  const handleDeleteRequest = (
    event: React.MouseEvent<HTMLButtonElement>,
    project: ProjectMeta,
  ) => {
    event.stopPropagation();
    setDeleteTarget(project);
  };

  const handleDeleteCancel = () => {
    if (isDeleting) {
      return;
    }
    setDeleteTarget(null);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || isDeleting) {
      return;
    }
    setIsDeleting(true);
    try {
      const ok = await deleteProject(deleteTarget.id);
      if (ok) {
        setProjects((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        setProjectTotal((prev) => Math.max(0, prev - 1));
        setDeleteTarget(null);
      }
    } catch (error) {
      console.error(error);
      const message =
        error instanceof Error ? error.message : "删除项目失败，请稍后重试";
      showAppToast(message, "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const showViewAll = !loading && projectTotal > RECENT_PROJECTS_DISPLAY_LIMIT;

  if (loading) {
    return (
      <section className="home-entry-section">
        <div className="home-entry-section__header">
          <h2 className="home-entry-section__title">最近项目</h2>
        </div>
        <div className="home-entry-projects">
          <button
            type="button"
            className="home-entry-projects__card home-entry-projects__card--new"
            disabled={isCreating}
            onClick={() => void createProject()}
          >
            <span className="home-entry-projects__plus" aria-hidden>
              +
            </span>
            <span>新建项目</span>
          </button>
          <div className="home-entry-projects__scroll">
            <HomeProjectsSkeleton />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="home-entry-section">
      <div className="home-entry-section__header">
        <h2 className="home-entry-section__title">最近项目</h2>
        {showViewAll ? (
          <button
            type="button"
            className="home-entry-section__link"
            onClick={() => navigate(HOME_ENTRY_ROUTES.items)}
          >
            查看全部 &gt;
          </button>
        ) : null}
      </div>
      <div className="home-entry-projects">
        <button
          type="button"
          className="home-entry-projects__card home-entry-projects__card--new"
          disabled={isCreating}
          onClick={() => void createProject()}
        >
          <span className="home-entry-projects__plus" aria-hidden>
            +
          </span>
          <span>新建项目</span>
        </button>
        <div className="home-entry-projects__scroll">
          {projects.map((project) => (
            <HomeProjectCard
              key={project.id}
              project={project}
              thumbBroken={brokenThumbIds.has(project.id)}
              onOpen={() => openHbProjectOnHomeEntry(navigate, project.id)}
              onDeleteRequest={handleDeleteRequest}
              onThumbError={() => {
                setBrokenThumbIds((prev) => {
                  const next = new Set(prev);
                  next.add(project.id);
                  return next;
                });
              }}
            />
          ))}
        </div>
      </div>

      <HomeDeleteProjectConfirmDialog
        open={deleteTarget != null}
        projectTitle={deleteTarget?.title ?? ""}
        isDeleting={isDeleting}
        onCancel={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
      />
    </section>
  );
};
