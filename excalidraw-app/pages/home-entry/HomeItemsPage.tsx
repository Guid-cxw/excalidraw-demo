import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  clearHomePendingPrompt,
  deleteProject,
  openHbProjectOnHomeEntry,
  showAppToast,
} from "../../lib";

import { useCreateHbProject } from "./hooks/useCreateHbProject";
import { useHomeItemsProjects } from "./hooks/useHomeItemsProjects";

import { HomeDeleteProjectConfirmDialog } from "./components/HomeDeleteProjectConfirmDialog";
import { HomeEntryLayout } from "./HomeEntryLayout";
import { HomeProjectCard } from "./components/HomeProjectCard";
import { HomeItemsGridSkeleton } from "./components/HomeEntrySkeleton";

import type { ProjectMeta } from "../../lib";

export const HomeItemsPage: React.FC = () => {
  useEffect(() => {
    clearHomePendingPrompt();
  }, []);

  const navigate = useNavigate();
  const { createProject, isCreating } = useCreateHbProject();
  const {
    projects,
    loading,
    loadingMore,
    loadError,
    hasMore,
    sentinelRef,
    removeProject,
  } = useHomeItemsProjects();
  const [deleteTarget, setDeleteTarget] = useState<ProjectMeta | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [brokenThumbIds, setBrokenThumbIds] = useState<Set<string>>(
    () => new Set(),
  );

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
        removeProject(deleteTarget.id);
        setBrokenThumbIds((prev) => {
          const next = new Set(prev);
          next.delete(deleteTarget.id);
          return next;
        });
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

  return (
    <HomeEntryLayout compactTop>
      <section className="home-entry-section home-entry-section--items">
        <div className="home-entry-section__header">
          <h1 className="home-entry-section__title">项目</h1>
        </div>

        {loadError ? (
          <p className="home-entry-projects__status">{loadError}</p>
        ) : null}

        <div className="home-entry-projects home-entry-projects--page">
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

          {loading ? (
            <HomeItemsGridSkeleton />
          ) : (
            projects.map((project) => (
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
            ))
          )}
        </div>

        {!loading && hasMore ? (
          <div
            ref={sentinelRef}
            className="home-entry-items__load-more"
            aria-hidden
          />
        ) : null}

        {!loading && loadingMore ? (
          <p className="home-entry-items__load-more-status" aria-live="polite">
            加载更多…
          </p>
        ) : null}
      </section>

      <HomeDeleteProjectConfirmDialog
        open={deleteTarget != null}
        projectTitle={deleteTarget?.title ?? ""}
        isDeleting={isDeleting}
        onCancel={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
      />
    </HomeEntryLayout>
  );
};
