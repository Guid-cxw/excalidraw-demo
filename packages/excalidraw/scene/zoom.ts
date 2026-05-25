import {
  ZOOM_FINE_THRESHOLD,
  ZOOM_STEP,
  ZOOM_STEP_LOW,
} from "@excalidraw/common";

import type { AppState, NormalizedZoomValue } from "../types";

/** Zoom out: 1% step at ≤10%, otherwise 10%. */
export const getZoomOutButtonStep = (zoomValue: number): number =>
  zoomValue <= ZOOM_FINE_THRESHOLD ? ZOOM_STEP_LOW : ZOOM_STEP;

/** Zoom in: 1% step below 10%; at 10% and above use 10%. */
export const getZoomInButtonStep = (zoomValue: number): number =>
  zoomValue < ZOOM_FINE_THRESHOLD ? ZOOM_STEP_LOW : ZOOM_STEP;

export const getStateForZoom = (
  {
    viewportX,
    viewportY,
    nextZoom,
  }: {
    viewportX: number;
    viewportY: number;
    nextZoom: NormalizedZoomValue;
  },
  appState: AppState,
) => {
  const appLayerX = viewportX - appState.offsetLeft;
  const appLayerY = viewportY - appState.offsetTop;

  const currentZoom = appState.zoom.value;

  // get original scroll position without zoom
  const baseScrollX = appState.scrollX + (appLayerX - appLayerX / currentZoom);
  const baseScrollY = appState.scrollY + (appLayerY - appLayerY / currentZoom);

  // get scroll offsets for target zoom level
  const zoomOffsetScrollX = -(appLayerX - appLayerX / nextZoom);
  const zoomOffsetScrollY = -(appLayerY - appLayerY / nextZoom);

  return {
    scrollX: baseScrollX + zoomOffsetScrollX,
    scrollY: baseScrollY + zoomOffsetScrollY,
    zoom: {
      value: nextZoom,
    },
  };
};
