import { canvasSearchHandlersAtom } from "@excalidraw/excalidraw/components/SearchMenu";
import { useSetAtom } from "@excalidraw/excalidraw/editor-jotai";
import { useLayoutEffect } from "react";

import { getCanvasMediaSearchMatches } from "../lib/app/canvasSearchMedia";
import { scrollCanvasSearchMatchIntoView } from "../lib/app/canvasSearchScroll";

const CANVAS_SEARCH_HANDLERS = {
  getExtraMatches: getCanvasMediaSearchMatches,
  scrollWholeElementMatch: scrollCanvasSearchMatchIntoView,
} as const;

export const CanvasSearchMediaProvider = () => {
  const setCanvasSearchHandlers = useSetAtom(canvasSearchHandlersAtom);

  useLayoutEffect(() => {
    setCanvasSearchHandlers(CANVAS_SEARCH_HANDLERS);
    return () => {
      setCanvasSearchHandlers(null);
    };
  }, [setCanvasSearchHandlers]);

  return null;
};
