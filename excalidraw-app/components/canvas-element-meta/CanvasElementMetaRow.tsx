import clsx from "clsx";
import React from "react";

import {
  maxWidthNameHitBeforeRotationPx,
  shouldShowCanvasElementDims,
} from "../../lib/app/canvasElementMetaRow";

import "./CanvasElementMetaRow.scss";

export type CanvasElementMetaRowProps = {
  icon: React.ReactNode;
  displayTitle: string;
  placeholder?: string;
  dimW: number;
  dimH: number;
  viewportBarWidth: number;
  editingTitle: boolean;
  draftTitle: string;
  onDraftTitleChange: (value: string) => void;
  titleInputRef: React.RefObject<HTMLInputElement | null>;
  onCommitTitle: () => void;
  onCancelTitleEdit: () => void;
  onBeginTitleEdit: () => void;
  skipBlurCommitRef: React.MutableRefObject<boolean>;
  titleAriaLabel: string;
  className?: string;
  themeDark?: boolean;
};

export const CanvasElementMetaRow: React.FC<CanvasElementMetaRowProps> = ({
  icon,
  displayTitle,
  placeholder = "双击编辑名称",
  dimW,
  dimH,
  viewportBarWidth,
  editingTitle,
  draftTitle,
  onDraftTitleChange,
  titleInputRef,
  onCommitTitle,
  onCancelTitleEdit,
  onBeginTitleEdit,
  skipBlurCommitRef,
  titleAriaLabel,
  className,
  themeDark,
}) => {
  const showDims = shouldShowCanvasElementDims(viewportBarWidth);
  const nameHitMaxPx = maxWidthNameHitBeforeRotationPx(viewportBarWidth);
  const trimmedTitle = displayTitle.trim();

  return (
    <div
      className={clsx(
        "canvas-element-meta-row",
        {
          "canvas-element-meta-row--editing-title": editingTitle,
          "canvas-element-meta-row--no-dims": !showDims,
          "theme--dark": themeDark,
        },
        className,
      )}
      style={
        {
          "--canvas-element-meta-name-hit-max": `${nameHitMaxPx}px`,
        } as React.CSSProperties
      }
    >
      <div className="canvas-element-meta-row__left">
        {editingTitle ? (
          <>
            <span className="canvas-element-meta-row__glyph">{icon}</span>
            <div className="canvas-element-meta-row__title-input-wrap">
              <input
                ref={titleInputRef}
                type="text"
                className="canvas-element-meta-row__title-input"
                value={draftTitle}
                aria-label={titleAriaLabel}
                onChange={(e) => onDraftTitleChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onCommitTitle();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    onCancelTitleEdit();
                  }
                }}
                onBlur={() => {
                  if (skipBlurCommitRef.current) {
                    skipBlurCommitRef.current = false;
                    return;
                  }
                  onCommitTitle();
                }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
              />
            </div>
          </>
        ) : (
          <div
            className="canvas-element-meta-row__name-hit"
            onDoubleClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onBeginTitleEdit();
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="canvas-element-meta-row__glyph">{icon}</span>
            <span
              className={clsx("canvas-element-meta-row__title", {
                "canvas-element-meta-row__title--placeholder": !trimmedTitle,
              })}
            >
              {trimmedTitle || placeholder}
            </span>
          </div>
        )}
      </div>
      {showDims && !editingTitle ? (
        <span className="canvas-element-meta-row__dims">
          {dimW} × {dimH}
        </span>
      ) : null}
    </div>
  );
};
