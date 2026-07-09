import { KEYS } from "@excalidraw/common";
import {
  useCallback,
  useEffect,
  useState,
  type FC,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { createPortal } from "react-dom";

import {
  filenameWithDataUrlExtension,
  triggerAnchorDownload,
} from "../../lib/app/appClientUtils";

import "./AssistantImageLightbox.scss";

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.2;

const clampZoom = (value: number) =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(value.toFixed(2))));

const RotateLeftIcon = () => (
  <svg viewBox="64 64 896 896" fill="currentColor" aria-hidden>
    <path d="M672 418H144c-17.7 0-32 14.3-32 32v414c0 17.7 14.3 32 32 32h528c17.7 0 32-14.3 32-32V450c0-17.7-14.3-32-32-32zm-44 402H188V494h440v326z" />
    <path d="M819.3 328.5c-78.8-100.7-196-153.6-314.6-154.2l-.2-64c0-6.5-7.6-10.1-12.6-6.1l-128 101c-4 3.1-3.9 9.1 0 12.3L492 318.6c5.1 4 12.7.4 12.6-6.1v-63.9c12.9.1 25.9.9 38.8 2.5 42.1 5.2 82.1 18.2 119 38.7 38.1 21.2 71.2 49.7 98.4 84.3 27.1 34.7 46.7 73.7 58.1 115.8a325.95 325.95 0 016.5 140.9h74.9c14.8-103.6-11.3-213-81-302.3z" />
  </svg>
);

const RotateRightIcon = () => (
  <svg viewBox="64 64 896 896" fill="currentColor" aria-hidden>
    <path d="M480.5 251.2c13-1.6 25.9-2.4 38.8-2.5v63.9c0 6.5 7.5 10.1 12.6 6.1L660 217.6c4-3.2 4-9.2 0-12.3l-128-101c-5.1-4-12.6-.4-12.6 6.1l-.2 64c-118.6.5-235.8 53.4-314.6 154.2A399.75 399.75 0 00123.5 631h74.9c-.9-5.3-1.7-10.7-2.4-16.1-5.1-42.1-2.1-84.1 8.9-124.8 11.4-42.2 31-81.1 58.1-115.8 27.2-34.7 60.3-63.2 98.4-84.3 37-20.6 76.9-33.6 119.1-38.8z" />
    <path d="M880 418H352c-17.7 0-32 14.3-32 32v414c0 17.7 14.3 32 32 32h528c17.7 0 32-14.3 32-32V450c0-17.7-14.3-32-32-32zm-44 402H396V494h440v326z" />
  </svg>
);

const ZoomOutIcon = () => (
  <svg viewBox="64 64 896 896" fill="currentColor" aria-hidden>
    <path d="M637 443H325c-4.4 0-8 3.6-8 8v60c0 4.4 3.6 8 8 8h312c4.4 0 8-3.6 8-8v-60c0-4.4-3.6-8-8-8zm284 424L775 721c122.1-148.9 113.6-369.5-26-509-148-148.1-388.4-148.1-537 0-148.1 148.6-148.1 389 0 537 139.5 139.6 360.1 148.1 509 26l146 146c3.2 2.8 8.3 2.8 11 0l43-43c2.8-2.7 2.8-7.8 0-11zM696 696c-118.8 118.7-311.2 118.7-430 0-118.7-118.8-118.7-311.2 0-430 118.8-118.7 311.2-118.7 430 0 118.7 118.8 118.7 311.2 0 430z" />
  </svg>
);

const ZoomInIcon = () => (
  <svg viewBox="64 64 896 896" fill="currentColor" aria-hidden>
    <path d="M637 443H519V309c0-4.4-3.6-8-8-8h-60c-4.4 0-8 3.6-8 8v134H325c-4.4 0-8 3.6-8 8v60c0 4.4 3.6 8 8 8h118v134c0 4.4 3.6 8 8 8h60c4.4 0 8-3.6 8-8V519h118c4.4 0 8-3.6 8-8v-60c0-4.4-3.6-8-8-8zm284 424L775 721c122.1-148.9 113.6-369.5-26-509-148-148.1-388.4-148.1-537 0-148.1 148.6-148.1 389 0 537 139.5 139.6 360.1 148.1 509 26l146 146c3.2 2.8 8.3 2.8 11 0l43-43c2.8-2.7 2.8-7.8 0-11zM696 696c-118.8 118.7-311.2 118.7-430 0-118.7-118.8-118.7-311.2 0-430 118.8-118.7 311.2-118.7 430 0 118.7 118.8 118.7 311.2 0 430z" />
  </svg>
);

