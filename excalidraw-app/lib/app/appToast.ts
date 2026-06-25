import {
  inferToastVariant,
  type ToastVariant,
} from "@excalidraw/excalidraw/components/toastUtils";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

export type AppToastPayload = {
  message: string;
  variant: ToastVariant;
  duration?: number;
};

type AppToastSink = (toast: AppToastPayload | null) => void;

let toastApi: ExcalidrawImperativeAPI | null = null;
let homeToastSink: AppToastSink | null = null;
let canvasOverlayToastSink: AppToastSink | null = null;
let pendingToast: AppToastPayload | null = null;
let persistentOverlayToast: AppToastPayload | null = null;

const toAppToastPayload = (
  message: string,
  variant?: ToastVariant,
  duration?: number,
): AppToastPayload => ({
  message,
  variant: variant ?? inferToastVariant(message),
  duration,
});

const dispatchToCanvas = (payload: AppToastPayload): boolean => {
  if (!toastApi || toastApi.isDestroyed) {
    return false;
  }
  toastApi.setToast({
    message: payload.message,
    variant: payload.variant,
    closable: true,
    duration: payload.duration,
  });
  return true;
};

const flushPendingToast = (sink: (toast: AppToastPayload) => void): void => {
  if (!pendingToast) {
    return;
  }
  sink(pendingToast);
  pendingToast = null;
};

const replayPersistentOverlayToast = (): void => {
  if (!persistentOverlayToast) {
    return;
  }
  canvasOverlayToastSink?.(persistentOverlayToast);
  homeToastSink?.(persistentOverlayToast);
};

export function registerAppToastApi(
  api: ExcalidrawImperativeAPI | null | undefined,
): void {
  toastApi = api && !api.isDestroyed ? api : null;
  if (toastApi) {
    flushPendingToast((payload) => {
      dispatchToCanvas(payload);
    });
  }
}

/** 画布路由注册 overlay Toast（401 倒计时等，避免 Excalidraw scene 初始化清 toast） */
export function registerCanvasAppToastListener(
  listener: AppToastSink | null,
): void {
  canvasOverlayToastSink = listener;
  if (listener) {
    if (persistentOverlayToast) {
      listener(persistentOverlayToast);
    } else {
      listener(null);
    }
  }
}

/** 首页等未挂载 Excalidraw 的路由注册 Toast 展示 */
export function registerHomeAppToastListener(
  listener: AppToastSink | null,
): void {
  homeToastSink = listener;
  if (listener) {
    flushPendingToast(listener);
    if (persistentOverlayToast) {
      listener(persistentOverlayToast);
    }
  }
}

/** 持久 overlay Toast（401 倒计时）；优先画布/首页 overlay，不走 Excalidraw 内部 toast */
export function showPersistentAppOverlayToast(
  message: string,
  variant?: ToastVariant,
  duration?: number,
): boolean {
  if (!message.trim()) {
    return false;
  }

  const payload = toAppToastPayload(message, variant, duration);
  persistentOverlayToast = payload;

  if (canvasOverlayToastSink) {
    canvasOverlayToastSink(payload);
    return true;
  }

  if (homeToastSink) {
    homeToastSink(payload);
    return true;
  }

  return false;
}

export function clearPersistentAppOverlayToast(): void {
  persistentOverlayToast = null;
  canvasOverlayToastSink?.(null);
  homeToastSink?.(null);
}

export function showAppToast(
  message: string,
  variant?: ToastVariant,
  duration?: number,
): void {
  if (!message.trim()) {
    return;
  }

  const payload = toAppToastPayload(message, variant, duration);

  if (dispatchToCanvas(payload)) {
    pendingToast = null;
    return;
  }

  if (canvasOverlayToastSink) {
    canvasOverlayToastSink(payload);
    pendingToast = null;
    return;
  }

  if (homeToastSink) {
    homeToastSink(payload);
    pendingToast = null;
    return;
  }

  if (
    pendingToast?.message === payload.message &&
    pendingToast?.variant === payload.variant
  ) {
    return;
  }

  pendingToast = payload;
}
