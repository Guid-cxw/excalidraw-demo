import { ToolButton } from "@excalidraw/excalidraw/components/ToolButton";
import React from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { CanvasMdTextIcon } from "../icons";
import { insertCanvasMdBlock } from "../../lib";

export const CanvasMdToolbarButton: React.FC<{
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}> = ({ excalidrawAPI }) => {
  return (
    <ToolButton
      type="button"
      className="Shape"
      icon={<CanvasMdTextIcon />}
      title="MD 文本"
      aria-label="MD 文本"
      data-testid="toolbar-canvas-md"
      onClick={() => {
        if (excalidrawAPI && !excalidrawAPI.isDestroyed) {
          insertCanvasMdBlock(excalidrawAPI);
        }
      }}
    />
  );
};
