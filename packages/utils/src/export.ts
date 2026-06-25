import { MIME_TYPES } from "@excalidraw/common";
import { getDefaultAppState } from "@excalidraw/excalidraw/appState";
import {
  copyBlobToClipboardAsPng,
  copyTextToSystemClipboard,
  copyToClipboard,
} from "@excalidraw/excalidraw/clipboard";
import { encodePngMetadata } from "@excalidraw/excalidraw/data/image";
import { serializeAsJSON } from "@excalidraw/excalidraw/data/json";
import {
  restoreAppState,
  restoreElements,
} from "@excalidraw/excalidraw/data/restore";
import {
  prepareFilesWithImageCanvasFiltersForExport,
  type PrepareBinaryFilesForExportResult,
} from "@excalidraw/excalidraw/data/imageCanvasFilters";
import {
  exportToCanvas as _exportToCanvas,
  exportToSvg as _exportToSvg,
} from "@excalidraw/excalidraw/scene/export";

import type {
  ExcalidrawElement,
  ExcalidrawFrameLikeElement,
  ExcalidrawImageElement,
  NonDeleted,
} from "@excalidraw/element/types";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";

export { MIME_TYPES };

type ExportOpts = {
  elements: readonly NonDeleted<ExcalidrawElement>[];
  appState?: Partial<Omit<AppState, "offsetTop" | "offsetLeft">>;
  files: BinaryFiles | null;
  maxWidthOrHeight?: number;
  exportingFrame?: ExcalidrawFrameLikeElement | null;
  getDimensions?: (
    width: number,
    height: number,
  ) => { width: number; height: number; scale?: number };
  getImageElementCanvasFilter?: (
    element: ExcalidrawImageElement,
  ) => string | null;
  prepareBinaryFilesForExport?: (
    elements: readonly ExcalidrawElement[],
    files: BinaryFiles,
  ) => Promise<PrepareBinaryFilesForExportResult>;
};

export const exportToCanvas = async ({
  elements,
  appState,
  files,
  maxWidthOrHeight,
  getDimensions,
  exportPadding,
  exportingFrame,
  getImageElementCanvasFilter,
  prepareBinaryFilesForExport,
}: ExportOpts & {
  exportPadding?: number;
}) => {
  const restoredElements = restoreElements(elements, null, {
    deleteInvisibleElements: true,
  });
  const restoredAppState = restoreAppState(appState, null);

  const { exportBackground, viewBackgroundColor } = restoredAppState;

  let filesForExport = files || {};
  let elementsForExport = restoredElements;
  if (prepareBinaryFilesForExport && files) {
    const bakeResult = await prepareBinaryFilesForExport(
      restoredElements,
      files,
    );
    filesForExport = bakeResult.files;
    elementsForExport = bakeResult.elements as typeof restoredElements;
  } else if (getImageElementCanvasFilter && files) {
    const bakeResult = await prepareFilesWithImageCanvasFiltersForExport(
      restoredElements,
      files,
      getImageElementCanvasFilter,
    );
    filesForExport = bakeResult.files;
    elementsForExport = bakeResult.elements as typeof restoredElements;
  }

  return _exportToCanvas(
    elementsForExport,
    { ...restoredAppState, offsetTop: 0, offsetLeft: 0, width: 0, height: 0 },
    filesForExport,
    {
      exportBackground,
      exportPadding,
      viewBackgroundColor,
      exportingFrame,
    },
    (width: number, height: number) => {
      const canvas = document.createElement("canvas");

      if (maxWidthOrHeight) {
        if (typeof getDimensions === "function") {
          console.warn(
            "`getDimensions()` is ignored when `maxWidthOrHeight` is supplied.",
          );
        }

        const max = Math.max(width, height);

        // if content is less then maxWidthOrHeight, fallback on supplied scale
        const scale =
          maxWidthOrHeight < max
            ? maxWidthOrHeight / max
            : appState?.exportScale ?? 1;

        canvas.width = width * scale;
        canvas.height = height * scale;

        return {
          canvas,
          scale,
        };
      }

      const ret = getDimensions?.(width, height) || { width, height };

      canvas.width = ret.width;
      canvas.height = ret.height;

      return {
        canvas,
        scale: ret.scale ?? 1,
      };
    },
  );
};

