import type { ModelPreferenceTab } from "../app/hbTemplateDictionaries";

export type ChatTurnModelMeta = {
  mediaType: ModelPreferenceTab;
  skillsType?: number | null;
  size?: string | null;
  resolution?: string | null;
  durationSeconds?: number | null;
};

function formatDurationSecondsLabel(
  durationSeconds: number | null | undefined,
): string | null {
  if (durationSeconds == null || !Number.isFinite(durationSeconds)) {
    return null;
  }
  const seconds = Math.max(0, Math.round(durationSeconds));
  return `${seconds}秒`;
}

export function shouldShowChatTurnModelMeta(
  meta: ChatTurnModelMeta | null | undefined,
): boolean {
  if (!meta || meta.skillsType === 3) {
    return false;
  }
  return formatChatTurnModelMetaParts(meta).length > 0;
}

export function formatChatTurnModelMetaParts(
  meta: ChatTurnModelMeta,
): string[] {
  const parts: string[] = [];
  const size = meta.size?.trim();
  const resolution = meta.resolution?.trim();

  if (resolution) {
    parts.push(resolution);
  }
  if (size) {
    parts.push(size);
  }
  if (meta.mediaType === "video") {
    const durationLabel = formatDurationSecondsLabel(meta.durationSeconds);
    if (durationLabel) {
      parts.push(durationLabel);
    }
  }

  return parts;
}
