import {
  formatChatTurnModelMetaParts,
  shouldShowChatTurnModelMeta,
} from "../../../lib/design-assistant/chatTurnModelMeta";
import { ModelMetaEyeIcon } from "../../icons";

import type { ChatTurnModelMeta } from "../../../lib/design-assistant/chatTurnModelMeta";

export function AssistantModelMeta({
  modelLabel,
  modelMeta,
}: {
  modelLabel: string;
  modelMeta?: ChatTurnModelMeta;
}) {
  const parts =
    modelMeta && shouldShowChatTurnModelMeta(modelMeta)
      ? formatChatTurnModelMetaParts(modelMeta)
      : [];

  return (
    <div className="design-assistant__assistant-model">
      <ModelMetaEyeIcon />
      <span className="design-assistant__assistant-model-label">
        {modelLabel}
      </span>
      {parts.map((part, index) => (
        <span
          key={part}
          aria-label={part}
          className={
            index === 0
              ? "design-assistant__assistant-model-meta design-assistant__assistant-model-meta--first"
              : "design-assistant__assistant-model-meta"
          }
        >
          {part}
        </span>
      ))}
    </div>
  );
}
