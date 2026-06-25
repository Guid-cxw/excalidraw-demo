import { ToolButton } from "@excalidraw/excalidraw/components/ToolButton";
import React from "react";

import type { ModelPreferenceTab } from "../../lib/app/hbTemplateDictionaries";

import { CanvasAiGenerateImageIcon, CanvasAiGenerateVideoIcon } from "../icons";

const ENTRIES: readonly {
  type: ModelPreferenceTab;
  icon: React.ReactNode;
  label: string;
  testId: string;
}[] = [
  {
    type: "image",
    icon: <CanvasAiGenerateImageIcon />,
    label: "图像生成器",
    testId: "toolbar-ai-generate-image",
  },
  {
    type: "video",
    icon: <CanvasAiGenerateVideoIcon />,
    label: "视频生成器",
    testId: "toolbar-ai-generate-video",
  },
];

export const CanvasAiGenerateToolbarButtons: React.FC<{
  onSelectMediaType: (type: ModelPreferenceTab) => void;
}> = ({ onSelectMediaType }) => (
  <>
    {ENTRIES.map((entry) => (
      <ToolButton
        key={entry.type}
        type="button"
        className="Shape"
        icon={entry.icon}
        title={entry.label}
        aria-label={entry.label}
        data-testid={entry.testId}
        onClick={() => onSelectMediaType(entry.type)}
      />
    ))}
  </>
);
