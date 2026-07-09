import { KEYS } from "@excalidraw/common";
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App";
import { ImageIcon } from "@excalidraw/excalidraw/components/icons";
import "@excalidraw/excalidraw/components/ShapesToolbarFlyout.scss";
import { TOOLBAR_HOVER_FLYOUT_SIDE_OFFSET } from "@excalidraw/excalidraw/components/ShapesToolbarFlyout";
import { ToolButton } from "@excalidraw/excalidraw/components/ToolButton";
import { dismissInstantTooltip } from "@excalidraw/excalidraw/components/Tooltip";
import { useAppStateValue } from "@excalidraw/excalidraw/hooks/useAppStateValue";
import { usePreferToolbarTapFlyout } from "@excalidraw/excalidraw/hooks/usePreferToolbarTapFlyout";
import { useDismissTapFlyoutOnOutsidePointerDown } from "@excalidraw/excalidraw/hooks/useDismissTapFlyoutOnOutsidePointerDown";
import { HoverCard } from "radix-ui";
import React, { useCallback, useEffect, useRef, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { CanvasMediaUploadIcon, CanvasVideoUploadIcon } from "../icons";
import {
  CANVAS_VIDEO_FILE_INPUT_ACCEPT,
  insertCanvasVideoFromUploadSafe,
} from "../../lib";

type MediaKind = "image" | "video";

const HOVER_CLOSE_DELAY_MS = 120;

const MEDIA_ENTRIES: readonly {
  kind: MediaKind;
  icon: React.ReactNode;
  label: string;
  testId: string;
  keyBindingLabel?: string;
}[] = [
  {
    kind: "image",
    icon: ImageIcon,
    label: "上传图片",
    testId: "toolbar-image",
    keyBindingLabel: KEYS["9"],
  },
  {
    kind: "video",
    icon: <CanvasVideoUploadIcon />,
    label: "上传视频",
    testId: "toolbar-canvas-video",
  },
];

export const CanvasMediaToolbarFlyout: React.FC<{
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}> = ({ excalidrawAPI }) => {
  const { container } = useExcalidrawContainer();
  const preferTapFlyout = usePreferToolbarTapFlyout();
  const activeToolType = useAppStateValue("activeTool").type;
  const videoInputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [videoBusy, setVideoBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(
    () => () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    },
    [],
  );

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = undefined;
    }
  }, []);

  const hoverZoneProps = preferTapFlyout
    ? {}
    : {
        onPointerEnter: () => {
          dismissInstantTooltip();
          clearCloseTimer();
          setOpen(true);
        },
        onPointerLeave: () => {
          clearCloseTimer();
          closeTimerRef.current = setTimeout(() => {
            setOpen(false);
            closeTimerRef.current = undefined;
          }, HOVER_CLOSE_DELAY_MS);
        },
      };

  const toggleFlyout = useCallback(() => {
    setOpen((isOpen) => !isOpen);
  }, []);

  const closeFlyout = useCallback(() => {
    setOpen(false);
  }, []);

  useDismissTapFlyoutOnOutsidePointerDown({
    enabled: preferTapFlyout,
    isOpen: open,
    onClose: closeFlyout,
    triggerRef,
    contentSelector: ".ShapesToolbarFlyout-content",
  });

  const insertImage = useCallback(() => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
      return;
    }
    excalidrawAPI.setActiveTool({ type: "image" });
  }, [excalidrawAPI]);

  const openVideoPicker = useCallback(() => {
    if (videoBusy) {
      return;
    }
    videoInputRef.current?.click();
  }, [videoBusy]);

  const onMediaEntryClick = useCallback(
    (kind: MediaKind) => {
      if (kind === "image") {
        insertImage();
      } else {
        openVideoPicker();
      }
      if (preferTapFlyout) {
        closeFlyout();
      }
    },
    [insertImage, openVideoPicker, preferTapFlyout, closeFlyout],
  );

  const handleVideoFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file || !excalidrawAPI || excalidrawAPI.isDestroyed) {
        return;
      }

      setVideoBusy(true);
      try {
        await insertCanvasVideoFromUploadSafe(excalidrawAPI, file);
      } finally {
        setVideoBusy(false);
      }
    },
    [excalidrawAPI],
  );

  return (
    <>
      <input
        ref={videoInputRef}
        type="file"
        accept={CANVAS_VIDEO_FILE_INPUT_ACCEPT}
        hidden
        aria-hidden
        tabIndex={-1}
        onChange={(event) => void handleVideoFileChange(event)}
      />
      <HoverCard.Root
        open={open}
        onOpenChange={preferTapFlyout ? setOpen : undefined}
        openDelay={0}
        closeDelay={0}
      >
        <HoverCard.Trigger asChild>
          <div
            ref={triggerRef}
            className="ShapesToolbarFlyout__trigger-wrap"
            {...hoverZoneProps}
            onClick={
              preferTapFlyout
                ? (event) => {
                    event.stopPropagation();
                    toggleFlyout();
                  }
                : undefined
            }
          >
            <div
              className="ToolIcon ToolIcon_type_button ToolIcon_size_medium ToolIcon_type_button--show Shape"
              aria-label="插入图片或视频"
              data-testid="toolbar-canvas-media"
            >
              <div className="ToolIcon__icon" aria-hidden="true">
                <CanvasMediaUploadIcon />
              </div>
            </div>
          </div>
        </HoverCard.Trigger>
        <HoverCard.Portal container={container ?? undefined}>
          <HoverCard.Content
            className="ShapesToolbarFlyout-content"
            side="bottom"
            align="center"
            sideOffset={TOOLBAR_HOVER_FLYOUT_SIDE_OFFSET}
            collisionPadding={8}
            collisionBoundary={container ?? undefined}
            {...hoverZoneProps}
          >
            <div className="ShapesToolbarFlyout__section">
              <div className="ShapesToolbarFlyout__heading">媒体</div>
              <div className="ShapesToolbarFlyout__row ShapesToolbarFlyout__row--column">
                {MEDIA_ENTRIES.map((entry) => (
                  <ToolButton
                    key={entry.kind}
                    type="button"
                    className="Shape"
                    icon={entry.icon}
                    title={entry.label}
                    tooltipPosition="right"
                    keyBindingLabel={entry.keyBindingLabel}
                    aria-label={entry.label}
                    data-testid={entry.testId}
                    selected={
                      entry.kind === "image" && activeToolType === "image"
                    }
                    disabled={entry.kind === "video" && videoBusy}
                    onClick={() => onMediaEntryClick(entry.kind)}
                  />
                ))}
              </div>
            </div>
          </HoverCard.Content>
        </HoverCard.Portal>
      </HoverCard.Root>
    </>
  );
};