const DownloadIcon = () => (
  <svg viewBox="64 64 896 896" fill="currentColor" aria-hidden>
    <path d="M505.7 661a8 8 0 0012.6 0l112-141.7c4.1-5.2.4-12.9-6.3-12.9h-74.1V168c0-4.4-3.6-8-8-8h-60c-4.4 0-8 3.6-8 8v338.3H400c-6.7 0-10.4 7.7-6.3 12.9l112 141.8zM878 626h-60c-4.4 0-8 3.6-8 8v154H214V634c0-4.4-3.6-8-8-8h-60c-4.4 0-8 3.6-8 8v198c0 17.7 14.3 32 32 32h684c17.7 0 32-14.3 32-32V634c0-4.4-3.6-8-8-8z" />
  </svg>
);

export const AssistantImageLightbox: FC<{
  imageUrl: string;
  onClose: () => void;
  alt?: string;
  backdropVariant?: "default" | "strong";
  downloadFilename?: string;
}> = ({
  imageUrl,
  onClose,
  alt = "",
  backdropVariant = "default",
  downloadFilename,
}) => {
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== KEYS.ESCAPE) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, { capture: true });
    return () =>
      document.removeEventListener("keydown", onKey, { capture: true });
  }, [onClose]);

  const zoomOut = useCallback(
    () => setZoom((value) => clampZoom(value - ZOOM_STEP)),
    [],
  );
  const zoomIn = useCallback(
    () => setZoom((value) => clampZoom(value + ZOOM_STEP)),
    [],
  );
  const rotateLeft = useCallback(() => setRotation((value) => value - 90), []);
  const rotateRight = useCallback(() => setRotation((value) => value + 90), []);

  const onDownload = useCallback(() => {
    triggerAnchorDownload(
      imageUrl,
      filenameWithDataUrlExtension(
        downloadFilename?.trim() || alt.trim() || "image-preview",
        imageUrl,
      ),
    );
  }, [alt, downloadFilename, imageUrl]);

  const onStageWheel = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const direction = event.deltaY < 0 ? 1 : -1;
    setZoom((value) => clampZoom(value + direction * 0.1));
  }, []);

  return createPortal(
    <div
      className={`design-assistant__image-lightbox-backdrop${
        backdropVariant === "strong"
          ? " design-assistant__image-lightbox-backdrop--strong"
          : ""
      }`}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="design-assistant__image-lightbox-panel"
        role="dialog"
        aria-modal="true"
        aria-label="图片预览"
      >
        <div
          className="design-assistant__image-lightbox-stage"
          onWheel={onStageWheel}
          onClick={(event) => event.target === event.currentTarget && onClose()}
        >
          <img
            className="design-assistant__image-lightbox-img"
            src={imageUrl}
            alt={alt}
            style={{
              transform: `rotate(${rotation}deg) scale(${zoom})`,
            }}
          />
        </div>
        <div
          className="design-assistant__image-lightbox-toolbar"
          role="toolbar"
          aria-label="图片预览工具栏"
        >
          <button
            type="button"
            className="design-assistant__image-lightbox-tool-btn"
            aria-label="向左旋转"
            onClick={rotateLeft}
          >
            <RotateLeftIcon />
          </button>
          <button
            type="button"
            className="design-assistant__image-lightbox-tool-btn"
            aria-label="向右旋转"
            onClick={rotateRight}
          >
            <RotateRightIcon />
          </button>
          <button
            type="button"
            className="design-assistant__image-lightbox-tool-btn"
            aria-label="缩小"
            disabled={zoom <= MIN_ZOOM}
            onClick={zoomOut}
          >
            <ZoomOutIcon />
          </button>
          <button
            type="button"
            className="design-assistant__image-lightbox-tool-btn"
            aria-label="放大"
            disabled={zoom >= MAX_ZOOM}
            onClick={zoomIn}
          >
            <ZoomInIcon />
          </button>
          <button
            type="button"
            className="design-assistant__image-lightbox-tool-btn"
            aria-label="下载图片"
            onClick={onDownload}
          >
            <DownloadIcon />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
