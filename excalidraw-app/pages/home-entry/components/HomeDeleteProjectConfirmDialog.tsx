import React, { useEffect, useRef } from "react";

import { formatProjectDisplayTitle } from "../../../lib";

type HomeDeleteProjectConfirmDialogProps = {
  open: boolean;
  projectTitle: string;
  isDeleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export const HomeDeleteProjectConfirmDialog: React.FC<
  HomeDeleteProjectConfirmDialogProps
> = ({ open, projectTitle, isDeleting = false, onCancel, onConfirm }) => {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isDeleting) {
        onCancel();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, isDeleting, onCancel]);

  if (!open) {
    return null;
  }

  const displayTitle = formatProjectDisplayTitle(projectTitle);

  return (
    <div className="home-entry-delete-dialog" role="presentation">
      <button
        type="button"
        className="home-entry-delete-dialog__backdrop"
        aria-label="关闭"
        disabled={isDeleting}
        onClick={onCancel}
      />
      <div
        className="home-entry-delete-dialog__panel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="home-entry-delete-dialog-title"
        aria-describedby="home-entry-delete-dialog-desc"
      >
        <h3
          id="home-entry-delete-dialog-title"
          className="home-entry-delete-dialog__title"
        >
          确认删除项目？
        </h3>
        <p
          id="home-entry-delete-dialog-desc"
          className="home-entry-delete-dialog__desc"
        >
          将永久删除「{displayTitle}」，此操作不可恢复。
        </p>
        <div className="home-entry-delete-dialog__actions">
          <button
            ref={cancelRef}
            type="button"
            className="home-entry-delete-dialog__btn home-entry-delete-dialog__btn--cancel"
            disabled={isDeleting}
            onClick={onCancel}
          >
            取消
          </button>
          <button
            type="button"
            className="home-entry-delete-dialog__btn home-entry-delete-dialog__btn--danger"
            disabled={isDeleting}
            onClick={onConfirm}
          >
            {isDeleting ? "删除中..." : "删除"}
          </button>
        </div>
      </div>
    </div>
  );
};