export const exportToBlob = async (
  opts: ExportOpts & {
    mimeType?: string;
    quality?: number;
    exportPadding?: number;
  },
): Promise<Blob> => {
  let { mimeType = MIME_TYPES.png, quality } = opts;

  if (mimeType === MIME_TYPES.png && typeof quality === "number") {
    console.warn(`"quality" will be ignored for "${MIME_TYPES.png}" mimeType`);
  }

  // typo in MIME type (should be "jpeg")
  if (mimeType === "image/jpg") {
    mimeType = MIME_TYPES.jpg;
  }

  if (mimeType === MIME_TYPES.jpg && !opts.appState?.exportBackground) {
    console.warn(
      `Defaulting "exportBackground" to "true" for "${MIME_TYPES.jpg}" mimeType`,
    );
    opts = {
      ...opts,
      appState: { ...opts.appState, exportBackground: true },
    };
  }

  const canvas = await exportToCanvas(opts);

  quality = quality ? quality : /image\/jpe?g/.test(mimeType) ? 0.92 : 0.8;

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          return reject(new Error("couldn't export to blob"));
        }
        if (
          blob &&
          mimeType === MIME_TYPES.png &&
          opts.appState?.exportEmbedScene
        ) {
          blob = await encodePngMetadata({
            blob,
            metadata: serializeAsJSON(
              // NOTE as long as we're using the Scene hack, we need to ensure
              // we pass the original, uncloned elements when serializing
              // so that we keep ids stable
              opts.elements,
              opts.appState,
              opts.files || {},
              "local",
            ),
          });
        }
        resolve(blob);
      },
      mimeType,
      quality,
    );
  });
};

export const exportToSvg = async ({
  elements,
  appState = getDefaultAppState(),
  files = {},
  exportPadding,
  renderEmbeddables,
  exportingFrame,
  skipInliningFonts,
  reuseImages,
  getImageElementCanvasFilter,
  prepareBinaryFilesForExport,
}: Omit<ExportOpts, "getDimensions"> & {
  exportPadding?: number;
  renderEmbeddables?: boolean;
  skipInliningFonts?: true;
  reuseImages?: boolean;
}): Promise<SVGSVGElement> => {
  const restoredElements = restoreElements(elements, null, {
    deleteInvisibleElements: true,
  });
  const restoredAppState = restoreAppState(appState, null);

  const exportAppState = {
    ...restoredAppState,
    exportPadding,
  };

  const resolvedFiles = files ?? {};
  let filesForExport = resolvedFiles;
  let elementsForExport = restoredElements;
  let svgReuseImages = reuseImages ?? true;

  let bakeResult: PrepareBinaryFilesForExportResult | null = null;
  if (prepareBinaryFilesForExport) {
    bakeResult = await prepareBinaryFilesForExport(
      restoredElements,
      resolvedFiles,
    );
  } else if (getImageElementCanvasFilter) {
    bakeResult = await prepareFilesWithImageCanvasFiltersForExport(
      restoredElements,
      resolvedFiles,
      getImageElementCanvasFilter,
    );
  }
  if (bakeResult) {
    filesForExport = bakeResult.files;
    elementsForExport = bakeResult.elements as typeof restoredElements;
    if (bakeResult.remappedImageFileIds) {
      svgReuseImages = false;
    }
  }

  return _exportToSvg(elementsForExport, exportAppState, filesForExport, {
    exportingFrame,
    renderEmbeddables,
    skipInliningFonts,
    reuseImages: svgReuseImages,
  });
};

export const exportToClipboard = async (
  opts: ExportOpts & {
    mimeType?: string;
    quality?: number;
    type: "png" | "svg" | "json";
  },
) => {
  if (opts.type === "svg") {
    const svg = await exportToSvg(opts);
    await copyTextToSystemClipboard(svg.outerHTML);
  } else if (opts.type === "png") {
    await copyBlobToClipboardAsPng(exportToBlob(opts));
  } else if (opts.type === "json") {
    await copyToClipboard(opts.elements, opts.files);
  } else {
    throw new Error("Invalid export type");
  }
};
