import React from "react";

import {
  formatProjectDisplayTitle,
  formatProjectUpdatedAtLabel,
  onActionKeyDown,
} from "../../../lib";

import { HomeProjectDeleteIcon } from "../../../components/icons";

import type { ProjectMeta } from "../../../lib";

type HomeProjectCardProps = {
  project: ProjectMeta;
  thumbBroken: boolean;
  onOpen: () => void;
  onDeleteRequest: (
    event: React.MouseEvent<HTMLButtonElement>,
    project: ProjectMeta,
  ) => void;
  onThumbError: () => void;
};

export const HomeProjectCard: React.FC<HomeProjectCardProps> = ({
  project,
  thumbBroken,
  onOpen,
  onDeleteRequest,
  onThumbError,
}) => (
  <div
    role="button"
    tabIndex={0}
    className="home-entry-projects__card"
    onClick={onOpen}
    onKeyDown={(e) => onActionKeyDown(e, onOpen)}
  >
    <div className="home-entry-projects__thumb">
      {project.thumbnailDataUrl && !thumbBroken ? (
        <img src={project.thumbnailDataUrl} alt="" onError={onThumbError} />
      ) : (
        <div className="home-entry-projects__thumb-grid" aria-hidden>
          <span />
          <span />
          <span />
          <span />
        </div>
      )}
      <button
        type="button"
        className="home-entry-projects__more"
        aria-label="删除项目"
        onClick={(e) => onDeleteRequest(e, project)}
      >
        <HomeProjectDeleteIcon />
      </button>
    </div>
    <div className="home-entry-projects__meta">
      <p className="home-entry-projects__name">
        {formatProjectDisplayTitle(project.title)}
      </p>
      <p className="home-entry-projects__date">
        {formatProjectUpdatedAtLabel(project.updatedAt)}
      </p>
    </div>
  </div>
);
