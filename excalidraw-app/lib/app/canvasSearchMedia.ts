import { isDesignAssistantEmbeddableVideoElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { AppClassProperties } from "@excalidraw/excalidraw/types";
import {
  escapeCanvasSearchSpecialCharacters,
  getMatchPreview,
  type SearchMatchItem,
  type SearchQuery,
} from "@excalidraw/excalidraw/components/SearchMenu";

import {
  isDesignAssistantEphemeralCanvasElement,
  readDesignAssistantImageMark,
} from "./designAssistantCanvasImage";
import { getCanvasMediaDisplayName } from "../design-assistant/canvasComposerImageRef";

function isSearchableCanvasImage(element: ExcalidrawElement): boolean {
  if (element.type !== "image" || element.isDeleted) {
    return false;
  }
  if (!readDesignAssistantImageMark(element.customData)) {
    return false;
  }
  return !isDesignAssistantEphemeralCanvasElement(element);
}

function resolveCanvasMediaKind(
  element: ExcalidrawElement,
): "image" | "video" | null {
  if (isSearchableCanvasImage(element)) {
    return "image";
  }
  if (isDesignAssistantEmbeddableVideoElement(element)) {
    return "video";
  }
  return null;
}

export function getCanvasMediaSearchMatches(
  searchQuery: SearchQuery,
  app: AppClassProperties,
): SearchMatchItem[] {
  if (!searchQuery) {
    return [];
  }

  const regex = new RegExp(
    escapeCanvasSearchSpecialCharacters(searchQuery),
    "gi",
  );
  const matches: SearchMatchItem[] = [];

  for (const element of app.scene.getNonDeletedElements()) {
    const kind = resolveCanvasMediaKind(element);
    if (!kind) {
      continue;
    }

    const name = getCanvasMediaDisplayName(
      readDesignAssistantImageMark(element.customData)?.title,
      kind,
    );
    let match: RegExpExecArray | null = null;
    regex.lastIndex = 0;

    while ((match = regex.exec(name)) !== null) {
      matches.push({
        element,
        kind,
        searchQuery,
        index: match.index,
        preview: getMatchPreview(name, match.index, searchQuery),
        matchedLines: [],
        focusWholeElement: true,
      });
    }
  }

  matches.sort((a, b) => a.element.y - b.element.y);
  return matches;
}
