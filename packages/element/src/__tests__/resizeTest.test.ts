import { arrayToMap } from "@excalidraw/common";

import { newEmbeddableElement, newImageElement } from "../newElement";
import { resizeTest } from "../resizeTest";
import {
  DESIGN_ASSISTANT_IMAGE_MARK,
  QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY,
} from "../typeChecks";

import type { EditorInterface } from "@excalidraw/common";
import type { AppState, Zoom } from "@excalidraw/excalidraw/types";
import type { NonDeletedExcalidrawElement } from "../types";

const editorInterface: EditorInterface = {
  formFactor: "desktop",
  desktopUIMode: "full",
  userAgent: {
    isMobileDevice: false,
    platform: "other",
  },
  isTouchScreen: false,
  canFitSidebar: true,
  isLandscape: true,
};

const zoom = { value: 1 } as Zoom;

const appStateFor = (element: NonDeletedExcalidrawElement) =>
  ({
    selectedElementIds: {
      [element.id]: true,
    },
  } as AppState);

describe("resizeTest", () => {
  it("allows a small cursor hit slop around tight image resize handles", () => {
    const element = newImageElement({
      type: "image",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    });

    expect(
      resizeTest(
        element,
        arrayToMap([element]),
        appStateFor(element),
        105,
        100,
        zoom,
        "mouse",
        editorInterface,
      ),
    ).toBe("se");
  });

  it("uses tight side resize hit testing for design assistant video embeds", () => {
    const element = newEmbeddableElement({
      type: "embeddable",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      customData: {
        [DESIGN_ASSISTANT_IMAGE_MARK]: {
          embedAsVideo: true,
          sourceImageUrl: "https://example.com/video.mp4",
        },
      },
    });

    expect(
      resizeTest(
        element,
        arrayToMap([element]),
        appStateFor(element),
        99,
        50,
        zoom,
        "mouse",
        editorInterface,
      ),
    ).toBe("e");
  });

  it("uses tight side resize hit testing for canvas md embeds", () => {
    const element = newEmbeddableElement({
      type: "embeddable",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      customData: {
        [QINGHUI_CANVAS_MD_CUSTOM_DATA_KEY]: {
          markdown: "# Test",
        },
      },
    });

    expect(
      resizeTest(
        element,
        arrayToMap([element]),
        appStateFor(element),
        99,
        50,
        zoom,
        "mouse",
        editorInterface,
      ),
    ).toBe("e");
  });
});
